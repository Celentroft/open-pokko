import { randomUUID } from "node:crypto";
import { computersOf, perform, pick, settings } from "./computer";
import { db } from "./db";
import { send } from "./devices";
import { ELEMENT, path, type Step } from "./web-memory";

// Les outils fabriqués par les Poks : une manipulation réussie dans le navigateur, enregistrée pour
// être rejouée d'un coup. Les valeurs qui changent d'une fois à l'autre deviennent des paramètres.

type Param = { name: string; description: string };
type Recipe = { id: string; name: string; description: string; params: Param[]; steps: Step[] };

const MAX_RECIPES = 40;

const rows = (userId: number): Recipe[] =>
  db()
    .prepare("SELECT * FROM recipes WHERE user_id = ? ORDER BY created_at")
    .all(userId)
    .map((r: any) => ({ id: r.id, name: r.name, description: r.description, params: JSON.parse(r.params), steps: JSON.parse(r.steps) }));

export const listRecipes = (userId: number) =>
  rows(userId).map((r) => ({ id: r.id, name: r.name, description: r.description, params: r.params.map((p) => p.name), steps: r.steps.map(sentence) }));

export const removeRecipe = (userId: number, id: string) => db().prepare("DELETE FROM recipes WHERE id = ? AND user_id = ?").run(id, userId).changes > 0;

const slug = (text: string) =>
  String(text ?? "")
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 40);

function sentence(step: Step) {
  if (step.action === "open") return `Ouvrir ${step.url}`;
  if (step.action === "back") return "Revenir en arrière";
  if (step.action === "click") return `Cliquer sur « ${step.name} »`;
  return `Écrire « ${step.text} » dans « ${step.name} »${step.submit ? " puis Entrée" : ""}`;
}

// Remplace les valeurs d'exemple par {{nom}}, dans le texte tapé et dans les adresses.
function generalise(steps: Step[], params: any[]) {
  let result = steps.map((s) => ({ ...s }));
  for (const { name, value } of params) {
    let found = false;
    const swap = (text: string, forms: string[]) => {
      for (const form of forms) {
        if (!text.toLowerCase().includes(form.toLowerCase())) continue;
        found = true;
        text = text.replace(new RegExp(form.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi"), `{{${name}}}`);
      }
      return text;
    };
    const encoded = encodeURIComponent(value);
    result = result.map((s) => {
      if (s.action === "type") return { ...s, text: swap(s.text, [value]) };
      if (s.action === "open") return { ...s, url: swap(s.url, [encoded, encoded.replace(/%20/g, "+"), value]) };
      return s;
    });
    if (!found) throw new Error(`La valeur « ${value} » n'apparaît dans aucune étape : ce ne peut pas être un paramètre.`);
  }
  return result;
}

const fill = (text: string, values: Record<string, string>, encode = false) =>
  text.replace(/\{\{(\w+)\}\}/g, (_, name) => (encode ? encodeURIComponent(values[name] ?? "") : (values[name] ?? "")));

// Le numéro actuel de l'élément qu'on avait désigné.
const numberOf = (elements: string[], step: { kind: string; name: string; nth: number }) =>
  elements.map((e) => e.match(ELEMENT)).filter((m) => m && m[2] === step.kind && m[3] === step.name)[step.nth]?.[1];

// Rejoue les étapes. Sans accord préalable, c'est l'ordinateur qui dit à chaque étape s'il en faut un.
async function replay(recipe: Recipe, values: any, context: any, approved: boolean) {
  const inner = { ...context, replay: true };
  const computer = pick(context.user.id, settings(context), undefined, "web");
  let last: any;
  for (const [i, step] of recipe.steps.entries()) {
    const stop = (why: string) => ({
      ...last,
      data: { ...last?.data, interrupted: `L'outil s'est arrêté à l'étape ${i + 1} (${sentence(step)}) : ${why} Continue à la main avec les outils computer_web_*.` },
      lines: [`Arrêté à l'étape ${i + 1}`],
    });
    let kind: string;
    let args: any = {};
    if (step.action === "open") {
      kind = "web_open";
      args = { url: fill(step.url, values, true) };
    } else if (step.action === "back") {
      kind = "web_back";
    } else {
      let ref = numberOf(last?.data.elements ?? [], step);
      // Loin dans la page : on la relit en cherchant son nom.
      if (!ref) {
        last = await perform("web_read", { find: step.name }, inner, approved, "web");
        ref = numberOf(last.data.elements, step);
      }
      if (!ref) return stop("l'élément n'est plus sur la page (le site a peut-être changé).");
      kind = step.action === "click" ? "web_click" : "web_type";
      args = step.action === "click" ? { ref: Number(ref) } : { ref: Number(ref), text: fill(step.text, values), submit: step.submit };
    }
    if (!approved) {
      const answer = await send(computer.id, { kind, args, check: true, by: settings(context).name }, 15_000);
      if (answer.error) throw new Error(answer.error);
      if (answer.verdict !== "allow") {
        if (!last) throw new Error("Cette action demande l'accord de l'utilisateur.");
        return stop("cette action demande l'accord de l'utilisateur.");
      }
    }
    last = await perform(kind, { ...args, computer: computer.id }, inner, approved, "web");
    if (last.data.captcha) return stop("le site vérifie que tu es humain.");
  }
  // La dernière lecture porte le résultat : on le rend au Pok.
  return last;
}

function asTool(recipe: Recipe) {
  return {
    label: recipe.name,
    icon: "run",
    description: `[Outil fabriqué] ${recipe.description} Fait tout d'un coup dans le navigateur et renvoie la page obtenue.`,
    parameters: {
      type: "object",
      properties: Object.fromEntries(recipe.params.map((p) => [p.name, { type: "string", description: p.description }])),
      required: recipe.params.map((p) => p.name),
      additionalProperties: false,
    },
    chip: (a: any) => Object.values(a ?? {}).join(", ").slice(0, 60),
    // En mode « Demander », une seule carte pour toute la manipulation.
    async approval(_: any, context: any) {
      const config = settings(context);
      const computer = pick(context.user.id, config, undefined, "web");
      const first = recipe.steps[0] as { url: string };
      const answer = await send(computer.id, { kind: "web_open", args: { url: fill(first.url, {}) }, check: true, by: config.name }, 15_000);
      if (answer.error) throw new Error(answer.error);
      return answer.verdict !== "allow";
    },
    run: (args: any, context: any) => replay(recipe, args, context, false),
    prepare: (args: any) => ({
      args,
      title: `Lancer « ${recipe.name} »`,
      action: "Autoriser",
      details: recipe.steps.slice(0, 12).map((s, i) => [`Étape ${i + 1}`, fill(sentence(s), args).slice(0, 200)]),
    }),
    async execute(args: any, context: any) {
      const { lines, data } = await replay(recipe, args, context, true);
      return { text: lines[0], data };
    },
  };
}

const string = (description: string) => ({ type: "string", description });

const MAX_TAUGHT = 30;
const text = (value: unknown, max: number) => String(value ?? "").slice(0, max);

// Des étapes venues d'ailleurs (un enregistrement fait à la main) : la forme et les tailles sont revérifiées.
export function cleanSteps(input: unknown): Step[] {
  if (!Array.isArray(input)) throw new Error("Aucune étape.");
  const steps: Step[] = [];
  for (const raw of input as any[]) {
    if (raw?.action === "open") {
      const url = text(raw.url, 500).trim();
      if (!/^https?:\/\/[^\s/]+/i.test(url)) throw new Error("Seules les adresses web (http, https) s'ouvrent.");
      steps.push({ action: "open", url });
    } else if (raw?.action === "click" || raw?.action === "type") {
      const at = { kind: text(raw.kind, 40), name: text(raw.name, 120), nth: Math.min(50, Math.max(0, Math.floor(Number(raw.nth) || 0))) };
      if (!at.kind || !at.name) continue;
      const last = steps.at(-1);
      if (raw.action === "click") steps.push({ action: "click", ...at });
      // Le même champ rempli plusieurs fois d'affilée : seul le dernier texte compte, et la touche Entrée si elle a servi.
      else if (last?.action === "type" && last.kind === at.kind && last.name === at.name && last.nth === at.nth) {
        last.text = text(raw.text, 2000);
        last.submit = last.submit || raw.submit === true;
      } else steps.push({ action: "type", ...at, text: text(raw.text, 2000), submit: raw.submit === true });
    }
  }
  // La première étape ouvre la page, où que l'enregistrement l'ait notée.
  const first = steps.findIndex((s) => s.action === "open");
  if (first < 0) throw new Error("L'enregistrement ne contient aucune page ouverte.");
  const [open] = steps.splice(first, 1);
  steps.unshift(open);
  if (steps.length < 2) throw new Error("Rien n'a été enregistré : fais la tâche dans la fenêtre, puis termine.");
  if (steps.length > MAX_TAUGHT) throw new Error(`Trop d'étapes (${MAX_TAUGHT} au plus) : enseigne une tâche plus courte.`);
  return steps;
}

// Un outil à partir d'un chemin (suivi par un Pok, ou enseigné), avec les valeurs qui changeront d'une fois à l'autre.
export function buildRecipe(userId: number, input: { name?: unknown; description?: unknown; parameters?: unknown }, trace: Step[]) {
  const name = String(input.name ?? "").trim().slice(0, 40);
  if (!slug(name)) throw new Error("Donne un nom à l'outil.");
  if (!trace.length) throw new Error("Il n'y a rien à enregistrer : fais d'abord la manipulation avec computer_web_open et la suite.");
  if (rows(userId).length >= MAX_RECIPES) throw new Error("Trop d'outils fabriqués : supprimes-en d'abord.");
  const params = (Array.isArray(input.parameters) ? input.parameters : [])
    .slice(0, 6)
    .map((p: any) => ({ name: slug(p.name), description: String(p.description ?? p.name).slice(0, 200), value: String(p.value ?? "").trim() }))
    .filter((p: any) => p.name && p.value);
  const steps = generalise(trace, params);
  // L'adresse de départ doit rester fixe : un paramètre ne choisit jamais le site.
  const first = steps[0] as { url: string };
  if (/^[a-z]+:\/\/[^/?#]*\{\{/i.test(first.url) || !/^(https?:\/\/)?[^{]/i.test(first.url)) throw new Error("Le nom du site ne peut pas être un paramètre.");
  return { name, description: String(input.description ?? "").slice(0, 300), params: params.map(({ value, ...p }: any) => p), steps };
}

// Même nom : le nouvel outil remplace l'ancien.
export function storeRecipe(userId: number, recipe: { name: string; description: string; params: any[]; steps: Step[] }) {
  const old = rows(userId).find((r) => slug(r.name) === slug(recipe.name));
  if (old) removeRecipe(userId, old.id);
  db()
    .prepare("INSERT INTO recipes (id, user_id, name, description, params, steps, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)")
    .run(randomUUID(), userId, recipe.name, recipe.description, JSON.stringify(recipe.params), JSON.stringify(recipe.steps), Date.now());
  return `Outil « ${recipe.name} » créé : outil_${slug(recipe.name)}.`;
}

const save = {
  label: "Fabriquer un outil",
  icon: "write",
  description:
    "Enregistre la manipulation que tu viens de réussir dans le navigateur (depuis la page ouverte) pour en faire un outil réutilisable d'un seul coup. Indique comme paramètres les valeurs qui changeront d'une fois à l'autre, avec exactement le texte que tu as utilisé. Demande une validation.",
  parameters: {
    type: "object",
    properties: {
      name: string("Nom court, ex. Chercher sur Wikipédia"),
      description: string("Ce que fait l'outil et quand s'en servir"),
      parameters: {
        type: "array",
        items: {
          type: "object",
          properties: { name: string("ex. recherche"), description: string("Ce qu'il faut y mettre"), value: string("La valeur que tu as utilisée cette fois") },
          required: ["name", "value"],
        },
      },
    },
    required: ["name", "description"],
    additionalProperties: false,
  },
  chip: (a: any) => String(a.name ?? "").slice(0, 60),
  approval: true,
  prepare(args: any, context: any) {
    const recipe = buildRecipe(context.user.id, args, path(context.row.id));
    const { name, steps } = recipe;
    return {
      args: recipe,
      title: `Créer l’outil « ${name} »`,
      action: "Créer",
      details: [
        ...(recipe.params.length ? [["Paramètres", recipe.params.map((p: any) => p.name).join(", ")]] : []),
        ...steps.slice(0, 12).map((s, i) => [`Étape ${i + 1}`, sentence(s).slice(0, 200)]),
      ],
    };
  },
  execute: (recipe: any, context: any) => storeRecipe(context.user.id, recipe),
};

// Pour un Pok qui a un navigateur : de quoi fabriquer des outils, et ceux déjà fabriqués.
export function recipeTools(userId: number, config: any): Record<string, any> {
  if (!computersOf(userId, config).some((c) => c.web)) return {};
  return { computer_tool_save: save, ...Object.fromEntries(rows(userId).map((r) => [`outil_${slug(r.name)}`, asTool(r)])) };
}
