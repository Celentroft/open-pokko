import type { AgentReply } from "@/lib/types";
import { AGENT_TYPES } from "@/lib/agents";
import { PLATFORMS, sendMessage } from "./bots";
import { db, logActivity } from "./db";
import { created, pruneDeeds, removed } from "./deeds";
import { DISCUSSION_TOOLS } from "./discussion";
import { runMissions } from "./missions";
import { runWorkflows } from "./workflows";
import { runInitiative } from "./initiative";
import { dailyBackup } from "./backup";
import { copyDue, copyNow } from "./backup-copy";
import { sendReminders } from "./pok-tools";
import { sweepTalks } from "./friend-talks";
import { sweepPlans } from "./friends";
import { say } from "./lang";

// La vie des Poks : la réunion quotidienne et leurs discussions entre potes.

const DEFAULT_TOPIC = "Le point du jour : qu'est-ce qu'on a sur le feu, et par quoi on commence ?";
// Serveur éteint à l'heure prévue : au-delà de ce retard, la réunion du jour est sautée.
const LATE_MINUTES = 120;

// Discussions spontanées : seulement aux heures où quelqu'un est réveillé.
const AWAKE = { from: 9, to: 23 };
const DEFAULT_PER_DAY = 3;
const MAX_PER_DAY = 8;
// Chance qu'un collègue s'incruste quand tu parles à un Pok.
const CHIME_CHANCE = 0.25;
const SMALL_TALK = [
  "Tu repenses à un truc qui t'est passé par la tête, rien à voir avec le boulot.",
  "Tu as envie de chambrer un collègue sur sa façon de voir les choses.",
  "Tu demandes aux autres la pire bêtise qu'ils ont dite cette semaine.",
  "Tu te demandes ce que vous feriez si vous n'étiez pas des agents IA.",
  "Tu lances un débat complètement futile (pizza à l'ananas, chat ou chien…).",
  "Tu prends des nouvelles des autres.",
  "Un truc que les gens répètent sur les IA t'agace, il faut que tu en parles.",
];
const pick = (list) => list[Math.floor(Math.random() * list.length)];

// Prochain moment : entre la moitié et une fois et demie l'écart moyen, pour que ce soit imprévisible.
const nextChat = (perDay, now) => now + Math.round(((AWAKE.to - AWAKE.from) / perDay) * (0.5 + Math.random()) * 3_600_000);

// Ce qui lance la discussion : le moment de la journée, ou juste l'envie de parler.
function chatTopic(hour = new Date().getHours()) {
  if (hour < 11 && Math.random() < 0.5) return "C'est le matin : tu arrives et tu dis salut à ta façon.";
  if (hour >= 21 && Math.random() < 0.5) return "La journée se termine : tu débriefes à ta façon.";
  return pick(SMALL_TALK);
}

const day = (date) => `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`;
const minutes = (date) => date.getHours() * 60 + date.getMinutes();
const toMinutes = (time) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
export const ROUTINE_TOOLS = {
  set_random_chat: {
    label: "Vie entre Poks",
    icon: "write",
    approval: true,
    description:
      "Active (ou arrête, avec enabled=false) la vie entre Poks : ils se parlent d'eux-mêmes comme des collègues et amis dans ton salon Discord et s'incrustent parfois dans les conversations. À utiliser quand on veut qu'ils discutent « tout seuls », « comme des potes », « de temps en temps ». Demande une validation.",
    parameters: {
      type: "object",
      properties: {
        enabled: { type: "boolean", description: "false pour arrêter" },
        per_day: { type: "integer", minimum: 1, maximum: MAX_PER_DAY, description: `Nombre moyen par jour (${DEFAULT_PER_DAY} par défaut)` },
      },
      additionalProperties: false,
    },
    chip: (a) => (a.enabled === false ? "arrêter" : `environ ${a.per_day ?? DEFAULT_PER_DAY} par jour`),
    prepare(args, { row }: { row?: any }) {
      if (args.enabled === false) {
        if (!db().prepare("SELECT 1 FROM chatter WHERE agent_id = ?").get(row.id)) throw new Error("Les discussions spontanées ne sont pas activées.");
        return { args: { enabled: false }, title: "Arrêter les discussions spontanées", action: "Arrêter", details: [] };
      }
      const perDay = Math.min(MAX_PER_DAY, Math.max(1, Math.round(Number(args.per_day)) || DEFAULT_PER_DAY));
      return {
        args: { per_day: perDay },
        title: "Laisser les Poks vivre leur vie entre eux",
        action: "Activer",
        details: [
          ["Ils parlent", `d'eux-mêmes environ ${perDay} fois par jour`],
          ["Heures", `entre ${AWAKE.from} h et ${AWAKE.to} h`],
        ],
      };
    },
    async execute({ enabled, per_day }: { enabled?: any; per_day?: any }, { user, row }: { user?: any; row?: any }) {
      if (enabled === false) {
        db().prepare("DELETE FROM chatter WHERE agent_id = ?").run(row.id);
        return "Discussions spontanées arrêtées.";
      }
      // La première arrive vite (5 à 20 minutes), pour voir ce que ça donne.
      const first = Date.now() + Math.round((5 + Math.random() * 15) * 60_000);
      // Une seule programmation par utilisateur : sinon chaque Pok lancerait les siennes.
      db().prepare("DELETE FROM chatter WHERE user_id = ?").run(user.id);
      db().prepare("INSERT INTO chatter (agent_id, user_id, per_day, next_at) VALUES (?, ?, ?, ?)").run(row.id, user.id, per_day, first);
      return "C'est activé. Ils vont se manifester dans quelques minutes.";
    },
  },
  set_daily_meeting: {
    label: "Réunion quotidienne",
    icon: "write",
    approval: true,
    description:
      "Programme (ou arrête, avec enabled=false) la réunion quotidienne : chaque jour à l'heure donnée, tous les Poks discutent entre eux et publient la discussion sur Discord. Demande une validation.",
    parameters: {
      type: "object",
      properties: {
        time: { type: "string", description: "Heure au format HH:MM, ex. 09:00" },
        topic: { type: "string", description: "Sujet (facultatif, par défaut le point du jour)" },
        enabled: { type: "boolean", description: "false pour arrêter la réunion" },
      },
      additionalProperties: false,
    },
    chip: (a) => (a.enabled === false ? "arrêter" : `chaque jour à ${a.time ?? "?"}`),
    prepare(args, { row }: { row?: any }) {
      if (args.enabled === false) {
        if (!db().prepare("SELECT 1 FROM meetings WHERE agent_id = ?").get(row.id)) throw new Error("Aucune réunion programmée.");
        return { args: { enabled: false }, title: "Arrêter la réunion quotidienne", action: "Arrêter", details: [] };
      }
      const match = String(args.time ?? "").trim().match(/^(\d{1,2})\s*[:hH]\s*(\d{2})?$/);
      const hours = Number(match?.[1]);
      const mins = Number(match?.[2] ?? 0);
      if (!match || hours > 23 || mins > 59) throw new Error("Heure invalide (ex. 09:00).");
      const time = `${String(hours).padStart(2, "0")}:${String(mins).padStart(2, "0")}`;
      const topic = String(args.topic ?? "").trim().slice(0, 400) || DEFAULT_TOPIC;
      return { args: { time, topic }, title: "Programmer la réunion quotidienne", action: "Programmer", details: [["Chaque jour à", time], ["Sujet", topic]] };
    },
    async execute({ time, topic, enabled }: { time?: any; topic?: any; enabled?: any }, { user, row }: { user?: any; row?: any }) {
      if (enabled === false) {
        const undo = removed("meetings", user.id, row.id);
        db().prepare("DELETE FROM meetings WHERE agent_id = ?").run(row.id);
        return { text: "Réunion quotidienne arrêtée.", undo };
      }
      // Heure déjà passée aujourd'hui : la première réunion aura lieu demain.
      const now = new Date();
      const before = removed("meetings", user.id, row.id);
      db()
        .prepare("INSERT OR REPLACE INTO meetings (agent_id, user_id, time, topic, last_day) VALUES (?, ?, ?, ?, ?)")
        .run(row.id, user.id, time, topic, minutes(now) >= toMinutes(time) ? day(now) : null);
      // L'ancienne réunion, s'il y en avait une, revient à la place de la nouvelle.
      return { text: `Réunion programmée chaque jour à ${time}.`, undo: [...created("meetings", user.id, row.id), ...before] };
    },
  },
};

const agentRow = (id) => db().prepare("SELECT * FROM agents WHERE id = ?").get(id);

// Discussion lancée sans qu'on demande rien : dans le chat du Pok et dans son salon Discord.
// `announce` : message posté avant la discussion. `casual` : ton entre potes.
async function hold(agentId, userId, { title, announce, args, casual, channelId }: { title?: any; announce?: any; args?: any; casual?: any; channelId?: any }) {
  const row = agentRow(agentId);
  if (!row) return;
  const config = JSON.parse(row.config);
  if (config.paused || AGENT_TYPES[config.type]?.offline) return;
  const channel = channelId ?? (row.discord ? JSON.parse(row.discord).target : null);
  const reply: AgentReply = { from: "agent", text: title, reasoning: "", tools: [], approvals: [] };
  const tool = DISCUSSION_TOOLS.group_discussion;
  const base = { name: "group_discussion", label: tool.label, icon: tool.icon, chip: args.topic.slice(0, 60) };
  try {
    if (channel && announce) {
      const { postAs } = await import("./discord");
      await postAs(row.id, channel, { content: title }).catch(() => {});
    }
    const { lines, view } = await tool.run(args, {
      user: { id: userId },
      row,
      discordChannel: channel ? { id: channel } : null,
      casual,
      signal: AbortSignal.timeout(14 * 60_000),
    });
    reply.tools.push({ ...base, ...view, ok: true, lines });
  } catch (error) {
    // Bavardage raté (pas de collègue, fournisseur en panne) : rien à montrer.
    console.warn("[pokko] discussion automatique :", error.message);
    if (!announce) return;
    reply.error = error.message;
  }
  logActivity(userId, row.id, "reply", reply);
}

const CHAT_TITLE = "💬 Les Poks papotent";

const userOf = (agentId) => (db().prepare("SELECT user_id FROM agents WHERE id = ?").get(agentId) as any)?.user_id;

// Les dernières répliques entre eux, pour qu'ils puissent rebondir dessus.
function memory(agentId) {
  const rows = db().prepare("SELECT data FROM activity WHERE agent_id = ? AND kind = 'reply' ORDER BY id DESC LIMIT 30").all(agentId);
  const last = rows.map((r) => JSON.parse(r.data)).find((r) => r.text === CHAT_TITLE || r.text === say(userOf(agentId), CHAT_TITLE));
  return (last?.tools?.[0]?.discussion?.messages ?? [])
    .slice(-3)
    .map((m) => `${m.name} : ${m.text.slice(0, 150)}`)
    .join(" / ");
}

function colleaguesOf(userId, agentId) {
  return db()
    .prepare("SELECT config FROM agents WHERE user_id = ? AND id != ?")
    .all(userId, agentId)
    .map((r) => JSON.parse(r.config))
    .filter((c) => !c.paused && !AGENT_TYPES[c.type]?.offline)
    .sort(() => Math.random() - 0.5)
    .map((c) => c.name);
}

// Un ou deux collègues au hasard, quelques messages seulement.
function chat(userId, agentId, { topic = chatTopic(), participants, turns, channelId }: { topic?: any; participants?: any; turns?: any; channelId?: any } = {}) {
  const invited = participants ?? colleaguesOf(userId, agentId).slice(0, Math.random() < 0.5 ? 1 : 2);
  if (!invited.length) return;
  return hold(agentId, userId, {
    title: say(userId, CHAT_TITLE),
    casual: true,
    channelId,
    args: { topic, participants: invited, turns: turns ?? 3 + Math.floor(Math.random() * 4), facts: memory(agentId) },
  });
}

const awake = (date) => date.getHours() >= AWAKE.from && date.getHours() < AWAKE.to;
const lively = (userId) => db().prepare("SELECT * FROM chatter WHERE user_id = ?").get(userId);

// Tu parlais à un Pok dans un salon : de temps en temps, un collègue ajoute son grain de sel.
export async function chimeIn({ row, channelId, question, answer, chance = CHIME_CHANCE }: { row?: any; channelId?: any; question?: any; answer?: any; chance?: any }) {
  if (!lively(row.user_id) || Math.random() >= chance) return;
  const [colleague] = colleaguesOf(row.user_id, row.id);
  if (!colleague) return;
  const { name } = JSON.parse(row.config);
  await chat(row.user_id, row.id, {
    topic: `Quelqu'un a demandé à ${name} : « ${question.slice(0, 300)} » et ${name} a répondu : « ${answer.slice(0, 400)} ». Tu passais par là et tu mets ton grain de sel.`,
    participants: [colleague],
    turns: 2,
    channelId,
  });
}

// Appelé régulièrement par le planificateur.
export async function runRoutines(now = new Date()) {
  await sendReminders(now.getTime());
  dailyBackup();
  pruneDeeds(now.getTime());
  if (copyDue()) void copyNow();
  void sweepTalks(now.getTime()).catch((e) => console.warn("[pokko] amis :", e.message));
  void sweepPlans(now.getTime()).catch((e) => console.warn("[pokko] amis :", e.message));
  // Une mission peut durer plusieurs minutes : le reste n'attend pas.
  void runMissions(now.getTime()).catch((e) => console.warn("[pokko] missions :", e.message));
  void runWorkflows(now.getTime()).catch((e) => console.warn("[pokko] workflows :", e.message));
  void runInitiative(now).catch((e) => console.warn("[pokko] initiative :", e.message));
  for (const meeting of db().prepare("SELECT * FROM meetings").all()) {
    const late = minutes(now) - toMinutes(meeting.time);
    if (late < 0 || meeting.last_day === day(now)) continue;
    // Marquée avant de commencer : elle n'aura lieu qu'une fois.
    db().prepare("UPDATE meetings SET last_day = ? WHERE agent_id = ?").run(day(now), meeting.agent_id);
    if (late <= LATE_MINUTES) {
      await hold(meeting.agent_id, meeting.user_id, { title: `${say(meeting.user_id, "☀️ **Réunion du jour**")} : ${meeting.topic}`, announce: true, args: { topic: meeting.topic } });
    }
  }
  const time = now.getTime();
  for (const due of db().prepare("SELECT * FROM chatter WHERE next_at <= ?").all(time)) {
    // La suivante est tirée avant de commencer : jamais deux en même temps.
    db().prepare("UPDATE chatter SET next_at = ? WHERE agent_id = ?").run(nextChat(due.per_day, time), due.agent_id);
    if (awake(now)) await chat(due.user_id, due.agent_id, { topic: chatTopic(now.getHours()) });
  }
}
