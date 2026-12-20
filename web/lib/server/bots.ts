import { discordApi } from "./discord-api";
import { decrypt, encrypt } from "./secret";

// Les tokens restent côté serveur, chiffrés : le navigateur ne les reçoit jamais.
const TOKEN = {
  telegram: /^\d{5,15}:[A-Za-z0-9_-]{30,60}$/,
  discord: /^[A-Za-z0-9_-]{18,40}\.[A-Za-z0-9_-]{4,10}\.[A-Za-z0-9_-]{25,100}$/,
  slack: /^xoxb-[A-Za-z0-9-]{20,200}$/,
  // Le secret d'une application Azure : pas de forme à vérifier, Microsoft le refuse s'il est faux.
  teams: /^\S{8,200}$/,
};
// Slack a besoin d'un second jeton, celui de l'application : il ouvre la connexion (Socket Mode).
const APP_TOKEN = /^xapp-[A-Za-z0-9-]{20,300}$/;
const TARGET = {
  telegram: /^(-?\d{4,20}|@[A-Za-z0-9_]{4,32})$/,
  discord: /^\d{15,25}$/,
  // L'identifiant Slack du propriétaire (Profil → ⋯ → Copier l'ID du membre).
  slack: /^[UW][A-Z0-9]{8,20}$/,
  // L'identifiant Microsoft Entra du propriétaire (Entra → Utilisateurs → ID d'objet).
  teams: /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
};
// Remplaçable : Telegram permet d'héberger son propre serveur d'API.
export const telegramApi = () => process.env.POKKO_TELEGRAM_API || "https://api.telegram.org";
export const slackApi = () => process.env.POKKO_SLACK_API || "https://slack.com/api";
export const PLATFORMS = ["telegram", "discord", "slack", "teams"];
const LABEL = { telegram: "Telegram", discord: "Discord", slack: "Slack", teams: "Teams" };

async function call(url, options?) {
  let response;
  try {
    response = await fetch(url, { ...options, signal: AbortSignal.timeout(8000), cache: "no-store" });
  } catch {
    throw new Error("Service injoignable.");
  }
  const json = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(json.description || json.message || `Erreur ${response.status}`);
  return json;
}

export async function verifyBot(platform, token, extra: { appToken?: string; appId?: string; tenant?: string } = {}) {
  const appToken = extra.appToken ?? "";
  if (!TOKEN[platform]?.test(token)) throw new Error(platform === "teams" ? "Colle le secret de l'application." : "Format de token invalide.");
  if (platform === "teams") return (await import("./teams")).verifyTeams(String(extra.appId ?? "").trim(), token, String(extra.tenant ?? "").trim());
  if (platform === "slack") {
    if (!APP_TOKEN.test(appToken)) throw new Error("Format du jeton d'application invalide (xapp-…).");
    const post = (secret: string, method: string) => call(`${slackApi()}/${method}`, { method: "POST", headers: { Authorization: `Bearer ${secret}`, "Content-Type": "application/json; charset=utf-8" }, body: "{}" });
    const me = await post(token, "auth.test");
    if (!me.ok) throw new Error(me.error === "invalid_auth" ? "Jeton refusé par Slack." : `Slack : ${me.error}`);
    // Le jeton d'application doit pouvoir ouvrir le Socket Mode.
    const open = await post(appToken, "apps.connections.open");
    if (!open.ok) throw new Error(open.error === "invalid_auth" || open.error === "not_allowed_token_type" ? "Le jeton d'application (xapp-…) est refusé : active le Socket Mode." : `Slack : ${open.error}`);
    return `@${me.user}`;
  }
  if (platform === "telegram") {
    const { result } = await call(`${telegramApi()}/bot${token}/getMe`);
    return `@${result.username}`;
  }
  const me = await call(`${discordApi()}/users/@me`, { headers: { Authorization: `Bot ${token}` } });
  return me.username;
}

// Valide et vérifie un canal avant de l'enregistrer.
export async function buildChannel(platform, input) {
  const token = String(input?.token ?? "").trim();
  const target = String(input?.target ?? "").trim();
  const appToken = String(input?.appToken ?? "").trim();
  const appId = String(input?.appId ?? "").trim();
  const tenant = String(input?.tenant ?? "").trim();
  const label = LABEL[platform];
  if (!TARGET[platform].test(target)) {
    throw new Error(`${label} : ${platform === "telegram" ? "chat ID" : platform === "slack" ? "ID de membre" : platform === "teams" ? "ID Entra" : "ID de salon"} invalide.`);
  }
  try {
    const botName = await verifyBot(platform, token, { appToken, appId, tenant });
    return { token: encrypt(token), ...(platform === "slack" ? { appToken: encrypt(appToken) } : {}), ...(platform === "teams" ? { appId, tenant } : {}), target, botName };
  } catch (error) {
    throw new Error(`${label} : ${error.message.replace(/^(Teams|Slack) : /, "")}`);
  }
}

export const escapeHtml = (text) => String(text).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

// message : un texte, ou { text, html, embed } pour une mise en forme propre à chaque plateforme.
export async function sendMessage(platform, stored, message) {
  const channel = { ...stored, token: decrypt(stored.token) };
  const { text, html, embed } = typeof message === "string" ? { text: message } : message;
  if (platform === "telegram") {
    await call(`${telegramApi()}/bot${channel.token}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(html ? { chat_id: channel.target, text: html, parse_mode: "HTML" } : { chat_id: channel.target, text }),
    });
  } else if (platform === "teams") {
    await (await import("./teams")).sendToOwner(stored, text ?? "");
  } else if (platform === "slack") {
    // Vers l'identifiant du propriétaire : Slack ouvre (ou retrouve) leur conversation privée.
    const answer = await call(`${slackApi()}/chat.postMessage`, {
      method: "POST",
      headers: { Authorization: `Bearer ${channel.token}`, "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify({ channel: channel.target, text: toMrkdwn(text ?? ""), unfurl_links: false }),
    });
    if (!answer.ok) throw new Error(`Slack : ${answer.error}`);
  } else {
    await call(`${discordApi()}/channels/${channel.target}/messages`, {
      method: "POST",
      headers: { Authorization: `Bot ${channel.token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ ...(embed ? { embeds: [embed] } : { content: text }), allowed_mentions: { parse: [] } }),
    });
  }
}

// Le Markdown d'un Pok dans le « mrkdwn » de Slack.
export function toMrkdwn(markdown: string) {
  const kept: string[] = [];
  const keep = (text: string) => `\u0000${kept.push(text) - 1}\u0000`;
  const escape = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  return escape(
    markdown
      .replace(/```[^\n]*\n([\s\S]*?)(?:```|$)/g, (_, code) => keep(`\`\`\`\n${escape(code.trimEnd())}\n\`\`\``))
      .replace(/`([^`\n]+)`/g, (_, code) => keep(`\`${escape(code)}\``))
      .replace(/!?\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)/g, (_, label, url) => keep(`<${url}|${escape(label).replace(/[|>]/g, "")}>`)),
  )
    .replace(/^#{1,6}\s+(.+)$/gm, (_, title) => `\u0001${title.replace(/\*\*/g, "")}\u0001`)
    .replace(/\*\*([^*\n]+)\*\*/g, "\u0001$1\u0001")
    .replace(/(^|[\s(])\*([^*\s][^*\n]*)\*(?=[\s).,!?:;]|$)/gm, "$1_$2_")
    .replace(/\u0001/g, "*")
    .replace(/~~([^~\n]+)~~/g, "~$1~")
    .replace(/^(\s*)[-*]\s+/gm, "$1• ")
    .replace(/\u0000(\d+)\u0000/g, (_, i) => kept[Number(i)]);
}

