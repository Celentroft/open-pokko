"use client";

import { Check } from "lucide-react";
import { LANGUAGES, language, setLanguage, t } from "@/lib/i18n";
import { cn } from "@/lib/utils";

export function LanguagePanel() {
  return (
    <div className="flex flex-col gap-4">
      <p className="text-caption text-muted-foreground">{t("Celle de l’interface. Tes Poks répondent dans la langue de ton message.")}</p>
      <ul className="grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label={t("Langue")}>
        {LANGUAGES.map((l) => {
          const on = l.id === language();
          return (
            <li key={l.id}>
              <button
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => !on && setLanguage(l.id)}
                className={cn("flex w-full items-center gap-3 rounded-card border px-4 py-3 text-left font-medium hover:bg-accent/40", on ? "border-foreground/40" : "border-border")}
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
