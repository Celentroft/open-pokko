"use client";

import { useMemo, useRef, useState } from "react";
import { ArrowUp, CalendarClock, Check, ChevronDown, ChevronRight, Clock3, Globe, History, Hourglass, Inbox, Loader, MessagesSquare, PenLine, Plus, Sparkles } from "lucide-react";
import { ApprovalCard } from "@/components/beautiful-ui/approval-card";
import { AgentAvatar } from "@/components/agents/agent-avatar";
import { Journal } from "@/components/agents/deeds";
import { Today } from "@/components/app/today";
import { needsMe, Plans } from "@/components/team/plans";
import { type Talk, Talks } from "@/components/team/talks";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Tip } from "@/components/ui/tip";
import { AGENT_TYPES, offlineReason } from "@/lib/agents";
import { clock, dayLabel, excerpt } from "@/lib/format";
import { store, usePref } from "@/lib/hooks";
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

// L'accueil : « Confie le travail, reviens à une réponse. » Un champ avec le choix du Pok, puis les fils
// rangés par état : ce qui t'attend, ce qui tourne, ce qui vient d'arriver.
export function Place({ user, agents, agenda, activity, pendingFor, ready, messages = [], approvals = [], plans = [], talks = [], onChange, onAsk, onOpen, onDecide, onNewAgent, onAgenda, onProviders }: { user: any; agents: any[]; agenda: any; activity: any; pendingFor: (id: string) => number; ready: boolean; messages?: any[]; approvals?: any[]; plans?: any[]; talks?: Talk[]; onChange: () => Promise<void>; onAsk: (agent: any, text: string) => void; onOpen: (id: string) => void; onDecide: (id: string, approve: boolean, args?: any) => Promise<void>; onNewAgent: () => void; onAgenda: () => void; onProviders: (() => void) | null }) {
  const [text, setText] = useState("");
  const [chosen, setChosen] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);
  const [tab, setTab] = useState<"todo" | "running" | "recent" | "journal">("todo");
  const [sendKey] = usePref<"enter" | "mod">("pokko-send-key", "enter");
  const input = useRef<HTMLTextAreaElement>(null);
  const awake = agents.filter((a) => !offlineReason(a));
  const fixed = awake.find((a) => a.id === chosen) ?? null;
  const target = fixed ?? pickPok(text, agents);
  const typing = !!text.trim();
  function submit(e?) {
    e?.preventDefault();
    if (typing && target) onAsk(target, text.trim());
  }

  const owner = (id: string) => agents.find((a) => a.id === id);
  const seen = useMemo(() => store.get("pokko-seen", {}) as Record<string, number>, [messages]);
  const asks = approvals.filter((a) => a.status === "pending" && owner(a.agentId));
  const mine = plans.filter(needsMe);
  const todo = [
    ...agents.flatMap((a) => {
      const last = messages.findLast((m) => m.agentId === a.id && m.from === "agent");
      if (!last || seen[a.id] === undefined || last.id <= seen[a.id]) return [];
      return [{ key: `m${last.id}`, pok: a, title: excerpt(last.text ?? "", 140) || t("Pièce jointe"), note: last.via === "mission" ? t("a fini sa mission") : t("t’a répondu"), time: last.time }];
    }),
  ];
  const running = agents.filter((a) => activity[a.id] === "thinking" || activity[a.id] === "working" || a.busy).map((a) => ({ key: a.id, pok: a, title: agentStatus(a, { activity: activity[a.id] ?? "thinking", pending: pendingFor(a.id) }).label, note: AGENT_TYPES[a.type]?.label ?? "", time: 0 }));
  const recent = agents
    .map((a) => ({ a, last: messages.findLast((m) => m.agentId === a.id) }))
    .filter((x) => x.last)
    .sort((x, y) => y.last.time - x.last.time)
    .slice(0, 8)
    .map(({ a, last }) => ({ key: `r${a.id}`, pok: a, title: excerpt(last.said ?? last.text ?? "", 140) || t("Pièce jointe"), note: last.from === "user" ? t("Toi") : a.name, time: last.time }));
  const lists = { todo, running, recent };
  const TABS = [
    ["todo", t("À traiter"), Inbox],
    ["running", t("En cours"), Loader],
    ["recent", t("Récents"), Clock3],
    ["journal", t("Journal"), History],
  ] as const;
  const shown = tab === "journal" ? [] : lists[tab];
  const count = (id: keyof typeof lists | "journal") => (id === "journal" ? 0 : lists[id].length) + (id === "todo" ? asks.length + mine.length : 0);

  return (
    <div className="animate-page flex h-full flex-col overflow-y-auto px-4 sm:px-8">
      <div className="mx-auto flex w-full max-w-[720px] flex-col pb-10 pt-[12vh] max-sm:pt-10">
        <p className="text-center text-caption text-muted-foreground">{t("Salut")} {user.name.split(" ")[0]}</p>
        <h1 className="mt-2 text-balance text-center text-[34px] font-semibold leading-[1.15] tracking-[-0.03em] max-sm:text-[26px]">
          {t("Confie le travail.")}
          <br />
          <span className="text-ink-3">{t("Reviens à une réponse.")}</span>
        </h1>

        {!agents.length ? (
          <div className="mt-8 flex flex-col items-center">
            <p className="text-center text-muted-foreground">{t("Fais éclore ton premier Pok pour commencer.")}</p>
            <Button variant="primary" size="lg" className="mt-6" onClick={onNewAgent}><Plus size={17} /> {t("Nouveau Pok")}</Button>
          </div>
        ) : !ready ? (
          <div className="mt-8 flex flex-col items-center gap-4 text-center">
            <p className="max-w-sm text-muted-foreground">{t("Ta bande attend un cerveau : branche un fournisseur IA pour discuter avec elle.")}</p>
            {onProviders ? <Button variant="primary" onClick={onProviders}><Sparkles size={16} /> {t("Brancher un cerveau")}</Button> : <p className="text-caption text-ink-3">{t("Demande à l’admin de l’instance.")}</p>}
          </div>
        ) : (
          <>
            <form onSubmit={submit} className="mt-8 rounded-[22px] border border-input bg-surface p-2 shadow-[0_1px_0_rgb(0_0_0/0.04),0_12px_32px_-18px_rgb(0_0_0/0.35)] transition-colors focus-within:border-border-strong">
              <textarea
                ref={input}
                value={text}
                rows={2}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing && (sendKey === "enter" || e.metaKey || e.ctrlKey)) submit(e);
                }}
                autoFocus={typeof window !== "undefined" && window.matchMedia("(pointer: fine)").matches}
                aria-label={t("Demande à la bande")}
                placeholder={target ? t("Qu’est-ce que {0} doit faire ?", target.name) : t("Tous tes Poks dorment. Réveille-en un pour discuter.")}
                disabled={!target}
                className="block max-h-48 min-h-[52px] w-full resize-none bg-transparent px-2.5 pt-1.5 text-body outline-none placeholder:text-ink-3 max-sm:text-[16px]"
              />
              <div className="flex items-center gap-1.5">
                <Popover open={picking} onOpenChange={setPicking}>
                  <PopoverTrigger asChild>
                    <button type="button" className="flex h-8 items-center gap-1.5 rounded-full bg-accent py-1 pl-1 pr-2.5 text-caption font-medium transition-colors hover:bg-accent/70" aria-label={t("Choisir le Pok")}>
                      {target ? <AgentAvatar agent={target} size={22} /> : <Sparkles size={14} />}
                      <span className="max-w-[160px] truncate">{fixed ? fixed.name : target ? t("Auto · {0}", target.name) : t("Auto")}</span>
                      <ChevronDown size={13} className="text-ink-3" />
                    </button>
                  </PopoverTrigger>
                  <PopoverContent align="start" className="w-64 p-1.5">
                    <button type="button" onClick={() => { setChosen(null); setPicking(false); }} className={cn("flex w-full items-center gap-2.5 rounded-[10px] px-2 py-1.5 text-left text-caption hover:bg-accent", !chosen && "bg-accent")}>
                      <span className="grid size-7 place-items-center rounded-full bg-background"><Sparkles size={14} /></span>
                      <span className="min-w-0 flex-1"><span className="block font-medium">{t("Auto")}</span><span className="block truncate text-micro text-muted-foreground">{t("Le bon Pok selon ta demande")}</span></span>
                      {!chosen && <Check size={14} />}
                    </button>
                    <div className="my-1 h-px bg-border" />
                    <div className="max-h-72 overflow-y-auto">
                      {awake.map((a) => (
                        <button type="button" key={a.id} onClick={() => { setChosen(a.id); setPicking(false); input.current?.focus(); }} className={cn("flex w-full items-center gap-2.5 rounded-[10px] px-2 py-1.5 text-left text-caption hover:bg-accent", chosen === a.id && "bg-accent")}>
                          <AgentAvatar agent={a} size={28} mood={agentStatus(a, { activity: activity[a.id], pending: pendingFor(a.id) }).mood} />
                          <span className="min-w-0 flex-1"><span className="block truncate font-medium">{a.name}</span><span className="block truncate text-micro text-muted-foreground">{a.shared ? t("chez {0}", a.shared.ownerName) : AGENT_TYPES[a.type]?.label}</span></span>
                          {chosen === a.id && <Check size={14} />}
                        </button>
                      ))}
                    </div>
                    <div className="my-1 h-px bg-border" />
                    <button type="button" onClick={() => { setPicking(false); onNewAgent(); }} className="flex w-full items-center gap-2.5 rounded-[10px] px-2 py-1.5 text-left text-caption text-muted-foreground hover:bg-accent hover:text-foreground">
                      <span className="grid size-7 place-items-center rounded-full border border-dashed border-border-strong"><Plus size={14} /></span>
                      {t("Nouveau Pok")}
                    </button>
                  </PopoverContent>
                </Popover>
                <div className="ml-auto flex items-center gap-1">
                  {IDEAS.map((idea) => (
                    <Tip key={idea.label} label={idea.label}>
                      <button type="button" aria-label={idea.label} onClick={() => { setText(idea.prompt); input.current?.focus(); }} className="grid size-8 place-items-center rounded-full text-ink-3 transition-colors hover:bg-accent hover:text-foreground max-sm:hidden">
                        <idea.icon size={15} />
                      </button>
                    </Tip>
                  ))}
                  <button type="submit" aria-label={t("Envoyer")} disabled={!typing || !target} className="ml-1 grid size-8 shrink-0 place-items-center rounded-full bg-brand text-brand-foreground transition-opacity disabled:opacity-25">
                    <ArrowUp size={17} strokeWidth={2.4} />
                  </button>
                </div>
              </div>
            </form>

            <section className="mt-10" aria-label={t("Tes fils")}>
              <div role="tablist" className="flex items-center gap-1 border-b border-border">
                {TABS.map(([id, label, Icon]) => (
                  <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)} className={cn("-mb-px flex items-center gap-1.5 whitespace-nowrap border-b-2 px-2 pb-2.5 pt-1 text-caption font-medium transition-colors sm:px-3", tab === id ? "border-foreground text-foreground" : "border-transparent text-muted-foreground hover:text-foreground")}>
                    <Icon size={14} className={cn("max-sm:hidden", id === "running" && lists.running.length && "animate-spin [animation-duration:2.4s]")} />
                    {label}
                    {count(id) > 0 && <span className={cn("rounded-full px-1.5 text-micro tabular-nums", id === "todo" ? "bg-brand text-brand-foreground" : "bg-accent text-muted-foreground")}>{count(id)}</span>}
                  </button>
                ))}
                <button onClick={onAgenda} aria-label={t("Agenda")} className="ml-auto flex items-center gap-1.5 pb-2.5 pt-1 text-caption text-muted-foreground hover:text-foreground"><CalendarClock size={14} /> <span className="max-sm:hidden">{t("Agenda")}</span></button>
              </div>
              {tab === "todo" && asks.length > 0 && (
                <div className={cn("mt-5 grid items-start gap-x-3 gap-y-4", asks.length > 1 && "sm:grid-cols-2")}>
                  {asks.map((a) => <ApprovalCard key={a.id} approval={a} agent={owner(a.agentId)} onDecide={onDecide} onOpen={() => onOpen(a.agentId)} />)}
                </div>
              )}
              {tab === "todo" && <Plans plans={mine} className="mt-5" onChange={onChange} />}
              {tab === "journal" ? (
                <Journal agents={agents} onOpen={onOpen} />
              ) : shown.length ? (
                <ul className="mt-2 flex flex-col">
                  {shown.map((row, i) => (
                    <li key={row.key} className="animate-page" style={{ animationDelay: `${i * 35}ms` }}>
                      <button onClick={() => onOpen(row.pok.id)} className="group flex w-full items-center gap-3 rounded-[14px] px-2.5 py-2.5 text-left transition-colors hover:bg-accent">
                        <AgentAvatar agent={row.pok} size={34} mood={agentStatus(row.pok, { activity: activity[row.pok.id], pending: pendingFor(row.pok.id) }).mood} />
                        <span className="min-w-0 flex-1">
                          <span className="flex items-center gap-1.5 text-caption">
                            <span className="font-semibold">{row.pok.name}</span>
                            <span className="truncate text-muted-foreground">{row.note}</span>
                          </span>
                          <span className={"mt-0.5 block truncate text-caption text-muted-foreground"}>{row.title}</span>
                        </span>
                        {tab === "running" && <span className="flex gap-0.5" aria-hidden>{[0, 1, 2].map((d) => <span key={d} className="size-1 animate-pulse rounded-full bg-ink-3" style={{ animationDelay: `${d * 160}ms` }} />)}</span>}
                        {row.time > 0 && <span className="shrink-0 text-micro tabular-nums text-ink-3">{dayLabel(row.time) === t("Aujourd’hui") ? clock(row.time) : dayLabel(row.time)}</span>}
                        <ChevronRight size={15} className="shrink-0 text-ink-3 opacity-0 transition-opacity group-hover:opacity-100" />
                      </button>
                    </li>
                  ))}
                </ul>
              ) : tab === "todo" && (asks.length || mine.length) ? null : (
                <p className="px-3 py-10 text-center text-caption text-ink-3">
                  {tab === "todo" ? t("Rien ne t’attend. Confie-leur quelque chose.") : tab === "running" ? t("Personne ne travaille en ce moment.") : t("Pas encore de conversation.")}
                </p>
              )}
            </section>
            <Talks talks={talks} className="mt-10" onChange={onChange} />
            <Plans plans={plans.filter((p) => !needsMe(p))} className="mt-10" onChange={onChange} />
            <Today agents={agents} agenda={agenda} onOpen={onOpen} onAgenda={onAgenda} onChange={onChange} />
          </>
        )}
      </div>
    </div>
  );
}
