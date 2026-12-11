"use client";

import { useCallback, useId, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, Search } from "lucide-react";
import { Floating, useDismiss } from "@/components/ui/floating";
import { cn } from "@/lib/utils";
import { t } from "@/lib/i18n";

const LIMIT = 100;

// Liste déroulante avec recherche, pour les longues listes (modèles d'IA).
// options : [{ value, label, hint, lead }] — `lead` : icône affichée avant le libellé.
export function Combobox({ id, value, onChange, options, placeholder = t("Choisir…"), searchLabel = "Rechercher", disabled, className, invalid, hideHint }: { id?: any; value?: any; onChange?: (...args: any[]) => any; options?: any; placeholder?: any; searchLabel?: any; disabled?: any; className?: string; invalid?: any; hideHint?: any }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const anchor = useRef(null);
  const pop = useRef(null);
  const listId = useId();
  const searchable = options.length > 8;

  const found = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? options.filter((o) => `${o.label} ${o.hint ?? ""}`.toLowerCase().includes(q)) : options;
  }, [options, query]);
  const shown = found.slice(0, LIMIT);
  const current = options.find((o) => o.value === value);

  const close = useCallback((refocus?) => {
    setOpen(false);
    setQuery("");
    if (refocus) anchor.current?.focus();
  }, []);
  useDismiss(open, close, [anchor, pop]);

  function openList() {
    if (disabled) return;
    setActive(Math.max(0, options.findIndex((o) => o.value === value)));
    setOpen(true);
  }

  function pick(o) {
    onChange(o.value);
    close(true);
  }

  function onKeyDown(e) {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!open) return openList();
      const next = Math.max(0, Math.min(shown.length - 1, active + (e.key === "ArrowDown" ? 1 : -1)));
      setActive(next);
      pop.current?.querySelector(`[data-index="${next}"]`)?.scrollIntoView({ block: "nearest" });
    } else if (e.key === "Enter" && open) {
      e.preventDefault();
      if (shown[active]) pick(shown[active]);
    }
  }

  return (
    <>
      <button
        ref={anchor}
        id={id}
        type="button"
        role="combobox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-haspopup="listbox"
        aria-invalid={invalid || undefined}
        disabled={disabled}
        onClick={() => (open ? close() : openList())}
        onKeyDown={onKeyDown}
        className={cn("field flex items-center gap-2 pr-2.5 text-left", className)}
      >
        {current?.lead}
        <span className={cn("min-w-0 flex-1 truncate", !current && "text-ink-3")}>{current?.label ?? placeholder}</span>
        {current?.hint && !hideHint && <span className="max-w-[40%] truncate text-caption text-ink-3">{current.hint}</span>}
        <ChevronDown size={14} className={cn("shrink-0 text-ink-3 transition-transform duration-150", open && "rotate-180")} />
      </button>
      {open && (
        <Floating anchor={anchor} matchWidth={260} offset={4}>
          <div ref={pop} className="overflow-hidden rounded-card bg-surface shadow-raised" style={{ animation: "pop-in 140ms var(--ease-out) both" }}>
            {searchable && (
              <div className="flex items-center gap-2 border-b border-border px-3">
                <Search size={14} className="text-ink-3" />
                <input
                  autoFocus
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setActive(0);
                  }}
                  onKeyDown={onKeyDown}
                  placeholder={searchLabel}
                  aria-label={searchLabel}
                  aria-controls={listId}
                  aria-activedescendant={shown[active] ? `${listId}-${active}` : undefined}
                  className="h-10 w-full bg-transparent text-ui outline-none"
                />
              </div>
            )}
            <div id={listId} role="listbox" className="max-h-64 overflow-y-auto p-1">
              {shown.map((o, i) => (
                <div
                  key={o.value}
                  id={`${listId}-${i}`}
                  data-index={i}
                  role="option"
                  aria-selected={o.value === value}
                  onMouseEnter={() => setActive(i)}
                  onClick={() => pick(o)}
                  className={cn("flex h-9 cursor-pointer items-center gap-2.5 rounded-chip px-2 text-ui", i === active && "bg-accent")}
                >
                  {o.lead}
                  <span className="min-w-0 flex-1 truncate">{o.label}</span>
                  {o.hint && <span className="max-w-[45%] truncate text-micro tabular-nums text-ink-3">{o.hint}</span>}
                  <Check size={14} className={cn("shrink-0 text-brand-text", o.value !== value && "invisible")} />
                </div>
              ))}
              {!shown.length && <div className="px-2 py-3 text-center text-ui text-ink-3">{t("Aucun résultat pour «")} {query} »</div>}
              {found.length > LIMIT && <div className="px-2 py-2 text-center text-micro text-ink-3">{found.length - LIMIT} {t("autres : affine la recherche.")}</div>}
            </div>
          </div>
        </Floating>
      )}
    </>
  );
}
