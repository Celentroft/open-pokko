"use client";

import { useState } from "react";
import { BookOpen, ChevronDown, FileText, Globe, NotebookPen } from "lucide-react";
import { Marked } from "@/components/app/document-viewer";
import { openDocument, placeIn } from "@/lib/documents";
import { t } from "@/lib/i18n";
import { cn } from "@/lib/utils";

// Ce que montrent d'eux-mêmes les outils de documents (lib/server/documents.ts) : les passages trouvés
// par search_documents, et les pages lues par read_document. Un clic ouvre le document à la bonne page.

type Doc = { id: string; name: string; kind: "file" | "page" | "note"; paged: boolean; pages: number };
type Passage = Doc & { page: number; text: string; share: number };

const KIND = {
  file: { icon: FileText, color: "var(--chart-1)" },
  page: { icon: Globe, color: "var(--chart-3)" },
  note: { icon: NotebookPen, color: "var(--chart-4)" },
};

function DocIcon({ kind, size = 30 }: { kind: Doc["kind"]; size?: number }) {
  const { icon: Icon, color } = KIND[kind] ?? KIND.file;
  return (
    <span className="grid shrink-0 place-items-center rounded-[9px]" style={{ width: size, height: size, color, background: `color-mix(in oklab, ${color} 16%, transparent)` }} aria-hidden>
      <Icon size={Math.round(size * 0.52)} />
    </span>
  );
}

// La pertinence d'un passage : quatre petits traits, pleins selon la part de la question qu'il couvre.
function Fit({ share }: { share: number }) {
  const full = Math.max(1, Math.round(share * 4));
  return (
    <span className="flex items-end gap-0.5" role="img" aria-label={t("Pertinence {0} sur 4", full)}>
      {[0, 1, 2, 3].map((i) => (
        <i key={i} className={cn("card-rise w-[3px] rounded-full", i < full ? "bg-brand" : "bg-border-strong")} style={{ height: 5 + i * 2.5, animationDelay: `${200 + i * 60}ms` }} />
      ))}
    </span>
  );
}

export function PassagesCard({ passages }: { passages: { query: string; items: Passage[] } }) {
  const [opened, setOpened] = useState<number | null>(null);
  const items = passages.items ?? [];
  if (!items.length) return null;
  const docs = new Set(items.map((p) => p.id)).size;
  return (
    <figure className="my-1.5 w-full overflow-hidden rounded-card border border-border bg-surface" style={{ animation: "fade-up 320ms var(--ease-out) both" }}>
      <div className="flex items-start gap-3 px-4 pb-2.5 pt-3.5">
        <div className="min-w-0 flex-1">
          <div className="text-ui font-semibold">{t("Dans tes documents")}</div>
          <div className="truncate text-caption text-ink-3">
            {passages.query && <>{t("« {0} »", passages.query)} · </>}
            {items.length > 1 ? t("{0} passages", items.length) : t("1 passage")} · {docs > 1 ? t("{0} documents", docs) : t("1 document")}
          </div>
        </div>
      </div>
      <ul className="border-t border-border">
        {items.map((p, i) => {
          const place = placeIn(p, p.page);
          const open = opened === i;
          return (
            <li key={i} className={cn("card-rise border-b border-border last:border-b-0 transition-colors", open && "bg-accent/30")} style={{ animationDelay: `${i * 50}ms` }}>
              <div className="group flex items-start gap-3 px-4 py-2.5">
                <DocIcon kind={p.kind} />
                <div className="min-w-0 flex-1">
                  <button type="button" onClick={() => openDocument(p.id, p.page, passages.query)} className="tap flex w-full min-w-0 items-center gap-2 text-left">
                    <span className="min-w-0 truncate font-medium group-hover:underline">{p.name}</span>
                    {place && <span className="shrink-0 rounded-full bg-muted px-1.5 text-micro tabular-nums text-ink-2">{place}</span>}
                    <span className="ml-auto shrink-0"><Fit share={p.share} /></span>
                  </button>
                  <button type="button" onClick={() => setOpened(open ? null : i)} aria-expanded={open} className="mt-0.5 block w-full text-left">
                    <span className={cn("block text-caption leading-relaxed text-ink-2 transition-[max-height] duration-300", open ? "max-h-96" : "line-clamp-2 max-h-12")}>
                      <Marked text={p.text} find={passages.query} />
                    </span>
                    <span className="mt-0.5 inline-flex items-center gap-1 text-micro font-medium text-ink-3 hover:text-foreground">
                      {open ? t("Moins") : t("Tout le passage")}
                      <ChevronDown size={11} className={cn("transition-transform duration-300", open && "rotate-180")} aria-hidden />
                    </span>
                  </button>
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </figure>
  );
}

// Les pages lues d'un document : une frise, les pages lues pleines ; un clic ouvre une page.
export function ReadingCard({ reading }: { reading: Doc & { from: number; to: number } }) {
  const [hover, setHover] = useState<number | null>(null);
  const { pages, from, to } = reading;
  // Au-delà de 60 pages, une case vaut plusieurs pages.
  const cells = Math.min(pages, 60);
  const per = pages / cells;
  const pageOf = (cell: number) => Math.min(pages, Math.floor(cell * per) + 1);
  const read = (cell: number) => {
    const first = Math.floor(cell * per) + 1;
    const last = Math.floor((cell + 1) * per);
    return last >= from && first <= to;
  };
  const shown = hover !== null ? pageOf(hover) : null;
  const percent = Math.round(((to - from + 1) / pages) * 100);
  return (
    <figure className="my-1.5 w-full max-w-md rounded-card border border-border bg-surface p-3.5" style={{ animation: "fade-up 320ms var(--ease-out) both" }}>
      <button type="button" onClick={() => openDocument(reading.id, from)} className="group flex w-full items-center gap-3 text-left">
        <DocIcon kind={reading.kind} size={34} />
        <span className="min-w-0 flex-1">
          <span className="block truncate font-medium group-hover:underline">{reading.name}</span>
          <span className="block text-caption tabular-nums text-ink-3">
            {from === to ? t("Lu : {0}", placeIn(reading, from)) : t("Lu : {0} à {1}", placeIn(reading, from), placeIn(reading, to).replace(/^p\. /, ""))} · {t("{0} sur {1}", percent + " %", pages)}
          </span>
        </span>
        <BookOpen size={16} className="shrink-0 text-ink-3 transition-transform group-hover:scale-110" aria-hidden />
      </button>
      <div className="mt-3 flex h-7 touch:h-10 items-stretch" onPointerLeave={() => setHover(null)} role="group" aria-label={t("Pages")}>
        {Array.from({ length: cells }, (_, i) => (
          <button
            key={i}
            type="button"
            onPointerEnter={() => setHover(i)}
            onFocus={() => setHover(i)}
            onBlur={() => setHover(null)}
            onClick={() => openDocument(reading.id, pageOf(i))}
            aria-label={placeIn(reading, pageOf(i)) || t("Page {0}", pageOf(i))}
            className="flex min-w-0 flex-1 items-end px-px"
          >
            {/* Toute la hauteur se touche, même sous une petite barre. */}
            <span
              className={cn("bar-up w-full rounded-[2px] transition-[height,background-color] duration-200", read(i) ? "bg-brand" : hover === i ? "bg-ink-3" : "bg-border-strong", hover === i ? "h-7" : read(i) ? "h-5" : "h-3")}
              style={{ animationDelay: `${i * 8}ms` }}
            />
          </button>
        ))}
      </div>
      <p className="mt-1.5 h-4 text-micro tabular-nums text-ink-3">{shown !== null ? t("Ouvrir {0}", placeIn(reading, shown) || t("Page {0}", shown)) : t("Touche une page pour l'ouvrir")}</p>
    </figure>
  );
}
