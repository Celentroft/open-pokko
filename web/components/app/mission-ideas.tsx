"use client";

import { useState } from "react";
import { BookOpen, CalendarCheck, ChevronRight, Eye, MessageSquare, Newspaper, PenLine, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { useToast } from "@/components/ui/feedback";
import { Modal, ModalHeader } from "@/components/ui/modal";
import { canWork } from "@/components/app/agenda-editors";
import { AGENT_TYPES } from "@/lib/agents";
import { api } from "@/lib/client";
import { t } from "@/lib/i18n";

// `ask` : ce qu'il faut préciser. `souls` : qui la fait le mieux. `days` : un libellé que le serveur comprend.
type Idea = { id: string; icon: any; title: string; what: string; souls: string[]; time: string; days: string; ask?: { label: string; placeholder: string }; task: (answer: string) => string };

const IDEAS: Idea[] = [
  {
    id: "brief", icon: Sun, title: t("Le brief du matin"), what: t("Ta journée en un coup d’œil : agenda, choses à faire, rappels, météo."), souls: ["organizer", "assistant"], time: "08:00", days: "tous les jours",
    ask: { label: t("Ta ville, pour la météo"), placeholder: "Lyon" },
    task: (city) => t("Prépare mon brief du matin. Regarde ma liste de choses à faire, mes rappels, mon agenda Google s’il est branché, et la météo du jour à {0}. Fais court : ce qui compte aujourd’hui d’abord, puis ce qui est en retard.", city),
  },
  {
    id: "news", icon: Newspaper, title: t("La veille"), what: t("Les nouveautés sur un sujet, avec les sources."), souls: ["researcher", "assistant"], time: "09:00", days: "semaine",
    ask: { label: t("Quel sujet ?"), placeholder: t("Le cyclisme, l’IA, mon quartier…") },
    task: (topic) => t("Fais ma veille sur : {0}. Cherche ce qui est nouveau depuis ton dernier compte rendu, garde cinq nouvelles au plus, une phrase et un lien pour chacune. S’il n’y a rien de neuf, dis-le.", topic),
  },
  {
    id: "watch", icon: Eye, title: t("Surveiller une page"), what: t("Un prix, une date, une annonce : il te dit ce qui a changé."), souls: ["researcher", "assistant"], time: "12:00", days: "tous les jours",
    ask: { label: t("L’adresse de la page, et quoi surveiller"), placeholder: t("https://… le prix du billet") },
    task: (page) => t("Surveille cette page : {0}. Lis-la et compare avec ton dernier compte rendu. Dis-moi ce qui a changé, ou « Rien de nouveau » en une ligne. Note toujours la valeur du jour, pour la prochaine fois.", page),
  },
  {
    id: "week", icon: CalendarCheck, title: t("Le bilan de la semaine"), what: t("Ce qui est fait, ce qui reste, et trois priorités pour la suite."), souls: ["organizer", "leader", "assistant"], time: "17:00", days: "vendredi",
    task: () => t("Fais le bilan de ma semaine. Regarde ma liste de choses à faire et relis nos conversations des derniers jours. Dis ce qui est fait, ce qui traîne, et propose trois priorités pour la semaine prochaine."),
  },
  {
    id: "learn", icon: BookOpen, title: t("Une chose à apprendre"), what: t("Une petite leçon par jour, avec une question à la fin."), souls: ["mentor", "assistant"], time: "18:30", days: "tous les jours",
    ask: { label: t("Tu veux apprendre quoi ?"), placeholder: t("L’espagnol, l’histoire de l’art…") },
    task: (topic) => t("Apprends-moi une chose nouvelle sur : {0}. Une leçon courte, un exemple, puis une question pour vérifier. Ne répète pas tes leçons précédentes.", topic),
  },
];

const DAYS = [
  { id: "tous les jours", label: t("Tous les jours") },
  { id: "semaine", label: t("En semaine") },
  { id: "week-end", label: t("Le week-end") },
  ...["lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi", "dimanche"].map((id) => ({ id, label: t("Chaque {0}", t(id)) })),
];

// Des missions toutes prêtes : on en choisit une, on règle l'heure et le Pok, c'est programmé.
export function MissionIdeas({ agents, onClose, onOther, onWrite, onAdded }: { agents: any[]; onClose: () => void; onOther: () => void; onWrite: () => void; onAdded: () => Promise<void> }) {
  const able = agents.filter(canWork);
  const [idea, setIdea] = useState<Idea | null>(null);
  const [form, setForm] = useState({ answer: "", time: "", days: "", agentId: "" });
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const set = (key: string) => (e: any) => setForm((f) => ({ ...f, [key]: e.target.value }));

  function choose(next: Idea) {
    const best = next.souls.map((soul) => able.find((a) => a.type === soul)).find(Boolean) ?? able[0];
    setForm({ answer: "", time: next.time, days: next.days, agentId: best.id });
    setIdea(next);
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await api("missions", "POST", { agentId: form.agentId, title: idea.title, task: idea.task(form.answer.trim()), time: form.time, days: form.days });
      await onAdded();
      toast(t("Mission programmée"), { detail: t("{0} s’en occupe. « Lancer » pour l’essayer tout de suite.", able.find((a) => a.id === form.agentId)?.name) });
      onClose();
    } catch (error) {
      toast(t("Mission non programmée"), { tone: "error", detail: error.message });
      setBusy(false);
    }
  }

  return (
    <Modal label={t("Nouvelle mission")} onClose={onClose} className="max-w-[520px]">
      <ModalHeader title={idea ? idea.title : t("Nouvelle mission")} onClose={onClose} />
      {idea ? (
        <form onSubmit={save} className="flex flex-col gap-4 px-6 pb-6 max-sm:px-4">
          <p className="text-ui text-muted-foreground">{idea.what}</p>
          {idea.ask && <Field label={idea.ask.label}>{(p) => <input {...p} data-autofocus required maxLength={300} className="field" placeholder={idea.ask.placeholder} value={form.answer} onChange={set("answer")} />}</Field>}
          <div className="grid grid-cols-2 gap-3">
            <Field label={t("Quand")}>{(p) => <select {...p} className="field" value={form.days} onChange={set("days")}>{DAYS.map((d) => <option key={d.id} value={d.id}>{d.label}</option>)}</select>}</Field>
            <Field label={t("À quelle heure")}>{(p) => <input {...p} type="time" required className="field" value={form.time} onChange={set("time")} />}</Field>
          </div>
          <Field label={t("Qui s’en charge")}>{(p) => <select {...p} className="field" value={form.agentId} onChange={set("agentId")}>{able.map((a) => <option key={a.id} value={a.id}>{a.name} · {AGENT_TYPES[a.type]?.label}</option>)}</select>}</Field>
          <div className="mt-1 flex justify-between gap-2">
            <Button type="button" variant="ghost" onClick={() => setIdea(null)}>{t("Retour")}</Button>
            <Button type="submit" variant="primary" busy={busy}>{t("Programmer")}</Button>
          </div>
        </form>
      ) : (
        <ul className="flex flex-col gap-0.5 px-3 pb-4 max-sm:px-1">
          {[...(able.length ? [...IDEAS, { id: "write", icon: PenLine, title: t("Écrire ma mission"), what: t("Tu décris le travail, les jours et l’heure."), open: onWrite }] : []), { id: "other", icon: MessageSquare, title: t("Autre chose"), what: t("Dis-le avec tes mots à un Pok."), open: onOther }].map((i: any) => (
            <li key={i.id}>
              <button type="button" onClick={() => (i.task ? choose(i) : (onClose(), i.open()))} className="flex w-full items-center gap-3.5 rounded-card px-3 py-2.5 text-left hover:bg-accent">
                <span className="grid size-10 shrink-0 place-items-center rounded-control bg-muted text-muted-foreground"><i.icon size={18} /></span>
                <span className="min-w-0 flex-1">
                  <span className="block text-ui font-medium">{i.title}</span>
                  <span className="block text-caption text-muted-foreground">{i.what}</span>
                </span>
                <ChevronRight size={16} className="shrink-0 text-ink-3" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </Modal>
  );
}
