import { decrypt, encrypt } from "./secret";

// Les tokens restent côté serveur, chiffrés : le navigateur ne les reçoit jamais.
const TOKEN = {
  telegram: /^\d{5,15}:[A-Za-z0-9_-]{30,60}$/,
  discord: /^[A-Za-z0-9_-]{18,40}\.[A-Za-z0-9_-]{4,10}\.[A-Za-z0-9_-]{25,100}$/,
};
const TARGET = {
  telegram: /^(-?\d{4,20}|@[A-Za-z0-9_]{4,32})$/,
  discord: /^\d{15,25}$/,
};
// Remplaçable : Telegram permet d'héberger son propre serveur d'API.
export const telegramApi = () => process.env.POKKO_TELEGRAM_API || "https://api.telegram.org";
export const PLATFORMS = ["telegram", "discord"];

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

export async function verifyBot(platform, token) {
  if (!TOKEN[platform]?.test(token)) throw new Error("Format de token invalide.");
  if (platform === "telegram") {
    const { result } = await call(`${telegramApi()}/bot${token}/getMe`);
    return `@${result.username}`;
  }
  const me = await call("https://discord.com/api/v10/users/@me", { headers: { Authorization: `Bot ${token}` } });
  return me.username;
}

// Valide et vérifie un canal avant de l'enregistrer.
export async function buildChannel(platform, input) {
  const token = String(input?.token ?? "").trim();
  const target = String(input?.target ?? "").trim();
  const label = platform === "telegram" ? "Telegram" : "Discord";
  if (!TARGET[platform].test(target)) {
    throw new Error(`${label} : ${platform === "telegram" ? "chat ID" : "ID de salon"} invalide.`);
  }
  try {
    const botName = await verifyBot(platform, token);
    return { token: encrypt(token), target, botName };
  } catch (error) {
    throw new Error(`${label} : ${error.message}`);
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
  } else {
    await call(`https://discord.com/api/v10/channels/${channel.target}/messages`, {
      method: "POST",
      headers: { Authorization: `Bot ${channel.token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ ...(embed ? { embeds: [embed] } : { content: text }), allowed_mentions: { parse: [] } }),
    });
  }
}
