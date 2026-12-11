"use client";

import { useRef, useState } from "react";
import { ArrowUp, Sparkles } from "lucide-react";
import { AgentAvatar } from "@/components/agents/agent-avatar";
import { Button } from "@/components/ui/button";
import { AGENT_TYPES, offlineReason } from "@/lib/agents";
import { clock, dayLabel, excerpt } from "@/lib/format";
import { agentStatus } from "@/lib/status";
import { cn } from "@/lib/utils";
import { t } from "@/lib/i18n";

// Les suggestions sous le champ. `souls` : les rôles les mieux placés pour répondre, dans l'ordre.
const IDEAS = [
  { label: t("Cherche un truc"), color: "#8AA4FF", prompt: t("Cherche sur le web : "), match: /^\s*(cherche|trouve|renseigne)/i, souls: ["researcher"] },
  { label: t("Rappelle-moi…"), color: "#5FD6A0", prompt: t("Rappelle-moi de "), match: /rappelle|n’oublie|n'oublie/i, souls: ["organizer"] },
  { label: t("Faites un débat"), color: "#FFC05C", prompt: t("Faites un débat sur "), match: /d[ée]bat|vot(e|ez)\b/i, souls: ["leader"] },
  { label: t("Aide-moi à écrire"), color: "#FF7A59", prompt: t("Aide-moi à écrire "), match: /[ée]cri[st]|r[ée]dige|corrige/i, souls: ["writer"] },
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

// Ce que dit la bulle d'un Pok : le plus urgent d'abord.
function bubble(agent, { messages, reminders, activity, pending }) {
  if (agent.paused) return t("Zzz… je fais la sieste.");
  if (agent.offline) return t("Il me manque un cerveau…");
  if (pending) return t("J’ai besoin de ton OK !");
  if (agent.busy || activity === "thinking" || activity === "working") return t("Je réfléchis…");
  const soon = reminders.find((r) => r.agentId === agent.id && r.at - Date.now() < 864e5);
  if (soon) return t("N’oublie pas : {0} ({1})", excerpt(soon.text, 45), clock(soon.at));
  const reply = messages.findLast((m) => m.agentId === agent.id && m.from === "agent" && m.text);
  const said = reply && Date.now() - reply.time < 864e5 ? excerpt(reply.text) : "";
  if (said) return said;
  return t("Coucou ! Dis-moi tout.");
}

export function Place({ user, agents, messages, agenda, activity, pendingFor, ready, onAsk, onOpen, onNewAgent, onAgenda, onProviders }: { user: any; agents: any[]; messages: any[]; agenda: any; activity: any; pendingFor: (id: string) => number; ready: boolean; onAsk: (agent: any, text: string) => void; onOpen: (id: string) => void; onNewAgent: () => void; onAgenda: () => void; onProviders: (() => void) | null }) {
  const [text, setText] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const target = pickPok(text, agents);
  const typing = !!text.trim();
  // Celui qui répond par défaut se tient au milieu, en plus grand.
  const lead = pickPok("", agents) ?? agents[0];
  const crew = agents.filter((a) => a.id !== lead?.id);
  if (lead) crew.splice(Math.ceil(crew.length / 2), 0, lead);
  // À partir de quatre, on se serre pour que tout le monde tienne sur une ligne.
  const tight = crew.length > 3;
  const today = [
    ...agenda.reminders.filter((r) => dayLabel(r.at) === "Aujourd’hui").map((r) => ({ key: `r${r.id}`, time: clock(r.at), text: r.text })),
    ...agenda.meetings.map((m) => ({ key: `m${m.agentId}`, time: m.time, text: t("Réunion de la bande") })),
  ].sort((a, b) => a.time.localeCompare(b.time));

  function submit(e) {
    e.preventDefault();
    if (typing && target) onAsk(target, text.trim());
  }

  return (
    <div className="animate-page flex h-full flex-col overflow-y-auto">
      <div className="flex flex-1 shrink-0 flex-col items-center justify-center px-4 py-[18px] sm:px-6">
        <h1 className="text-center text-[30px] font-bold leading-tight sm:text-[40px]">{t("Salut")} {user.name.split(" ")[0]}{t(", on fait quoi ?")}</h1>

        {ready ? (
          <>
            <form onSubmit={submit} className="mt-[22px] flex w-full max-w-[720px] items-center gap-3 rounded-[32px] border-[3px] border-border bg-surface py-2.5 pl-6 pr-2.5 shadow-[0_7px_0_var(--edge)] focus-within:border-border-strong">
              <input ref={input} value={text} onChange={(e) => setText(e.target.value)} aria-label={t("Demande à la bande")} placeholder={t("Demande à la bande…")} disabled={!target} className="h-12 min-w-0 flex-1 bg-transparent text-[19px] outline-none" />
              <button type="submit" aria-label={t("Envoyer")} aria-disabled={!typing || !target} className="grid size-[50px] shrink-0 place-items-center rounded-full bg-brand text-brand-foreground shadow-[0_4px_0_color-mix(in_oklab,var(--brand),black_35%)] active:translate-y-0.5">
                <ArrowUp size={22} strokeWidth={2.8} />
              </button>
            </form>
            <div className="mt-5 flex flex-wrap justify-center gap-2.5">
              {IDEAS.map((idea) => (
                <button
                  key={idea.label}
                  type="button"
                  onClick={() => {
                    setText(idea.prompt);
                    input.current?.focus();
                  }}
                  className="flex h-11 items-center gap-[9px] rounded-full border-2 border-border bg-surface px-[18px] text-body font-medium transition-transform duration-150 hover:-translate-y-0.5 hover:border-border-strong"
                >
                  <span className="size-2.5 rounded-full" style={{ background: idea.color }} />
                  {idea.label}
                </button>
              ))}
            </div>
            <p className="mt-3 h-5 text-caption text-muted-foreground" aria-live="polite">
              {typing && target ? <><strong className="font-semibold" style={{ color: "var(--brand-text)" }}>{target.name}</strong> {t("va te répondre")}</> : null}
              {agents.length > 0 && !target ? t("Tous tes Poks dorment. Réveille-en un pour discuter.") : null}
            </p>
          </>
        ) : (
          <div className="card-cozy mt-6 flex max-w-md flex-col items-center gap-3 p-6 text-center">
            <p className="text-body">{t("Ta bande attend un cerveau : branche un fournisseur IA pour discuter avec elle.")}</p>
            {onProviders ? <Button variant="primary" onClick={onProviders}><Sparkles size={16} /> {t("Brancher un cerveau")}</Button> : <p className="text-caption text-muted-foreground">{t("Demande à l’admin de l’instance.")}</p>}
          </div>
        )}
      </div>

      {/* La bande */}
      <section aria-label={t("Ta bande")} className={cn("relative z-[1] mx-auto flex w-full max-w-[1240px] shrink-0 flex-wrap items-end justify-center gap-x-3 gap-y-6 px-4 pt-2 sm:px-6", tight ? "sm:gap-x-5" : "sm:gap-x-7")}>
        {crew.map((a, i) => {
          const big = a.id === lead?.id;
          const pending = pendingFor(a.id);
          const status = agentStatus(a, { activity: activity[a.id], pending });
          const chosen = typing && target?.id === a.id;
          return (
            <button key={a.id} onClick={() => onOpen(a.id)} aria-label={t("Discuter avec {0}", a.name)} className={cn("group flex w-[155px] flex-col items-center rounded-card", tight ? (big ? "sm:w-[195px]" : "sm:w-[165px]") : big ? "sm:w-[220px]" : "sm:w-[200px]")} style={{ animation: `hop 500ms var(--ease-out) ${i * 90}ms both` }}>
              <span className={cn("max-w-full rounded-[22px_22px_22px_6px] bg-[var(--bubble)] px-4 py-3 text-left text-ui font-medium leading-[1.35] text-[#2B1D16]", pending && "ring-4 ring-warning")}>
                {/* La coupe se fait sur le texte, pas sur la bulle : sinon une ligne dépasse dans la marge. */}
                <span className="line-clamp-3 [overflow-wrap:anywhere]">{bubble(a, { messages, reminders: agenda.reminders, activity: activity[a.id], pending })}</span>
              </span>
              <span className={cn("mt-2.5 transition-transform duration-300 group-hover:-translate-y-1.5", chosen && "-translate-y-2 scale-[1.14]")}>
                <AgentAvatar agent={a} size={big ? 164 : 124} mood={status.mood} className={cn("max-sm:!size-[88px] [&>svg]:size-full", big ? "sm:[@media(max-height:780px)]:!size-[124px]" : "sm:[@media(max-height:780px)]:!size-[96px]")} />
              </span>
              <span className="text-[20px] font-semibold leading-7">{a.name}</span>
              <span className="text-ui text-muted-foreground">{a.shared ? t("chez {0}", a.shared.ownerName) : AGENT_TYPES[a.type]?.label}</span>
            </button>
          );
        })}
        <button onClick={onNewAgent} className={cn("group flex w-[150px] flex-col items-center rounded-card", tight && "sm:w-[120px]")}>
          <svg width="104" height="104" viewBox="0 0 100 100" aria-hidden className="transition-transform duration-300 group-hover:-rotate-6">
            <path d="M50 8c20 0 33 30 33 50 0 21-14 34-33 34S17 79 17 58C17 38 30 8 50 8Z" fill="var(--muted)" stroke="var(--ink-3)" strokeWidth="3" strokeDasharray="7 7" />
            <path d="M50 44v26M37 57h26" stroke="var(--foreground)" strokeWidth="5" strokeLinecap="round" />
          </svg>
          <span className="mt-2 text-[17px] font-semibold">{t("Un œuf !")}</span>
          <span className="text-ui text-muted-foreground">{t("Nouveau Pok")}</span>
        </button>
      </section>

      {/* La colline, et ce qui est prévu aujourd'hui */}
      <div className="shrink-0">
        <svg className="-mt-10 block h-[90px] w-full [@media(max-height:780px)]:h-[60px]" viewBox="0 0 1440 90" preserveAspectRatio="none" aria-hidden>
          <path d="M0 40C220 0 460 4 720 30s500 24 720-14v74H0Z" fill="var(--hill)" />
        </svg>
        <div className="flex flex-wrap items-center -mt-px justify-center gap-3.5 bg-[var(--hill)] px-8 pb-6 pt-1 text-body [@media(max-height:780px)]:pb-3">
          <span className="py-3 text-muted-foreground">{today.length ? t("Aujourd’hui") : t("Rien de prévu aujourd’hui")}</span>
          {today.slice(0, 3).map((item) => (
            <button key={item.key} onClick={onAgenda} className="max-w-xs truncate rounded-full bg-background px-[18px] py-3">
              {item.time} · {item.text}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
