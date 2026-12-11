"use client";

import { useState } from "react";
import { AgentAvatar } from "@/components/agents/agent-avatar";
import { useToast } from "@/components/ui/feedback";
import { api } from "@/lib/client";
import { clock, dayLabel, longDate } from "@/lib/format";
import { cn } from "@/lib/utils";

const PILL = "flex h-11 shrink-0 items-center rounded-full border-2 px-5 text-body font-semibold";

function Entry({ time, title, detail, agent, children }: { time: string; title: string; detail: string; agent?: any; children?: React.ReactNode }) {
  return (
    <li className="flex items-center gap-4 rounded-[26px] border-2 border-border bg-surface px-5 py-4 shadow-[0_6px_0_var(--edge)]">
      <span className="w-[66px] shrink-0 text-[22px] font-bold tabular-nums">{time}</span>
      {agent && <AgentAvatar agent={{ ...agent, paused: false, offline: null }} size={44} className="max-sm:hidden" />}
      <span className="min-w-0 flex-1">
        <span className="block text-[18px] font-semibold leading-6">{title}</span>
        <span className="block text-ui text-muted-foreground">{detail}</span>
      </span>
      {children}
    </li>
  );
}

// « Aujourd’hui », « Vendredi » dans la semaine, la date au-delà.
function futureDay(time: number) {
  if (dayLabel(time) === "Aujourd’hui") return "Aujourd’hui";
  if (time - Date.now() > 6 * 864e5) return longDate(time);
  const name = new Date(time).toLocaleDateString("fr-FR", { weekday: "long" });
  return name.charAt(0).toUpperCase() + name.slice(1);
}

// Les rappels et les réunions de la bande, au même endroit.
export function Agenda({ agenda, agents, onOpen, onAdd, onChange }: { agenda: any; agents: any[]; onOpen: (id: string) => void; onAdd: () => void; onChange: () => Promise<void> }) {
  const [done, setDone] = useState<number[]>([]);
  const toast = useToast();
  const owner = (id) => agents.find((a) => a.id === id);

  async function tick(id: number) {
    setDone((d) => [...d, id]);
    try {
      await api(`reminders/${id}`, "DELETE");
      // Le temps de voir « Fait ! » avant que la ligne parte.
      setTimeout(onChange, 900);
    } catch (e) {
      setDone((d) => d.filter((x) => x !== id));
      toast("Impossible de le cocher", { tone: "error", detail: e.message });
    }
  }

  const today = [
    ...agenda.reminders.filter((r) => futureDay(r.at) === "Aujourd’hui").map((r) => ({ reminder: r, time: clock(r.at) })),
    ...agenda.meetings.map((m) => ({ meeting: m, time: m.time })),
  ].sort((a, b) => a.time.localeCompare(b.time));
  const days: { label: string; items: any[] }[] = today.length ? [{ label: "Aujourd’hui", items: today }] : [];
  for (const r of agenda.reminders) {
    const label = futureDay(r.at);
    if (label === "Aujourd’hui") continue;
    if (days.at(-1)?.label !== label) days.push({ label, items: [] });
    days.at(-1).items.push({ reminder: r, time: clock(r.at) });
  }

  return (
    <div className="animate-page h-full overflow-y-auto">
      <div className="mx-auto flex max-w-[760px] flex-col gap-4 px-4 pb-10 pt-4 sm:px-6">
        <h1 className="text-[30px] font-bold leading-tight sm:text-[36px]">Ce que la bande a prévu</h1>
        {days.map((day) => (
          <section key={day.label} className="flex flex-col gap-4">
            <h2 className="mt-2.5 text-[17px] font-semibold text-muted-foreground">{day.label}</h2>
            <ul className="flex flex-col gap-4">
              {day.items.map(({ reminder: r, meeting: m, time }) =>
                m ? (
                  <Entry key={`m${m.agentId}`} time={time} title="Réunion de la bande" detail={`Tous les jours, animée par ${owner(m.agentId)?.name ?? "un Pok"}`} agent={owner(m.agentId)}>
                    <button onClick={() => onOpen(m.agentId)} className={cn(PILL, "border-border-strong hover:bg-accent")}>Ouvrir</button>
                  </Entry>
                ) : (
                  <Entry key={r.id} time={time} title={r.text} detail={`Rappel de ${owner(r.agentId)?.name ?? "un Pok"}`} agent={owner(r.agentId)}>
                    <button onClick={() => tick(r.id)} disabled={done.includes(r.id)} className={cn(PILL, "border-[#5FD6A0]", done.includes(r.id) ? "bg-[#5FD6A0] text-[#2B1D16]" : "hover:bg-accent")}>
                      {done.includes(r.id) ? "Fait !" : "C’est fait"}
                    </button>
                  </Entry>
                ),
              )}
            </ul>
          </section>
        ))}
        <button onClick={onAdd} className="mt-3.5 w-full rounded-[26px] border-[3px] border-dashed border-border-strong p-5 text-center text-[17px] font-medium hover:border-brand">
          {days.length ? "Ajouter quelque chose" : "Rien de prévu pour l’instant"} : dis-le simplement à un Pok
        </button>
      </div>
    </div>
  );
}
