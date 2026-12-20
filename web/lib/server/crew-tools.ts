import { AGENT_TYPES, COLORS, COLOR_NAMES, freshIdentity, randomLook, sanitizeConfig, soulPrompt } from "@/lib/agents";
import { insertAgent } from "./agents";
import { db, logActivity } from "./db";

// Les Poks qui s'occupent de la bande : en créer un, le régler, le supprimer. Toujours avec ton accord,
// et jamais pour donner un accès (navigateur, ordinateur, connecteurs) : ça, c'est à toi de le faire.

const MAX_POKS = 40;
const string = (description: string) => ({ type: "string", description });
const object = (properties: object, required: string[] = []) => ({ type: "object", properties, required, additionalProperties: false });

const crew = (userId: number): any[] =>
  db()
    .prepare("SELECT * FROM agents WHERE user_id = ? ORDER BY created_at, rowid")
    .all(userId)
    .map((row: any) => ({ row, config: JSON.parse(row.config) }));

const clean = (name: unknown) => String(name ?? "").replace(/\s+/g, " ").replace(/^[\s@]+/, "").trim().slice(0, 32);
const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

function find(userId: number, name: unknown) {
  const all = crew(userId);
  const found = all.find((p) => same(p.config.name, clean(name)));
  if (!found) throw new Error(`Aucun Pok ne s'appelle « ${clean(name)} ». La bande : ${all.map((p) => p.config.name).join(", ")}.`);
  return found;
}

function freeName(userId: number, name: unknown, except?: string) {
  const wanted = clean(name);
  if (!wanted) throw new Error("Il faut un nom.");
  if (crew(userId).some((p) => p.row.id !== except && same(p.config.name, wanted))) throw new Error(`Un Pok s'appelle déjà ${wanted} : choisis un autre nom.`);
  return wanted;
}

const soulOf = (soul: unknown) => {
  if (!Object.hasOwn(AGENT_TYPES, String(soul))) throw new Error(`Âme inconnue. Choix : ${Object.keys(AGENT_TYPES).join(", ")}.`);
  return String(soul);
};
// « violet » ou « #8B5CF6 ».
function colorOf(color: unknown) {
  const text = String(color ?? "").trim();
  if (/^#[0-9a-f]{6}$/i.test(text)) return text.toUpperCase();
  const found = COLORS.find((c) => same(COLOR_NAMES[c], text));
  if (!found) throw new Error(`Couleur inconnue. Choix : ${COLORS.map((c) => COLOR_NAMES[c]).join(", ")}, ou un code #RRGGBB.`);
  return found;
}

const SOUL = { type: "string", enum: Object.keys(AGENT_TYPES), description: "Son rôle (assistant, chercheur, rédacteur, organisateur, leader, avocat du diable, pédagogue, simple compagnon)" };

export const CREW_TOOLS: Record<string, any> = {
  list_poks: {
    label: "La bande",
    icon: "read",
    description: "Tous les Poks de l'utilisateur : rôle, consignes, accès, état.",
    parameters: object({}),
    chip: () => "",
    async run(_: any, { row }: any) {
      const poks = crew(row.user_id).map(({ row: r, config: c }) => ({
        name: c.name,
        soul: c.type,
        role: AGENT_TYPES[c.type]?.hint,
        instructions: String(c.prompt).slice(0, 300),
        ...(c.model ? { model: c.model } : {}),
        can: [c.browser && "navigateur", c.computer && "ordinateur", r.discord && "Discord", r.telegram && "Telegram", r.slack && "Slack", r.teams && "Teams"].filter(Boolean),
        ...(c.paused ? { paused: true } : {}),
        ...(r.id === row.id ? { you: true } : {}),
      }));
      return { data: poks, lines: poks.map((p) => `${p.name} · ${AGENT_TYPES[p.soul]?.label ?? p.soul}`) };
    },
  },
  create_pok: {
    label: "Créer un Pok",
    icon: "write",
    approval: true,
    description:
      "Crée un nouveau Pok pour l'utilisateur. À utiliser dès qu'il veut un Pok, un agent ou un assistant spécialisé : choisis toi-même un nom court, l'âme la plus proche et des consignes précises, sans l'interroger pour rien. Demande une validation. Il arrive sans accès au navigateur ni à l'ordinateur : l'utilisateur les donne dans son carnet.",
    parameters: object(
      {
        name: string("Nom court et original, ex. Mochi"),
        soul: SOUL,
        instructions: string("Ses consignes, à la deuxième personne : ce qu'il fait, comment, sur quel ton (2000 caractères au plus)"),
        color: string("Couleur : un nom (corail, bleu, menthe, violet…) ou #RRGGBB. Vide : une couleur libre"),
      },
      ["name", "soul", "instructions"],
    ),
    chip: (a: any) => String(a.name ?? ""),
    prepare(args: any, { user }: any) {
      if (crew(user.id).length >= MAX_POKS) throw new Error(`La bande est complète (${MAX_POKS} Poks).`);
      const name = freeName(user.id, args.name);
      const type = soulOf(args.soul ?? "assistant");
      const prompt = String(args.instructions ?? "").trim().slice(0, 2000) || soulPrompt(type);
      const color = args.color ? colorOf(args.color) : "";
      return {
        args: { name, type, prompt, color },
        title: `Créer ${name}`,
        action: "Le faire éclore",
        details: [["Âme", AGENT_TYPES[type].label], ["Consignes", prompt], ...(color ? [["Couleur", COLOR_NAMES[color] ?? color]] : [])],
      };
    },
    execute({ name, type, prompt, color }: any, { user }: any) {
      // Le nom a pu être pris entre la demande et l'accord.
      freeName(user.id, name);
      const look = { ...randomLook(), color: color || freshIdentity(crew(user.id).map((p) => p.config)).color };
      const id = insertAgent(user.id, sanitizeConfig({ ...look, name, type, prompt }));
      logActivity(user.id, id, "agent");
      return `${name} a éclos. Il est dans la liste des Poks, et on peut le consulter dès le prochain message.`;
    },
  },
  update_pok: {
    label: "Régler un Pok",
    icon: "write",
    approval: true,
    description: "Change un Pok (toi ou un collègue) : nom, âme, consignes, couleur, apparence, pause. Ne donne que ce qui change. Les nouvelles consignes remplacent les anciennes : regarde-les avec list_poks avant de les compléter. Demande une validation.",
    parameters: object(
      {
        pok: string("Nom actuel du Pok"),
        name: string("Nouveau nom"),
        soul: SOUL,
        instructions: string("Nouvelles consignes complètes"),
        color: string("Nouvelle couleur"),
        new_look: { type: "boolean", description: "Tirer une nouvelle apparence au hasard" },
        paused: { type: "boolean", description: "true : mettre en pause, false : relancer" },
      },
      ["pok"],
    ),
    chip: (a: any) => String(a.pok ?? ""),
    prepare(args: any, { user }: any) {
      const { row, config } = find(user.id, args.pok);
      const changes: any = {};
      const details: string[][] = [];
      const set = (key: string, value: any, label: string, shown: string) => {
        changes[key] = value;
        details.push([label, shown]);
      };
      if (args.new_look) {
        Object.assign(changes, randomLook(), { color: config.color });
        details.push(["Apparence", "Tirée au hasard"]);
      }
      if (args.name && clean(args.name) !== config.name) set("name", freeName(user.id, args.name, row.id), "Nom", `${config.name} → ${clean(args.name)}`);
      if (args.soul && args.soul !== config.type) set("type", soulOf(args.soul), "Âme", `${AGENT_TYPES[config.type]?.label} → ${AGENT_TYPES[args.soul].label}`);
      if (String(args.instructions ?? "").trim()) set("prompt", String(args.instructions).trim().slice(0, 2000), "Consignes", String(args.instructions).trim().slice(0, 2000));
      if (args.color) set("color", colorOf(args.color), "Couleur", COLOR_NAMES[colorOf(args.color)] ?? colorOf(args.color));
      if (typeof args.paused === "boolean" && args.paused !== config.paused) set("paused", args.paused, "État", args.paused ? "Mettre en pause" : "Relancer");
      if (!details.length) throw new Error("Rien à changer.");
      return { args: { id: row.id, changes }, title: `Modifier ${config.name}`, action: "Modifier", details };
    },
    async execute({ id, changes }: any, { user }: any) {
      const row = db().prepare("SELECT * FROM agents WHERE id = ? AND user_id = ?").get(id, user.id);
      if (!row) throw new Error("Ce Pok n'existe plus.");
      if (changes.name) freeName(user.id, changes.name, id);
      // Chargé ici : Discord dépend des outils.
      const { saveConfig } = await import("./agent-ops");
      const old = JSON.parse(row.config as string);
      const config = await saveConfig(row, changes);
      const keys = Object.keys(changes);
      const pick = (from: any) => Object.fromEntries(keys.map((k) => [k, from[k]]));
      return { text: `${config.name} est à jour.`, undo: [{ do: "pok", id, was: pick(old), now: pick(config) }] };
    },
  },
  delete_pok: {
    label: "Supprimer un Pok",
    icon: "run",
    approval: true,
    description: "Supprime définitivement un collègue, avec sa conversation, ses souvenirs et ses missions. Seulement si l'utilisateur le demande clairement. Pour l'arrêter sans le perdre : update_pok avec paused. Demande une validation.",
    parameters: object({ pok: string("Nom du Pok") }, ["pok"]),
    chip: (a: any) => String(a.pok ?? ""),
    prepare(args: any, { user, row }: any) {
      const { row: target, config } = find(user.id, args.pok);
      if (target.id === row.id) throw new Error("Tu ne peux pas te supprimer toi-même : l'utilisateur peut le faire dans tes réglages.");
      return { args: { id: target.id }, title: `Supprimer ${config.name}`, action: "Supprimer", details: [["Perdu", "Sa conversation, ses souvenirs, ses rappels et ses missions. C'est définitif."]] };
    },
    async execute({ id }: any, { user }: any) {
      const row: any = db().prepare("SELECT * FROM agents WHERE id = ? AND user_id = ?").get(id, user.id);
      if (!row) throw new Error("Ce Pok n'existe plus.");
      const { removeAgent } = await import("./agent-ops");
      await removeAgent(row);
      return `${JSON.parse(row.config).name} est parti.`;
    },
  },
};
