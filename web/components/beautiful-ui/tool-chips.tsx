"use client";

import { useState } from "react";
import { BookOpen, Globe, Blocks, MessagesSquare, ChevronDown, Clock, Send, Terminal, X } from "lucide-react";
import { Shimmer } from "./shimmer";
import { cn } from "@/lib/utils";
import { t } from "@/lib/i18n";

// Une icône par outil.
export const TOOL_ICONS = {
  web_search: Globe,
  read_page: BookOpen,
  discord_components: Blocks,
  ask_agent: MessagesSquare,
  send_notification: Send,
};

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
  const Icon = TOOL_ICONS[tool.name] ?? Terminal;
  return (
    <div style={{ animation: "fade-up 300ms var(--ease-out) both" }}>
      <button
        type="button"
        aria-expanded={open}
        disabled={tool.running}
        onClick={() => setOpen(!open)}
        className="group/row -mx-1 flex min-h-8 w-[calc(100%+8px)] min-w-0 items-center gap-2 rounded-control px-1 text-left transition-colors duration-100 enabled:hover:bg-hover-2"
      >
        <span className={cn("relative grid size-4 shrink-0 place-items-center", state === "failed" ? "text-red" : "text-ink-3")}>
          {tool.running ? (
            <span className="size-3 animate-spin rounded-full border-[1.5px] border-line-strong border-t-ink-2" />
          ) : (
            <>
              <Icon size={14} className={cn("transition-opacity duration-100 group-hover/row:opacity-0", open && "opacity-0")} />
              <ChevronDown size={12} className={cn("absolute transition-[opacity,transform] duration-150 group-hover/row:opacity-100", open ? "opacity-100" : "-rotate-90 opacity-0")} />
            </>
          )}
        </span>
        <span className="shrink-0 text-ui font-medium text-ink">{tool.running ? <Shimmer>{tool.label}</Shimmer> : tool.label}</span>
        {tool.chip && (
          <span className="inline-flex h-5 min-w-0 items-center rounded-chip bg-field px-1.5 text-micro text-ink-2 shadow-hairline">
            <span className="truncate">{tool.chip}</span>
          </span>
        )}
        {STATE_NOTE[state] && (
          <span className={cn("ml-auto inline-flex shrink-0 items-center gap-1 pl-2 text-micro font-medium", STATE_TONE[state])}>
            {state === "pending" && <Clock size={12} />}
            {state === "failed" && <X size={12} />}
            {STATE_NOTE[state]}
          </span>
        )}
      </button>
      <div className="grid transition-[grid-template-rows,opacity] duration-300" style={{ gridTemplateRows: open ? "1fr" : "0fr", opacity: open ? 1 : 0 }}>
        <div className="min-h-0 overflow-hidden">
          <div className="mb-1 ml-2 mt-0.5 flex flex-col gap-0.5 border-l border-line py-0.5 pl-3.5">
            {tool.lines?.map((line, i) => (
              <span key={i} className={cn("text-caption leading-[1.6] tabular-nums", state === "failed" ? "text-red" : "text-ink-2")}>{line}</span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

// Appels d'outils en lignes compactes. Avec un seul appel, la ligne est montrée directement.
export function ToolChips({ tools, approvals }: { tools?: any; approvals?: any }) {
  const [open, setOpen] = useState(true);
  if (tools.length === 1) {
    return (
      <div className="bui w-full">
        <Row tool={tools[0]} approvals={approvals} />
      </div>
    );
  }
  return (
    <div className="bui w-full">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="-mx-1.5 flex min-h-7 w-fit items-center gap-1.5 rounded-control px-1.5 text-ui text-ink-2 transition-colors duration-100 hover:bg-hover-2">
        <ChevronDown size={12} className={cn("transition-transform duration-200", !open && "-rotate-90")} />
        <span className="tabular-nums">{tools.length} {t("appels d’outils")}</span>
      </button>
      <div className="grid transition-[grid-template-rows,opacity] duration-300" style={{ gridTemplateRows: open ? "1fr" : "0fr", opacity: open ? 1 : 0 }}>
        <div className="-mx-1 overflow-hidden px-1.5 pb-1">
          <div className="mt-1 flex flex-col">
            {tools.map((tool, i) => <Row key={i} tool={tool} approvals={approvals} />)}
          </div>
        </div>
      </div>
    </div>
  );
}
