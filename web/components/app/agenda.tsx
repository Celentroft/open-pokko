"use client";

import { useState } from "react";
import { AgentAvatar } from "@/components/agents/agent-avatar";
import { useConfirm, useToast } from "@/components/ui/feedback";
import { api } from "@/lib/client";
import { clock, dayLabel, longDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { t } from "@/lib/i18n";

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
  if (dayLabel(time) === "Aujourd’hui") return t("Aujourd’hui");
  if (time - Date.now() > 6 * 864e5) return longDate(time);
  const name = new Date(time).toLocaleDateString("fr-FR", { weekday: "long" });
  return name.charAt(0).toUpperCase() + name.slice(1);
}

// Les missions, les rappels et les réunions de la bande, au même endroit.
export function Agenda({ agenda, agents, onOpen, onAdd, onMission, onChange }: { onMission: () => void; agenda: any; agents: any[]; onOpen: (id: string) => void; onAdd: () => void; onChange: () => Promise<void> }) {
  const [done, setDone] = useState<number[]>([]);
  const toast = useToast();
  const confirm = useConfirm();
  const [notifications, setNotifications] = useState(() => (typeof Notification === "undefined" ? "unsupported" : Notification.permission));
  const owner = (id) => agents.find((a) => a.id === id);

  async function tick(id: number) {
    setDone((d) => [...d, id]);
    try {
      await api(`reminders/${id}`, "DELETE");
      // Le temps de voir « Fait ! » avant que la ligne parte.
      setTimeout(onChange, 900);
    } catch (e) {
      setDone((d) => d.filter((x) => x !== id));
      toast(t("Impossible de le cocher"), { tone: "error", detail: e.message });
    }
  }

  async function mission(id: string, method: "POST" | "DELETE") {
    const found = agenda.missions.find((m) => m.id === id);
    if (method === "DELETE" && !(await confirm({ title: t("Arrêter « {0} » ?", found.title), body: t("Le Pok ne la fera plus."), action: t("Arrêter"), danger: true }))) return;
    try {
      await api(`missions/${id}`, method);
      if (method === "POST") {
        toast(t("C’est parti"), { detail: t("{0} s’y met. Le résultat arrive dans sa conversation.", owner(found.agentId)?.name ?? "Le Pok") });
        onOpen(found.agentId);
      }
      await onChange();
    } catch (e) {
      toast(t("Impossible"), { tone: "error", detail: e.message });
    }
  }

  // Demandé sur un clic : les navigateurs refusent sinon.
  async function allowNotifications() {
    setNotifications(await Notification.requestPermission());
  }

  const today = [
    ...agenda.reminders.filter((r) => futureDay(r.at) === "Aujourd’hui").map((r) => ({ reminder: r, time: clock(r.at) })),
    ...agenda.meetings.map((m) => ({ meeting: m, time: m.time })),
  ].sort((a, b) => a.time.localeCompare(b.time));
  const days: { label: string; items: any[] }[] = today.length ? [{ label: t("Aujourd’hui"), items: today }] : [];
  for (const r of agenda.reminders) {
    const label = futureDay(r.at);
    if (label === "Aujourd’hui") continue;
    if (days.at(-1)?.label !== label) days.push({ label, items: [] });
    days.at(-1).items.push({ reminder: r, time: clock(r.at) });
  }

  return (
    <div className="animate-page h-full overflow-y-auto">
      <div className="mx-auto flex max-w-[760px] flex-col gap-4 px-4 pb-10 pt-4 sm:px-6">
        <h1 className="text-[30px] font-bold leading-tight sm:text-[36px]">{t("Ce que la bande a prévu")}</h1>
        {agenda.missions.length > 0 && (
          <section className="flex flex-col gap-4">
            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-[17px] font-semibold text-muted-foreground">{t("Missions")}</h2>
              {notifications === "default" && (
                <button onClick={allowNotifications} className="text-ui font-semibold text-brand hover:underline">{t("Me prévenir quand c’est fait")}</button>
              )}
            </div>
            <ul className="flex flex-col gap-4">
              {agenda.missions.map((m) => (
                <Entry key={m.id} time={clock(m.nextAt)} title={m.title} detail={t("{0} · {1} · prochaine : {2}", m.when, m.team?.length ? m.team.join(" → ") : (owner(m.agentId)?.name ?? "un Pok"), futureDay(m.nextAt).toLowerCase())} agent={owner(m.agentId)}>
                  <span className="flex gap-2 max-sm:flex-col">
                    <button onClick={() => mission(m.id, "POST")} className={cn(PILL, "border-[#5FD6A0] hover:bg-accent")}>{t("Lancer")}</button>
                    <button onClick={() => mission(m.id, "DELETE")} className={cn(PILL, "border-border-strong hover:bg-accent")}>{t("Arrêter")}</button>
                  </span>
                </Entry>
              ))}
            </ul>
          </section>
        )}
        {days.map((day) => (
          <section key={day.label} className="flex flex-col gap-4">
            <h2 className="mt-2.5 text-[17px] font-semibold text-muted-foreground">{day.label}</h2>
            <ul className="flex flex-col gap-4">
              {day.items.map(({ reminder: r, meeting: m, time }) =>
                m ? (
                  <Entry key={`m${m.agentId}`} time={time} title={t("Réunion de la bande")} detail={t("Tous les jours, animée par {0}", owner(m.agentId)?.name ?? "un Pok")} agent={owner(m.agentId)}>
                    <button onClick={() => onOpen(m.agentId)} className={cn(PILL, "border-border-strong hover:bg-accent")}>{t("Ouvrir")}</button>
                  </Entry>
                ) : (
                  <Entry key={r.id} time={time} title={r.text} detail={t("Rappel de {0}", owner(r.agentId)?.name ?? "un Pok")} agent={owner(r.agentId)}>
                    <button onClick={() => tick(r.id)} disabled={done.includes(r.id)} className={cn(PILL, "border-[#5FD6A0]", done.includes(r.id) ? "bg-[#5FD6A0] text-[#2B1D16]" : "hover:bg-accent")}>
                      {done.includes(r.id) ? t("Fait !") : t("C’est fait")}
                    </button>
                  </Entry>
                ),
              )}
            </ul>
          </section>
        ))}
        <button onClick={onMission} className="mt-3.5 w-full rounded-[26px] border-[3px] border-dashed border-border-strong p-5 text-center text-[17px] font-medium hover:border-brand">
          {t("Donner une mission : un Pok la fait tout seul, à l’heure que tu veux")}
        </button>
        <button onClick={onAdd} className="w-full rounded-[26px] border-[3px] border-dashed border-border-strong p-5 text-center text-[17px] font-medium hover:border-brand">
          {days.length || agenda.missions.length ? t("Ajouter un rappel") : t("Rien de prévu pour l’instant")} {t(": dis-le simplement à un Pok")}
        </button>
      </div>
    </div>
  );
}
