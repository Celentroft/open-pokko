// Formats d'affichage, utilisés partout (navigateur et serveur).
// Règles : virgule décimale, espace insécable avant les unités, vrai signe moins « − ».

const NBSP = " ";
const cache = new Map();
const nf = (options = {}) => {
  const key = JSON.stringify(options);
  if (!cache.has(key)) cache.set(key, new Intl.NumberFormat("fr-FR", options));
  return cache.get(key);
};
const minus = (text) => text.replace(/^-/, "−");

export const num = (n, options?) => minus(nf(options).format(Number(n) || 0));
export const integer = (n) => num(Math.round(Number(n) || 0));

// Sous 10 000, le nombre complet ; au-delà, la notation compacte (« 12,4 k »).
export const compact = (n) => (Math.abs(n) < 10_000 ? integer(n) : minus(nf({ notation: "compact", maximumFractionDigits: 1 }).format(n)));

export const seconds = (ms) => (ms < 100 ? `<${NBSP}0,1${NBSP}s` : `${num(ms / 1000, { maximumFractionDigits: 1 })}${NBSP}s`);

export const plural = (n, one, many = `${one}s`) => `${integer(n)} ${Math.abs(n) > 1 ? many : one}`;
export const list = (items) => new Intl.ListFormat("fr", { type: "conjunction" }).format(items);

// Dates et heures.
const startOfDay = (t) => {
  const d = new Date(t);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
};
export const clock = (t) => new Date(t).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
export const shortDate = (t) => new Date(t).toLocaleDateString("fr-FR", { day: "numeric", month: "short" });
export const longDate = (t) => new Date(t).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });

export function dayLabel(t, now = Date.now()) {
  const days = Math.round((startOfDay(now) - startOfDay(t)) / 864e5);
  if (days === 0) return "Aujourd’hui";
  if (days === 1) return "Hier";
  const label = new Date(t).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", ...(days > 300 ? { year: "numeric" } : {}) });
  return label.charAt(0).toUpperCase() + label.slice(1);
}

export function ago(t, now = Date.now()) {
  const s = Math.max(0, (now - t) / 1000);
  if (s < 45) return "à l’instant";
  if (s < 3600) return `il y a ${Math.round(s / 60)}${NBSP}min`;
  if (s < 86400 && startOfDay(t) === startOfDay(now)) return `il y a ${Math.round(s / 3600)}${NBSP}h`;
  const days = Math.round((startOfDay(now) - startOfDay(t)) / 864e5);
  if (days === 1) return `hier à ${clock(t)}`;
  return `le ${shortDate(t)}`;
}

// « d’Akali », « de Pip ».
export const of = (name: string) => (/^[aeiouyàâéèêëîïôûùh]/i.test(name) ? `d’${name}` : `de ${name}`);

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
