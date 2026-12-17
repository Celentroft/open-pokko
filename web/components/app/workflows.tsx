"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Check, Ellipsis, Loader2, Pause, Play, Plus, Trash2, UserCheck, Workflow, X, Zap } from "lucide-react";
import { AgentAvatar } from "@/components/agents/agent-avatar";
import { Markdown } from "@/components/beautiful-ui/streaming-text";
import { Button } from "@/components/ui/button";
import { useConfirm, useToast } from "@/components/ui/feedback";
import { Menu } from "@/components/ui/menu";
import { AGENT_TYPES } from "@/lib/agents";
import { api } from "@/lib/client";
import { ago, dayName, scheduleLabel } from "@/lib/format";
import { cn } from "@/lib/utils";
import { t } from "@/lib/i18n";

// Les workflows : un déclencheur, des étapes confiées aux Poks, des approbations humaines.
// Le schéma se lit de haut en bas ; une étape part quand toutes celles qu'elle attend ont fini.
// La même vue sert à suivre une exécution en direct et à modifier le workflow.

type Step = { id: string; kind: "pok" | "approval"; agentId?: string; task?: string; question?: string; after: string[] };
type Trigger = { kind: "manual" } | { kind: "schedule"; schedule: any };
type Draft = { id?: string; name: string; trigger: Trigger; steps: Step[] };

const TRIGGER = "trigger";
const newId = () => Math.random().toString(36).slice(2, 8);
const triggerLabel = (trigger: Trigger) => (trigger.kind === "schedule" ? scheduleLabel(trigger.schedule) : t("À la demande"));
const live = (run: any) => run && ["running", "waiting"].includes(run.status);

// Niveau de chaque étape dans le schéma : juste sous la plus basse de celles qu'elle attend.
function levels(steps: Step[]) {
  const level: Record<string, number> = {};
  const of = (s: Step, seen = new Set<string>()): number => {
    if (level[s.id] !== undefined) return level[s.id];
    if (seen.has(s.id)) return 1;
    seen.add(s.id);
    const deps = s.after.map((id) => steps.find((x) => x.id === id)).filter(Boolean) as Step[];
    return (level[s.id] = deps.length ? 1 + Math.max(...deps.map((d) => of(d, seen))) : 1);
  };
  steps.forEach((s) => of(s));
  const rows: Step[][] = [];
  for (const s of steps) (rows[level[s.id] - 1] ??= []).push(s);
  return rows.filter(Boolean);
}

// ── Pastille d'état d'une étape ──
function Status({ status }: { status?: string }) {
  if (status === "running") return <Loader2 size={17} className="animate-spin text-ink-3" aria-label={t("En cours")} />;
  if (status === "done") return <span aria-label={t("Terminé")} className="grid size-[17px] place-items-center rounded-full bg-foreground text-background"><Check size={11} strokeWidth={3} /></span>;
  if (status === "failed") return <span aria-label={t("Échec")} className="grid size-[17px] place-items-center rounded-full bg-destructive text-white"><X size={11} strokeWidth={3} /></span>;
  if (status === "waiting") return <span aria-label={t("En attente")} className="size-[17px] rounded-full border-2 border-[#F59E0B] motion-safe:animate-pulse" />;
  if (status === "skipped") return <span aria-label={t("Sautée")} className="size-[17px] rounded-full border-2 border-dashed border-border-strong" />;
  return <span aria-hidden className="size-[17px] rounded-full border-2 border-border-strong" />;
}

// ── Une carte du schéma ──
function Node({ icon, title, extra, text, status, selected, onClick, children, nodeRef }: { icon: React.ReactNode; title: string; extra?: React.ReactNode; text: string; status?: string; selected?: boolean; onClick?: () => void; children?: React.ReactNode; nodeRef: (el: HTMLElement | null) => void }) {
  return (
    <div
      ref={nodeRef}
      role="button"
      tabIndex={0}
      onClick={onClick}
      onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), onClick?.())}
      className={cn(
        "relative w-[210px] shrink-0 cursor-pointer rounded-[16px] border bg-card p-3 text-left transition-[border-color,box-shadow] duration-150 hover:border-border-strong focus-visible:outline-2 focus-visible:outline-ring",
        selected ? "border-foreground/60 shadow-raised" : "border-border",
        status === "running" && "border-border-strong",
      )}
      style={{ animation: "fade-up 260ms var(--ease-out) both" }}
    >
      <div className="flex items-center gap-2">
        {icon}
        <span className="min-w-0 flex-1 truncate text-ui font-semibold">{title}</span>
        {extra}
        <Status status={status} />
      </div>
      <p className="mt-2 line-clamp-3 text-ui leading-snug text-ink-2">{text}</p>
      {children}
      {status === "running" && <span aria-hidden className="absolute inset-x-3 bottom-0 h-0.5 overflow-hidden rounded-full"><span className="block h-full w-1/3 rounded-full bg-foreground/50 motion-safe:animate-[wf-progress_1.4s_ease-in-out_infinite]" /></span>}
    </div>
  );
}

// ── Le schéma : cartes par niveau, reliées par des traits pointillés ──
function Flow({ draft, agents, run, selected, onSelect, onDecide }: { draft: Draft; agents: any[]; run?: any; selected: string | null; onSelect: (id: string) => void; onDecide?: (step: string, approve: boolean) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const nodes = useRef<Record<string, HTMLElement | null>>({});
  const [lines, setLines] = useState<{ x1: number; y1: number; x2: number; y2: number; on: boolean }[]>([]);
  const rows = useMemo(() => levels(draft.steps), [draft.steps]);
  const state = run?.state ?? {};

  // Les traits suivent les cartes, même quand la page change de taille.
  useLayoutEffect(() => {
    const measure = () => {
      const root = box.current?.getBoundingClientRect();
      if (!root) return;
      const at = (id: string) => nodes.current[id]?.getBoundingClientRect();
      const out: typeof lines = [];
      for (const s of draft.steps) {
        const to = at(s.id);
        for (const from of s.after.length ? s.after : [TRIGGER]) {
          const a = at(from);
          if (!a || !to) continue;
          out.push({ x1: a.left + a.width / 2 - root.left, y1: a.bottom - root.top, x2: to.left + to.width / 2 - root.left, y2: to.top - root.top, on: from === TRIGGER ? !!run : state[from]?.status === "done" });
        }
      }
      setLines(out);
    };
    measure();
    const observer = new ResizeObserver(measure);
    if (box.current) observer.observe(box.current);
    return () => observer.disconnect();
  }, [draft, run?.state]);

  const ref = (id: string) => (el: HTMLElement | null) => void (nodes.current[id] = el);
  const agentOf = (id?: string) => agents.find((a) => a.id === id);

  return (
    <div ref={box} className="relative mx-auto flex w-max min-w-full flex-col items-center gap-12 px-4 py-8">
      <svg aria-hidden className="pointer-events-none absolute inset-0 size-full overflow-visible">
        {lines.map((l, i) => (
          <line key={i} x1={l.x1} y1={l.y1} x2={l.x2} y2={l.y2} strokeDasharray="4 5" strokeWidth={1.5} className={cn("transition-colors duration-500", l.on ? "stroke-foreground/50" : "stroke-border-strong")} />
        ))}
      </svg>
      <div className="flex justify-center">
        <Node
          nodeRef={ref(TRIGGER)}
          icon={<span className="grid size-6 place-items-center rounded-[7px] bg-active text-ink-2"><Zap size={13} /></span>}
          title={t("Déclencheur")}
          text={triggerLabel(draft.trigger)}
          status={run ? "done" : undefined}
          selected={selected === TRIGGER}
          onClick={() => onSelect(TRIGGER)}
        />
      </div>
      {rows.map((row, i) => (
        <div key={i} className="flex justify-center gap-5">
          {row.map((s) => {
            const st = state[s.id];
            if (s.kind === "approval")
              return (
                <Node
                  key={s.id}
                  nodeRef={ref(s.id)}
                  icon={<span className="grid size-6 place-items-center rounded-[7px] bg-active text-ink-2"><UserCheck size={13} /></span>}
                  title={t("Approbation")}
                  text={s.question || t("Pose ta question…")}
                  status={st?.status}
                  selected={selected === s.id}
                  onClick={() => onSelect(s.id)}
                >
                  {st?.status === "waiting" && onDecide && (
                    <div className="mt-2.5 flex gap-1.5" onClick={(e) => e.stopPropagation()}>
                      <Button size="sm" variant="primary" onClick={() => onDecide(s.id, true)}>{t("Approuver")}</Button>
                      <Button size="sm" variant="ghost" onClick={() => onDecide(s.id, false)}>{t("Refuser")}</Button>
                    </div>
                  )}
                  {st?.by && <p className="mt-1.5 text-caption text-ink-3">{st.output}</p>}
                </Node>
              );
            const agent = agentOf(s.agentId);
            return (
              <Node
                key={s.id}
                nodeRef={ref(s.id)}
                icon={agent ? <AgentAvatar agent={{ ...agent, paused: false, offline: null }} size={24} mood={st?.status === "running" ? "working" : st?.status === "done" ? "available" : undefined} /> : <span className="size-6 rounded-full bg-active" />}
                title={agent?.name ?? t("Choisis un Pok")}
                text={s.task || t("Décris son travail…")}
                status={st?.status}
                selected={selected === s.id}
                onClick={() => onSelect(s.id)}
              />
            );
          })}
        </div>
      ))}
    </div>
  );
}

// ── Panneau de droite en modification : le déclencheur ou l'étape choisie ──
const DAYS = [1, 2, 3, 4, 5, 6, 7];

function TriggerForm({ trigger, onChange }: { trigger: Trigger; onChange: (t: Trigger) => void }) {
  const schedule = trigger.kind === "schedule" ? trigger.schedule : null;
  const every = schedule && "every" in schedule;
  const set = (patch: any) => onChange({ kind: "schedule", schedule: { ...(schedule ?? { time: "09:00", days: [1, 2, 3, 4, 5] }), ...patch } });
  return (
    <div className="flex flex-col gap-4">
      <Choice value={trigger.kind} options={[["manual", t("À la demande")], ["schedule", t("Planifié")]]} onChange={(k) => onChange(k === "manual" ? { kind: "manual" } : { kind: "schedule", schedule: { time: "09:00", days: [1, 2, 3, 4, 5] } })} />
      {schedule && (
        <>
          <Choice value={every ? "every" : "time"} options={[["time", t("À une heure")], ["every", t("Toutes les N heures")]]} onChange={(k) => onChange({ kind: "schedule", schedule: k === "every" ? { every: 4 } : { time: "09:00", days: [1, 2, 3, 4, 5] } })} />
          {every ? (
            <label className="flex flex-col gap-1.5 text-ui font-medium">
              {t("Toutes les")}
              <span className="flex items-center gap-2">
                <input type="number" min={1} max={168} className="field w-24" value={schedule.every} onChange={(e) => onChange({ kind: "schedule", schedule: { every: Math.max(1, Math.min(168, Number(e.target.value) || 1)) } })} />
                <span className="font-normal text-muted-foreground">{t("heures")}</span>
              </span>
            </label>
          ) : (
            <>
              <label className="flex flex-col gap-1.5 text-ui font-medium">
                {t("Heure")}
                <input type="time" className="field w-32" value={schedule.time} onChange={(e) => set({ time: e.target.value || "09:00" })} />
              </label>
              <div className="flex flex-col gap-1.5">
                <span className="text-ui font-medium">{t("Jours")}</span>
                <div className="flex gap-1">
                  {DAYS.map((d) => {
                    const on = schedule.days.includes(d);
                    return (
                      <button key={d} type="button" aria-pressed={on} onClick={() => set({ days: on ? schedule.days.filter((x) => x !== d) : [...schedule.days, d].sort() })} className={cn("grid size-8 place-items-center rounded-full text-caption font-semibold capitalize transition-colors", on ? "bg-foreground text-background" : "bg-active text-ink-2 hover:text-foreground")}>
                        {dayName(d, "narrow")}
                      </button>
                    );
                  })}
                </div>
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}

function Choice({ value, options, onChange }: { value: string; options: [string, string][]; onChange: (v: string) => void }) {
  return (
    <div role="radiogroup" className="flex rounded-[10px] bg-active p-0.5">
      {options.map(([id, label]) => (
        <button key={id} type="button" role="radio" aria-checked={value === id} onClick={() => onChange(id)} className={cn("h-8 flex-1 rounded-[8px] text-caption font-medium transition-colors", value === id ? "bg-background text-foreground shadow-sm" : "text-ink-3 hover:text-foreground")}>
          {label}
        </button>
      ))}
    </div>
  );
}

// Les étapes qu'une étape peut attendre : pas elle-même, ni celles qui l'attendent déjà (pas de boucle).
function waitable(steps: Step[], step: Step) {
  const below = new Set<string>([step.id]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const s of steps) if (!below.has(s.id) && s.after.some((id) => below.has(id))) (below.add(s.id), (grew = true));
  }
  return steps.filter((s) => !below.has(s.id));
}

function StepForm({ step, steps, agents, onChange, onRemove }: { step: Step; steps: Step[]; agents: any[]; onChange: (s: Step) => void; onRemove: () => void }) {
  const usable = agents.filter((a) => AGENT_TYPES[a.type]?.tools !== "none" && !a.untrusted);
  const name = (s: Step) => (s.kind === "approval" ? `${t("Approbation")} · ${s.question || "…"}` : `${agents.find((a) => a.id === s.agentId)?.name ?? "Pok"} · ${s.task || "…"}`);
  return (
    <div className="flex flex-col gap-4">
      {step.kind === "pok" ? (
        <>
          <div className="flex flex-col gap-1.5">
            <span className="text-ui font-medium">{t("Le Pok")}</span>
            <div className="flex flex-wrap gap-1.5">
              {usable.map((a) => (
                <button key={a.id} type="button" aria-pressed={step.agentId === a.id} onClick={() => onChange({ ...step, agentId: a.id })} className={cn("flex h-9 items-center gap-2 rounded-full border pl-1 pr-3 text-caption font-medium transition-colors", step.agentId === a.id ? "border-foreground/60 bg-accent" : "border-border hover:bg-accent/60")}>
                  <AgentAvatar agent={{ ...a, paused: false, offline: null }} size={24} /> {a.name}
                </button>
              ))}
            </div>
          </div>
          <label className="flex flex-col gap-1.5 text-ui font-medium">
            {t("Son travail")}
            <textarea className="field min-h-28 resize-y py-2 font-normal" maxLength={2000} placeholder={t("Résume les tickets de la semaine dernière")} value={step.task ?? ""} onChange={(e) => onChange({ ...step, task: e.target.value })} />
          </label>
        </>
      ) : (
        <label className="flex flex-col gap-1.5 text-ui font-medium">
          {t("La question")}
          <input className="field font-normal" maxLength={200} placeholder={t("Publier le rapport ?")} value={step.question ?? ""} onChange={(e) => onChange({ ...step, question: e.target.value })} />
          <span className="text-caption font-normal text-muted-foreground">{t("Le workflow s’arrête ici jusqu’à ce que tu approuves. Si tu refuses, il s’arrête.")}</span>
        </label>
      )}
      <div className="flex flex-col gap-1.5">
        <span className="text-ui font-medium">{t("Attend")}</span>
        <div className="flex flex-col gap-0.5 rounded-card border border-border p-1">
          <p className="px-2.5 py-1.5 text-caption text-ink-3">{step.after.length ? t("Part quand ces étapes ont fini :") : t("Part dès le déclenchement.")}</p>
          {waitable(steps, step).map((s) => {
            const on = step.after.includes(s.id);
            return (
              <label key={s.id} className="flex cursor-pointer items-center gap-2.5 rounded-control px-2.5 py-1.5 hover:bg-accent">
                <input type="checkbox" className="accent-foreground" checked={on} onChange={() => onChange({ ...step, after: on ? step.after.filter((id) => id !== s.id) : [...step.after, s.id] })} />
                <span className="min-w-0 flex-1 truncate text-caption">{name(s)}</span>
              </label>
            );
          })}
        </div>
      </div>
      <Button variant="ghost" onClick={onRemove} className="self-start text-destructive"><Trash2 size={14} /> {t("Supprimer l’étape")}</Button>
    </div>
  );
}

// Un premier workflow tout prêt, avec les Poks qu'on a.
function sample(agents: any[]): Draft {
  const usable = agents.filter((a) => AGENT_TYPES[a.type]?.tools !== "none" && !a.untrusted);
  const pick = (i: number) => usable[i % Math.max(1, usable.length)]?.id;
  const [a, b, c, d, e] = [newId(), newId(), newId(), newId(), newId()];
  return {
    name: t("Rapport de la semaine"),
    trigger: { kind: "schedule", schedule: { time: "09:00", days: [1] } },
    steps: [
      { id: a, kind: "pok", agentId: pick(0), task: t("Résume ce qui s’est passé la semaine dernière (mails, agenda, tâches)"), after: [] },
      { id: b, kind: "pok", agentId: pick(1), task: t("Liste ce qui est prévu cette semaine"), after: [] },
      { id: c, kind: "pok", agentId: pick(2), task: t("Rédige le rapport de la semaine à partir de tout ça, en 10 lignes"), after: [a, b] },
      { id: d, kind: "approval", question: t("Publier le rapport dans la Bibliothèque ?"), after: [c] },
      { id: e, kind: "pok", agentId: pick(3), task: t("Range le rapport de la semaine dans la Bibliothèque"), after: [d] },
    ],
  };
}

// ── La page ──
export function Workflows({ workflows, agents, onChange }: { workflows: any[]; agents: any[]; onChange: () => Promise<any> }) {
  const toast = useToast();
  const confirm = useConfirm();
  const [open, setOpen] = useState<string | null>(workflows[0]?.id ?? null);
  const [draft, setDraft] = useState<Draft | null>(null); // en modification
  const [selected, setSelected] = useState<string | null>(null);
  const [runId, setRunId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const current = workflows.find((w) => w.id === open) ?? null;
  const run = current?.runs.find((r) => r.id === runId) ?? current?.runs[0];
  const running = workflows.some((w) => live(w.runs[0]));

  // Une exécution en cours : on suit l'état de près.
  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => document.visibilityState === "visible" && void onChange(), 1500);
    return () => clearInterval(timer);
  }, [running]);
  useEffect(() => {
    if (!current && workflows[0] && !draft) setOpen(workflows[0].id);
  }, [workflows, current, draft]);

  const start = (w?: any) => {
    setDraft(w ? { id: w.id, name: w.name, trigger: w.trigger, steps: w.steps } : sample(agents));
    setSelected(TRIGGER);
  };

  async function save() {
    setBusy(true);
    try {
      const body = { name: draft.name, trigger: draft.trigger.kind === "schedule" ? { kind: "schedule", ...draft.trigger.schedule } : { kind: "manual" }, steps: draft.steps };
      const id = draft.id ? (await api(`workflows/${draft.id}`, "PATCH", body), draft.id) : (await api("workflows", "POST", body)).id;
      await onChange();
      setOpen(id);
      setDraft(null);
      setSelected(null);
    } catch (e) {
      toast(t("Workflow non enregistré"), { tone: "error", detail: e.message });
    }
    setBusy(false);
  }

  async function act(body: any) {
    try {
      const out = await api(`workflows/${current.id}`, "POST", body);
      if (out?.run) setRunId(out.run);
      await onChange();
    } catch (e) {
      toast(t("Action impossible"), { tone: "error", detail: e.message });
    }
  }

  async function remove() {
    if (!(await confirm({ title: t("Supprimer « {0} » ?", current.name), body: t("Le workflow et son historique seront supprimés. Les Poks restent."), action: t("Supprimer"), danger: true }))) return;
    try {
      await api(`workflows/${current.id}`, "DELETE");
      setOpen(null);
      await onChange();
    } catch (e) {
      toast(t("Action impossible"), { tone: "error", detail: e.message });
    }
  }

  const add = (kind: Step["kind"]) => {
    const after = selected && selected !== TRIGGER ? [selected] : [];
    const step: Step = kind === "pok" ? { id: newId(), kind, agentId: agents.find((a) => AGENT_TYPES[a.type]?.tools !== "none")?.id, task: "", after } : { id: newId(), kind, question: "", after };
    setDraft((d) => ({ ...d, steps: [...d.steps, step] }));
    setSelected(step.id);
  };
  const editing = !!draft;
  const shown: Draft | null = draft ?? (current && { id: current.id, name: current.name, trigger: current.trigger, steps: current.steps });
  const step = draft?.steps.find((s) => s.id === selected);
  const output = !editing && run && selected && selected !== TRIGGER ? run.state[selected] : null;

  return (
    <div className="flex h-full min-w-0">
      {/* La liste */}
      <aside className="flex w-64 shrink-0 flex-col border-r border-border max-md:hidden">
        <div className="flex h-14 shrink-0 items-center justify-between px-4">
          <h1 className="text-[15px] font-semibold tracking-tight">{t("Workflows")}</h1>
          <Button size="sm" variant="ghost" icon aria-label={t("Nouveau workflow")} onClick={() => (setOpen(null), start())}><Plus size={17} /></Button>
        </div>
        <div className="flex flex-col gap-0.5 overflow-y-auto px-2 pb-3">
          {workflows.map((w) => (
            <button key={w.id} type="button" onClick={() => (setDraft(null), setOpen(w.id), setRunId(null), setSelected(null))} className={cn("flex flex-col items-start gap-0.5 rounded-[10px] px-2.5 py-2 text-left transition-colors", open === w.id && !editing ? "bg-accent" : "hover:bg-accent/60")}>
              <span className="flex w-full items-center gap-2">
                <span className="min-w-0 flex-1 truncate text-ui font-medium">{w.name}</span>
                {live(w.runs[0]) && <Status status={w.runs[0].status === "waiting" ? "waiting" : "running"} />}
              </span>
              <span className="truncate text-caption text-ink-3">{triggerLabel(w.trigger)} · {t("{0} étapes", w.steps.length)}</span>
            </button>
          ))}
        </div>
      </aside>

      {/* Le schéma */}
      <section className="flex min-w-0 flex-1 flex-col">
        {shown ? (
          <>
            <header className="flex h-14 shrink-0 items-center gap-2 border-b border-border px-4">
              <Workflow size={17} className="shrink-0 text-ink-3" />
              {editing ? (
                <input aria-label={t("Nom du workflow")} className="field h-8 max-w-xs flex-1 text-ui font-semibold" maxLength={60} value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
              ) : (
                <h2 className="min-w-0 truncate text-[15px] font-semibold tracking-tight">{current.name}</h2>
              )}
              <span className="flex-1" />
              {editing ? (
                <>
                  <Button size="sm" variant="ghost" onClick={() => add("pok")}><Plus size={14} /> {t("Étape Pok")}</Button>
                  <Button size="sm" variant="ghost" onClick={() => add("approval")}><Plus size={14} /> {t("Approbation")}</Button>
                  <Button size="sm" variant="ghost" onClick={() => (setDraft(null), setSelected(null))}>{t("Annuler")}</Button>
                  <Button size="sm" variant="primary" busy={busy} onClick={save}>{t("Enregistrer")}</Button>
                </>
              ) : (
                <>
                  {live(run) ? (
                    <Button size="sm" variant="secondary" onClick={() => act({ action: "stop", run: run.id })}><Pause size={14} /> {t("Arrêter")}</Button>
                  ) : (
                    <Button size="sm" variant="primary" onClick={() => act({ action: "run" })}><Play size={14} /> {t("Lancer")}</Button>
                  )}
                  <Button size="sm" variant="secondary" onClick={() => start(current)}>{t("Modifier")}</Button>
                  <Menu label={t("Actions pour {0}", current.name)} width={220} items={[{ label: t("Supprimer le workflow"), icon: Trash2, danger: true, onSelect: remove }]} trigger={<Button size="sm" variant="ghost" icon aria-label={t("Actions pour {0}", current.name)}><Ellipsis size={17} /></Button>} />
                </>
              )}
            </header>
            {!editing && current.runs.length > 0 && (
              <div className="flex shrink-0 items-center gap-1.5 overflow-x-auto border-b border-border px-4 py-2">
                <span className="mr-1 text-caption text-ink-3">{t("Exécutions")}</span>
                {current.runs.map((r) => (
                  <button key={r.id} type="button" onClick={() => setRunId(r.id)} className={cn("flex h-7 shrink-0 items-center gap-1.5 rounded-full border px-2.5 text-caption", r.id === run?.id ? "border-foreground/50 bg-accent" : "border-border hover:bg-accent/60")}>
                    <Status status={live(r) ? (r.status === "waiting" ? "waiting" : "running") : r.status === "done" ? "done" : r.status === "stopped" ? "skipped" : "failed"} />
                    {ago(r.startedAt)}
                  </button>
                ))}
              </div>
            )}
            <div className="flex min-h-0 flex-1">
              <div className="min-w-0 flex-1 overflow-auto bg-[radial-gradient(circle,var(--border)_1px,transparent_1px)] [background-size:20px_20px]">
                <Flow draft={shown} agents={agents} run={editing ? null : run} selected={selected} onSelect={setSelected} onDecide={(s, approve) => act({ action: approve ? "approve" : "reject", run: run.id, step: s })} />
              </div>
              {editing && selected && (
                <aside className="w-80 shrink-0 overflow-y-auto border-l border-border p-4 max-lg:w-72">
                  <h3 className="mb-3 text-ui font-semibold">{selected === TRIGGER ? t("Déclencheur") : step?.kind === "approval" ? t("Approbation") : t("Étape Pok")}</h3>
                  {selected === TRIGGER ? (
                    <TriggerForm trigger={draft.trigger} onChange={(trigger) => setDraft({ ...draft, trigger })} />
                  ) : step ? (
                    <StepForm
                      step={step}
                      steps={draft.steps}
                      agents={agents}
                      onChange={(next) => setDraft({ ...draft, steps: draft.steps.map((s) => (s.id === next.id ? next : s)) })}
                      onRemove={() => (setDraft({ ...draft, steps: draft.steps.filter((s) => s.id !== step.id).map((s) => ({ ...s, after: s.after.filter((id) => id !== step.id) })) }), setSelected(TRIGGER))}
                    />
                  ) : null}
                </aside>
              )}
              {output?.output && (
                <aside className="w-96 shrink-0 overflow-y-auto border-l border-border p-4 max-lg:w-80">
                  <div className="mb-2 flex items-center gap-2">
                    <h3 className="min-w-0 flex-1 truncate text-ui font-semibold">{t("Résultat de l’étape")}</h3>
                    <Button size="sm" variant="ghost" icon aria-label={t("Fermer")} onClick={() => setSelected(null)}><X size={15} /></Button>
                  </div>
                  <Markdown text={output.output} agents={agents} />
                </aside>
              )}
            </div>
          </>
        ) : (
          <div className="m-auto flex max-w-md flex-col items-center px-6 text-center" style={{ animation: "fade-up 300ms var(--ease-out) both" }}>
            <span className="grid size-14 place-items-center rounded-[18px] bg-active text-ink-2"><Workflow size={26} /></span>
            <h2 className="mt-4 text-page font-semibold">{t("Workflows")}</h2>
            <p className="mt-1.5 text-balance text-muted-foreground">{t("Combine tes Poks et des étapes d’approbation dans un travail en plusieurs étapes. Lance-le quand tu veux, ou laisse-le tourner tout seul.")}</p>
            <Button variant="primary" className="mt-5" onClick={() => start()}><Plus size={15} /> {t("Créer un workflow")}</Button>
          </div>
        )}
      </section>
    </div>
  );
}
