"use client";

import { createContext, useContext, useState } from "react";
import { LoaderCircle, Undo2 } from "lucide-react";
import { AgentAvatar } from "@/components/agents/agent-avatar";
import { useToast } from "@/components/ui/feedback";
import { Tip } from "@/components/ui/tip";
import { api } from "@/lib/client";
import { clock, dayLabel } from "@/lib/format";
import { fromServer, t } from "@/lib/i18n";
import { cn } from "@/lib/utils";

// Ce que les Poks ont fait ces 7 derniers jours (lib/server/deeds.ts), et de quoi le défaire.
export type Deed = { id: number; agentId: string; label: string; text: string; approvalId: string | null; time: number; undoable: boolean; undone: boolean; note: string | null; files: boolean };
export const DeedsContext = createContext<{ deeds: Deed[]; changed: () => Promise<void> }>({ deeds: [], changed: async () => {} });
export const useDeeds = () => useContext(DeedsContext).deeds;

// « Défaire », puis « Défait ». Rien si l'action ne se défait pas.
export function UndoButton({ deed, className }: { deed?: Deed; className?: string }) {
  const { changed } = useContext(DeedsContext);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  if (deed?.undone) return <span className={cn("text-caption text-ink-3", className)}>{deed.note ? t("Défait en partie") : t("Défait")}</span>;
  if (!deed?.undoable) return null;
  async function undo() {
    setBusy(true);
    try {
      const { note } = await api(`deeds/${deed.id}`, "POST");
      if (note) toast(t("Défait en partie"), { tone: "info", detail: fromServer(note), duration: 8000 });
    } catch (e) {
      toast(t("Impossible de défaire"), { tone: "error", detail: e.message });
    }
    await changed();
    setBusy(false);
  }
  return (
    <button type="button" disabled={busy} onClick={undo} aria-label={t("Défaire : {0}", fromServer(deed.text))} className={cn("inline-flex min-h-7 shrink-0 items-center gap-1 rounded-full border border-border px-2.5 text-caption font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground disabled:opacity-60 pointer-coarse:min-h-9 pointer-coarse:px-3", className)}>
      {busy ? <LoaderCircle size={12} className="animate-spin" aria-hidden /> : <Undo2 size={12} aria-hidden />} {t("Défaire")}
    </button>
  );
}

// Le journal de l'accueil : qui a fait quoi, quand.
export function Journal({ agents, onOpen }: { agents: any[]; onOpen: (id: string) => void }) {
  const deeds = useDeeds().filter((d) => agents.some((a) => a.id === d.agentId));
  if (!deeds.length) return <p className="px-3 py-10 text-center text-caption text-ink-3">{t("Ce que tes Poks font pour toi s’écrira ici. Tu pourras le défaire.")}</p>;
  return (
    <ul className="mt-2 flex flex-col">
      {deeds.map((d, i) => {
        const pok = agents.find((a) => a.id === d.agentId);
        return (
          <li key={d.id} className="animate-page flex items-center gap-3 rounded-[14px] px-2.5 py-2.5" style={{ animationDelay: `${Math.min(i, 8) * 35}ms` }}>
            <button type="button" onClick={() => onOpen(pok.id)} aria-label={t("Ouvrir {0}", pok.name)} className="shrink-0 rounded-full"><AgentAvatar agent={{ ...pok, paused: false, offline: null }} size={34} /></button>
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-1.5 text-caption">
                <span className="shrink-0 font-semibold">{pok.name}</span>
                <span className="truncate text-muted-foreground">{fromServer(d.label)}</span>
                <span className="ml-auto shrink-0 text-micro tabular-nums text-ink-3">{dayLabel(d.time) === t("Aujourd’hui") ? clock(d.time) : dayLabel(d.time)}</span>
              </span>
              <span className={cn("mt-0.5 line-clamp-2 text-caption text-muted-foreground", d.undone && "text-ink-3 line-through")}>{fromServer(d.text)}</span>
              {d.note && <span className="mt-0.5 block text-micro text-ink-3 [overflow-wrap:anywhere]">{fromServer(d.note)}</span>}
            </span>
            {d.undoable || d.undone ? <UndoButton deed={d} /> : <Tip label={t("Cette action ne se défait pas d’ici")}><span tabIndex={0} className="shrink-0 rounded-chip text-caption text-ink-3">{t("Définitif")}</span></Tip>}
          </li>
        );
      })}
    </ul>
  );
}
