import { db, getSetting, setSetting } from "./db";
import { topicStart } from "./history";

// Le résumé de la conversation. Un Pok ne reçoit que les derniers échanges : ce qui est plus ancien
// y serait perdu. Dès qu'il y en a trop, les plus anciens sont résumés (par le modèle lui-même) et le
// résumé suit chaque requête, à la place de ce qu'il remplace.
const KEEP = 8; // derniers messages laissés tels quels
const TRIGGER = 12; // au-delà, on résume (la requête n'envoie que 12 messages)
const MAX_SUMMARY = 1500;
const MAX_LINE = 500;

const key = (userId: number, agentId: string) => `summary:${userId}:${agentId}`;
const running = (): Set<string> => (globalThis.__pokkoSummaries ??= new Set());

// Résumé encore valable : les messages qu'il couvre existent toujours, et aucun nouveau sujet ne l'a coupé.
function saved(userId: number, agentId: string): { upTo: number; text: string } | null {
  const found = getSetting(key(userId, agentId), null);
  if (!found?.text || !found.upTo) return null;
  const alive = db().prepare("SELECT 1 FROM activity WHERE id = ? AND agent_id = ? AND user_id = ?").get(found.upTo, agentId, userId);
  return alive && found.upTo > topicStart(userId, agentId) ? found : null;
}

export const summaryFor = (userId: number, agentId: string) => saved(userId, agentId)?.text ?? "";
export const forgetSummary = (userId: number, agentId: string) => db().prepare("DELETE FROM settings WHERE key = ?").run(key(userId, agentId));

export const SUMMARY_PROMPT =
  "Tu résumes le début d'une conversation entre un utilisateur et son assistant, pour que l'assistant puisse la reprendre sans la relire. " +
  "Garde ce qui compte : ce que l'utilisateur veut, les faits, chiffres et noms, les décisions, ce qui a été fait, ce qui reste à faire, ses préférences. " +
  "Intègre le résumé actuel s'il y en a un. Écris dans la langue de la conversation, en moins de 180 mots, en phrases courtes, sans introduction ni conclusion.";

const said = (data: any) => String(data.text ?? "").replace(/(<(tool_call|function_calls)>|<\|tool_call|<tool_call\|)[\s\S]*/, "").replace(/\s+/g, " ").trim();

// Résume ce qui dépasse, si besoin. `ask(system, texte)` interroge le modèle. Renvoie vrai si le résumé a changé.
export async function compact(userId: number, agentId: string, ask: (system: string, text: string) => Promise<string>) {
  const lock = key(userId, agentId);
  if (running().has(lock)) return false;
  running().add(lock);
  try {
    const previous = saved(userId, agentId);
    const from = Math.max(topicStart(userId, agentId), previous?.upTo ?? 0);
    const rows: any[] = db()
      .prepare("SELECT id, kind, data FROM activity WHERE agent_id = ? AND user_id = ? AND kind IN ('message', 'reply') AND id > ? ORDER BY id LIMIT 300")
      .all(agentId, userId, from);
    if (rows.length <= TRIGGER) return false;
    const old = rows.slice(0, rows.length - KEEP);
    const lines = old.map((r) => ({ id: r.id, text: said(JSON.parse(r.data)).slice(0, MAX_LINE), who: r.kind === "message" ? "Utilisateur" : "Assistant" })).filter((l) => l.text);
    const dialogue = lines.map((l) => `${l.who} : ${l.text}`).join("\n").slice(-6000);
    const text = (await ask(SUMMARY_PROMPT, `Résumé actuel :\n${previous?.text ?? "(aucun)"}\n\nÉchanges à ajouter :\n${dialogue}`)).replace(/<think>[\s\S]*?<\/think>/g, "").trim();
    if (!text) return false;
    setSetting(lock, { upTo: old.at(-1).id, text: text.slice(0, MAX_SUMMARY), at: Date.now() });
    return true;
  } catch {
    // Un résumé raté n'est pas grave : le Pok garde ses derniers échanges, on réessaiera.
    return false;
  } finally {
    running().delete(lock);
  }
}
