"use client";

import { useEffect, useRef, useState } from "react";
import { Search, X } from "lucide-react";
import { TaskRows } from "@/components/beautiful-ui/task-rows";
import { toolState } from "@/components/beautiful-ui/tool-chips";
import { EmptyState } from "@/components/ui/empty-state";
import { offlineReason } from "@/lib/agents";
import { of, seconds } from "@/lib/format";
import { t } from "@/lib/i18n";

const WIDTH = { min: 288, max: 520, initial: 336, key: "pokko-screen-width" };

export function AgentScreen({ agent, messages, approvals, onClose }: { agent?: any; messages?: any; approvals?: any; onClose?: (...args: any[]) => any }) {
  const panel = useRef(null);
  const [width, setWidth] = useState(() => {
    if (typeof window === "undefined") return WIDTH.initial;
    return Number(localStorage.getItem(WIDTH.key)) || WIDTH.initial;
  });
  const lastRun = messages.findLast((m) => m.tools?.length);
  const offline = offlineReason(agent);

  // Focus à l'ouverture, retour au bouton à la fermeture, Échap pour fermer.
  useEffect(() => {
    const previous = document.activeElement;
    panel.current?.focus();
    const key = (e) => e.key === "Escape" && !document.querySelector("dialog[open]") && onClose();
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("keydown", key);
      if (previous instanceof HTMLElement && document.contains(previous)) previous.focus();
    };
  }, [onClose]);

  function resize(event) {
    event.preventDefault();
    const startX = event.clientX;
    const start = width;
    const move = (e) => setWidth(Math.max(WIDTH.min, Math.min(WIDTH.max, start + startX - e.clientX)));
    const up = () => {
      document.removeEventListener("pointermove", move);
      document.removeEventListener("pointerup", up);
      setWidth((w) => {
        localStorage.setItem(WIDTH.key, String(w));
        return w;
      });
    };
    document.addEventListener("pointermove", move);
    document.addEventListener("pointerup", up);
  }

  return (
    <>
      {/* Voile sous `lg` : le panneau passe au-dessus de la conversation. */}
      <div className="fixed inset-0 z-10 bg-black/40 lg:hidden" style={{ animation: "fade-in 180ms ease-out both" }} onClick={onClose} aria-hidden />
      <aside
        ref={panel}
        tabIndex={-1}
        aria-label={t("Écran {0}", of(agent.name))}
        className="fixed inset-y-0 right-0 z-10 flex w-full flex-col border-l-2 border-border bg-surface outline-none max-md:pb-[var(--safe-bottom)] sm:w-[var(--w)] lg:relative lg:z-0"
        style={{ "--w": `${width}px`, animation: "slide-in-right 220ms var(--ease-out) both" } as React.CSSProperties}
      >
        <div onPointerDown={resize} className="absolute inset-y-0 -left-1 z-10 hidden w-2 cursor-col-resize lg:block" aria-hidden />
        <div className="flex h-16 shrink-0 items-center gap-3 border-b-2 border-border px-4">
          <div className="min-w-0 flex-1">
            <h2 className="truncate font-semibold">{t("Écran")} {of(agent.name)}</h2>
            <p className="text-micro text-ink-2">{offline ? t("Hors ligne") : t("Dernières actions")}</p>
          </div>
          <button onClick={onClose} aria-label={t("Fermer l’écran")} className="btn btn-ghost btn-icon -mr-1.5">
            <X size={18} />
          </button>
        </div>
        {offline ? (
          <p className="p-4 text-ui text-muted-foreground">{t("Rien à afficher.")} {offline}</p>
        ) : (
          <div className="min-h-0 flex-1 overflow-y-auto">
            {lastRun ? (
              <div className="border-b border-border px-4 py-3.5">
                <h3 className="section-title mb-2.5">{t("Dernière exécution")}</h3>
                <TaskRows
                  key={lastRun.id}
                  rows={lastRun.tools.map((t, i) => ({
                    key: i,
                    label: t.label,
                    amount: t.pending ? null : seconds(t.ms ?? 0),
                    status: toolState(t, approvals),
                    details: t.lines,
                  }))}
                />
              </div>
            ) : (
              <EmptyState icon={Search} title={t("Rien à montrer pour l’instant")} compact className="px-6">
                {t("Pose une question à")} {agent.name}{t(", ses actions s’afficheront ici.")}
              </EmptyState>
            )}
          </div>
        )}
      </aside>
    </>
  );
}
