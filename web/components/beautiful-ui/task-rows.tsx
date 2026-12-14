"use client";

import { useState } from "react";
import { Check, ChevronDown, Clock, LoaderCircle, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { fromServer, t } from "@/lib/i18n";

// Lignes de tâches : en cours, à valider, terminée, refusée ou échouée ; détails dépliables.
export const TASK_STATES = {
  running: { label: t("En cours"), tone: "", icon: null },
  pending: { label: t("À valider"), tone: "text-warning", icon: Clock },
  done: { label: t("Terminé"), tone: "text-foreground", icon: Check },
  approved: { label: t("Approuvé"), tone: "text-foreground", icon: Check },
  rejected: { label: t("Refusé"), tone: "text-ink-3", icon: X },
  failed: { label: t("Échec"), tone: "text-red", icon: X },
};

function Badge({ status }: { status?: any }) {
  const s = TASK_STATES[status];
  if (status === "running") return <LoaderCircle size={16} className="animate-spin text-ink-3" aria-hidden />;
  const Icon = s.icon;
  return (
    <Icon size={15} strokeWidth={2.4} className={s.tone} style={{ animation: "pop-in 300ms var(--ease-out) both" }} aria-hidden />
  );
}

export function TaskRows({ rows }: { rows?: any }) {
  const [openKeys, setOpenKeys] = useState({});
  return (
    <div className="bui flex w-full flex-col gap-1.5">
      {rows.map((row, i) => {
        const open = !!openKeys[row.key];
        const state = TASK_STATES[row.status];
        return (
          <div key={row.key} className="overflow-hidden rounded-control border border-border" style={{ animation: `fade-up 300ms var(--ease-out) ${i * 60}ms both` }}>
            <button
              type="button"
              aria-expanded={open}
              disabled={!row.details?.length}
              onClick={() => setOpenKeys({ ...openKeys, [row.key]: !open })}
              className="flex min-h-10 w-full items-center gap-2 px-2.5 text-left enabled:hover:bg-inset"
            >
              <span className="grid size-6 shrink-0 place-items-center"><Badge status={row.status} /></span>
              <span className="min-w-0 flex-1 truncate text-ui font-medium">{row.label}</span>
              {row.amount && <span className="text-caption tabular-nums text-ink-2">{row.amount}</span>}
              {!["running", "done"].includes(row.status) && <span className={cn("text-caption", state.tone)}>{state.label}</span>}
              {row.details?.length > 0 && <ChevronDown size={14} className={cn("shrink-0 text-ink-3 transition-transform duration-200", open && "rotate-180")} />}
            </button>
            <div className="grid transition-[grid-template-rows,opacity] duration-300" style={{ gridTemplateRows: open ? "1fr" : "0fr", opacity: open ? 1 : 0 }}>
              <div className="overflow-hidden">
                <div className="mb-2.5 ml-[23px] flex flex-col gap-1 border-l border-line pl-[22px] pr-3">
                  {row.details?.map((d, j) => <span key={j} className="text-caption tabular-nums text-ink-2">{fromServer(d)}</span>)}
                </div>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
