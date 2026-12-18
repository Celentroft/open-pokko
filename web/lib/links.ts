// Comment s'affiche une adresse écrite telle quelle dans une réponse : « go.microsoft.com/fwlink »
// plutôt que dix lignes de paramètres.

// Les adresses de passage, qui emballent la vraie : ici, leur site et le paramètre qui la contient.
const WRAPPERS: { host: RegExp; path?: RegExp; param: string }[] = [
  { host: /(^|\.)safelinks\.protection\.outlook\.com$/i, param: "url" },
  { host: /^(www\.)?google\.[a-z.]{2,6}$/i, path: /^\/url$/, param: "q" },
  { host: /^(www\.)?google\.[a-z.]{2,6}$/i, path: /^\/url$/, param: "url" },
  { host: /^l\.(facebook|instagram|messenger)\.com$/i, param: "u" },
];

const webUrl = (text: string | null) => {
  try {
    const url = new URL(text ?? "");
    return /^https?:$/.test(url.protocol) ? url : null;
  } catch {
    return null;
  }
};

// Où mène vraiment un lien emballé. Seulement pour l'afficher : on ouvre toujours l'adresse d'origine,
// dont le contrôle (Outlook vérifie le lien au clic) doit rester.
export function destination(href: string): string {
  let url = webUrl(href);
  for (let i = 0; url && i < 3; i++) {
    const at = url;
    const next = WRAPPERS.filter((w) => w.host.test(at.hostname) && (!w.path || w.path.test(at.pathname))).map((w) => webUrl(at.searchParams.get(w.param))).find(Boolean);
    if (!next) break;
    url = next;
  }
  return url?.href ?? href;
}

// Le texte du lien est-il l'adresse elle-même, et non des mots choisis pour elle ?
export const isBareLink = (label: string) => /^(https?:\/\/|www\.)\S+$/i.test(label.trim());

// Le site, toujours lisible en entier, et la suite, que l'affichage peut couper.
export function shortLink(href: string): { host: string; rest: string } {
  const url = webUrl(destination(href));
  if (!url) return { host: href, rest: "" };
  let path = url.pathname.replace(/\/$/, "");
  try {
    const read = decodeURIComponent(path);
    // Pas de caractère invisible ou qui retourne le texte : l'adresse affichée ne doit pas tromper.
    if (!/[\p{C}\p{Z}]/u.test(read)) path = read;
  } catch {}
  // Un nom trop long se coupe par le début : c'est la fin qui dit à qui est le site.
  const host = url.host.replace(/^www\./, "");
  return { host: host.length > 40 ? `…${host.slice(-39)}` : host, rest: path };
}
