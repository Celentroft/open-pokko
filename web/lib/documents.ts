import { t } from "@/lib/i18n";

// Les documents confiés aux Poks : ce que le navigateur et le serveur partagent.
export const MAX_DOCUMENT_BYTES = 30 * 1024 * 1024;
export const READABLE = /\.(pdf|docx|pptx|odt|txt|md|markdown|csv|tsv|json|ya?ml|html?|rtf|tex|log|srt|vtt|xml|ini|conf|toml|sql|py|js|ts|tsx|jsx|css|java|c|h|cpp|cs|go|rs|rb|php|sh)$/i;

export type Source = { id: string; name: string; page: number; paged: boolean; pages: number };

// L'endroit où ça se trouve : « p. 12 » dans un PDF, « partie 3 » dans un long texte, rien dans un texte court.
export const placeIn = (doc: { paged: boolean; pages: number }, page: number) => (doc.pages < 2 ? "" : doc.paged ? `p. ${page}` : t("partie {0}", page));

// « [Cours.pdf, p. 12] », avec des crochets ou des parenthèses : les modèles ne recopient pas toujours à l'identique.
const CITED = /[[(【]([^[\]()【】\n]{1,200})[\])】](?!\()/g;
const norm = (s: string) => s.normalize("NFC").toLowerCase().replace(/[«»"“”*_`\\]/g, "").replace(/\s+/g, " ").trim();

function findCited(inner: string, docs: Omit<Source, "page">[]) {
  const said = norm(inner.replace(/^sources?\s*:\s*/i, ""));
  const doc = docs.filter((d) => said.startsWith(norm(d.name))).sort((a, b) => b.name.length - a.name.length)[0];
  if (!doc) return null;
  const rest = said.slice(norm(doc.name).length);
  // Après le nom, seulement un numéro de page : « Notes » ne doit pas attraper « Notes de frais ».
  const match = rest.match(/^\s*(?:[,;:·-]?\s*(?:p|pp|page|pages|partie|part|parties)?\.?\s*(\d+)[\d\s,–-]*)?$/);
  if (!match) return null;
  const page = Number(match[1]) || 1;
  return page >= 1 && page <= doc.pages ? { ...doc, page } : null;
}

// Les sources citées dans une réponse, sans doublon.
export function citedSources(text: string, docs: Omit<Source, "page">[]): Source[] {
  const found = new Map<string, Source>();
  for (const [, inner] of text.matchAll(CITED)) {
    for (const part of inner.split(/\s*;\s*/)) {
      const source = findCited(part, docs);
      if (source) found.set(`${source.id}/${source.page}`, { id: source.id, name: source.name, page: source.page, paged: source.paged, pages: source.pages });
    }
  }
  return [...found.values()];
}

// Les mêmes, remplacées par un numéro qui ouvre le passage. Le code reste tel quel.
export function linkSources(text: string, sources: Source[]) {
  return text
    .split(/(```[\s\S]*?(?:```|$)|`[^`\n]*`)/)
    .map((piece, i) =>
      i % 2
        ? piece
        : piece.replace(CITED, (whole, inner) => {
            const numbers = inner.split(/\s*;\s*/).map((part) => {
              const source = findCited(part, sources);
              return source ? sources.findIndex((s) => s.id === source.id && s.page === source.page) : -1;
            });
            return numbers.every((n) => n >= 0) ? numbers.map((n) => `[${n + 1}](#source-${n})`).join(" ") : whole;
          }),
    )
    .join("");
}

// Ouvre un passage depuis n'importe où dans l'app (voir components/app/document-viewer.tsx).
export const openDocument = (id: string, page = 1, find = "") => window.dispatchEvent(new CustomEvent("pokko-document", { detail: { id, page, find } }));
