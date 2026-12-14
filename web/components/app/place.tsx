"use client";

import { useRef, useState } from "react";
import { ArrowUp, Globe, Hourglass, MessagesSquare, PenLine, Plus, Sparkles } from "lucide-react";
import { AgentAvatar } from "@/components/agents/agent-avatar";
import { Button } from "@/components/ui/button";
import { Tip } from "@/components/ui/tip";
import { AGENT_TYPES, offlineReason } from "@/lib/agents";
import { clock, dayLabel } from "@/lib/format";
import { agentStatus } from "@/lib/status";
import { cn } from "@/lib/utils";
import { t } from "@/lib/i18n";

// Les suggestions sous le champ. `souls` : les rôles les mieux placés pour répondre, dans l'ordre.
const IDEAS = [
  { label: t("Cherche un truc"), icon: Globe, prompt: t("Cherche sur le web : "), match: /^\s*(cherche|trouve|renseigne)/i, souls: ["researcher"] },
  { label: t("Rappelle-moi…"), icon: Hourglass, prompt: t("Rappelle-moi de "), match: /rappelle|n’oublie|n'oublie/i, souls: ["organizer"] },
  { label: t("Faites un débat"), icon: MessagesSquare, prompt: t("Faites un débat sur "), match: /d[ée]bat|vot(e|ez)\b/i, souls: ["leader"] },
  { label: t("Aide-moi à écrire"), icon: PenLine, prompt: t("Aide-moi à écrire "), match: /[ée]cri[st]|r[ée]dige|corrige/i, souls: ["writer"] },
];

const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// Qui répond ? Le Pok nommé dans le message, sinon le rôle qui colle à la demande, sinon l'assistant.
export function pickPok(text, agents) {
  const awake = agents.filter((a) => !offlineReason(a));
  const named = awake.find((a) => new RegExp(`(^|[^\\p{L}])${escape(a.name)}(?![\\p{L}])`, "iu").test(text));
  if (named) return named;
  const souls = [...(IDEAS.find((i) => i.match.test(text))?.souls ?? []), "assistant"];
  for (const soul of souls) {
    const found = awake.find((a) => a.type === soul);
    if (found) return found;
  }
  // « Juste un Pok » n'a pas d'outils : seulement s'il n'y a personne d'autre.
  return awake.find((a) => AGENT_TYPES[a.type]?.tools !== "none") ?? awake[0] ?? null;
}

// La bande : un seul champ pour tout le monde, et le Pok qui va répondre se lève pendant qu'on écrit.
export function Place({ user, agents, agenda, activity, pendingFor, ready, onAsk, onOpen, onNewAgent, onAgenda, onProviders }: { user: any; agents: any[]; agenda: any; activity: any; pendingFor: (id: string) => number; ready: boolean; onAsk: (agent: any, text: string) => void; onOpen: (id: string) => void; onNewAgent: () => void; onAgenda: () => void; onProviders: (() => void) | null }) {
  const [text, setText] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const target = pickPok(text, agents);
  const typing = !!text.trim();
  const today = [
    ...agenda.reminders.filter((r) => dayLabel(r.at) === t("Aujourd’hui")).map((r) => ({ key: `r${r.id}`, time: clock(r.at), text: r.text })),
    ...agenda.meetings.map((m) => ({ key: `m${m.agentId}`, time: m.time, text: t("Réunion de la bande") })),
  ].sort((a, b) => a.time.localeCompare(b.time));

  function submit(e) {
    e.preventDefault();
    if (typing && target) onAsk(target, text.trim());
  }

  return (
    <div className="animate-page flex h-full flex-col overflow-y-auto px-4 sm:px-8">
      <div className="m-auto flex w-full max-w-[640px] flex-col items-center py-8">
        <div className="flex flex-wrap items-end justify-center gap-3">
          {agents.map((a) => {
            const chosen = typing && target?.id === a.id;
            return (
              <Tip key={a.id} label={a.shared ? `${a.name} · ${t("chez {0}", a.shared.ownerName)}` : `${a.name} · ${AGENT_TYPES[a.type]?.label}`}>
                <button
                  onClick={() => onOpen(a.id)}
                  aria-label={t("Discuter avec {0}", a.name)}
                  className={cn("rounded-card p-1 transition-[transform,opacity] duration-300 ease-[var(--ease-out)] hover:-translate-y-1", chosen && "-translate-y-1.5 scale-115", typing && !chosen && "opacity-35")}
                >
                  <AgentAvatar agent={a} size={44} mood={agentStatus(a, { activity: activity[a.id], pending: pendingFor(a.id) }).mood} />
                </button>
              </Tip>
            );
          })}
          <Tip label={t("Nouveau Pok")}>
            <button onClick={onNewAgent} aria-label={t("Nouveau Pok")} className={cn("m-1 grid size-11 place-items-center rounded-full border border-dashed border-border-strong text-ink-3 transition-[color,opacity] hover:text-foreground", typing && "opacity-35")}>
              <Plus size={18} />
            </button>
          </Tip>
        </div>
        <h1 className="mt-7 text-balance text-center text-hero font-semibold tracking-[-0.025em] max-sm:text-[25px] max-sm:leading-8">{t("Salut")} {user.name.split(" ")[0]}{t(", on fait quoi ?")}</h1>

        {!agents.length ? (
          <>
            <p className="mt-2 text-center text-muted-foreground">{t("Fais éclore ton premier Pok pour commencer.")}</p>
            <Button variant="primary" size="lg" className="mt-6" onClick={onNewAgent}><Plus size={17} /> {t("Nouveau Pok")}</Button>
          </>
        ) : ready ? (
          <>
            <form onSubmit={submit} className="mt-7 flex w-full items-center gap-2 rounded-composer border border-input bg-surface p-1.5 pl-4 transition-colors focus-within:border-border-strong">
              <input ref={input} value={text} onChange={(e) => setText(e.target.value)} autoFocus={typeof window !== "undefined" && window.matchMedia("(pointer: fine)").matches} aria-label={t("Demande à la bande")} placeholder={t("Demande à la bande…")} disabled={!target} className="h-9 min-w-0 flex-1 bg-transparent text-body outline-none max-sm:text-[16px]" />
              <button type="submit" aria-label={t("Envoyer")} disabled={!typing || !target} className="grid size-9 shrink-0 place-items-center rounded-full bg-brand text-brand-foreground transition-opacity disabled:opacity-25">
                <ArrowUp size={18} strokeWidth={2.4} />
              </button>
            </form>
            <p className="mt-2.5 h-5 text-caption text-muted-foreground" aria-live="polite">
              {typing && target ? <><strong className="font-medium text-foreground">{target.name}</strong> {t("va te répondre")}</> : null}
              {!target ? t("Tous tes Poks dorment. Réveille-en un pour discuter.") : null}
            </p>
            <div className="mt-2 flex flex-wrap justify-center gap-2">
              {IDEAS.map((idea) => (
                <Button
                  key={idea.label}
                  size="sm"
                  className="text-muted-foreground hover:text-foreground"
                  onClick={() => {
                    setText(idea.prompt);
                    input.current?.focus();
                  }}
                >
                  <idea.icon size={14} /> {idea.label}
                </Button>
              ))}
            </div>
          </>
        ) : (
          <div className="mt-6 flex flex-col items-center gap-4 text-center">
            <p className="max-w-sm text-muted-foreground">{t("Ta bande attend un cerveau : branche un fournisseur IA pour discuter avec elle.")}</p>
            {onProviders ? <Button variant="primary" onClick={onProviders}><Sparkles size={16} /> {t("Brancher un cerveau")}</Button> : <p className="text-caption text-ink-3">{t("Demande à l’admin de l’instance.")}</p>}
          </div>
        )}
      </div>

      {/* Ce qui est prévu aujourd'hui */}
      {today.length > 0 && (
        <div className="flex shrink-0 flex-wrap items-center justify-center gap-x-4 gap-y-1 pb-6 text-caption text-muted-foreground">
          {today.slice(0, 3).map((item) => (
            <button key={item.key} onClick={onAgenda} className="flex max-w-xs items-baseline gap-2 rounded-chip hover:text-foreground">
              <span className="tabular-nums text-ink-3">{item.time}</span> <span className="truncate">{item.text}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
