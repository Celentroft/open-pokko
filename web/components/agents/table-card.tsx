"use client";

import { useMemo, useState } from "react";
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, Download, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tip } from "@/components/ui/tip";
import { language, t } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { filterRows, numericColumns, sortRows, toCsv, type Cell } from "@/lib/table";

export type TableData = { title: string; columns: string[]; rows: Cell[][] };

const PAGE = 10;

// « +1,24 % » en vert, « −0,62 % » en rouge, comme dans les tableaux du texte.
const tone = (cell: Cell) => {
  const value = String(cell ?? "").trim();
  if (!/%$/.test(value)) return null;
  return /^\+\s?\d/.test(value) ? "up" : /^[−-]\s?\d/.test(value) ? "down" : null;
};

// Un tableau demandé par un Pok : on trie en cliquant une colonne, on cherche, on tourne les pages, on exporte.
export function TableCard({ table }: { table: TableData }) {
  const { title, columns, rows } = table;
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<{ column: number; descending: boolean } | null>(null);
  const [page, setPage] = useState(0);
  const numeric = useMemo(() => numericColumns(columns, rows), [columns, rows]);
  const shown = useMemo(() => {
    const found = filterRows(rows, query);
    return sort ? sortRows(found, sort.column, numeric[sort.column], sort.descending, language()) : found;
  }, [rows, query, sort, numeric]);
  const pages = Math.max(1, Math.ceil(shown.length / PAGE));
  const current = Math.min(page, pages - 1);
  const visible = shown.slice(current * PAGE, (current + 1) * PAGE);

  // Un clic trie dans un sens, le suivant dans l'autre, le troisième remet l'ordre d'origine.
  const order = (column: number) => {
    setPage(0);
    setSort((s) => (s?.column !== column ? { column, descending: numeric[column] } : s.descending === numeric[column] ? { column, descending: !numeric[column] } : null));
  };
  const download = () => {
    const csv = `﻿${toCsv(columns, shown, language() === "fr" ? ";" : ",")}`;
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    link.download = `${title.replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "").slice(0, 60) || "tableau"}.csv`;
    link.click();
    URL.revokeObjectURL(link.href);
  };
  const searchable = rows.length > PAGE;

  return (
    <figure className="my-1.5 w-full rounded-card border border-border bg-surface p-4" style={{ animation: "fade-up 320ms var(--ease-out) both" }}>
      <div className="flex items-start justify-between gap-3">
        <figcaption className="text-ui font-semibold">{title}</figcaption>
        <Tip label={t("Télécharger en CSV")}>
          <Button variant="ghost" icon aria-label={t("Télécharger en CSV")} onClick={download} className="-mr-1.5 -mt-1.5 size-8"><Download size={16} /></Button>
        </Tip>
      </div>
      {searchable && (
        <label className="mt-2 flex h-8 items-center gap-2 rounded-control border border-border px-2.5 text-caption text-ink-3 focus-within:border-border-strong">
          <Search size={14} aria-hidden />
          <input value={query} onChange={(e) => { setQuery(e.target.value); setPage(0); }} placeholder={t("Chercher dans le tableau")} aria-label={t("Chercher dans le tableau")} className="min-w-0 flex-1 bg-transparent text-foreground outline-none placeholder:text-ink-3" />
        </label>
      )}
      <div className="markdown mt-2 overflow-x-auto">
        <table className="w-full">
          <thead>
            <tr>
              {columns.map((name, c) => (
                <th key={c} aria-sort={sort?.column === c ? (sort.descending ? "descending" : "ascending") : "none"} className={cn(numeric[c] && "text-right")}>
                  <button type="button" onClick={() => order(c)} className={cn("inline-flex items-center gap-1 rounded-control hover:text-foreground", numeric[c] && "flex-row-reverse")}>
                    {name}
                    {sort?.column === c && (sort.descending ? <ArrowDown size={12} aria-hidden /> : <ArrowUp size={12} aria-hidden />)}
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {visible.map((row, r) => (
              <tr key={r}>
                {columns.map((_, c) => {
                  const cell = row[c] ?? null;
                  const color = tone(cell);
                  return (
                    <td key={c} className={cn(numeric[c] && "text-right tabular-nums", color ?? undefined)}>
                      {color === "up" ? "▲ " : color === "down" ? "▼ " : ""}
                      {typeof cell === "number" ? cell.toLocaleString(language(), { maximumFractionDigits: 6 }) : cell}
                    </td>
                  );
                })}
              </tr>
            ))}
            {!visible.length && <tr><td colSpan={columns.length} className="text-ink-3">{t("Aucune ligne ne correspond.")}</td></tr>}
          </tbody>
        </table>
      </div>
      {(pages > 1 || query) && (
        <div className="mt-1 flex items-center justify-between gap-2 text-caption text-ink-3">
          <span>{shown.length === rows.length ? `${rows.length} ${t("lignes")}` : `${shown.length} / ${rows.length} ${t("lignes")}`}</span>
          {pages > 1 && (
            <span className="flex items-center gap-1">
              <Button variant="ghost" icon aria-label={t("Page précédente")} disabled={current === 0} onClick={() => setPage(current - 1)} className="size-7"><ChevronLeft size={15} /></Button>
              <span className="tabular-nums">{current + 1} / {pages}</span>
              <Button variant="ghost" icon aria-label={t("Page suivante")} disabled={current >= pages - 1} onClick={() => setPage(current + 1)} className="size-7"><ChevronRight size={15} /></Button>
            </span>
          )}
        </div>
      )}
    </figure>
  );
}
