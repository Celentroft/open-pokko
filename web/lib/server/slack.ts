import { AGENT_TYPES } from "@/lib/agents";
import { MAX_FILE_BYTES } from "@/lib/files";
import { translateApproval } from "@/lib/i18n";
import { decideApproval } from "./approvals";
import { slackApi, toMrkdwn } from "./bots";
import { db } from "./db";
import { saveFiles } from "./files";
import { startTopic } from "./history";
import { say as inTheirLanguage } from "./lang";
import { decrypt } from "./secret";
import { publicApproval } from "./tools";
import { parts } from "./telegram";
import { listen } from "./voice";

// Slack, côté serveur : on parle à son Pok en message privé. Le serveur ouvre lui-même la connexion
// (Socket Mode) : aucun port à ouvrir, aucune adresse publique. Il ne répond qu'à son propriétaire,
// l'identifiant Slack enregistré dans ses réglages. Les actions à valider arrivent avec des boutons.

const REFRESH_MS = 15_000;
const LONG_ANSWER_MS = 15 * 60_000;
const OLD_S = 15 * 60;
const SIZE = 3500;

type Bot = { agentId: string; token: string; appToken: string; owner: string; stop: AbortController; status: "connecting" | "online" | "reconnecting" | "refused"; error: string | null; queue: Promise<unknown> };
type State = { bots: Map<string, Bot>; timer?: NodeJS.Timeout };
const state = (): State => ((globalThis as any).__pokkoSlack ??= { bots: new Map() });

const tr = (bot: Bot, text: string) => {
  const owner: any = db().prepare("SELECT user_id FROM agents WHERE id = ?").get(bot.agentId);
  return owner ? inTheirLanguage(owner.user_id, text) : text;
};

export class SlackError extends Error {
  code: string;

  constructor(code: string) {
    super(code);
    this.code = code;
  }
}

// Une méthode de l'API Web de Slack : { ok, error } dans le corps, même en cas d'échec.
export async function web(token: string, method: string, body: any = {}, signal: AbortSignal = AbortSignal.timeout(20_000)) {
  const response = await fetch(`${slackApi()}/${method}`, { method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json; charset=utf-8" }, body: JSON.stringify(body), signal, cache: "no-store" });
  const json = await response.json().catch(() => ({}));
  if (!json.ok) throw new SlackError(json.error ?? `http_${response.status}`);
  return json;
}

const REFUSED = new Set(["invalid_auth", "not_authed", "account_inactive", "token_revoked", "token_expired", "missing_scope", "invalid_app_token", "app_token_required"]);

// Ce que Slack dit quand un jeton ne va pas, en clair.
export function explain(code: string) {
  if (code === "invalid_auth" || code === "not_authed" || code === "token_revoked" || code === "account_inactive") return "Jeton refusé par Slack.";
  if (code === "missing_scope") return "Il manque une permission à l'application Slack (voir la doc).";
  if (code === "invalid_app_token" || code === "app_token_required") return "Le jeton d'application (xapp-…) est refusé : active le Socket Mode.";
  return `Slack : ${code}`;
}

async function say(bot: Bot, channel: string, text: string, extra: any = {}) {
  const pieces = parts(text, SIZE);
  for (const [i, piece] of pieces.entries()) {
    await web(bot.token, "chat.postMessage", { channel, text: toMrkdwn(piece), unfurl_links: false, ...(i === pieces.length - 1 ? extra : {}) });
  }
}

const STATUS: Record<string, string> = { approved: "✅ Fait", rejected: "✖️ Refusé", failed: "⚠️ Échec" };

// Une demande d'accord : un texte, et deux boutons tant qu'elle attend.
export function approvalBlocks(translate: (text: string) => string, asked: any) {
  const a = translateApproval(asked, translate);
  const escape = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const lines = [`*${escape(STATUS[a.status] ? `${translate(STATUS[a.status])} · ${a.title}` : `⏳ ${a.title} ?`)}*`];
  for (const [name, value] of (a.details ?? []).slice(0, 10)) lines.push(`${escape(String(name))} : ${escape(String(value).slice(0, 500))}`);
  if (a.result) lines.push("", escape(String(a.result).slice(0, 1500)));
  const blocks: any[] = [{ type: "section", text: { type: "mrkdwn", text: lines.join("\n").slice(0, 2900) } }];
  if (a.status === "pending") {
    blocks.push({
      type: "actions",
      elements: [
        { type: "button", style: "primary", text: { type: "plain_text", text: translate(String(a.action || "Valider")).slice(0, 60) }, action_id: `a:y:${a.id}`, value: a.id },
        { type: "button", text: { type: "plain_text", text: translate("Refuser") }, action_id: `a:n:${a.id}`, value: a.id },
      ],
    });
  }
  return { text: String(a.title).slice(0, 200), blocks };
}

async function decide(bot: Bot, payload: any) {
  const [, answer, id] = String(payload.actions?.[0]?.action_id ?? "").match(/^a:([yn]):([\w-]{8,50})$/) ?? [];
  const agent: any = db().prepare("SELECT user_id FROM agents WHERE id = ?").get(bot.agentId);
  const find = () => db().prepare("SELECT * FROM approvals WHERE id = ? AND user_id = ?").get(id, agent?.user_id ?? -1);
  if (!id || payload.user?.id !== bot.owner || !find()) return;
  try {
    if ((find() as any).status === "pending") await decideApproval({ id: agent.user_id }, id, answer === "y");
  } catch (error) {
    return say(bot, payload.channel?.id ?? bot.owner, `⚠️ ${tr(bot, error.message)}`);
  }
  const { text, blocks } = approvalBlocks((t) => tr(bot, t), publicApproval(find()));
  await web(bot.token, "chat.update", { channel: payload.channel?.id, ts: payload.message?.ts, text, blocks }).catch(() => {});
}

// Slack échappe &, < et >, et entoure les liens : « <https://a.fr|a.fr> ». Le Pok lit ce que la personne a tapé.
export const plainText = (text: string) =>
  text
    .replace(/<(https?:\/\/[^|>]+|mailto:[^|>]+)(?:\|([^>]*))?>/g, (_, url, label) => {
      const address = url.replace(/^mailto:/, "");
      return !label || address.replace(/^https?:\/\//, "").replace(/\/$/, "") === label.replace(/^https?:\/\//, "").replace(/\/$/, "") ? address : `${label} (${address})`;
    })
    .replace(/<#\w+\|([^>]*)>/g, "#$1")
    .replace(/<!(here|channel|everyone)[^>]*>/g, "@$1")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");

async function download(bot: Bot, file: any) {
  if (file.size > MAX_FILE_BYTES) throw new Error("Ce fichier dépasse 8 Mo.");
  const response = await fetch(file.url_private_download ?? file.url_private, { headers: { Authorization: `Bearer ${bot.token}` }, signal: AbortSignal.timeout(60_000) });
  if (!response.ok) throw new Error("Impossible de récupérer ce fichier.");
  const data = await response.arrayBuffer();
  if (data.byteLength > MAX_FILE_BYTES) throw new Error("Ce fichier dépasse 8 Mo.");
  return data;
}

async function answer(bot: Bot, event: any) {
  const row: any = db().prepare("SELECT * FROM agents WHERE id = ?").get(bot.agentId);
  const user: any = row && db().prepare("SELECT * FROM users WHERE id = ?").get(row.user_id);
  if (!user) return;
  const config = JSON.parse(row.config);
  const channel = event.channel;
  let text = plainText(String(event.text ?? "")).trim();
  if (/^[/!]?(start|aide|help)$/i.test(text)) return say(bot, channel, tr(bot, `Salut ! C’est **${config.name}**. Écris-moi, ou envoie une photo, un document ou un message audio.\n\n« nouveau » pour changer de sujet.`));
  if (/^[/!]?(nouveau|new)$/i.test(text)) {
    startTopic(user.id, row.id);
    return say(bot, channel, tr(bot, "Nouveau sujet. On repart de zéro, je garde ma mémoire."));
  }
  try {
    const uploads: any[] = [];
    for (const file of (event.files ?? []).slice(0, 3)) {
      const data = await download(bot, file);
      if (String(file.mimetype ?? "").startsWith("audio/")) text = [text, await listen(data, file.mimetype, { hint: config.name })].filter(Boolean).join("\n");
      else uploads.push({ name: file.name ?? "fichier", data: Buffer.from(data).toString("base64") });
    }
    if (!text && !uploads.length) return await say(bot, channel, tr(bot, "Je sais lire du texte, un message audio, une photo ou un document."));
    const files = uploads.length ? await saveFiles(user.id, row.id, uploads) : [];
    const { startConversation } = await import("./conversation");
    const run = await startConversation({ user, row, text: text || tr(bot, "Regarde ce que je t’envoie."), files, via: "slack", signal: AbortSignal.any([bot.stop.signal, AbortSignal.timeout(LONG_ANSWER_MS)]) });
    const reply = await run();
    if (reply.error) await say(bot, channel, `⚠️ ${tr(bot, reply.error)}`);
    else if (reply.text) await say(bot, channel, reply.text);
    for (const id of reply.approvals) {
      const found = db().prepare("SELECT * FROM approvals WHERE id = ?").get(id);
      if (!found) continue;
      const { text: title, blocks } = approvalBlocks((t) => tr(bot, t), publicApproval(found));
      await web(bot.token, "chat.postMessage", { channel, text: title, blocks });
    }
  } catch (error) {
    if (!bot.stop.signal.aborted) await say(bot, channel, `⚠️ ${tr(bot, error.message)}`).catch(() => {});
  }
}

// Ce que Slack envoie sur la connexion : un message privé du propriétaire, ou un clic sur un bouton.
export function handle(bot: Bot, envelope: any, now = Date.now()) {
  const payload = envelope.payload;
  if (envelope.type === "interactive" && payload?.type === "block_actions") return void decide(bot, payload).catch((e) => console.warn("[pokko] slack :", e.message));
  if (envelope.type !== "events_api") return;
  const event = payload?.event;
  // Seulement un message privé du propriétaire, ni du bot, ni modifié, ni supprimé.
  if (event?.type !== "message" || event.channel_type !== "im" || event.user !== bot.owner || event.bot_id) return;
  if (event.subtype && event.subtype !== "file_share") return;
  if (now / 1000 - Number(event.ts) > OLD_S) return;
  bot.queue = bot.queue.then(() => answer(bot, event)).catch((e) => console.warn("[pokko] slack :", e.message));
}

// Une connexion : tient jusqu'à ce que Slack la ferme (ça arrive régulièrement) ou qu'on l'arrête.
async function connect(bot: Bot) {
  const { url } = await web(bot.appToken, "apps.connections.open", {}, AbortSignal.any([bot.stop.signal, AbortSignal.timeout(20_000)]));
  await new Promise<void>((resolve, reject) => {
    const socket = new WebSocket(url);
    const done = (error?: Error) => {
      bot.stop.signal.removeEventListener("abort", close);
      error ? reject(error) : resolve();
    };
    const close = () => socket.close();
    bot.stop.signal.addEventListener("abort", close);
    socket.addEventListener("message", (message) => {
      let envelope: any;
      try {
        envelope = JSON.parse(String(message.data));
      } catch {
        return;
      }
      if (envelope.type === "hello") {
        bot.status = "online";
        bot.error = null;
      } else if (envelope.type === "disconnect") socket.close();
      // Slack veut un accusé tout de suite ; le travail, lui, peut durer.
      if (envelope.envelope_id) socket.send(JSON.stringify({ envelope_id: envelope.envelope_id }));
      handle(bot, envelope);
    });
    socket.addEventListener("close", () => done());
    socket.addEventListener("error", () => done(new Error("socket")));
  });
}

export async function follow(bot: Bot) {
  let failures = 0;
  const { signal } = bot.stop;
  while (!signal.aborted) {
    try {
      await connect(bot);
      // Fermée proprement : on se reconnecte tout de suite, sauf si ça boucle.
      failures = bot.status === "online" ? 0 : failures + 1;
    } catch (error) {
      if (signal.aborted) return;
      failures++;
      if (error instanceof SlackError && REFUSED.has(error.code)) {
        bot.status = "refused";
        bot.error = explain(error.code);
      } else bot.status = "reconnecting";
    }
    if (signal.aborted) return;
    if (bot.status === "online") bot.status = "reconnecting";
    await new Promise((resolve) => setTimeout(resolve, bot.status === "refused" && failures > 3 ? 10 * 60_000 : Math.min(60_000, 1000 * 2 ** Math.min(failures, 6))));
  }
}

// Un bot par Pok joignable : lancé, arrêté ou relancé quand ses réglages changent.
export function refreshSlack() {
  if (!state().timer) return;
  const wanted = new Map<string, { token: string; appToken: string; owner: string }>();
  for (const row of db().prepare("SELECT id, config, slack FROM agents WHERE slack IS NOT NULL ORDER BY created_at").all() as any[]) {
    const config = JSON.parse(row.config);
    const channel = JSON.parse(row.slack);
    if (config.paused || AGENT_TYPES[config.type]?.offline || !channel.appToken) continue;
    wanted.set(row.id, { token: decrypt(channel.token), appToken: decrypt(channel.appToken), owner: channel.target });
  }
  for (const [id, bot] of state().bots) {
    const next = wanted.get(id);
    if (next && next.token === bot.token && next.appToken === bot.appToken && next.owner === bot.owner) wanted.delete(id);
    else {
      bot.stop.abort();
      state().bots.delete(id);
    }
  }
  for (const [agentId, { token, appToken, owner }] of wanted) {
    const bot: Bot = { agentId, token, appToken, owner, stop: new AbortController(), status: "connecting", error: null, queue: Promise.resolve() };
    state().bots.set(agentId, bot);
    void follow(bot);
  }
}

export function startSlack() {
  state().timer ??= setInterval(() => {
    try {
      refreshSlack();
    } catch (error) {
      console.warn("[pokko] slack :", error.message);
    }
  }, REFRESH_MS);
  refreshSlack();
}

export function stopSlack() {
  clearInterval(state().timer);
  state().timer = undefined;
  for (const bot of state().bots.values()) bot.stop.abort();
  state().bots.clear();
}
