"use client";

import { useEffect, useState } from "react";
import { CalendarClock, Check, Pencil, Plus } from "lucide-react";
import { GoogleAgenda } from "@/components/app/google-agenda";
import { MissionEditor, ReminderEditor } from "@/components/app/agenda-editors";
import { MissionIdeas } from "@/components/app/mission-ideas";
import { Todos } from "@/components/app/todos";
import { AgentAvatar } from "@/components/agents/agent-avatar";
import { Plans } from "@/components/team/plans";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { useConfirm, useToast } from "@/components/ui/feedback";
import { Page, SectionTitle } from "@/components/ui/page";
import { api } from "@/lib/client";
import { clock, dayLabel, longDate, scheduleLabel } from "@/lib/format";
import { enablePush, pushState, type PushState } from "@/lib/push";
import { language, t } from "@/lib/i18n";

function Entry({ time, title, detail, agent, onEdit, children }: { onEdit?: () => void; time: string; title: string; detail: string; agent?: any; children?: React.ReactNode }) {
  return (
    <li className="flex items-center gap-3 px-4 py-3">
      <span className="w-11 shrink-0 text-ui tabular-nums text-muted-foreground">{time}</span>
      {agent && <AgentAvatar agent={{ ...agent, paused: false, offline: null }} size={28} className="max-sm:hidden" />}
      <span className="min-w-0 flex-1">
        <span className="block text-ui font-medium [overflow-wrap:anywhere]">{title}</span>
        <span className="block text-caption text-muted-foreground">{detail}</span>
      </span>
      {onEdit && <Button variant="ghost" size="sm" icon aria-label={t("Modifier {0}", title)} onClick={onEdit} className="text-ink-3"><Pencil size={15} /></Button>}
      {children}
    </li>
  );
}

const LIST = "divide-y divide-border rounded-card border border-border";

// « Aujourd’hui », « Vendredi » dans la semaine, la date au-delà.
function futureDay(time: number) {
  if (dayLabel(time) === t("Aujourd’hui")) return t("Aujourd’hui");
  if (time - Date.now() > 6 * 864e5) return longDate(time);
  const name = new Date(time).toLocaleDateString(language(), { weekday: "long" });
  return name.charAt(0).toUpperCase() + name.slice(1);
}

// Les missions, les rappels et les réunions de la bande, au même endroit.
export function Agenda({ agenda, plans = [], agents, computers, email, isAdmin, onAsk, onAllow, onComputers, onOpen, onNewAgent, onMission, onChange }: { plans?: any[]; computers: any[]; email?: string; isAdmin: boolean; onAsk: (agent: any, text: string) => void; onAllow: (agent: any) => Promise<void>; onComputers: () => void; onMission: () => void; agenda: any; agents: any[]; onOpen: (id: string) => void; onNewAgent: () => void; onChange: () => Promise<void> }) {
  const [done, setDone] = useState<number[]>([]);
  const [ideas, setIdeas] = useState(false);
  const [editing, setEditing] = useState<{ mission?: any; reminder?: any } | null>(null); // { mission: null } : une nouvelle
  const toast = useToast();
  const confirm = useConfirm();
  const [notifications, setNotifications] = useState<PushState | null>(null);
  useEffect(() => {
    pushState().then(setNotifications, () => {});
  }, []);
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
        toast(t("C’est parti"), { detail: t("{0} s’y met. Le résultat arrive dans sa conversation.", owner(found.agentId)?.name ?? t("Le Pok")) });
        onOpen(found.agentId);
      }
      await onChange();
    } catch (e) {
      toast(t("Impossible"), { tone: "error", detail: e.message });
    }
  }

  // Demandé sur un clic : les navigateurs refusent sinon.
  async function allowNotifications() {
    try {
      await enablePush();
      toast(t("C’est noté"), { detail: t("Cet appareil sera prévenu, même l’app fermée.") });
    } catch (e) {
      toast(t("Réglage non enregistré"), { tone: "error", detail: e.message });
    }
    setNotifications(await pushState().catch(() => null));
  }

  const today = [
    ...agenda.reminders.filter((r) => futureDay(r.at) === t("Aujourd’hui")).map((r) => ({ reminder: r, time: clock(r.at) })),
    ...agenda.meetings.map((m) => ({ meeting: m, time: m.time })),
  ].sort((a, b) => a.time.localeCompare(b.time));
  const days: { label: string; items: any[] }[] = today.length ? [{ label: t("Aujourd’hui"), items: today }] : [];
  for (const r of agenda.reminders) {
    const label = futureDay(r.at);
    if (label === t("Aujourd’hui")) continue;
    if (days.at(-1)?.label !== label) days.push({ label, items: [] });
    days.at(-1).items.push({ reminder: r, time: clock(r.at) });
  }

  return (
    <Page
      title={t("Agenda")}
      subtitle={t("Missions, rappels et réunions. Pour en ajouter, dis-le simplement à un Pok.")}
      action={
        <div className="flex gap-2">
          <Button onClick={() => (agents.length ? setEditing({ reminder: null }) : onNewAgent())}><Plus size={15} /> {t("Rappel")}</Button>
          <Button onClick={() => setIdeas(true)}><Plus size={15} /> {t("Mission")}</Button>
        </div>
      }
    >
      {ideas && <MissionIdeas agents={agents} onClose={() => setIdeas(false)} onOther={onMission} onWrite={() => setEditing({ mission: null })} onAdded={onChange} />}
      {editing && "mission" in editing && <MissionEditor mission={editing.mission} agents={agents} onClose={() => setEditing(null)} onChange={onChange} />}
      {editing && "reminder" in editing && <ReminderEditor reminder={editing.reminder} agents={agents} onClose={() => setEditing(null)} onChange={onChange} />}
      <div className="flex flex-col gap-8">
        <GoogleAgenda agents={agents} computers={computers} email={email} isAdmin={isAdmin} onAsk={onAsk} onAllow={onAllow} onComputers={onComputers} />
        <Plans plans={plans} onChange={onChange} />
        <Todos todos={agenda.todos} onChange={onChange} />
        {agenda.missions.length > 0 && (
          <section>
            <SectionTitle action={notifications === "off" && <Button variant="ghost" size="sm" onClick={allowNotifications}>{t("Me prévenir quand c’est fait")}</Button>}>{t("Missions")}</SectionTitle>
            <ul className={LIST}>
              {agenda.missions.map((m) => (
                <Entry key={m.id} time={clock(m.nextAt)} onEdit={() => setEditing({ mission: m })} title={m.title} detail={t("{0} · {1} · prochaine : {2}", scheduleLabel(m.schedule), m.team?.length ? m.team.join(" → ") : (owner(m.agentId)?.name ?? t("un Pok")), language() === "fr" ? futureDay(m.nextAt).toLowerCase() : futureDay(m.nextAt))} agent={owner(m.agentId)}>
                  <span className="flex shrink-0 gap-1 max-sm:flex-col">
                    <Button size="sm" onClick={() => mission(m.id, "POST")}>{t("Lancer")}</Button>
                    <Button size="sm" variant="ghost" onClick={() => mission(m.id, "DELETE")}>{t("Arrêter")}</Button>
                  </span>
                </Entry>
              ))}
            </ul>
          </section>
        )}
        {days.map((day) => (
          <section key={day.label}>
            <SectionTitle>{day.label}</SectionTitle>
            <ul className={LIST}>
              {day.items.map(({ reminder: r, meeting: m, time }) =>
                m ? (
                  <Entry key={`m${m.agentId}`} time={time} title={t("Réunion de la bande")} detail={t("Tous les jours, animée par {0}", owner(m.agentId)?.name ?? t("un Pok"))} agent={owner(m.agentId)}>
                    <Button size="sm" variant="ghost" onClick={() => onOpen(m.agentId)}>{t("Ouvrir")}</Button>
                  </Entry>
                ) : (
                  <Entry key={r.id} time={time} onEdit={() => setEditing({ reminder: r })} title={r.text} detail={t("Rappel de {0}", owner(r.agentId)?.name ?? t("un Pok"))} agent={owner(r.agentId)}>
                    <Button size="sm" onClick={() => tick(r.id)} disabled={done.includes(r.id)}><Check size={14} /> {done.includes(r.id) ? t("Fait !") : t("C’est fait")}</Button>
                  </Entry>
                ),
              )}
            </ul>
          </section>
        ))}
        {!days.length && !agenda.missions.length && (
          <EmptyState icon={CalendarClock} title={t("Rien de prévu pour l’instant")} action={<Button onClick={() => setIdeas(true)}>{t("Choisir une mission toute prête")}</Button>}>
            {t("« Rappelle-moi d’appeler Léa demain à 9 h » : un Pok s’en occupe.")}
          </EmptyState>
        )}
      </div>
    </Page>
  );
}
