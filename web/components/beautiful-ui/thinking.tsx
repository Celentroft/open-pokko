"use client";

import { useState } from "react";
import { Brain, ChevronDown } from "lucide-react";
import { Shimmer } from "./shimmer";
import { cn } from "@/lib/utils";
import { t } from "@/lib/i18n";

// Trace de réflexion dépliable : ouverte pendant que le modèle réfléchit, repliée ensuite.
export function Thinking({ text, working, ms }: { text?: any; working?: any; ms?: any }) {
  const [manual, setManual] = useState(null);
  const expanded = manual ?? working;
  const seconds = ms ? Math.max(1, Math.round(ms / 1000)) : null;

  return (
    <div className="bui flex w-full flex-col">
      <button
        type="button"
        aria-expanded={expanded}
        onClick={() => setManual(!expanded)}
        className="-mx-1.5 flex min-h-8 w-fit items-center gap-2 rounded-control px-1.5 transition-colors duration-100 hover:bg-hover-2"
      >
        <Brain size={16} className={working ? "text-ink-2" : "text-ink-3"} />
        {working ? (
          <Shimmer className="text-ui font-medium">{t("Réflexion")}</Shimmer>
        ) : (
          <span className="text-ui font-medium text-ink-2">{seconds ? t("A réfléchi pendant {0} s", seconds) : t("Réflexion")}</span>
        )}
        <ChevronDown size={14} className={cn("text-ink-3 transition-transform duration-300", expanded && "rotate-180")} />
      </button>
      <div className="grid transition-[grid-template-rows,opacity] duration-300 ease-[var(--ease-out)]" style={{ gridTemplateRows: expanded ? "1fr" : "0fr", opacity: expanded ? 1 : 0 }}>
        <div className="overflow-hidden">
          <div className="ml-[7px] mt-1 border-l border-line py-1 pl-4">
            <p className="max-h-56 overflow-y-auto whitespace-pre-wrap text-ui leading-relaxed text-ink-2">{text.trim()}</p>
          </div>
        </div>
      </div>
    </div>
  );
}
