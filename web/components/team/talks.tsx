"use client";

import { useState } from "react";
import { Check, ChevronDown, Clock, MessagesSquare, X } from "lucide-react";
import { Problem } from "@/components/team/friends";
import { UserAvatar } from "@/components/settings/user-avatar";
import { Button } from "@/components/ui/button";
import { useConfirm, useToast } from "@/components/ui/feedback";
import { SectionTitle } from "@/components/ui/page";
import { api } from "@/lib/client";
import { clock, list } from "@/lib/format";
import { fromServer, t } from "@/lib/i18n";
import { cn } from "@/lib/utils";

// Les conversations d'un Pok avec des amis (lib/server/friend-talks.ts) : qui a répondu quoi, et tout ce qui s'est dit.

type Guest = { id: string; name: string; pok: string | null; status: "waiting" | "talking" | "done" | "closed" | "stopped"; answer: string | null; problem: string | null; lines: { who: "pok" | "friend"; text: string; at: number }[] };
export type Talk = { id: string; agentId: string | null; message: string; expects: boolean; open: boolean; createdAt: number; expiresAt: number; guests: Guest[] };

const heard = (g: Guest) => g.lines.some((l) => l.who === "friend");

function state(g: Guest, talk: Talk) {
  if (g.status === "stopped") return t("Ne veut plus de messages. Tes Poks ne lui écriront plus.");
  if (g.answer) return g.answer;
  if (heard(g)) return g.status === "talking" && talk.open ? t("Discute avec {0}…", g.pok ?? "Pokko") : t("A répondu : lis la conversation.");
  if (g.problem) return "";
  return !talk.expects ? t("Au courant") : talk.open ? t("Pas encore de réponse") : t("N’a pas répondu");
}

function Row({ guest, talk }: { guest: Guest; talk: Talk }) {
  const [open, setOpen] = useState(false);
  const Icon = guest.status === "stopped" ? X : guest.answer || !talk.expects ? Check : heard(guest) ? MessagesSquare : Clock;
  const body = (
    <>
      <UserAvatar user={guest} size={30} className={cn(guest.status === "stopped" && "opacity-50")} />
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5 text-ui font-medium"><span className="truncate">{guest.name}</span><Icon size={13} aria-hidden className={cn("shrink-0", guest.answer ? "text-green" : "text-ink-3")} /></span>
        <span className={cn("block text-caption [overflow-wrap:anywhere]", guest.answer ? "text-ink-2" : "text-ink-3")}>{state(guest, talk)}</span>
        {guest.problem && <Problem>{fromServer(guest.problem)}</Problem>}
      </span>
    </>
  );
  if (!heard(guest)) return <li className="flex items-center gap-3 px-4 py-2.5">{body}</li>;
  return (
    <li>
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex min-h-11 w-full items-center gap-3 px-4 py-2.5 text-left transition-colors hover:bg-accent">
        {body}
        <ChevronDown size={15} aria-hidden className={cn("shrink-0 text-ink-3 transition-transform", open && "rotate-180")} />
      </button>
      {open && (
        <ol className="flex flex-col gap-1.5 px-4 pb-4 pt-1" aria-label={t("Conversation avec {0}", guest.name)}>
          {guest.lines.map((line, i) => (
            <li key={i} className={cn("max-w-[85%]", line.who === "pok" ? "self-end" : "self-start")}>
              <p className={cn("rounded-[14px] px-3 py-2 text-ui [overflow-wrap:anywhere]", line.who === "pok" ? "rounded-br-[5px] bg-active" : "rounded-bl-[5px] bg-surface")}>{line.text}</p>
              <p className={cn("mt-0.5 px-1 text-micro tabular-nums text-ink-3", line.who === "pok" && "text-right")}>{line.who === "pok" ? (guest.pok ?? "Pokko") : guest.name} · {clock(line.at)}</p>
            </li>
          ))}
        </ol>
      )}
    </li>
  );
}

function TalkCard({ talk, onChange }: { talk: Talk; onChange: () => Promise<void> }) {
  const toast = useToast();
  const confirm = useConfirm();
  const [busy, setBusy] = useState(false);
  const left = talk.expects && talk.open ? talk.guests.filter((g) => !g.problem && (g.status === "waiting" || g.status === "talking")) : [];

  async function end() {
    if (left.length && !(await confirm({ title: t("Arrêter la conversation ?"), body: t("Ton Pok n’écrira plus à {0} à ce sujet. Une question restée sans réponse est effacée de Discord.", list(left.map((g) => g.name))), action: t("Arrêter"), cancel: t("Continuer"), danger: true }))) return;
    setBusy(true);
    try {
      await api("friends", "POST", { action: "endTalk", id: talk.id });
    } catch (e) {
      toast(t("Impossible"), { tone: "error", detail: e.message });
    }
    await onChange();
    setBusy(false);
  }

  return (
    <div className="px-4 py-3.5">
      <div className="flex items-start gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-full bg-active text-ink-2"><MessagesSquare size={17} aria-hidden /></span>
        <div className="min-w-0 flex-1">
          <p className="text-ui font-semibold [overflow-wrap:anywhere]">{talk.message}</p>
          <p className="text-caption text-ink-2">{left.length ? t("On attend {0}", list(left.map((g) => g.name))) : talk.expects ? t("C’est terminé.") : t("Message envoyé.")}</p>
        </div>
        <Button size="sm" variant="ghost" busy={busy} onClick={end}>{left.length ? t("Arrêter") : t("Ranger")}</Button>
      </div>
      <ul className="mt-3 divide-y divide-border overflow-hidden rounded-[14px] bg-muted">
        {talk.guests.map((g) => <Row key={g.id} guest={g} talk={talk} />)}
      </ul>
    </div>
  );
}

// Sur l'accueil. Rien à montrer : rien du tout.
export function Talks({ talks, className, onChange }: { talks: Talk[]; className?: string; onChange: () => Promise<void> }) {
  if (!talks.length) return null;
  return (
    <section className={cn("w-full", className)} style={{ animation: "fade-up 320ms var(--ease-out) both" }}>
      <SectionTitle>{t("Tes Poks et tes amis")}</SectionTitle>
      <div className="divide-y divide-border overflow-hidden rounded-card border border-border">
        {talks.map((talk) => <TalkCard key={talk.id} talk={talk} onChange={onChange} />)}
      </div>
    </section>
  );
}
