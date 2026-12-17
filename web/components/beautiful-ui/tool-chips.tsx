"use client";

import { useState } from "react";
import { usePref } from "@/lib/hooks";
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

// Les outils utilisés : une ligne discrète « 2 étapes · Lire un mail, … › », dépliable.
// Pendant l'exécution, l'étape en cours s'anime ; un échec ou une validation en attente reste déplié.
export function ToolChips({ tools, approvals }: { tools?: any; approvals?: any }) {
  const [chosen, setOpen] = useState<boolean | null>(null);
  const running = tools.findLast((tool) => tool.running);
  const states = tools.map((tool) => toolState(tool, approvals));
  const failed = states.filter((s) => s === "failed").length;
  const waiting = states.includes("pending");
  const [unfold] = usePref("pokko-steps-open", false);
  const open = chosen ?? (waiting || unfold);
  const names = [...new Set(tools.map((tool) => t(tool.label)))];
  return (
    <div className="bui min-w-0 max-w-full text-ui">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex min-h-6 max-w-full items-center gap-1.5 rounded-chip text-left text-caption text-ink-3 hover:text-foreground">
        {running ? (
          <>
            <LoaderCircle size={13} className="shrink-0 animate-spin" />
            <Shimmer className="truncate font-medium">{t(running.label)}…</Shimmer>
            {tools.length > 1 && <span className="shrink-0 tabular-nums">{tools.length}</span>}
          </>
        ) : (
          <>
            <span className="shrink-0 font-medium text-ink-2">{tools.length > 1 ? t("{0} étapes", tools.length) : t("1 étape")}</span>
            <span className="min-w-0 truncate">· {names.join(", ")}</span>
            {failed > 0 && <span className="shrink-0 text-red">· {failed > 1 ? t("{0} échecs", failed) : t("1 échec")}</span>}
            {waiting && <span className="shrink-0 text-warning">· {t("À valider")}</span>}
          </>
        )}
        <ChevronDown size={13} className={cn("shrink-0 -rotate-90 transition-transform duration-200", open && "rotate-0")} />
      </button>
      {open && (
        <ul className="mt-1.5 flex flex-col gap-0.5 rounded-[12px] bg-surface/70 px-3 py-2 ring-1 ring-border" style={{ animation: "fade-up 200ms var(--ease-out) both" }}>
          {tools.map((tool, i) => <Row key={i} tool={tool} approvals={approvals} />)}
        </ul>
      )}
    </div>
  );
}
