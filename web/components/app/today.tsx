"use client";

import { useEffect, useState } from "react";
import { ChevronRight, Hourglass, ListChecks, MessagesSquare, Rocket, ShieldCheck } from "lucide-react";
import { AgentAvatar } from "@/components/agents/agent-avatar";
import { Tick, dueLabel, todayISO } from "@/components/app/todos";
import { useToast } from "@/components/ui/feedback";
import { SectionTitle } from "@/components/ui/page";
import { api } from "@/lib/client";
import { clock, dayLabel } from "@/lib/format";
import { t } from "@/lib/i18n";

const MAX = 6;

// Ce qui compte aujourd'hui, sous le champ de la bande : les accords à donner, ce qui est à faire, ce qui arrive.
export function Today({ agents, agenda, pendingFor, onOpen, onAgenda, onChange }: { agents: any[]; agenda: any; pendingFor: (id: string) => number; onOpen: (id: string) => void; onAgenda: () => void; onChange: () => Promise<void> }) {
  const [ticked, setTicked] = useState<number[]>([]);
  // Une heure passée quitte la liste d'elle-même.
  const [now, setNow] = useState(() => Date.now());
  const toast = useToast();
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, []);

  const owner = (id: string) => agents.find((a) => a.id === id);
  const isToday = (at: number) => dayLabel(at) === t("Aujourd’hui");
  const waiting = agents.filter((a) => pendingFor(a.id) > 0);
  const todos = agenda.todos.filter((x) => !x.doneAt && x.due && x.due <= todayISO());
  const coming = [
    ...agenda.reminders.filter((r) => isToday(r.at)).map((r) => ({ key: `r${r.id}`, time: clock(r.at), text: r.text, icon: Hourglass, agentId: r.agentId })),
    ...agenda.meetings.map((m) => ({ key: `m${m.agentId}`, time: m.time, text: t("Réunion de la bande"), icon: MessagesSquare, agentId: m.agentId })),
    ...agenda.missions.filter((m) => isToday(m.nextAt)).map((m) => ({ key: m.id, time: clock(m.nextAt), text: m.title, icon: Rocket, agentId: m.agentId })),
  ]
    .filter((x) => x.time >= clock(now))
    .sort((a, b) => a.time.localeCompare(b.time));

  async function tick(id: number) {
    setTicked((all) => [...all, id]);
    try {
      await api(`todos/${id}`, "PATCH", { done: true });
      // Le temps de voir la coche avant que la ligne parte.
      setTimeout(onChange, 700);
    } catch (e) {
      setTicked((all) => all.filter((x) => x !== id));
      toast(t("Impossible"), { tone: "error", detail: e.message });
    }
  }

  const ROW = "flex min-h-11 w-full items-center gap-3 px-4 py-2 text-left";
  const rows = [
    ...waiting.map((a) => (
      <button key={`w${a.id}`} type="button" onClick={() => onOpen(a.id)} className={`${ROW} hover:bg-accent`}>
        <span className="grid size-5 shrink-0 place-items-center text-warning"><ShieldCheck size={17} /></span>
        <span className="min-w-0 flex-1 truncate text-ui font-medium">{t("{0} attend ton accord", a.name)}</span>
        <AgentAvatar agent={a} size={20} /> <ChevronRight size={15} className="shrink-0 text-ink-3" />
      </button>
    )),
    ...todos.map((x) => (
      <div key={`t${x.id}`} className={ROW}>
        <Tick done={ticked.includes(x.id)} label={x.text} onClick={() => tick(x.id)} />
        <span className={`min-w-0 flex-1 truncate text-ui ${ticked.includes(x.id) ? "text-ink-3 line-through" : ""}`}>{x.text}</span>
        {x.due < todayISO() && <span className="shrink-0 text-caption text-destructive">{t("En retard · {0}", dueLabel(x.due))}</span>}
      </div>
    )),
    ...coming.map((x) => (
      <button key={x.key} type="button" onClick={() => onOpen(x.agentId)} className={`${ROW} hover:bg-accent`}>
        <span className="grid size-5 shrink-0 place-items-center text-ink-3"><x.icon size={17} /></span>
        <span className="min-w-0 flex-1 truncate text-ui">{x.text}</span>
        <span className="shrink-0 text-caption tabular-nums text-muted-foreground">{x.time}</span>
        {owner(x.agentId) && <AgentAvatar agent={{ ...owner(x.agentId), paused: false, offline: null }} size={20} />}
      </button>
    )),
  ];
  if (!rows.length) return null;
  return (
    <section className="mt-10 w-full" style={{ animation: "fade-up 320ms var(--ease-out) both" }}>
      <SectionTitle action={<button type="button" onClick={onAgenda} className="rounded-chip text-caption text-ink-3 hover:text-foreground">{rows.length > MAX ? t("Tout voir ({0})", rows.length) : t("Agenda")}</button>}>
        <span className="flex items-center gap-2"><ListChecks size={14} aria-hidden /> {t("Aujourd’hui")}</span>
      </SectionTitle>
      <div className="divide-y divide-border overflow-hidden rounded-card border border-border">{rows.slice(0, MAX)}</div>
    </section>
  );
}
