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

const LOADERS: Record<string, () => Promise<{ default: Record<string, string> }>> = {
  en: () => import("./i18n/en"),
};

const STORAGE = "pokko-lang";
let dictionary: Record<string, string> = {};
let current = "fr";

export const language = () => current;

export function t(key: string, ...values: unknown[]): string {
  const found = dictionary[key] ?? key;
  // En français, « : ! ? » ne passent jamais seuls à la ligne.
  const text = current === "fr" ? found.replace(/ (?=[:;!?»])/g, "\u00a0").replace(/« /g, "«\u00a0") : found;
  return values.length ? text.replace(/\{(\d+)\}/g, (match, i) => (i in values ? String(values[i]) : match)) : text;
}

// La langue de l'interface : celle choisie, sinon celle du navigateur si on la connaît, sinon le français.
export function preferredLanguage(): string {
  try {
    const saved = localStorage.getItem(STORAGE);
    if (saved && LANGUAGES.some((l) => l.id === saved)) return saved;
    const wanted = (navigator.languages?.[0] ?? navigator.language ?? "fr").slice(0, 2).toLowerCase();
    if (LANGUAGES.some((l) => l.id === wanted)) return wanted;
  } catch {}
  return "fr";
}

export async function loadLanguage(id = preferredLanguage()) {
  const load = LOADERS[id];
  dictionary = load ? (await load()).default : {};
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
