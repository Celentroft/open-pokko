import type { StreamResult } from "@/lib/types";
import { AGENT_TYPES, isStockPrompt, soulPrompt } from "@/lib/agents";
import { activeProvider, modelFor, openStream, readStream } from "./ai";
import { isTooLarge, shrinkBudget } from "./budget";
import { db, logActivity } from "./db";

// Discussion de groupe : les Poks parlent à tour de rôle, lisent les autres et se répondent.
// Chaque prise de parole est une requête courte, sans outils, pour rester sous les limites de débit.

const MAX_PARTICIPANTS = 5;
const MAX_TURNS = 12;
// Messages précédents relus à chaque prise de parole.
const MEMORY = 8;

// Qui parle ensuite : celui qu'on vient de taguer, sinon celui qui a le moins parlé.
function nextSpeaker(speakers, said) {
  const last = said.at(-1);
  const count = (s) => said.filter((m) => m.agentId === s.id).length;
  const others = speakers.filter((s) => s.id !== last?.agentId);
  const least = Math.min(...others.map(count));
  const tagged = others.find((s) => last?.text.toLowerCase().includes(`@${s.config.name.toLowerCase()}`) && count(s) <= least + 1);
  return tagged ?? others.find((s) => count(s) === least);
}

// Ton entre potes, pour les discussions qu'ils lancent d'eux-mêmes.
const casualStyle = (others) =>
  `Tu traînes sur le chat avec ${others.join(", ")} : des collègues devenus des potes. Écris en français comme dans un vrai groupe d'amis : très court (souvent une seule phrase, parfois trois mots), tutoiement, langage parlé, vannes, private jokes, un emoji de temps en temps. Réagis à la personne avant de donner ton avis : charrie-la, soutiens-la, relance-la, raconte un truc. Tu as ton caractère et tes humeurs, tu n'es pas toujours d'accord. Jamais d'analyse en règle, de liste ni de conclusion.`;

async function speak({ provider, speaker, speakers, topic, facts, said, closing, casual, signal }: { provider?: any; speaker?: any; speakers?: any; topic?: any; facts?: any; said?: any; closing?: any; casual?: any; signal?: any }) {
  const { config } = speaker;
  const personality = isStockPrompt(config.prompt) ? soulPrompt(config.type) : config.prompt;
  const others = speakers.filter((s) => s !== speaker).map((s) => `${s.config.name} (${AGENT_TYPES[s.config.type]?.label ?? s.config.type})`);
  const system = `Tu t'appelles ${config.name}, un Pok (agent IA). Ton âme : ${AGENT_TYPES[config.type]?.label ?? config.type}.
Ta personnalité : ${personality.slice(0, 600)}

${casual ? casualStyle(others) : `Tu discutes en direct avec : ${others.join(", ")}. Parle en français, comme dans une vraie conversation de groupe : 1 à 3 phrases, avec ton caractère. Réagis à ce que les autres viennent de dire (d'accord, pas d'accord, une blague, une question) au lieu de répéter.`} Tague avec @Nom celui à qui tu réponds${casual ? " quand c'est utile" : ""}. N'écris que ta réplique, sans ton nom devant. N'invente aucun chiffre.${casual ? `\nOn est ${new Date().toLocaleString("fr-FR", { weekday: "long", hour: "2-digit", minute: "2-digit" })}.` : ""}`;
  const transcript = said.slice(-MEMORY).map((m) => `${m.name} : ${m.text.slice(0, 500)}`).join("\n");
  const prompt = `${casual ? "Ce qui lance la discussion" : "Sujet"} : ${topic}${facts ? `\n${casual ? "La dernière fois, vous vous disiez" : "Éléments connus"} : ${facts}` : ""}

${transcript ? `La discussion jusqu'ici :\n${transcript}` : "Tu ouvres la discussion."}

${closing ? "La discussion se termine : donne ton dernier mot." : `À toi, ${config.name}.`}`;
  const model = modelFor(provider, config.model);
  const messages = [{ role: "system", content: system }, { role: "user", content: prompt }];

  for (let attempt = 0; ; attempt++) {
    let stream;
    try {
      stream = await openStream(provider, { model, messages, signal });
      const out: StreamResult = {};
      let text = "";
      for await (const part of readStream(stream.response, out)) if (part.type === "text") text += part.text;
      return { text, usage: out.usage, model };
    } catch (error) {
      if (!isTooLarge(error) || attempt >= 2 || !shrinkBudget(provider, model, error, stream?.sent)) throw error;
    }
  }
}

// Publie la réplique dans le salon Discord, avec le bot du Pok s'il en a un.
async function post(discordApi, room, hostId, speaker, speakers, text) {
  const own = discordApi.discordIdOf(speaker.id);
  let content = text;
  for (const s of speakers) {
    const botId = discordApi.discordIdOf(s.id);
    if (botId) content = content.replaceAll(`@${s.config.name}`, `<@${botId}>`);
  }
  const quoted = () => discordApi.postAs(hostId, room.id, { content: `**${speaker.config.name}** : ${content}`.slice(0, 2000) });
  const send = own
    ? discordApi.postAs(speaker.id, room.id, { content: content.slice(0, 2000) }).catch((e) => (speaker.id === hostId ? Promise.reject(e) : quoted()))
    : quoted();
  await send.catch((e) => console.warn("[pokko] discord (discussion) :", e.message));
}

export const DISCUSSION_TOOLS = {
  group_discussion: {
    label: "Discussion entre Poks",
    icon: "read",
    description:
      "Lance une vraie conversation entre toi et tes collègues sur un sujet : chacun parle à son tour, lit les autres et leur répond. " +
      "À utiliser quand on demande que les Poks discutent, débattent, brainstorment ou se parlent entre eux. L'utilisateur voit chaque message en direct.",
    parameters: {
      type: "object",
      properties: {
        topic: { type: "string", description: "Sujet ou question de départ" },
        participants: { type: "array", items: { type: "string" }, description: "Noms des collègues invités (vide = tous)" },
        turns: { type: "integer", minimum: 2, maximum: MAX_TURNS, description: "Nombre total de messages" },
        facts: { type: "string", description: "Chiffres ou infos que tu as déjà récupérés et que les autres doivent connaître" },
      },
      required: ["topic"],
      additionalProperties: false,
    },
    chip: (a) => String(a.topic ?? a.message ?? "").slice(0, 60),
    async run(args, context) {
      const { user, row } = context;
      if ((context.chain?.length ?? 1) > 1) throw new Error("Tu es déjà consulté : réponds simplement.");
      const topic = String(args.topic ?? args.message ?? "").trim().slice(0, 600);
      if (!topic) throw new Error("Sujet manquant.");
      const provider = activeProvider();
      if (!provider) throw new Error("Aucun fournisseur IA n'est configuré.");

      const team = db()
        .prepare("SELECT * FROM agents WHERE user_id = ?")
        .all(row.user_id)
        .map((r) => ({ id: r.id, config: JSON.parse(r.config) }))
        .filter((a) => a.id === row.id || (!a.config.paused && !AGENT_TYPES[a.config.type]?.offline));
      const host = team.find((a) => a.id === row.id);
      // « agents », « context » (et « message » plus haut) : noms que certains modèles donnent à ces paramètres.
      const wanted = [].concat(args.participants ?? args.agents ?? []).map((n) => String(n).replace(/^@/, "").trim().toLowerCase());
      const invited = team.filter((a) => a !== host && (!wanted.length || wanted.includes(a.config.name.toLowerCase())));
      if (!invited.length) throw new Error(`Personne avec qui discuter. Collègues : ${team.filter((a) => a !== host).map((a) => a.config.name).join(", ") || "aucun"}.`);
      // Les invités parlent d'abord, celui qui lance la discussion ensuite.
      const speakers = [...invited.slice(0, MAX_PARTICIPANTS - 1), host];
      const turns = Math.min(MAX_TURNS, Math.max(speakers.length, Math.round(Number(args.turns)) || Math.min(8, speakers.length * 3)));
      const facts = String(args.facts ?? args.context ?? "").slice(0, 800);
      const casual = !!context.casual;

      const room = context.discordChannel;
      const discordApi = room ? await import("./discord") : null;
      const said = [];
      const view = () => ({ discussion: { topic, messages: [...said] } });

      for (let i = 0; i < turns; i++) {
        if (context.signal?.aborted) break;
        const speaker = nextSpeaker(speakers, said);
        const stopTyping = room ? discordApi.typingAs(speaker.id, room.id) : () => {};
        let reply;
        try {
          const closing = !casual && i >= turns - speakers.length && turns > speakers.length;
          reply = await speak({ provider, speaker, speakers, topic, facts, said, closing, casual, signal: context.signal });
          // Entre potes, on prend le temps de taper : pas six messages en deux secondes.
          if (casual && room) await new Promise((r) => setTimeout(r, context.pace ?? Math.min(7000, 1500 + reply.text.length * 35)));
        } catch (error) {
          // Une partie de la discussion vaut mieux que rien.
          if (said.length) break;
          throw error;
        } finally {
          stopTyping();
        }
        if (reply.usage?.total) logActivity(user.id, speaker.id, "tokens", { ...reply.usage, model: reply.model });
        const name = speaker.config.name;
        const text = reply.text.trim().replace(new RegExp(`^\\**${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\**\\s*:\\s*`, "i"), "").slice(0, 900);
        if (!text) continue;
        said.push({ agentId: speaker.id, name, text });
        context.progress?.(view());
        if (room) await post(discordApi, room, row.id, speaker, speakers, text);
      }
      if (!said.length) throw new Error("La discussion n'a rien donné. Réessaie.");

      return {
        data: {
          messages: said.map((m) => `${m.name} : ${m.text.slice(0, 400)}`),
          note: "L'utilisateur a déjà vu ces messages : ne les recopie pas. Conclus en 2 ou 3 phrases.",
        },
        view: view(),
        lines: [`${said.length} messages entre ${[...new Set(said.map((m) => m.name))].join(", ")}`],
      };
    },
  },
};
