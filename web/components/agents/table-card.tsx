"use client";

import { useMemo, useState } from "react";
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, Download, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tip } from "@/components/ui/tip";
import { language, t } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { filterRows, numberOf, numericColumns, sortRows, toCsv, type Cell } from "@/lib/table";
import { useTween } from "@/lib/use-tween";

export type TableData = { title: string; columns: string[]; rows: Cell[][] };

const PAGE = 10;

// « +1,24 % » en vert, « −0,62 % » en rouge, comme dans les tableaux du texte.
const tone = (cell: Cell) => {
  const value = String(cell ?? "").trim();
  if (!/%$/.test(value)) return null;
  return /^\+\s?\d/.test(value) ? "up" : /^[−-]\s?\d/.test(value) ? "down" : null;
};

// Les mots cherchés, surlignés dans une case (sans tenir compte des accents ni des majuscules).
function Marked({ text, query }: { text: string; query: string }) {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean).map((w) => w.normalize("NFD").replace(/[\u0300-\u036f]/g, ""));
  const flat = [...text].map((c) => c.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase());
  if (!words.length || flat.some((c) => c.length !== 1)) return <>{text}</>;
  const plain = flat.join("");
  const hit = new Array(text.length).fill(false);
  for (const w of words) for (let i = plain.indexOf(w); i >= 0; i = plain.indexOf(w, i + 1)) for (let k = i; k < i + w.length; k++) hit[k] = true;
  const parts: { text: string; on: boolean }[] = [];
  [...text].forEach((c, i) => (parts.at(-1)?.on === hit[i] ? (parts.at(-1).text += c) : parts.push({ text: c, on: hit[i] })));
  return <>{parts.map((p, i) => (p.on ? <mark key={i} className="rounded-[3px] bg-[color-mix(in_oklab,var(--chart-4)_45%,transparent)] px-px text-foreground">{p.text}</mark> : p.text))}</>;
}

function Lines({ value }: { value: number }) {
  return <>{Math.round(useTween(value))}</>;
}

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
  const [hoverColumn, setHoverColumn] = useState<number | null>(null);
  // Les colonnes de chiffres positifs ont une petite barre derrière chaque valeur.
  const peaks = useMemo(
    () => columns.map((_, c) => {
      if (!numeric[c] || rows.some((r) => tone(r[c] ?? null))) return 0;
      const values = rows.map((r) => numberOf(r[c] ?? null)).filter((v): v is number => v !== null);
      return values.length > 1 && values.every((v) => v >= 0) && new Set(values).size > 1 ? Math.max(...values) : 0;
    }),
    [columns, rows, numeric],
  );
  // Min, moyenne et max de la colonne de chiffres survolée (ou triée).
  const statColumn = hoverColumn !== null && numeric[hoverColumn] ? hoverColumn : sort && numeric[sort.column] ? sort.column : null;
  const stats = statColumn === null ? null : (() => {
    const values = shown.map((r) => numberOf(r[statColumn] ?? null)).filter((v): v is number => v !== null);
    if (values.length < 2) return null;
    const n = (v: number) => v.toLocaleString(language(), { maximumFractionDigits: 2 });
    return { name: columns[statColumn], min: n(Math.min(...values)), avg: n(values.reduce((a, b) => a + b, 0) / values.length), max: n(Math.max(...values)) };
  })();
  const replay = `${sort?.column}|${sort?.descending}|${current}|${query}`;

  return (
    <figure className="my-1.5 w-full rounded-card border border-border bg-surface p-4" style={{ animation: "fade-up 320ms var(--ease-out) both" }}>
      <div className="flex items-start justify-between gap-3">
        <figcaption className="text-ui font-semibold">{title}</figcaption>
        <Tip label={t("Télécharger en CSV")}>
          <Button variant="ghost" icon aria-label={t("Télécharger en CSV")} onClick={download} className="-mr-1.5 -mt-1.5 size-8"><Download size={16} /></Button>
        </Tip>
      </div>
      {searchable && (
        <label className="mt-2 flex h-8 touch:h-10 items-center gap-2 rounded-control border border-border px-2.5 text-caption text-ink-3 focus-within:border-border-strong">
          <Search size={14} aria-hidden />
          <input value={query} onChange={(e) => { setQuery(e.target.value); setPage(0); }} placeholder={t("Chercher dans le tableau")} aria-label={t("Chercher dans le tableau")} className="min-w-0 flex-1 bg-transparent text-foreground outline-none placeholder:text-ink-3" />
        </label>
      )}
      <div className="markdown mt-2 overflow-x-auto">
        <table className="w-full">
          <thead>
            <tr>
              {columns.map((name, c) => (
                <th key={c} onPointerEnter={(e) => e.pointerType === "mouse" && setHoverColumn(c)} onPointerLeave={() => setHoverColumn(null)} aria-sort={sort?.column === c ? (sort.descending ? "descending" : "ascending") : "none"} className={cn("transition-colors", numeric[c] && "text-right", hoverColumn === c && "bg-muted/60")}>
                  <button type="button" onClick={() => order(c)} className={cn("tap inline-flex items-center gap-1 rounded-control transition-transform hover:text-foreground active:scale-95", numeric[c] && "flex-row-reverse")}>
                    {name}
                    {sort?.column === c && <span key={String(sort.descending)} className="wx-in inline-flex">{sort.descending ? <ArrowDown size={12} aria-hidden /> : <ArrowUp size={12} aria-hidden />}</span>}
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {visible.map((row, r) => (
              <tr key={`${replay}-${r}`} className="card-rise transition-colors hover:bg-muted/40" style={{ animationDelay: `${r * 28}ms` }}>
                {columns.map((_, c) => {
                  const cell = row[c] ?? null;
                  const color = tone(cell);
                  const amount = peaks[c] ? numberOf(cell) : null;
                  return (
                    <td key={c} onPointerEnter={(e) => e.pointerType === "mouse" && setHoverColumn(c)} onPointerLeave={() => setHoverColumn(null)} className={cn("relative transition-colors", numeric[c] && "text-right tabular-nums", color ?? undefined, hoverColumn === c && "bg-muted/40")}>
                      {amount !== null && amount > 0 && (
                        <span aria-hidden className="table-bar pointer-events-none absolute bottom-1 left-1 h-[3px] rounded-full bg-[color-mix(in_oklab,var(--chart-1)_70%,transparent)]" style={{ width: `calc(${(amount / peaks[c]) * 100}% - 8px)`, animationDelay: `${120 + r * 28}ms` }} />
                      )}
                      <span className="relative">
                        {color === "up" ? "▲ " : color === "down" ? "▼ " : ""}
                        {typeof cell === "number" ? cell.toLocaleString(language(), { maximumFractionDigits: 6 }) : cell === null ? null : <Marked text={String(cell)} query={query} />}
                      </span>
                    </td>
                  );
                })}
              </tr>
            ))}
            {!visible.length && <tr><td colSpan={columns.length} className="text-ink-3">{t("Aucune ligne ne correspond.")}</td></tr>}
          </tbody>
        </table>
      </div>
      {stats && (
        <p key={stats.name} className="mt-1.5 flex flex-wrap gap-x-3 text-caption text-ink-3 tabular-nums" style={{ animation: "fade-up 200ms var(--ease-out) both" }}>
          <span className="font-medium text-foreground">{stats.name}</span>
          <span>{t("min {0}", stats.min)}</span>
          <span>{t("moyenne {0}", stats.avg)}</span>
          <span>{t("max {0}", stats.max)}</span>
        </p>
      )}
      {(pages > 1 || query) && (
        <div className="mt-1 flex items-center justify-between gap-2 text-caption text-ink-3">
          <span className="tabular-nums">{shown.length === rows.length ? <>{rows.length} {t("lignes")}</> : <><Lines value={shown.length} /> / {rows.length} {t("lignes")}</>}</span>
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
