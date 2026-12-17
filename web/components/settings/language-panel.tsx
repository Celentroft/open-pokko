"use client";

import { Check } from "lucide-react";
import { LANGUAGES, language, setLanguage, t } from "@/lib/i18n";
import { cn } from "@/lib/utils";

export function LanguagePanel() {
  return (
    <div className="flex flex-col gap-4">
      <p className="text-caption text-muted-foreground">{t("Celle de l’interface. Tes Poks répondent dans la langue de ton message.")}</p>
      <ul className="grid gap-2 sm:grid-cols-2 max-sm:gap-0 max-sm:overflow-hidden max-sm:rounded-[16px] max-sm:bg-surface max-sm:ring-1 max-sm:ring-border" role="radiogroup" aria-label={t("Langue")}>
        {LANGUAGES.map((l) => {
          const on = l.id === language();
          return (
            <li key={l.id} className="max-sm:not-first:border-t max-sm:not-first:border-border">
              <button
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => !on && setLanguage(l.id)}
                className={cn("flex w-full items-center gap-3 rounded-card border px-4 py-3 text-left font-medium hover:bg-accent/40 max-sm:rounded-none max-sm:border-0", on ? "border-foreground/40" : "border-border")}
              >
                <span className="flex-1">{l.label}</span>
                {on && <Check size={18} className="text-foreground" />}
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
