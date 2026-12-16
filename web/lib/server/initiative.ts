import { PLATFORMS, sendMessage } from "./bots";
import { db } from "./db";
import { getSetting, setSetting } from "./db";
import { tell } from "./push";
import { say } from "./lang";

// L'initiative : un Pok qui l'a activée regarde de temps en temps ce qui arrive (agenda, liste, rappels,
// missions, ce qu'il a retenu) et propose ce qu'il peut prendre en charge. Il ne fait rien sans ton accord :
// tout ce qui modifie ou envoie quelque chose passe, comme d'habitude, par une carte à valider.

const EVERY_MS = 8 * 3_600_000;
// Le premier coup d'œil arrive vite, pour voir ce que ça donne.
const FIRST_MS = 10 * 60_000;
const AWAKE = { from: 8, to: 22 };
// « RIEN » en majuscules, comme on le lui demande, ou « rien à signaler » seul : « Rien que ce soir… » est une idée.
// Une réponse vide (ou « (réponse vide) », qu'un petit modèle recopie parfois) ne dit rien non plus : sans ça, le Pok
// des mails postait « (réponse vide) » à chaque mail reçu.
export const NOTHING = /^\W*RIEN\b|^\W*[Rr]ien\W*(à signaler|de notable)?\W*$|^\W*$|^\W*([Rr]éponse vide|[Ee]mpty (answer|response|reply))\W*$/;

const TASK =
  "Regarde ce qui arrive pour moi : mon agenda des prochains jours, ma liste de choses à faire, mes rappels et missions, et ce que tu as retenu sur moi, avec les outils de lecture que tu as. " +
  "Si tu repères quelque chose que tu peux prendre en charge (une échéance, un rendez-vous à préparer, un suivi oublié, une tâche répétitive), propose-le en deux ou trois phrases, concrètes, et finis par « Je m'en occupe ? ». " +
  "Une seule proposition, la plus utile. Si tu ne trouves rien de notable, réponds exactement RIEN.";

const key = (agentId: string) => `initiative:${agentId}`;

// Le Pok est-il prêt pour un coup d'œil ? `last` : le dernier (rien : pas encore vu, voir runInitiative).
export function due(last: number | undefined, now = new Date()) {
  const hour = now.getHours();
  if (last === undefined || hour < AWAKE.from || hour >= AWAKE.to) return false;
  return now.getTime() - last >= EVERY_MS;
}

// Un coup d'œil : le Pok propose quelque chose, ou ne dit rien (et rien ne reste dans la conversation).
export async function lookAhead(userId: number, row: any) {
  const user = db().prepare("SELECT * FROM users WHERE id = ?").get(userId) as any;
  if (!user) return null;
  const before = (db().prepare("SELECT COALESCE(MAX(id), 0) AS n FROM activity WHERE agent_id = ?").get(row.id) as any).n;
  const { startConversation } = await import("./conversation");
  const run = await startConversation({ user, row, text: TASK, via: "initiative", signal: AbortSignal.timeout(10 * 60_000) });
  const reply = await run();
  const mine = db().prepare("SELECT id, kind FROM activity WHERE agent_id = ? AND id > ? AND kind IN ('message', 'reply')").all(row.id, before) as any[];
  const idea = !reply.error && !NOTHING.test(reply.text.trim());
  // Notre consigne n'a pas à rester dans le chat ; sans idée, la réponse non plus.
  for (const { id, kind } of mine) if (kind === "message" || !idea) db().prepare("DELETE FROM activity WHERE id = ?").run(id);
  return idea ? reply : null;
}

// Appelé régulièrement par le planificateur.
export async function runInitiative(now = new Date()) {
  for (const row of db().prepare("SELECT * FROM agents").all() as any[]) {
    const config = JSON.parse(row.config);
    if (!config.initiative || config.paused) continue;
    const last = getSetting(key(row.id), undefined);
    // Première fois : le premier coup d'œil viendra dans quelques minutes.
    if (last === undefined) {
      setSetting(key(row.id), now.getTime() + FIRST_MS - EVERY_MS);
      continue;
    }
    if (!due(last, now)) continue;
    // Marqué avant de commencer : jamais deux fois de suite.
    setSetting(key(row.id), now.getTime());
    try {
      const reply = await lookAhead(row.user_id, row);
      if (!reply) continue;
      const title = say(row.user_id, "💡 Une idée");
      void tell.mission(row.user_id, { id: row.id, name: config.name }, title, reply.text.slice(0, 300));
      for (const platform of PLATFORMS.filter((p) => row[p])) {
        await sendMessage(platform, JSON.parse(row[platform]), `${title}\n\n${reply.text}`.slice(0, 1900)).catch((e) => console.warn(`[pokko] initiative ${platform} :`, e.message));
      }
    } catch (error) {
      console.warn("[pokko] initiative :", error.message);
    }
  }
}
