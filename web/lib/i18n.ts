// Traduction maison, sans bibliothèque. Le texte français sert de clé : t("Enregistrer") rend « Enregistrer »
// en français et, si le dictionnaire de la langue choisie le connaît, sa traduction. Un texte absent du
// dictionnaire reste en français plutôt que d'afficher un identifiant.
//
// `t("{0} Poks", n)` : les trous sont numérotés, ce qui laisse chaque langue ordonner sa phrase.
// Le dictionnaire se charge une fois avant l'affichage (voir components/i18n-gate.tsx) ; changer de
// langue recharge la page. Le français n'a pas de dictionnaire : il ne coûte rien.

export const LANGUAGES = [
  { id: "fr", label: "Français" },
  { id: "en", label: "English" },
];

// `server` : les phrases écrites par le serveur, qui arrivent déjà complétées.
export type Book = { texts: Record<string, string>; server: Record<string, string> };

const LOADERS: Record<string, () => Promise<Book>> = {
  en: async () => {
    const [texts, server] = await Promise.all([import("./i18n/en"), import("./i18n/en-server")]);
    return { texts: texts.default, server: server.default };
  },
};

const STORAGE = "pokko-lang";
const NONE: Book = { texts: {}, server: {} };
let dictionary = NONE;
let current = "fr";

export const language = () => current;

export function t(key: string, ...values: unknown[]): string {
  const found = dictionary.texts[key] ?? dictionary.server[key] ?? key;
  // En français, « : ! ? » ne passent jamais seuls à la ligne.
  const text = current === "fr" ? found.replace(/ (?=[:;!?»])/g, "\u00a0").replace(/« /g, "«\u00a0") : found;
  return values.length ? text.replace(/\{(\d+)\}/g, (match, i) => (i in values ? String(values[i]) : match)) : text;
}

// Les phrases du dictionnaire qui ont des trous, prêtes à être reconnues. Les plus précises d'abord.
const patterns = new WeakMap<Book, { match: RegExp; order: number[]; to: string }[]>();
function patternsOf(book: Book) {
  if (!patterns.has(book)) {
    const weight = (key: string) => key.replace(/\{\d+\}|[^\p{L}]/gu, "").length;
    patterns.set(
      book,
      Object.keys(book.server)
        // Trop peu de texte autour des trous : on reconnaîtrait n'importe quoi.
        .filter((key) => /\{\d+\}/.test(key) && weight(key) >= 3)
        .sort((a, b) => weight(b) - weight(a))
        .map((key) => ({
          match: new RegExp(`^${key.replace(/[.*+?^$()|[\]\\]/g, "\\$&").replace(/\{\d+\}/g, "([\\s\\S]+?)")}$`),
          order: [...key.matchAll(/\{(\d+)\}/g)].map((m) => Number(m[1])),
          to: book.server[key],
        })),
    );
  }
  return patterns.get(book)!;
}

// Traduit une phrase déjà complétée, venue du serveur : « Impossible de lire « a.pdf » : ce PDF est abîmé. »
// Inconnue, elle reste telle quelle.
export function translate(text: string, book: Book): string {
  if (typeof text !== "string" || !text || text.length > 2000) return text;
  for (const known of [book.server, book.texts]) if (Object.hasOwn(known, text)) return known[text];
  for (const { match, order, to } of patternsOf(book)) {
    const found = text.match(match);
    if (!found) continue;
    const values: string[] = [];
    // Un seul mot est sans doute un nom : on n'y touche pas.
    order.forEach((n, i) => (values[n] = /\s/.test(found[i + 1]) ? translate(found[i + 1], book) : found[i + 1]));
    return to.replace(/\{(\d+)\}/g, (hole, n) => values[n] ?? hole);
  }
  return text;
}
export const fromServer = (text: string) => translate(text, dictionary);

// Une demande d'accord. Ce que le Pok a écrit lui-même (le message à envoyer…) reste mot pour mot.
export function translateApproval(approval: any, tr = fromServer) {
  const written = new Set([...Object.values(approval.input ?? {}), ...(approval.exact ?? [])].map((v) => String(v).trim()));
  const value = (v: any) => (typeof v !== "string" || written.has(v.trim()) ? v : tr(v));
  // « Gmail : Envoyer un mail » : le nom du connecteur reste, l'action se traduit.
  const title = (text: string) => {
    const [, name, action] = (approval.tool?.includes("__") && /^(.+?) : (.+)$/.exec(text)) || [];
    return action && tr(action) !== action ? `${name}: ${tr(action)}` : tr(text);
  };
  return {
    ...approval,
    title: title(approval.title),
    action: approval.action && tr(approval.action),
    result: approval.result && tr(approval.result),
    details: (approval.details ?? []).map(([name, v]) => [tr(name), value(v)]),
  };
}

// La langue de l'interface : celle choisie, sinon celle du navigateur si on la connaît, sinon l'anglais.
export function preferredLanguage(): string {
  try {
    const saved = localStorage.getItem(STORAGE);
    if (saved && LANGUAGES.some((l) => l.id === saved)) return saved;
    const wanted = (navigator.languages?.[0] ?? navigator.language ?? "fr").slice(0, 2).toLowerCase();
    if (LANGUAGES.some((l) => l.id === wanted)) return wanted;
  } catch {}
  return "en";
}

export async function loadLanguage(id = preferredLanguage()) {
  const load = LOADERS[id];
  dictionary = load ? await load() : NONE;
  current = load ? id : "fr";
  document.documentElement.lang = current;
}

// Change la langue et recharge : tous les textes sont construits avec la nouvelle.
export function setLanguage(id: string) {
  try {
    localStorage.setItem(STORAGE, id);
    document.cookie = `${STORAGE}=${id}; path=/; max-age=31536000; samesite=lax`;
  } catch {}
  location.reload();
}
