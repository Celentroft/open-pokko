"use client";

import { useState } from "react";
import { ChevronLeft, ChevronRight, Globe } from "lucide-react";
import { Modal, ModalHeader } from "@/components/ui/modal";
import { of } from "@/lib/format";
import { cn } from "@/lib/utils";
import { t } from "@/lib/i18n";

const ARROW = "grid size-7 place-items-center rounded-full hover:bg-accent disabled:opacity-30";

// L'écran du Pok dans le chat : la dernière page vue, et les précédentes avec les flèches.
// `onOpen` : un clic l'ouvre dans le panneau de droite ; sinon, en grand.
export function BrowserView({ agent, steps, live, onOpen }: { onOpen?: () => void; agent: any; steps: { shot: string; url: string; title: string }[]; live?: boolean }) {
  const [chosen, setChosen] = useState<number | null>(null);
  const [big, setBig] = useState(false);
  // Sans choix de l'utilisateur, on suit la dernière page.
  const index = Math.min(chosen ?? steps.length - 1, steps.length - 1);
  const step = steps[index];
  const src = `/api/agents/${agent.id}/shots/${step.shot}`;
  const go = (n: number) => setChosen(n === steps.length - 1 ? null : n);
  return (
    <figure className="w-[520px] max-w-full shrink-0 overflow-hidden rounded-card border border-border bg-surface">
      <div className="flex items-center gap-2 px-3 py-2">
        <Globe size={16} className={cn("shrink-0 text-muted-foreground", live && "animate-pulse")} />
        <span className="min-w-0 flex-1 truncate rounded-full bg-muted px-3 py-1 text-caption text-muted-foreground">{step.url ? step.url.replace(/^https?:\/\//, "") : step.title}</span>
        {steps.length > 1 && (
          <span className="flex shrink-0 items-center text-caption tabular-nums text-muted-foreground">
            <button type="button" className={ARROW} aria-label={t("Page précédente")} disabled={!index} onClick={() => go(index - 1)}><ChevronLeft size={15} /></button>
            {index + 1}/{steps.length}
            <button type="button" className={ARROW} aria-label={t("Page suivante")} disabled={index === steps.length - 1} onClick={() => go(index + 1)}><ChevronRight size={15} /></button>
          </span>
        )}
      </div>
      <button type="button" onClick={() => (onOpen ? onOpen() : setBig(true))} aria-label={t("Agrandir l’écran")} className="block aspect-[8/5] w-full cursor-zoom-in bg-white">
        <img src={src} alt={step.title} className="size-full object-cover object-top" />
      </button>
      <figcaption className="truncate px-4 py-2 text-caption text-muted-foreground">
        {step.url ? `${live ? t("{0} navigue…", agent.name) : t("Écran {0}", of(agent.name))} · ${step.title}` : step.title}
      </figcaption>
      {big && (
        <Modal label={step.title} onClose={() => setBig(false)} className="max-w-[1100px]">
          <ModalHeader title={step.title || t("Écran")} onClose={() => setBig(false)} />
          <div className="px-4 pb-4">
            <img src={src} alt={step.title} className="w-full rounded-card" />
            {step.url && <a href={step.url} target="_blank" rel="noreferrer noopener" className="mt-2 block truncate text-caption underline underline-offset-2 hover:text-foreground">{step.url}</a>}
          </div>
        </Modal>
      )}
    </figure>
  );
}
