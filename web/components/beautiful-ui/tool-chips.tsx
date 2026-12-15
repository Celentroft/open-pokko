"use client";

import { useState } from "react";
import { Check, ChevronDown, Clock, LoaderCircle, X } from "lucide-react";
import { Shimmer } from "./shimmer";
import { ConnectorLogo } from "@/components/app/connector-logo";
import { cn } from "@/lib/utils";
import { fromServer, t } from "@/lib/i18n";

// État affiché d'un appel : une action soumise à validation suit l'état de la demande.
export function toolState(tool, approvals = []) {
  if (tool.running) return "running";
  if (tool.ok === false) return "failed";
  if (tool.pending) {
    const approval = approvals.find((a) => a.id === tool.approvalId);
    return approval && approval.status !== "pending" ? approval.status : "pending";
  }
  return "done";
}

const STATE_NOTE = { pending: t("À valider"), approved: t("Approuvé"), rejected: t("Refusé"), failed: t("Échec") };
const STATE_TONE = { pending: "text-warning", approved: "text-success", rejected: "text-ink-3", failed: "text-red" };

function Row({ tool, approvals }: { tool?: any; approvals?: any }) {
  const [open, setOpen] = useState(false);
  const state = toolState(tool, approvals);
  // Une action validée garde son résultat ici, dans la ligne dépliable : plus besoin de le répéter sous la réponse.
  const result = tool.pending ? approvals.find((a) => a.id === tool.approvalId && a.status !== "pending")?.result : null;
  const lines = result ? [String(result)] : tool.lines?.length ? tool.lines : null;
  return (
    <li style={{ animation: "fade-up 260ms var(--ease-out) both" }}>
      <button
        type="button"
        aria-expanded={lines ? open : undefined}
        disabled={!lines}
        onClick={() => setOpen(!open)}
        className="flex min-h-6 max-w-full items-center gap-1.5 rounded-chip text-left enabled:hover:opacity-80"
      >
        <span className={cn("grid size-4 shrink-0 place-items-center", state === "failed" ? "text-red" : state === "pending" ? "text-warning" : "text-foreground")}>
          {tool.running ? <LoaderCircle size={13} className="animate-spin text-ink-3" /> : state === "failed" || state === "rejected" ? <X size={13} /> : state === "pending" ? <Clock size={13} /> : <Check size={13} strokeWidth={2.4} />}
        </span>
        <span className="shrink-0 font-medium">{t(tool.label)}</span>
        {tool.chip && (
          <>
            <span aria-hidden className="shrink-0 text-ink-3">→</span>
            {tool.logo && <ConnectorLogo id={tool.logo} size={16} />}
            <span className="min-w-0 truncate text-muted-foreground">{fromServer(tool.chip)}</span>
          </>
        )}
        {STATE_NOTE[state] && <span className={cn("shrink-0 text-caption", STATE_TONE[state])}>· {STATE_NOTE[state]}</span>}
      </button>
      {open && lines && (
        <div className="mb-1.5 ml-[7px] mt-1 flex max-h-56 flex-col gap-0.5 overflow-y-auto border-l border-border-strong pl-3.5">
          {lines.map((line, i) => (
            <span key={i} className={cn("text-caption tabular-nums [overflow-wrap:anywhere]", state === "failed" ? "text-red" : "text-muted-foreground")}>{fromServer(line)}</span>
          ))}
        </div>
      )}
    </li>
  );
}

// Les outils utilisés : une seule ligne animée pendant l'exécution, puis « ✓ Outil → résultat ».
// Au-delà de quatre, la liste terminée se replie derrière son résumé.
export function ToolChips({ tools, approvals }: { tools?: any; approvals?: any }) {
  const [chosen, setOpen] = useState<boolean | null>(null);
  const running = tools.findLast((tool) => tool.running);
  const many = tools.length > 4;
  const open = chosen ?? (!running && !many);
  const label = running ? (
    <Shimmer className="font-medium">{t(running.label)}…</Shimmer>
  ) : (
    <span className="font-medium">{t("{0} étapes", tools.length)}</span>
  );
  const toggle = running || many;
  return (
    <div className="bui bubble-pok min-w-0 text-ui">
      {toggle && (
        <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex min-h-6 items-center gap-2 rounded-chip text-left">
          {label}
          {running && tools.length > 1 && <span className="text-caption tabular-nums text-ink-3">{tools.length}</span>}
          <ChevronDown size={14} className={cn("text-ink-3 transition-transform duration-200", open && "rotate-180")} />
        </button>
      )}
      {(open || !toggle) && (
        <ul className={cn("flex flex-col gap-0.5", toggle && "mt-1")}>
          {tools.map((tool, i) => <Row key={i} tool={tool} approvals={approvals} />)}
        </ul>
      )}
    </div>
  );
}
