import { AGENT_TYPES } from "@/lib/agents";
import { MAX_FILE_BYTES } from "@/lib/files";
import { translateApproval } from "@/lib/i18n";
import { decideApproval } from "./approvals";
import { escapeHtml, telegramApi } from "./bots";
import { db } from "./db";
import { saveFiles } from "./files";
import { startTopic } from "./history";
import { say as inTheirLanguage } from "./lang";
import { decrypt } from "./secret";
import { publicApproval } from "./tools";
import { listen } from "./voice";

// Telegram, côté serveur : on parle à son Pok en message privé, comme à un ami. Il lit le texte, les messages
// vocaux, les photos et les documents, et les actions à valider arrivent avec des boutons.
// Il ne répond qu'à son propriétaire : la conversation privée enregistrée dans ses réglages.
// Dans un groupe (identifiant négatif), le bot ne fait qu'envoyer, comme avant.

const POLL_S = 50;
const REFRESH_MS = 15_000;
const LONG_ANSWER_MS = 15 * 60_000;
const OLD_S = 15 * 60; // un message plus vieux (serveur éteint) n'attend plus de réponse
const SIZE = 3500;

type Bot = { agentId: string; token: string; chat: string; stop: AbortController; status: "connecting" | "online" | "reconnecting" | "refused"; error: string | null; queue: Promise<unknown> };
type State = { bots: Map<string, Bot>; timer?: NodeJS.Timeout };
// Ce que le bot dit de lui-même, dans la langue du propriétaire du Pok.
const tr = (bot: Bot, text: string) => {
  const owner: any = db().prepare("SELECT user_id FROM agents WHERE id = ?").get(bot.agentId);
  return owner ? inTheirLanguage(owner.user_id, text) : text;
};
const state = (): State => ((globalThis as any).__pokkoTelegram ??= { bots: new Map() });

class TelegramError extends Error {
  code: number;

  constructor(message: string, code: number) {
    super(message);
    this.code = code;
  }
}

async function api(token: string, method: string, body: any = {}, signal: AbortSignal = AbortSignal.timeout(20_000)) {
  const response = await fetch(`${telegramApi()}/bot${token}/${method}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal, cache: "no-store" });
  const json = await response.json().catch(() => ({}));
  if (!json.ok) throw new TelegramError(json.description ?? `Erreur ${response.status}`, json.error_code ?? response.status);
  return json.result;
}

// Le Markdown d'un Pok dans le HTML de Telegram, qui ne connaît que quelques balises.
export function toHtml(markdown: string) {
  const kept: string[] = [];
  const keep = (html: string) => `\u0000${kept.push(html) - 1}\u0000`;
  return escapeHtml(
    markdown
      .replace(/```[^\n]*\n([\s\S]*?)(?:```|$)/g, (_, code) => keep(`<pre>${escapeHtml(code.trimEnd())}</pre>`))
      .replace(/`([^`\n]+)`/g, (_, code) => keep(`<code>${escapeHtml(code)}</code>`))
      .replace(/!?\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)/g, (_, label, url) => keep(`<a href="${escapeHtml(url).replace(/"/g, "&quot;")}">${escapeHtml(label)}</a>`)),
  )
    .replace(/^#{1,6}\s+(.+)$/gm, (_, title) => `<b>${title.replace(/\*\*/g, "")}</b>`)
    .replace(/\*\*([^*\n]+)\*\*/g, "<b>$1</b>")
    .replace(/(^|[\s(])\*([^*\s][^*\n]*)\*(?=[\s).,!?:;]|$)/gm, "$1<i>$2</i>")
    .replace(/~~([^~\n]+)~~/g, "<s>$1</s>")
    .replace(/^(\s*)[-*]\s+/gm, "$1• ")
    .replace(/\u0000(\d+)\u0000/g, (_, i) => kept[Number(i)]);
}

// Coupe entre deux lignes, sans laisser un bloc de code ouvert.
export function parts(text: string, size = SIZE) {
  const out: string[] = [];
  let rest = text.trim();
  while (rest.length > size) {
    const at = Math.max(rest.lastIndexOf("\n", size), rest.lastIndexOf(" ", size), size / 2);
    let piece = rest.slice(0, at);
    rest = rest.slice(at).trimStart();
    if ((piece.match(/```/g) ?? []).length % 2) {
      piece += "\n```";
      rest = `\`\`\`\n${rest}`;
    }
    out.push(piece);
  }
  return rest ? [...out, rest] : out;
}

async function say(bot: Bot, text: string, extra: any = {}) {
  const pieces = parts(text);
  for (const [i, piece] of pieces.entries()) {
    const last = i === pieces.length - 1 ? extra : {};
    // Une mise en forme refusée ne fait pas perdre la réponse.
    await api(bot.token, "sendMessage", { chat_id: bot.chat, text: toHtml(piece), parse_mode: "HTML", link_preview_options: { is_disabled: true }, ...last }).catch((error) => {
      if (error.code !== 400) throw error;
      return api(bot.token, "sendMessage", { chat_id: bot.chat, text: piece, ...last });
    });
  }
}

const STATUS: Record<string, string> = { approved: "✅ Fait", rejected: "✖️ Refusé", failed: "⚠️ Échec" };
function approvalText(bot: Bot, asked: any) {
  const a = translateApproval(asked, (text) => tr(bot, text));
  const { title } = a;
  const lines = [`<b>${escapeHtml(STATUS[a.status] ? `${tr(bot, STATUS[a.status])} · ${title}` : `⏳ ${title} ?`)}</b>`];
  for (const [name, value] of (a.details ?? []).slice(0, 10)) lines.push(`${escapeHtml(name)} : ${escapeHtml(String(value).slice(0, 500))}`);
  if (a.result) lines.push("", escapeHtml(String(a.result).slice(0, 1500)));
  return lines.join("\n");
}
const approvalButtons = (bot: Bot, a: any) => ({ inline_keyboard: [[{ text: tr(bot, String(a.action || "Valider")).slice(0, 60), callback_data: `a:y:${a.id}` }, { text: tr(bot, "Refuser"), callback_data: `a:n:${a.id}` }]] });

async function decide(bot: Bot, query: any) {
  const [, answer, id] = String(query.data ?? "").match(/^a:([yn]):([\w-]{8,50})$/) ?? [];
  const agent: any = db().prepare("SELECT user_id FROM agents WHERE id = ?").get(bot.agentId);
  const find = () => db().prepare("SELECT * FROM approvals WHERE id = ? AND user_id = ?").get(id, agent?.user_id ?? -1);
  // Accusé immédiat : l'action peut durer.
  const tell = (text?: string) => api(bot.token, "answerCallbackQuery", { callback_query_id: query.id, ...(text ? { text: tr(bot, text) } : {}) }).catch(() => {});
  if (!id || String(query.from?.id) !== bot.chat || !find()) return tell("Demande introuvable.");
  await tell(answer === "y" ? "C’est parti…" : undefined);
  try {
    if ((find() as any).status === "pending") await decideApproval({ id: agent.user_id }, id, answer === "y");
  } catch (error) {
    return say(bot, `⚠️ ${tr(bot, error.message)}`);
  }
  await api(bot.token, "editMessageText", { chat_id: bot.chat, message_id: query.message?.message_id, text: approvalText(bot, publicApproval(find())), parse_mode: "HTML" }).catch(() => {});
}

async function download(bot: Bot, fileId: string) {
  const file = await api(bot.token, "getFile", { file_id: fileId });
  if (file.file_size > MAX_FILE_BYTES) throw new Error("Ce fichier dépasse 8 Mo.");
  const response = await fetch(`${telegramApi()}/file/bot${bot.token}/${file.file_path}`, { signal: AbortSignal.timeout(60_000) });
  if (!response.ok) throw new Error("Impossible de récupérer ce fichier.");
  const data = await response.arrayBuffer();
  if (data.byteLength > MAX_FILE_BYTES) throw new Error("Ce fichier dépasse 8 Mo.");
  return { data, path: String(file.file_path) };
}

async function answer(bot: Bot, message: any) {
  const row: any = db().prepare("SELECT * FROM agents WHERE id = ?").get(bot.agentId);
  const user: any = row && db().prepare("SELECT * FROM users WHERE id = ?").get(row.user_id);
  if (!user) return;
  const config = JSON.parse(row.config);
  let text = String(message.text ?? message.caption ?? "").trim();
  if (/^\/start\b/.test(text)) return say(bot, tr(bot, `Salut ! C’est **${config.name}**. Écris-moi, envoie un message vocal, une photo ou un document.\n\n/nouveau pour changer de sujet.`));
  if (/^\/(nouveau|new)\b/.test(text)) {
    startTopic(user.id, row.id);
    return say(bot, tr(bot, "Nouveau sujet. On repart de zéro, je garde ma mémoire."));
  }
  const typing = () => api(bot.token, "sendChatAction", { chat_id: bot.chat, action: "typing" }).catch(() => {});
  void typing();
  const timer = setInterval(typing, 4500);
  try {
    const voice = message.voice ?? message.audio;
    if (voice) {
      const { data } = await download(bot, voice.file_id);
      text = [text, await listen(data, voice.mime_type ?? "audio/ogg", { hint: config.name })].filter(Boolean).join("\n");
      if (!text) return await say(bot, tr(bot, "Je n’ai rien entendu dans ce message vocal."));
    }
    const uploads = [];
    // La photo est donnée en plusieurs tailles : la dernière est la plus grande.
    const attached = message.document ?? message.photo?.at(-1);
    if (attached) {
      const { data, path } = await download(bot, attached.file_id);
      uploads.push({ name: message.document?.file_name ?? path.split("/").at(-1) ?? "photo.jpg", data: Buffer.from(data).toString("base64") });
    }
    if (!text && !uploads.length) return await say(bot, tr(bot, "Je sais lire du texte, un message vocal, une photo ou un document."));
    const files = uploads.length ? await saveFiles(user.id, row.id, uploads) : [];
    const quoted = message.reply_to_message?.text;
    const said = text || tr(bot, "Regarde ce que je t’envoie.");
    const { startConversation } = await import("./conversation");
    const run = await startConversation({ user, row, text: quoted ? `(En réponse à : « ${quoted.slice(0, 600)} »)\n\n${said}` : said, files, via: "telegram", signal: AbortSignal.any([bot.stop.signal, AbortSignal.timeout(LONG_ANSWER_MS)]) });
    const reply = await run();
    if (reply.error) await say(bot, `⚠️ ${tr(bot, reply.error)}`);
    else if (reply.text) await say(bot, reply.text);
    for (const id of reply.approvals) {
      const found = db().prepare("SELECT * FROM approvals WHERE id = ?").get(id);
      if (!found) continue;
      const a = publicApproval(found);
      await api(bot.token, "sendMessage", { chat_id: bot.chat, text: approvalText(bot, a), parse_mode: "HTML", reply_markup: approvalButtons(bot, a) });
    }
  } catch (error) {
    if (!bot.stop.signal.aborted) await say(bot, `⚠️ ${tr(bot, error.message)}`).catch(() => {});
  } finally {
    clearInterval(timer);
  }
}

function handle(bot: Bot, update: any) {
  // Un clic n'attend pas la réponse en cours.
  if (update.callback_query) return void decide(bot, update.callback_query).catch((e) => console.warn("[pokko] telegram :", e.message));
  const message = update.message;
  if (!message || message.chat?.type !== "private" || String(message.chat.id) !== bot.chat || String(message.from?.id) !== bot.chat) return;
  if (Date.now() / 1000 - message.date > OLD_S) return;
  bot.queue = bot.queue.then(() => answer(bot, message)).catch((e) => console.warn("[pokko] telegram :", e.message));
}

async function poll(bot: Bot) {
  let offset: number | undefined;
  let failures = 0;
  const { signal } = bot.stop;
  while (!signal.aborted) {
    try {
      // La première fois, sans attendre : le bot est « en ligne » tout de suite.
      const updates = await api(bot.token, "getUpdates", { offset, timeout: bot.status === "online" ? POLL_S : 0, allowed_updates: ["message", "callback_query"] }, AbortSignal.any([signal, AbortSignal.timeout((POLL_S + 15) * 1000)]));
      bot.status = "online";
      bot.error = null;
      failures = 0;
      for (const update of updates) {
        offset = update.update_id + 1;
        handle(bot, update);
      }
    } catch (error) {
      if (signal.aborted) return;
      failures++;
      bot.status = [401, 404, 409].includes(error.code) ? "refused" : "reconnecting";
      bot.error = error.code === 409 ? "Ce bot est déjà utilisé par un autre programme." : error.code === 401 || error.code === 404 ? "Jeton refusé par Telegram." : null;
      // Un autre programme l'écoute : on insiste peu, pour ne pas lui couper la parole.
      await new Promise((resolve) => setTimeout(resolve, bot.status === "refused" && failures > 3 ? 10 * 60_000 : Math.min(60_000, 2000 * 2 ** failures)));
    }
  }
}

// Un bot par Pok joignable : lancé, arrêté ou relancé quand ses réglages changent.
export function refreshTelegram() {
  if (!state().timer) return;
  const wanted = new Map<string, { token: string; chat: string }>();
  const taken = new Set<string>();
  for (const row of db().prepare("SELECT id, config, telegram FROM agents WHERE telegram IS NOT NULL ORDER BY created_at").all() as any[]) {
    const config = JSON.parse(row.config);
    const channel = JSON.parse(row.telegram);
    if (config.paused || AGENT_TYPES[config.type]?.offline || !/^\d+$/.test(channel.target)) continue;
    const token = decrypt(channel.token);
    // Un même bot pour deux Poks : Telegram n'accepte qu'une écoute, le premier la garde.
    if (taken.has(token)) continue;
    taken.add(token);
    wanted.set(row.id, { token, chat: channel.target });
  }
  for (const [id, bot] of state().bots) {
    const next = wanted.get(id);
    if (next?.token === bot.token && next.chat === bot.chat) wanted.delete(id);
    else {
      bot.stop.abort();
      state().bots.delete(id);
    }
  }
  for (const [agentId, { token, chat }] of wanted) {
    const bot: Bot = { agentId, token, chat, stop: new AbortController(), status: "connecting", error: null, queue: Promise.resolve() };
    state().bots.set(agentId, bot);
    void poll(bot);
  }
}

export function startTelegram() {
  state().timer ??= setInterval(() => {
    try {
      refreshTelegram();
    } catch (error) {
      console.warn("[pokko] telegram :", error.message);
    }
  }, REFRESH_MS);
  refreshTelegram();
}

// Mise à jour à chaud : l'ancienne version cède la main à la nouvelle.
export function stopTelegram() {
  clearInterval(state().timer);
  state().timer = undefined;
  for (const bot of state().bots.values()) bot.stop.abort();
  state().bots.clear();
}

// Les conversations privées qui viennent d'écrire au bot : évite de chercher son identifiant à la main.
export async function recentChats(token: string) {
  // Un bot déjà branché est écouté : on ne lui prend pas ses messages.
  if ([...state().bots.values()].some((b) => b.token === token)) return [];
  const updates = await api(token, "getUpdates", { timeout: 0, allowed_updates: ["message", "callback_query"] }).catch(() => []);
  const chats = new Map<string, string>();
  for (const { message } of updates) if (message?.chat?.type === "private") chats.set(String(message.chat.id), [message.chat.first_name, message.chat.last_name].filter(Boolean).join(" ") || message.chat.username || String(message.chat.id));
  return [...chats].map(([id, name]) => ({ id, name }));
}
