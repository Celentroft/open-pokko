"use client";

import { useState } from "react";
import { Check, ChevronDown, Clock, LoaderCircle, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { t } from "@/lib/i18n";

// Lignes de tâches : en cours, à valider, terminée, refusée ou échouée ; détails dépliables.
export const TASK_STATES = {
  running: { label: t("En cours"), badge: "bg-accent text-muted-foreground", icon: null },
  pending: { label: t("À valider"), badge: "bg-warning-tint text-warning", dot: "bg-warning", icon: Clock },
  done: { label: t("Terminé"), badge: "bg-green-tint text-green", dot: "bg-green", icon: Check },
  approved: { label: t("Approuvé"), badge: "bg-green-tint text-green", dot: "bg-green", icon: Check },
  rejected: { label: t("Refusé"), badge: "bg-accent text-muted-foreground", dot: "bg-ink-3", icon: X },
  failed: { label: t("Échec"), badge: "bg-red-tint text-red", dot: "bg-red", icon: X },
};

function Badge({ status }: { status?: any }) {
  const s = TASK_STATES[status];
  if (status === "running") return <LoaderCircle size={20} className="animate-spin text-ink-3" aria-hidden />;
  const Icon = s.icon;
  return (
    <span className={cn("grid size-5 shrink-0 place-items-center rounded-full", s.dot, status === "rejected" ? "text-background" : "text-white")} style={{ animation: "pop-in 300ms var(--ease-out) both" }}>
      <Icon size={12} strokeWidth={3} aria-hidden />
    </span>
  );
}

export function TaskRows({ rows }: { rows?: any }) {
  const [openKeys, setOpenKeys] = useState({});
  return (
    <div className="bui flex w-full flex-col gap-2">
      {rows.map((row, i) => {
        const open = !!openKeys[row.key];
        const state = TASK_STATES[row.status];
        return (
          <div key={row.key} className="overflow-hidden rounded-card bg-surface shadow-card" style={{ animation: `fade-up 300ms var(--ease-out) ${i * 60}ms both` }}>
            <button
              type="button"
              aria-expanded={open}
              disabled={!row.details?.length}
              onClick={() => setOpenKeys({ ...openKeys, [row.key]: !open })}
              className="flex min-h-11 w-full items-center gap-2.5 px-3 text-left enabled:hover:bg-inset"
            >
              <span className="grid size-6 shrink-0 place-items-center"><Badge status={row.status} /></span>
              <span className="min-w-0 flex-1 truncate text-ui font-medium">{row.label}</span>
              {row.amount && <span className="text-caption tabular-nums text-ink-2">{row.amount}</span>}
              {row.status !== "running" && <span className={cn("badge", state.badge)}>{state.label}</span>}
              {row.details?.length > 0 && <ChevronDown size={14} className={cn("shrink-0 text-ink-3 transition-transform duration-200", open && "rotate-180")} />}
            </button>
            <div className="grid transition-[grid-template-rows,opacity] duration-300" style={{ gridTemplateRows: open ? "1fr" : "0fr", opacity: open ? 1 : 0 }}>
              <div className="overflow-hidden">
                <div className="mb-2.5 ml-[23px] flex flex-col gap-1 border-l border-line pl-[22px] pr-3">
                  {row.details?.map((d, j) => <span key={j} className="text-caption tabular-nums text-ink-2">{d}</span>)}
                </div>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
