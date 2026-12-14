import { authed, fail } from "@/lib/server/api";
import { db } from "@/lib/server/db";
import { speak, spoken, voices } from "@/lib/server/voice";

const MAX_CHARS = 1200;
const hash = (text: string) => [...text].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7);

// Lit un texte à voix haute, avec la voix du Pok (ou une voix choisie d'office d'après son nom).
export const POST = authed(async ({ user, body }) => {
  const text = spoken(body.text).slice(0, MAX_CHARS);
  if (!text) return fail("Rien à lire.");
  let voice = String(body.voice ?? "");
  if (!voice && body.agentId) {
    const row: any = db().prepare("SELECT config FROM agents WHERE id = ? AND user_id = ?").get(String(body.agentId), user.id);
    const config = row ? JSON.parse(row.config) : null;
    voice = config?.voice || "";
    if (!voice && config) {
      // Une voix qui parle sa langue. Un serveur qui ne dit pas la langue de ses voix : toutes.
      const all = ((await voices())?.voices ?? []).filter((v) => !v.lang || v.lang === (user.lang ?? "fr"));
      voice = all.length ? all[hash(config.name) % all.length].id : "";
    }
  }
  try {
    const { audio, type } = await speak(text, voice, Number(body.speed) || 1);
    return new Response(audio, { headers: { "Content-Type": type, "Cache-Control": "no-store" } });
  } catch (error) {
    return fail(error.message, 502);
  }
});
