"use client";

import { useEffect, useState } from "react";
import { FileText } from "lucide-react";
import { AgentAvatar } from "@/components/agents/agent-avatar";
import { EmptyState } from "@/components/ui/empty-state";
import { useToast } from "@/components/ui/feedback";
import { Modal, ModalHeader } from "@/components/ui/modal";
import { offlineReason } from "@/lib/agents";
import { type Shared, sharing, takeShared } from "@/lib/share";
import { t } from "@/lib/i18n";

// On vient de partager quelque chose avec Open-Pokko : à quel Pok l'envoyer ?
// Rien ne part tout seul : le partage attend dans la zone de saisie, et l'utilisateur envoie lui-même.
export function ShareSheet({ agents, onPick }: { agents: any[]; onPick: (agent: any, shared: Shared) => void }) {
  const [shared, setShared] = useState<Shared | null>(null);
  const toast = useToast();

  useEffect(() => {
    async function look() {
      if (!sharing()) return;
      // L'adresse d'abord : recharger la page ne redemande pas.
      history.replaceState(null, "", "#/");
      const found = await takeShared().catch(() => null);
      if (found) setShared(found);
      else toast(t("Rien n’est arrivé"), { tone: "info", detail: t("Open-Pokko est prêt maintenant : partage encore une fois.") });
    }
    look();
    window.addEventListener("hashchange", look);
    return () => window.removeEventListener("hashchange", look);
  }, [toast]);

  if (!shared) return null;
  const able = agents.filter((a) => !offlineReason(a));
  return (
    <Modal label={t("Envoyer à quel Pok ?")} onClose={() => setShared(null)} className="max-w-[440px]">
      <ModalHeader title={t("Envoyer à quel Pok ?")} onClose={() => setShared(null)} />
      <div data-autofocus tabIndex={-1} className="flex max-h-[calc(92dvh-72px)] flex-col gap-4 overflow-y-auto px-6 pb-6 pt-2 outline-none max-sm:px-4">
        <div className="flex flex-col gap-1.5 rounded-control bg-muted px-3 py-2.5 text-caption text-muted-foreground">
          {shared.text && <p className="line-clamp-3 whitespace-pre-line [overflow-wrap:anywhere]">{shared.text}</p>}
          {shared.files.map((f, i) => <p key={i} className="flex items-center gap-1.5"><FileText size={14} className="shrink-0" /> <span className="truncate">{f.name}</span></p>)}
        </div>
        {able.length ? (
          <ul className="flex flex-col">
            {able.map((a) => (
              <li key={a.id}>
                <button
                  type="button"
                  onClick={() => {
                    setShared(null);
                    onPick(a, shared);
                  }}
                  className="flex w-full items-center gap-3 rounded-control px-2 py-2 text-left hover:bg-accent active:bg-accent"
                >
                  <AgentAvatar agent={a} size={36} />
                  <span className="min-w-0 flex-1 truncate text-ui font-medium">{a.name}</span>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState compact title={t("Aucun Pok disponible")}>{t("Réveille un Pok ou crée-en un, puis partage à nouveau.")}</EmptyState>
        )}
      </div>
    </Modal>
  );
}
