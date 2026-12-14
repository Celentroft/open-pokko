"use client";

import { useMemo, useState } from "react";
import { Check, ChevronDown } from "lucide-react";
import { Command, CommandEmpty, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { t } from "@/lib/i18n";

const LIMIT = 100;

type Option = { value: string; label: string; hint?: string; lead?: React.ReactNode };

// Liste déroulante avec recherche (Popover + Command), pour les longues listes (modèles d'IA).
// `lead` : icône affichée avant le libellé.
export function Combobox({ id, value, onChange, options, placeholder = t("Choisir…"), searchLabel = t("Rechercher"), disabled, className, invalid, hideHint }: { id?: string; value?: string; onChange?: (value: string) => void; options: Option[]; placeholder?: string; searchLabel?: string; disabled?: boolean; className?: string; invalid?: boolean; hideHint?: boolean }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const found = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? options.filter((o) => `${o.label} ${o.hint ?? ""}`.toLowerCase().includes(q)) : options;
  }, [options, query]);
  const current = options.find((o) => o.value === value);

  return (
    // `modal` : sans lui, la molette ne défile pas quand la liste s'ouvre dans un dialogue.
    <Popover
      modal
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        setQuery("");
      }}
    >
      <PopoverTrigger asChild>
        <button
          id={id}
          type="button"
          role="combobox"
          aria-expanded={open}
          aria-invalid={invalid || undefined}
          disabled={disabled}
          className={cn("field flex items-center gap-2 pr-2.5 text-left", className)}
        >
          {current?.lead}
          <span className={cn("min-w-0 flex-1 truncate", !current && "text-ink-3")}>{current?.label ?? placeholder}</span>
          {current?.hint && !hideHint && <span className="max-w-[40%] truncate text-caption text-ink-3">{current.hint}</span>}
          <ChevronDown size={14} className={cn("shrink-0 text-ink-3 transition-transform duration-150", open && "rotate-180")} />
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-(--radix-popover-trigger-width) min-w-[260px]">
        <Command shouldFilter={false} defaultValue={value || "default"} label={searchLabel}>
          {options.length > 8 && <CommandInput value={query} onValueChange={setQuery} placeholder={searchLabel} aria-label={searchLabel} />}
          <CommandList className="max-h-64">
            <CommandEmpty>{t("Aucun résultat pour «")} {query} »</CommandEmpty>
            {found.slice(0, LIMIT).map((o) => (
              <CommandItem
                key={o.value}
                // cmdk ignore une valeur vide (« Par défaut »).
                value={o.value || "default"}
                onSelect={() => {
                  onChange?.(o.value);
                  setOpen(false);
                }}
              >
                {o.lead}
                <span className="min-w-0 flex-1 truncate">{o.label}</span>
                {o.hint && <span className="max-w-[45%] truncate text-micro tabular-nums text-ink-3">{o.hint}</span>}
                <Check size={14} className={cn("text-foreground", o.value !== value && "invisible")} />
              </CommandItem>
            ))}
            {found.length > LIMIT && <p className="px-2 py-2 text-center text-micro text-ink-3">{found.length - LIMIT} {t("autres : affine la recherche.")}</p>}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
