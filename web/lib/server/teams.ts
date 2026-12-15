import { createPublicKey, verify } from "node:crypto";
import { AGENT_TYPES } from "@/lib/agents";
import { translateApproval } from "@/lib/i18n";
import { decideApproval } from "./approvals";
import { db } from "./db";
import { startTopic } from "./history";
import { say as inTheirLanguage } from "./lang";
import { decrypt } from "./secret";
import { publicApproval } from "./tools";
import { parts } from "./telegram";

// Microsoft Teams, côté serveur : on parle à son Pok en conversation privée, par un bot Azure (Bot Framework).
// Contrairement à Slack ou Telegram, c'est Microsoft qui appelle le serveur : il faut une adresse HTTPS joignable
// depuis Internet (un domaine, ou Tailscale Funnel). Chaque appel est vérifié : signature, application et adresse.
// Il ne répond qu'à son propriétaire (son identifiant Microsoft Entra) ; les identifiants de conversation sont gardés
// pour que le Pok puisse aussi écrire le premier (missions, rappels, initiative).

const LOGIN = () => process.env.POKKO_TEAMS_LOGIN || "https://login.microsoftonline.com";
const KEYS = () => process.env.POKKO_TEAMS_KEYS || "https://login.botframework.com/v1/.well-known/keys";
const ISSUER = "https://api.botframework.com";
const SKEW_S = 5 * 60;
const SIZE = 3500;
const LONG_ANSWER_MS = 15 * 60_000;

type Channel = { token: string; appId: string; tenant: string; target: string; botName?: string; ref?: { serviceUrl: string; conversation: string } };

const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isGuid = (text: string) => GUID.test(text);

// ── Les jetons : ceux de Microsoft pour nous parler, et celui qu'elle nous envoie pour s'annoncer ──

const tokens = () => ((globalThis as any).__pokkoTeamsTokens ??= new Map<string, { token: string; expires: number }>()) as Map<string, { token: string; expires: number }>;

// Notre jeton, pour répondre. Gardé jusqu'à une minute avant sa fin.
export async function botToken(appId: string, secret: string, tenant: string) {
  const key = `${tenant}/${appId}`;
  const known = tokens().get(key);
  if (known && known.expires > Date.now() + 60_000) return known.token;
  const response = await fetch(`${LOGIN()}/${tenant}/oauth2/v2.0/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "client_credentials", client_id: appId, client_secret: secret, scope: "https://api.botframework.com/.default" }),
    signal: AbortSignal.timeout(20_000),
    cache: "no-store",
  }).catch(() => {
    throw new Error("Service injoignable.");
  });
  const json = await response.json().catch(() => ({}));
  if (!response.ok || !json.access_token) throw new Error(json.error === "invalid_client" || json.error === "unauthorized_client" ? "Teams : l'identifiant ou le secret de l'application est refusé." : "Teams : connexion refusée par Microsoft.");
  tokens().set(key, { token: json.access_token, expires: Date.now() + Number(json.expires_in ?? 3600) * 1000 });
  return json.access_token as string;
}

// Les clés publiques avec lesquelles Microsoft signe ses appels.
async function signingKeys() {
  const box = ((globalThis as any).__pokkoTeamsKeys ??= { at: 0, keys: [] as any[] });
  if (Date.now() - box.at > 24 * 3_600_000) {
    const json = await (await fetch(KEYS(), { signal: AbortSignal.timeout(20_000), cache: "no-store" })).json();
    box.keys = json.keys ?? [];
    box.at = Date.now();
  }
  return box.keys as any[];
}

const decode = (part: string) => Buffer.from(part, "base64url");

// L'appel vient-il bien du service Bot Framework, pour notre application, et pour cette adresse de réponse ?
export async function checkCall(header: string | null, appId: string, serviceUrl: string, now = Date.now()) {
  const [head, body, signature] = String(header ?? "").replace(/^Bearer /i, "").split(".");
  if (!head || !body || !signature) throw new Error("Jeton absent.");
  const meta = JSON.parse(decode(head).toString());
  const claims = JSON.parse(decode(body).toString());
  if (meta.alg !== "RS256") throw new Error("Algorithme refusé.");
  let key = (await signingKeys()).find((k) => k.kid === meta.kid);
  if (!key) {
    // Microsoft a changé ses clés : on les relit une fois.
    ((globalThis as any).__pokkoTeamsKeys ??= { at: 0, keys: [] }).at = 0;
    key = (await signingKeys()).find((k) => k.kid === meta.kid);
  }
  if (!key || !verify("RSA-SHA256", Buffer.from(`${head}.${body}`), createPublicKey({ key, format: "jwk" }), decode(signature))) throw new Error("Signature refusée.");
  if (claims.iss !== ISSUER || claims.aud !== appId) throw new Error("Jeton destiné à une autre application.");
  const seconds = now / 1000;
  if (seconds > claims.exp + SKEW_S || seconds < (claims.nbf ?? 0) - SKEW_S) throw new Error("Jeton expiré.");
  // L'adresse où l'on répondra est celle que Microsoft a signée : personne ne peut nous envoyer ailleurs.
  const signed = String(claims.serviceurl ?? "").replace(/\/+$/, "");
  if (signed && signed !== serviceUrl.replace(/\/+$/, "")) throw new Error("Adresse de réponse refusée.");
  return claims;
}

// ── Parler ──

const rest = async (channel: Channel, secret: string, method: string, path: string, body: any) => {
  const url = new URL(path, channel.ref!.serviceUrl.replace(/\/*$/, "/"));
  if (url.protocol !== "https:" && !process.env.POKKO_TEAMS_LOGIN) throw new Error("Adresse de réponse refusée.");
  const response = await fetch(url, { method, headers: { Authorization: `Bearer ${await botToken(channel.appId, secret, channel.tenant)}`, "Content-Type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(20_000), cache: "no-store" });
  const json = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(`Teams : ${json.error?.message ?? `erreur ${response.status}`}`);
  return json;
};

const post = (channel: Channel, secret: string, activity: any) => rest(channel, secret, "POST", `v3/conversations/${encodeURIComponent(channel.ref!.conversation)}/activities`, { type: "message", ...activity });

// Le texte d'un Pok est du Markdown : Teams le comprend tel quel.
export async function sendToOwner(stored: any, text: string) {
  const channel = stored as Channel;
  if (!channel.ref) throw new Error("Teams : écris d'abord un message à ton Pok dans Teams, pour qu'il sache où te répondre.");
  const secret = decrypt(channel.token);
  for (const piece of parts(text, SIZE)) await post(channel, secret, { text: piece, textFormat: "markdown" });
}

const STATUS: Record<string, string> = { approved: "✅ Fait", rejected: "✖️ Refusé", failed: "⚠️ Échec" };

// Une demande d'accord : une carte, avec deux boutons tant qu'elle attend.
export function approvalCard(translate: (text: string) => string, asked: any) {
  const a = translateApproval(asked, translate);
  const body: any[] = [{ type: "TextBlock", weight: "Bolder", wrap: true, text: STATUS[a.status] ? `${translate(STATUS[a.status])} · ${a.title}` : `⏳ ${a.title} ?` }];
  const facts = (a.details ?? []).slice(0, 10).map(([title, value]) => ({ title: String(title), value: String(value).slice(0, 500) }));
  if (facts.length) body.push({ type: "FactSet", facts });
  if (a.result) body.push({ type: "TextBlock", wrap: true, text: String(a.result).slice(0, 1500) });
  const actions =
    a.status === "pending"
      ? [
          { type: "Action.Submit", title: translate(String(a.action || "Valider")).slice(0, 60), style: "positive", data: { pokko: "approval", answer: "y", id: a.id } },
          { type: "Action.Submit", title: translate("Refuser"), data: { pokko: "approval", answer: "n", id: a.id } },
        ]
      : [];
  return { contentType: "application/vnd.microsoft.card.adaptive", content: { $schema: "http://adaptivecards.io/schemas/adaptive-card.json", type: "AdaptiveCard", version: "1.4", body, actions } };
}

// ── Écouter ──

const queues = () => ((globalThis as any).__pokkoTeamsQueues ??= new Map<string, Promise<unknown>>()) as Map<string, Promise<unknown>>;

const tr = (userId: number, text: string) => inTheirLanguage(userId, text);

async function answer(row: any, channel: Channel, activity: any) {
  const user: any = db().prepare("SELECT * FROM users WHERE id = ?").get(row.user_id);
  if (!user) return;
  const config = JSON.parse(row.config);
  const secret = decrypt(channel.token);
  const here = { ...channel, ref: { serviceUrl: activity.serviceUrl, conversation: activity.conversation.id } };
  const say = (text: string) => sendToOwner(here, text);
  // On retient où répondre, pour pouvoir écrire le premier.
  if (channel.ref?.serviceUrl !== here.ref.serviceUrl || channel.ref?.conversation !== here.ref.conversation) {
    db().prepare("UPDATE agents SET teams = ? WHERE id = ?").run(JSON.stringify({ ...JSON.parse(row.teams), ref: here.ref }), row.id);
  }
  const value = activity.value;
  if (value?.pokko === "approval") {
    const found = (id: string) => db().prepare("SELECT * FROM approvals WHERE id = ? AND user_id = ?").get(id, user.id);
    if (!/^[\w-]{8,50}$/.test(String(value.id)) || !found(value.id)) return;
    try {
      if ((found(value.id) as any).status === "pending") await decideApproval({ id: user.id }, value.id, value.answer === "y");
    } catch (error) {
      return say(`⚠️ ${tr(user.id, error.message)}`);
    }
    const card = approvalCard((t) => tr(user.id, t), publicApproval(found(value.id)));
    // La carte cliquée est remplacée par son résultat.
    if (activity.replyToId) await rest(here, secret, "PUT", `v3/conversations/${encodeURIComponent(here.ref.conversation)}/activities/${encodeURIComponent(activity.replyToId)}`, { type: "message", attachments: [card] }).catch(() => {});
    return;
  }
  const text = String(activity.text ?? "").replace(/<at>.*?<\/at>/g, "").trim();
  if (/^[/!]?(start|aide|help)$/i.test(text)) return say(tr(user.id, `Salut ! C’est **${config.name}**. Écris-moi ici comme à un collègue.\n\n« nouveau » pour changer de sujet.`));
  if (/^[/!]?(nouveau|new)$/i.test(text)) {
    startTopic(user.id, row.id);
    return say(tr(user.id, "Nouveau sujet. On repart de zéro, je garde ma mémoire."));
  }
  if (!text) return say(tr(user.id, "Je sais lire du texte pour le moment."));
  try {
    const { startConversation } = await import("./conversation");
    const run = await startConversation({ user, row, text, via: "teams", signal: AbortSignal.timeout(LONG_ANSWER_MS) });
    const reply = await run();
    if (reply.error) await say(`⚠️ ${tr(user.id, reply.error)}`);
    else if (reply.text) await say(reply.text);
    for (const id of reply.approvals) {
      const found = db().prepare("SELECT * FROM approvals WHERE id = ?").get(id);
      if (found) await post(here, secret, { attachments: [approvalCard((t) => tr(user.id, t), publicApproval(found))] });
    }
  } catch (error) {
    await say(`⚠️ ${tr(user.id, error.message)}`).catch(() => {});
  }
}

// Appelé par la route : Microsoft a envoyé quelque chose. Renvoie ce qu'il faut répondre tout de suite (le travail suit).
export async function receive(agentId: string, header: string | null, activity: any) {
  const row: any = db().prepare("SELECT * FROM agents WHERE id = ? AND teams IS NOT NULL").get(agentId);
  const config = row && JSON.parse(row.config);
  if (!row || config.paused || AGENT_TYPES[config.type]?.offline) return { status: 404 };
  const channel: Channel = JSON.parse(row.teams);
  try {
    await checkCall(header, channel.appId, String(activity?.serviceUrl ?? ""));
  } catch (error) {
    return { status: 401, error: error.message };
  }
  // Seulement une conversation privée ; le reste (ajout au canal, frappe…) n'attend rien.
  if (!["message"].includes(activity.type) || activity.conversation?.conversationType !== "personal") return { status: 200 };
  const who = String(activity.from?.aadObjectId ?? "").toLowerCase();
  if (who !== channel.target.toLowerCase()) {
    // Un inconnu : il apprend son propre identifiant, pour que le propriétaire puisse le copier.
    const owner = row.user_id;
    const here = { ...channel, ref: { serviceUrl: activity.serviceUrl, conversation: activity.conversation.id } };
    void sendToOwner(here, tr(owner, `Je ne parle qu’à mon propriétaire. Ton identifiant Microsoft Entra : ${who || "inconnu"}`)).catch(() => {});
    return { status: 200 };
  }
  const queue = queues();
  queue.set(agentId, (queue.get(agentId) ?? Promise.resolve()).then(() => answer(row, channel, activity)).catch((e) => console.warn("[pokko] teams :", e.message)));
  return { status: 200 };
}

// Vérifie l'application auprès de Microsoft avant de l'enregistrer.
export async function verifyTeams(appId: string, secret: string, tenant: string) {
  if (!isGuid(appId) || !isGuid(tenant)) throw new Error("Identifiants invalides : l'identifiant de l'application et celui du locataire sont des UUID.");
  await botToken(appId, secret, tenant);
  return `Teams · ${appId.slice(0, 8)}`;
}
