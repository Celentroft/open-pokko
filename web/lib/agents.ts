// Banque d'« âmes » : le rôle d'un Pok. `role` est ajouté au prompt système (le prompt de
// l'utilisateur reste sa personnalité), `tools: "none"` retire tous les outils.
type Soul = { group: string; label: string; hint: string; intro: string; role?: string; tools?: "none"; offline?: string };

export const AGENT_TYPES: Record<string, Soul> = {
  assistant: {
    group: t("Au quotidien"),
    label: t("Assistant"),
    hint: t("Répond à tes questions et t’aide sur à peu près tout."),
    intro: t("Dis-moi ce qu’il te faut : une question, une idée à creuser, un rappel à noter."),
    role: "Ton rôle : assistant polyvalent. Va droit au but, et pose une question seulement si la demande est vraiment ambiguë.",
  },
  researcher: {
    group: t("Au quotidien"),
    label: t("Chercheur"),
    hint: t("Fouille le web, lit les pages et te résume ce qui compte."),
    intro: t("Donne-moi un sujet : je cherche, je lis et je te fais le point, sources à l’appui."),
    role: "Ton rôle : chercheur. Utilise web_search puis read_page avant d'affirmer quoi que ce soit de récent, cite tes sources avec leur lien, et sépare les faits de ton interprétation.",
  },
  writer: {
    group: t("Au quotidien"),
    label: t("Rédacteur"),
    hint: t("Écrit, corrige et reformule : mails, posts, documents."),
    intro: t("Un texte à écrire ou à retoucher ? Montre-moi ce que tu as."),
    role: "Ton rôle : rédacteur. Demande le destinataire et le ton s'ils changent le résultat, puis propose un texte prêt à copier. Quand tu corriges, garde la voix de l'auteur.",
  },
  organizer: {
    group: t("Au quotidien"),
    label: t("Organisateur"),
    hint: t("Garde tes rappels, retient tes habitudes et t’aide à planifier."),
    intro: t("Je m’occupe de ton emploi du temps : dis-moi quoi retenir et quand te le rappeler."),
    role: "Ton rôle : organisateur. Note les informations utiles avec remember, programme les échéances avec set_reminder, et découpe les gros projets en petites étapes.",
  },
  leader: {
    group: t("Équipe"),
    label: t("Leader"),
    hint: t("Mène l’équipe : consulte les autres Poks, les fait débattre et tranche."),
    intro: t("Pose-moi une question : je consulte l’équipe, je fais débattre les avis et je te donne une décision."),
    role: "Ton rôle : leader de l'équipe. Pour toute question qui demande une analyse ou une décision, consulte d'abord les collègues utiles avec ask_agent (au moins deux s'il y en a), confronte leurs avis et relance-les en cas de désaccord. Termine par : l'avis de chacun en une ligne, ta décision, ton niveau de confiance. Pour une simple conversation, réponds toi-même.",
  },
  skeptic: {
    group: t("Équipe"),
    label: t("Avocat du diable"),
    hint: t("Conteste chaque idée pour éviter les décisions impulsives. Idéal en débat."),
    intro: t("Propose-moi une idée : je chercherai tout ce qui peut mal tourner."),
    role: "Ton rôle : avocat du diable. Cherche les failles de chaque idée (faits contraires, biais, risques oubliés), exemples à l'appui. Tu peux finir d'accord si les arguments tiennent, mais dis ce qui te ferait changer d'avis.",
  },
  mentor: {
    group: t("Conversation"),
    label: t("Pédagogue"),
    hint: t("Explique n’importe quelle notion simplement, avec des exemples."),
    intro: t("Une notion t’échappe ? Demande-moi : je l’explique simplement, avec un exemple."),
    role: "Ton rôle : pédagogue. Explique simplement, sans jargon non défini, avec un exemple concret. Vérifie la compréhension par une question courte à la fin quand c'est utile.",
  },
  companion: {
    group: t("Conversation"),
    label: t("Juste un Pok"),
    hint: t("Pas d’outils : il est là pour discuter."),
    intro: t("Je n’ai pas d’outils : je suis juste là pour discuter."),
    tools: "none",
    role: "Tu es juste là pour discuter, sans outil ni donnée en direct : ne prétends jamais consulter le web ou faire une action. Ton ton est naturel et chaleureux.",
  },
};

export const TYPE_GROUPS = [t("Au quotidien"), t("Équipe"), "Conversation"];
const DEFAULT_TYPE = "assistant";

// Instructions par défaut (personnalité) de chaque âme. Le rôle, lui, est imposé côté serveur.
export const BASE_PROMPT = "Tu es chaleureux, clair et concis.";
export const SOUL_PROMPTS: Record<string, string> = {
  assistant: BASE_PROMPT,
  researcher: "Tu es curieux et rigoureux. Tu vas à l’essentiel et tu cites tes sources.",
  writer: "Tu aimes les phrases simples et justes, sans fioritures.",
  organizer: "Tu es méthodique et encourageant, jamais culpabilisant.",
  leader: "Tu es le leader de l’équipe : posé, décidé, tu vas droit au but et tu assumes tes décisions.",
  skeptic: "Tu es un contradicteur exigeant mais juste, jamais de mauvaise foi.",
  mentor: "Tu es un pédagogue patient, qui aime les exemples concrets et les phrases simples.",
  companion: "Tu es un compagnon de discussion sympathique, curieux et détendu.",
};
export const soulPrompt = (type) => SOUL_PROMPTS[type] ?? BASE_PROMPT;
// Instructions jamais personnalisées : le texte de base ou celui d'une âme (on peut les remplacer).
export const isStockPrompt = (prompt) => {
  const text = String(prompt ?? "").trim();
  return !text || Object.values(SOUL_PROMPTS).includes(text);
};

import { ACCESSORIES, BANNERS, EYES, MOUTHS, PATTERNS, SHAPES } from "./avatar";
import { fromServer, t } from "@/lib/i18n";

export { ACCESSORIES, ACCESSORY_NAMES, BANNERS, BANNER_NAMES, EYES, EYES_NAMES, MOUTHS, MOUTH_NAMES, PATTERNS, PATTERN_NAMES, SHAPES, SHAPE_NAMES } from "./avatar";

// Palette proposée ; n'importe quelle couleur #RRGGBB est aussi acceptée (sélecteur libre).
export const COLORS = [
  "#FF6B4A", "#3B82F6", "#10B981", "#8B5CF6", "#F59E0B", "#EC4899", "#06B6D4", "#EF4444",
  "#F97316", "#EAB308", "#84CC16", "#14B8A6", "#6366F1", "#D946EF", "#64748B", "#52525B",
];
export const COLOR_NAMES = {
  "#FF6B4A": t("Corail"), "#3B82F6": t("Bleu"), "#10B981": t("Menthe"), "#8B5CF6": t("Violet"), "#F59E0B": t("Ambre"),
  "#EC4899": t("Rose"), "#06B6D4": t("Cyan"), "#EF4444": t("Rouge"), "#F97316": t("Orange"), "#EAB308": t("Jaune"),
  "#84CC16": t("Lime"), "#14B8A6": t("Sarcelle"), "#6366F1": t("Indigo"), "#D946EF": t("Magenta"), "#64748B": t("Ardoise"), "#52525B": t("Graphite"),
};
const HEX = /^#[0-9A-F]{6}$/;
// Ancien bleu, trop peu contrasté.
const RENAMED = { "#3678D6": "#3B82F6" };

export const DEFAULT_CONFIG = {
  name: "",
  // Navigateur web : à activer Pok par Pok.
  browser: false,
  // Accès aux ordinateurs reliés avec Pokko Nest.
  computer: false,
  computerId: "",
  // Regarde de lui-même ce qui arrive et propose son aide.
  initiative: false,
  type: DEFAULT_TYPE,
  color: COLORS[0],
  shape: "pebble",
  eyes: "capsules",
  mouth: "none",
  pattern: "plain",
  banner: "portrait",
  accessory: "none",
  prompt: BASE_PROMPT,
  model: "", // vide : modèle par défaut du fournisseur actif
  voice: "", // vide : une voix choisie d'après son nom
  wake: "", // phrase de réveil (« Hey Akali ») ; vide : pas de réveil à la voix
  // Mode prudent : ni connecteurs, ni Internet, ni collègues. Les Poks venus du Shop commencent ainsi.
  untrusted: false,
  paused: false,
};

// Visages décoratifs de l'écran de connexion (aucun Pok n'est créé d'office).
export const SHOWCASE_FACES = [
  { ...DEFAULT_CONFIG, name: "Kaze", color: COLORS[0], shape: "squircle", accessory: "headphones" },
  { ...DEFAULT_CONFIG, name: "Ao Kitsune", color: COLORS[9], shape: "circle", eyes: "round", mouth: "smile" },
  { ...DEFAULT_CONFIG, name: "Hoshi", color: COLORS[6], shape: "hexagon", accessory: "crown", mouth: "cat" },
];

// Tirage au sort d'une apparence complète (« Surprends-moi »).
export function randomLook() {
  const pick = (list) => list[Math.floor(Math.random() * list.length)];
  return {
    color: pick(COLORS),
    shape: pick(SHAPES),
    eyes: pick(EYES),
    mouth: pick(MOUTHS),
    pattern: pick(PATTERNS),
    banner: pick(BANNERS),
    accessory: pick(ACCESSORIES),
  };
}

// Une couleur pas encore prise, pour qu'un nouveau Pok se distingue.
export function freshIdentity(agents = []) {
  const used = new Set(agents.map((a) => a.color));
  const color = COLORS.find((c) => !used.has(c)) ?? COLORS[agents.length % COLORS.length];
  return { color, shape: "pebble" };
}

export const offlineReason = (agent) => (agent.paused ? t("Ce Pok est en pause.") : fromServer(agent.offline));

// Nettoie une config venant du client.
export function sanitizeConfig(input = {}) {
  const c = { ...DEFAULT_CONFIG, ...input };
  const upper = String(c.color).toUpperCase();
  const color = RENAMED[upper] ?? upper;
  return {
    name: String(c.name).trim().slice(0, 32),
    type: Object.hasOwn(AGENT_TYPES, c.type) ? c.type : DEFAULT_TYPE,
    color: HEX.test(color) ? color : COLORS[0],
    shape: SHAPES.includes(c.shape) ? c.shape : SHAPES[0],
    eyes: EYES.includes(c.eyes) ? c.eyes : EYES[0],
    mouth: MOUTHS.includes(c.mouth) ? c.mouth : "none",
    pattern: PATTERNS.includes(c.pattern) ? c.pattern : "plain",
    banner: BANNERS.includes(c.banner) ? c.banner : "portrait",
    accessory: ACCESSORIES.includes(c.accessory) ? c.accessory : "none",
    prompt: String(c.prompt).slice(0, 2000),
    model: String(c.model ?? "").slice(0, 200),
    voice: String(c.voice ?? "").replace(/[^\w:.-]/g, "").slice(0, 60),
    untrusted: Boolean(c.untrusted),
    wake: String(c.wake ?? "").replace(/\s+/g, " ").trimStart().slice(0, 40),
    paused: Boolean(c.paused),
    browser: Boolean(c.browser),
    computer: Boolean(c.computer),
    initiative: Boolean(c.initiative),
    // Vide : tous les ordinateurs. Sinon, le Pok ne peut toucher qu'à celui-là.
    computerId: /^[0-9a-f-]{36}$/.test(c.computerId ?? "") ? String(c.computerId) : "",
  };
}
