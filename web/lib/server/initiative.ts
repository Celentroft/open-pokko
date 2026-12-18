import { PLATFORMS, sendMessage } from "./bots";
import { db } from "./db";
import { getSetting, setSetting } from "./db";
import { nothingToSay } from "./nothing";
import { tell } from "./push";
import { say } from "./lang";

// L'initiative : un Pok qui l'a activée regarde de temps en temps ce qui arrive (agenda, liste, rappels,
// missions, ce qu'il a retenu) et propose ce qu'il peut prendre en charge. Il ne fait rien sans ton accord :
// tout ce qui modifie ou envoie quelque chose passe, comme d'habitude, par une carte à valider.

const EVERY_MS = 8 * 3_600_000;
// Le premier coup d'œil arrive vite, pour voir ce que ça donne.
const FIRST_MS = 10 * 60_000;
const AWAKE = { from: 8, to: 22 };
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

const idea = (reply: any) => !reply.error && !nothingToSay(reply.text);

// Un coup d'œil : le Pok propose quelque chose, ou ne dit rien (et rien ne reste dans la conversation).
// Notre consigne, elle, n'y reste jamais.
export async function lookAhead(userId: number, row: any) {
  const user = db().prepare("SELECT * FROM users WHERE id = ?").get(userId) as any;
  if (!user) return null;
  const { startConversation } = await import("./conversation");
  const run = await startConversation({ user, row, text: TASK, via: "initiative", keep: (reply) => (idea(reply) ? "reply" : "none"), signal: AbortSignal.timeout(10 * 60_000) });
  const reply = await run();
  return idea(reply) ? reply : null;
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
