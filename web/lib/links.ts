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

// Les sites courants, dont l'icône peut être chargée sans attendre un survol : la demande porte sur
// un nom de cette liste, jamais sur celui qu'une réponse aurait écrit.
const KNOWN = ["microsoft.com", "office.com", "sharepoint.com", "outlook.com", "google.com", "youtube.com", "github.com", "gitlab.com", "notion.so", "slack.com", "discord.com", "linkedin.com", "x.com", "instagram.com", "facebook.com", "reddit.com", "wikipedia.org", "amazon.fr", "amazon.com", "apple.com", "spotify.com", "figma.com", "trello.com", "zoom.us", "dropbox.com", "paypal.com", "stripe.com", "doctolib.fr", "leboncoin.fr", "sncf-connect.com"];
export const knownSite = (href: string) => {
  const host = webUrl(destination(href))?.hostname ?? "";
  return KNOWN.find((site) => host === site || host.endsWith(`.${site}`)) ?? null;
};

// « Lien pour accepter ou refuser : » → « Accepter ou refuser », le titre de la carte qui suit.
export function linkTitle(line: string) {
  const said = line.trim().replace(/\s*:$/, "").replace(/^(voici\s+|here(?:'s| is)\s+)?((le|un|the|a)\s+)?(lien|link)\s+(pour|to)\s+(?=\S)/i, "").trim();
  return said.charAt(0).toUpperCase() + said.slice(1);
}

const textOf = (node: any): string => (node.type === "text" ? node.value : (node.children ?? []).map(textOf).join(""));

// Dans une réponse en Markdown (rehype) : un lien seul sur sa ligne devient une carte. La ligne qui
// l'annonce, si elle finit par « : », en devient le titre. Les listes et les tableaux gardent leurs liens.
export function rehypeLinkCards() {
  return (tree: any) => {
    for (const p of tree.children ?? []) {
      if (p.tagName !== "p") continue;
      const kids = p.children;
      kids.forEach((a: any, i: number) => {
        if (a.tagName !== "a" || !/^https?:\/\//i.test(a.properties?.href ?? "")) return;
        const before = kids[i - 1];
        const after = kids[i + 1];
        const bare = isBareLink(textOf(a));
        const announced = bare && before?.type === "text" && /:\s*$/.test(before.value);
        if (before && !(before.type === "text" && /\n\s*$/.test(before.value)) && !announced) return;
        if (after && !(after.type === "text" && /^\s*(\n|$)/.test(after.value))) return;
        let title = bare ? "" : textOf(a).trim();
        if (announced) {
          const text = before.value.trimEnd();
          const cut = text.lastIndexOf("\n") + 1;
          const line = text.slice(cut);
          // La ligne est entière (rien en gras ou en lien avant elle) et assez courte pour un titre.
          if ((cut || i === 1) && line.length <= 80) {
            title = linkTitle(line);
            before.value = text.slice(0, cut).trimEnd();
          }
        }
        if (after) after.value = after.value.replace(/^\s*\n/, "");
        a.properties = { ...a.properties, dataCard: title || "auto" };
      });
    }
  };
}
