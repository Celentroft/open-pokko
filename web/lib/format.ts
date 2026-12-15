import { language, t } from "./i18n";

// Formats d'affichage, utilisés partout (navigateur et serveur).
// Règles : virgule décimale, espace insécable avant les unités, vrai signe moins « − ».

const NBSP = " ";
const cache = new Map();
// Les formats suivent la langue de l'interface (le français sur le serveur, où elle n'est pas choisie).
const LOCALES = { fr: "fr-FR", en: "en-GB" };
const loc = () => LOCALES[language()] ?? "fr-FR";
const decimal = () => (language() === "fr" ? "," : ".");
const nf = (options = {}) => {
  const key = loc() + JSON.stringify(options);
  if (!cache.has(key)) cache.set(key, new Intl.NumberFormat(loc(), options));
  return cache.get(key);
};
const minus = (text) => text.replace(/^-/, "−");

export const num = (n, options?) => minus(nf(options).format(Number(n) || 0));
export const integer = (n) => num(Math.round(Number(n) || 0));

// Sous 10 000, le nombre complet ; au-delà, la notation compacte (« 12,4 k »).
// Une fenêtre de contexte : « 8 k », « 131 k », « 1 M ».
export const contextLabel = (tokens: number) => (tokens >= 1_000_000 ? `${num(tokens / 1_000_000, { maximumFractionDigits: 1 })}${NBSP}M` : `${integer(Math.round(tokens / 1000))}${NBSP}k`);
// Ce que l'utilisateur a tapé : « 128k », « 1,5M », « 131072 ».
export function parseWindow(text: string): number | null {
  const m = String(text).trim().toLowerCase().replace(/\s/g, "").replace(",", ".").match(/^(\d+(?:\.\d+)?)(k|m)?$/);
  return m ? Math.round(Number(m[1]) * (m[2] === "m" ? 1_000_000 : m[2] === "k" ? 1000 : 1)) : null;
}
export const compact = (n) => (Math.abs(n) < 10_000 ? integer(n) : minus(nf({ notation: "compact", maximumFractionDigits: 1 }).format(n)));

export const seconds = (ms) => (ms < 100 ? `<${NBSP}0${decimal()}1${NBSP}s` : `${num(ms / 1000, { maximumFractionDigits: 1 })}${NBSP}s`);

// Le français met « 0 » et « 1 » au singulier, l'anglais seulement « 1 ».
const isMany = (n) => (language() === "fr" ? Math.abs(n) > 1 : Math.abs(n) !== 1);
export const plural = (n, one, many = `${one}s`) => `${integer(n)} ${isMany(n) ? t(many) : t(one)}`;
export const list = (items) => new Intl.ListFormat(language(), { type: "conjunction" }).format(items);

// Dates et heures.
const startOfDay = (t) => {
  const d = new Date(t);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
};
export const clock = (t) => new Date(t).toLocaleTimeString(loc(), { hour: "2-digit", minute: "2-digit" });
export const shortDate = (t) => new Date(t).toLocaleDateString(loc(), { day: "numeric", month: "short" });
export const longDate = (t) => new Date(t).toLocaleDateString(loc(), { day: "numeric", month: "long", year: "numeric" });

export function dayLabel(ts, now = Date.now()) {
  const days = Math.round((startOfDay(now) - startOfDay(ts)) / 864e5);
  if (days === 0) return t("Aujourd’hui");
  if (days === 1) return t("Hier");
  const label = new Date(ts).toLocaleDateString(loc(), { weekday: "long", day: "numeric", month: "long", ...(days > 300 ? { year: "numeric" } : {}) });
  return label.charAt(0).toUpperCase() + label.slice(1);
}

export function ago(ts, now = Date.now()) {
  const s = Math.max(0, (now - ts) / 1000);
  if (s < 45) return t("à l’instant");
  if (s < 3600) return t("il y a {0}{1}min", Math.round(s / 60), NBSP);
  if (s < 86400 && startOfDay(ts) === startOfDay(now)) return t("il y a {0}{1}h", Math.round(s / 3600), NBSP);
  const days = Math.round((startOfDay(now) - startOfDay(ts)) / 864e5);
  if (days === 1) return t("hier à {0}", clock(ts));
  return t("le {0}", shortDate(ts));
}

// « d’Akali », « de Pip ».
export const of = (name: string) => (language() !== "fr" ? `of ${name}` : /^[aeiouyàâéèêëîïôûùh]/i.test(name) ? `d’${name}` : `de ${name}`);

// Un aperçu en texte simple d'une réponse en Markdown, coupé proprement.
export function excerpt(markdown: string, max = 70) {
  const text = String(markdown)
    .replace(/```[\s\S]*?(```|$)/g, " ")
    .replace(/^\s*\|.*$/gm, " ")
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/https?:\/\/\S+/g, "")
    .replace(/^\s*(?:#{1,6}|>|[-*+]|\d+\.)\s+/gm, "")
    .replace(/^\s*[-*_]{3,}\s*$/gm, "")
    .replace(/[*_`~]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  return `${cut.slice(0, cut.lastIndexOf(" ") > max / 2 ? cut.lastIndexOf(" ") : max).replace(/[\s,;:.«(—-]+$/, "")}…`;
}

// L'horaire d'une mission, dans la langue de l'interface. 1 : lundi … 7 : dimanche (le 1er janvier 2024 était un lundi).
export const dayName = (day, weekday: "narrow" | "long" = "long") => new Date(2024, 0, day).toLocaleDateString(loc(), { weekday });
export function scheduleLabel({ every, time, days }: { every?: number; time?: string; days?: number[] }) {
  if (every) return every === 1 ? t("Toutes les heures") : t("Toutes les {0} heures", every);
  const missing = [1, 2, 3, 4, 5, 6, 7].filter((d) => !days.includes(d));
  const which = !missing.length
    ? t("Tous les jours")
    : missing.join() === "6,7"
      ? t("En semaine")
      : days.join() === "6,7"
        ? t("Le week-end")
        : missing.length === 1
          ? t("Tous les jours sauf le {0}", dayName(missing[0]))
          : t("Chaque {0}", list(days.map((d) => dayName(d))));
  return t("{0} à {1}", which, time);
}
