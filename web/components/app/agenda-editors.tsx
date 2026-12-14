"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { useToast } from "@/components/ui/feedback";
import { Modal, ModalHeader } from "@/components/ui/modal";
import { Segmented } from "@/components/ui/segmented";
import { AGENT_TYPES, offlineReason } from "@/lib/agents";
import { api } from "@/lib/client";
import { dayName } from "@/lib/format";
import { t } from "@/lib/i18n";
import { cn } from "@/lib/utils";

export const canWork = (a: any) => !offlineReason(a) && !a.untrusted && AGENT_TYPES[a.type]?.tools !== "none";

export function WhichPok({ label, agents, value, onChange }: { label: string; agents: any[]; value: string; onChange: (id: string) => void }) {
  return (
    <Field label={label}>
      {(p) => <select {...p} className="field" value={value} onChange={(e) => onChange(e.target.value)}>{agents.map((a) => <option key={a.id} value={a.id}>{a.name} · {AGENT_TYPES[a.type]?.label}</option>)}</select>}
    </Field>
  );
}

// Enregistre, recharge et ferme ; en cas d'échec, la saisie reste là.
function useSave(onClose: () => void, onChange: () => Promise<void>) {
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const save = async (work: () => Promise<unknown>, done: string) => {
    setBusy(true);
    try {
      await work();
      await onChange();
      toast(done);
      onClose();
    } catch (error) {
      toast(t("Réglage non enregistré"), { tone: "error", detail: error.message });
      setBusy(false);
    }
  };
  return { busy, save };
}

function Actions({ busy, onClose }: { busy: boolean; onClose: () => void }) {
  return (
    <div className="mt-1 flex justify-end gap-2">
      <Button type="button" onClick={onClose}>{t("Annuler")}</Button>
      <Button type="submit" variant="primary" busy={busy}>{t("Enregistrer")}</Button>
    </div>
  );
}

const ALL = [1, 2, 3, 4, 5, 6, 7];

const FORM = "flex flex-col gap-4 overflow-y-auto px-6 pb-6 max-sm:px-4";

// Écrire une mission, ou corriger celle qui existe.
export function MissionEditor({ mission, agents, onClose, onChange }: { mission?: any; agents: any[]; onClose: () => void; onChange: () => Promise<void> }) {
  const able = agents.filter((a) => canWork(a) || a.id === mission?.agentId);
  const schedule = mission?.schedule ?? {};
  const [form, setForm] = useState({ title: mission?.title ?? "", task: mission?.task ?? "", agentId: mission?.agentId ?? able[0]?.id ?? "", time: schedule.time ?? "08:00", days: schedule.days ?? ALL, every: schedule.every ?? 6 });
  const [mode, setMode] = useState(schedule.every ? "every" : "time");
  const { busy, save } = useSave(onClose, onChange);
  const set = (patch: Partial<typeof form>) => setForm((f) => ({ ...f, ...patch }));
  const team = mission?.team?.length > 0;

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const { title, task, agentId, time, days, every } = form;
    const body = { title, task, agentId, ...(mode === "every" ? { every } : { time, days }) };
    save(() => (mission ? api(`missions/${mission.id}`, "PATCH", body) : api("missions", "POST", body)), mission ? t("Mission modifiée") : t("Mission programmée"));
  }

  return (
    <Modal label={mission ? t("Modifier la mission") : t("Nouvelle mission")} onClose={onClose} dismissable={false} className="max-w-[520px]">
      <ModalHeader title={mission ? t("Modifier la mission") : t("Nouvelle mission")} onClose={onClose} />
      <form onSubmit={submit} className={FORM}>
        <Field label={t("Nom")}>{(p) => <input {...p} data-autofocus required maxLength={80} className="field" placeholder={t("Revue de presse")} value={form.title} onChange={(e) => set({ title: e.target.value })} />}</Field>
        {team ? (
          <p className="text-caption text-muted-foreground">{t("Mission en équipe : {0}. Pour changer le travail de chacun, demande-le à un Pok.", mission.team.join(" → "))}</p>
        ) : (
          <>
            <Field label={t("Ce qu’il doit faire")}>{(p) => <textarea {...p} required rows={5} maxLength={2000} className="field" placeholder={t("Cherche les nouvelles de la semaine sur… et résume-les en cinq lignes.")} value={form.task} onChange={(e) => set({ task: e.target.value })} />}</Field>
            <WhichPok label={t("Qui s’en charge")} agents={able} value={form.agentId} onChange={(agentId) => set({ agentId })} />
          </>
        )}
        <div className="flex flex-col gap-3">
          <Segmented label={t("Quand")} value={mode} onChange={setMode} className="self-start" options={[{ id: "time", label: t("À heure fixe") }, { id: "every", label: t("À intervalle") }]} />
          {mode === "every" ? (
            <Field label={t("Toutes les combien d’heures")}>{(p) => <input {...p} type="number" required min={1} max={168} className="field w-28" value={form.every} onChange={(e) => set({ every: Number(e.target.value) })} />}</Field>
          ) : (
            <div className="flex flex-wrap items-end gap-x-5 gap-y-3">
              <Field label={t("À quelle heure")}>{(p) => <input {...p} type="time" required className="field w-32" value={form.time} onChange={(e) => set({ time: e.target.value })} />}</Field>
              <div role="group" aria-label={t("Jours")} className="flex gap-1">
                {ALL.map((day) => {
                  const on = form.days.includes(day);
                  return (
                    <button key={day} type="button" aria-pressed={on} aria-label={dayName(day, "long")} title={dayName(day, "long")} onClick={() => set({ days: on ? form.days.filter((d) => d !== day) : [...form.days, day].sort() })} className={cn("grid size-9 place-items-center rounded-full text-ui font-medium uppercase transition-colors", on ? "bg-brand text-brand-foreground" : "bg-muted text-muted-foreground hover:text-foreground")}>
                      {dayName(day, "narrow")}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
        <Actions busy={busy} onClose={onClose} />
      </form>
    </Modal>
  );
}

// AAAA-MM-JJTHH:MM, à l'heure d'ici : le format du champ date et heure.
const localInput = (time: number) => new Date(time).toLocaleString("sv").slice(0, 16).replace(" ", "T");
const nextHour = () => new Date(Date.now() + 3_600_000).setMinutes(0, 0, 0);

export function ReminderEditor({ reminder, agents, onClose, onChange }: { reminder?: any; agents: any[]; onClose: () => void; onChange: () => Promise<void> }) {
  const [text, setText] = useState(reminder?.text ?? "");
  const [at, setAt] = useState(() => localInput(reminder?.at ?? nextHour() + 3_600_000));
  const [agentId, setAgentId] = useState(reminder?.agentId ?? agents[0]?.id ?? "");
  const { busy, save } = useSave(onClose, onChange);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const body = { text, at: new Date(at).getTime(), agentId };
    save(() => (reminder ? api(`reminders/${reminder.id}`, "PATCH", body) : api("reminders", "POST", body)), reminder ? t("Rappel modifié") : t("Rappel ajouté"));
  }

  return (
    <Modal label={reminder ? t("Modifier le rappel") : t("Nouveau rappel")} onClose={onClose} dismissable={false} className="max-w-[440px]">
      <ModalHeader title={reminder ? t("Modifier le rappel") : t("Nouveau rappel")} onClose={onClose} />
      <form onSubmit={submit} className={FORM}>
        <Field label={t("Quoi")}>{(p) => <input {...p} data-autofocus required maxLength={500} className="field" placeholder={t("Appeler Léa")} value={text} onChange={(e) => setText(e.target.value)} />}</Field>
        <Field label={t("Quand")}>{(p) => <input {...p} type="datetime-local" required min={localInput(Date.now())} max={localInput(Date.now() + 90 * 864e5)} className="field" value={at} onChange={(e) => setAt(e.target.value)} />}</Field>
        <WhichPok label={t("Qui te le rappelle")} agents={agents} value={agentId} onChange={setAgentId} />
        <Actions busy={busy} onClose={onClose} />
      </form>
    </Modal>
  );
}
