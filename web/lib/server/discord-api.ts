// L'API de Discord, partagée par les bots (discord.ts) et les messages aux amis (friends.ts).
// Les deux adresses se remplacent pour les essais, comme celles de Telegram et de Slack.
export const discordApi = () => process.env.POKKO_DISCORD_API || "https://discord.com/api/v10";
export const discordGateway = () => process.env.POKKO_DISCORD_GATEWAY || "wss://gateway.discord.gg/?v=10&encoding=json";

// `code` : le code d'erreur de Discord (50007 : cette personne ne reçoit pas les messages de ce bot…). 0 : pas de réponse.
export class DiscordError extends Error {
  status: number;
  code: number;
  retryAfter: number;

  constructor(message: string, status: number, code = 0, retryAfter = 0) {
    super(message);
    Object.assign(this, { status, code, retryAfter });
  }
}

export async function discord(token: string, path: string, options: RequestInit = {}): Promise<any> {
  const multipart = options.body instanceof FormData;
  const response = await fetch(`${discordApi()}${path}`, {
    ...options,
    // Envoi de fichiers : fetch pose lui-même le Content-Type et sa frontière.
    headers: { Authorization: `Bot ${token}`, ...(multipart ? {} : { "Content-Type": "application/json" }), ...options.headers },
    signal: AbortSignal.timeout(10_000),
    cache: "no-store",
  });
  if (response.status === 204) return null;
  const json = await response.json().catch(() => ({}));
  if (!response.ok) throw new DiscordError(json.message ? `${json.message}${json.retry_after ? ` (${Math.ceil(json.retry_after)} s)` : ""}` : `Erreur ${response.status}`, response.status, Number(json.code) || 0, Number(json.retry_after) || 0);
  return json;
}

// Cette personne est-elle sur un serveur où se trouve ce bot ? Renvoie son profil sur ce serveur, ou null.
// Gardé un moment : la question se pose à chaque message privé.
const known = new Map<string, { at: number; member: any }>();
export async function sharedMember(token: string, userId: string): Promise<any> {
  if (!/^\d{15,25}$/.test(userId)) return null;
  const key = `${token.slice(0, 30)}:${userId}`;
  const seen = known.get(key);
  if (seen && Date.now() - seen.at < (seen.member ? 10 * 60_000 : 30_000)) return seen.member;
  let member = null;
  for (const guild of await discord(token, "/users/@me/guilds")) {
    member = await discord(token, `/guilds/${guild.id}/members/${userId}`).catch((error) => {
      if (error.status === 404) return null;
      throw error;
    });
    if (member) break;
  }
  if (known.size > 2000) known.clear();
  known.set(key, { at: Date.now(), member });
  return member;
}
