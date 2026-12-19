"use client";

import { useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState } from "react";
import { ArrowLeft, Bell, BookOpen, Bot, Check, ChevronRight, Copy, Ellipsis, FileUp, GitBranch, List, Loader2, Pause, Pencil, Play, Plus, RotateCcw, SkipForward, Timer, Trash2, UserCheck, Webhook, Workflow, X, Zap } from "lucide-react";
import { AgentAvatar } from "@/components/agents/agent-avatar";
import { ApprovalCard } from "@/components/beautiful-ui/approval-card";
import { Markdown } from "@/components/beautiful-ui/streaming-text";
import { Button } from "@/components/ui/button";
import { copyText, useConfirm, useToast } from "@/components/ui/feedback";
import { Menu } from "@/components/ui/menu";
import { Modal, ModalHeader } from "@/components/ui/modal";
import { SwitchRow } from "@/components/ui/switch";
import { AGENT_TYPES } from "@/lib/agents";
import { api } from "@/lib/client";
import { store, useMedia } from "@/lib/hooks";
import { ago, clock, dayName, scheduleLabel } from "@/lib/format";
import { cn } from "@/lib/utils";
import { t } from "@/lib/i18n";

// Les workflows : un déclencheur, puis des étapes reliées entre elles. Un Pok qui travaille, une approbation
// humaine, une condition qui choisit une branche, une attente, une notification, un document rangé.
// Le schéma se lit de haut en bas ; une étape part quand toutes celles qu'elle attend ont fini.
// La même vue sert à suivre une exécution en direct et à modifier le workflow.

type Kind = "pok" | "approval" | "condition" | "delay" | "notify" | "library";
type Step = {
  id: string;
  kind: Kind;
  after: string[];
  label?: string;
  when?: "yes" | "no";
  agentId?: string;
  task?: string;
  retries?: number;
  timeout?: number;
  onFail?: "stop" | "continue";
  question?: string;
  expire?: number;
  onExpire?: "approve" | "reject";
  test?: "pok" | "contains" | "empty";
  text?: string;
  minutes?: number;
  message?: string;
  title?: string;
  content?: string;
};
type Trigger = { kind: "manual"; ask?: string } | { kind: "schedule"; schedule: any } | { kind: "webhook" };
type Options = { description: string; enabled: boolean; notify: "always" | "failures" | "never" };
type Draft = { id?: string; name: string; trigger: Trigger; steps: Step[]; options: Options };

const TRIGGER = "trigger";
const DEFAULT_OPTIONS: Options = { description: "", enabled: true, notify: "always" };
const KINDS: Record<Kind, { icon: any; label: string; hint: string }> = {
  pok: { icon: Bot, label: t("Étape Pok"), hint: t("Un Pok fait un travail") },
  approval: { icon: UserCheck, label: t("Approbation"), hint: t("Tu dis oui ou non") },
  condition: { icon: GitBranch, label: t("Condition"), hint: t("Choisit une branche, oui ou non") },
  delay: { icon: Timer, label: t("Attente"), hint: t("Patiente avant la suite") },
  notify: { icon: Bell, label: t("Notification"), hint: t("Te prévient sur tes appareils") },
  library: { icon: BookOpen, label: t("Bibliothèque"), hint: t("Range un document") },
};
const newId = () => Math.random().toString(36).slice(2, 8);
const live = (run: any) => run && ["running", "waiting"].includes(run.status);
const usableAgents = (agents: any[]) => agents.filter((a) => AGENT_TYPES[a.type]?.tools !== "none" && !a.untrusted);

function triggerLabel(trigger: Trigger) {
  if (trigger.kind === "schedule") return scheduleLabel(trigger.schedule);
  if (trigger.kind === "webhook") return t("Quand son adresse web est appelée");
  return trigger.ask ? t("À la demande, avec : {0}", trigger.ask) : t("À la demande");
}

function minutesLabel(m: number) {
  if (m < 60) return t("{0} min", m);
  if (m < 1440) return m % 60 ? t("{0} h {1}", Math.floor(m / 60), String(m % 60).padStart(2, "0")) : t("{0} h", m / 60);
  return m % 1440 ? t("{0} j {1} h", Math.floor(m / 1440), Math.round((m % 1440) / 60)) : t("{0} j", m / 1440);
}

function span(ms: number) {
  const s = Math.max(0, Math.round(ms / 1000));
  if (s < 60) return t("{0} s", s);
  if (s < 3600) return t("{0} min", Math.round(s / 60));
  return t("{0} h {1}", Math.floor(s / 3600), String(Math.round((s % 3600) / 60)).padStart(2, "0"));
}

// Le texte court d'une étape, sur sa carte et dans les listes.
function summary(s: Step) {
  if (s.kind === "pok") return s.task || t("Décris son travail…");
  if (s.kind === "approval") return s.question || t("Pose ta question…");
  if (s.kind === "condition") return s.test === "contains" ? t("Le résultat contient « {0} » ?", s.text || "…") : s.test === "empty" ? t("Le résultat est vide ?") : s.question || t("Pose ta question…");
  if (s.kind === "delay") return t("Attend {0}", minutesLabel(s.minutes ?? 60));
  if (s.kind === "notify") return s.message || t("Écris le message…");
  return s.title ? t("Range « {0} »", s.title) : t("Nomme le document…");
}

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

// Toutes les étapes en amont d'une étape.
function above(steps: Step[], step: Step) {
  const seen = new Set<string>();
  const climb = (id: string) => {
    if (seen.has(id)) return;
    seen.add(id);
    steps.find((s) => s.id === id)?.after.forEach(climb);
  };
  step.after.forEach(climb);
  return steps.filter((s) => seen.has(s.id));
}

// ── Pastille d'état d'une étape ──
function Status({ status }: { status?: string }) {
  if (status === "running") return <Loader2 size={17} className="animate-spin text-ink-3" aria-label={t("En cours")} />;
  if (status === "done") return <span aria-label={t("Terminé")} className="grid size-[17px] shrink-0 place-items-center rounded-full bg-foreground text-background"><Check size={11} strokeWidth={3} /></span>;
  if (status === "failed") return <span aria-label={t("Échec")} className="grid size-[17px] shrink-0 place-items-center rounded-full bg-destructive text-white"><X size={11} strokeWidth={3} /></span>;
  if (status === "waiting") return <span aria-label={t("En attente")} className="size-[17px] shrink-0 rounded-full border-2 border-[#F59E0B] motion-safe:animate-pulse" />;
  if (status === "skipped") return <span aria-label={t("Sautée")} className="size-[17px] shrink-0 rounded-full border-2 border-dashed border-border-strong" />;
  return <span aria-hidden className="size-[17px] shrink-0 rounded-full border-2 border-border-strong" />;
}

const runStatus = (r: any) => (live(r) ? (r.status === "waiting" ? "waiting" : "running") : r.status === "done" ? "done" : r.status === "stopped" ? "skipped" : "failed");

function KindIcon({ kind }: { kind: Kind | "trigger" }) {
  const Icon = kind === "trigger" ? Zap : KINDS[kind].icon;
  return <span className="grid size-6 shrink-0 place-items-center rounded-[7px] bg-active text-ink-2"><Icon size={13} /></span>;
}

// ── Une carte du schéma ──
function Node({ icon, title, extra, text, status, selected, branch, onClick, children, nodeRef }: { icon: React.ReactNode; title: string; extra?: React.ReactNode; text: string; status?: string; selected?: boolean; branch?: "yes" | "no"; onClick?: () => void; children?: React.ReactNode; nodeRef: (el: HTMLElement | null) => void }) {
  return (
    <div
      ref={nodeRef}
      className={cn(
        "relative w-[220px] shrink-0 rounded-[16px] border bg-card text-left transition-[border-color,box-shadow,opacity] duration-150 hover:border-border-strong",
        selected ? "border-foreground/60 shadow-raised" : "border-border",
        status === "running" && "border-border-strong",
        status === "skipped" && "opacity-55",
      )}
      style={{ animation: "fade-up 260ms var(--ease-out) both" }}
    >
      {branch && <span className={cn("absolute -top-2.5 left-3 rounded-full px-2 py-px text-[11px] font-semibold", branch === "yes" ? "bg-foreground text-background" : "border border-border-strong bg-background text-ink-2")}>{branch === "yes" ? t("Si oui") : t("Si non")}</span>}
      <button type="button" onClick={onClick} className="block w-full rounded-[16px] p-3 text-left focus-visible:outline-2 focus-visible:outline-ring">
        <span className="flex items-center gap-2">
          {icon}
          <span className="min-w-0 flex-1 truncate text-ui font-semibold">{title}</span>
          {extra}
          <Status status={status} />
        </span>
        <span className="mt-2 line-clamp-3 block text-ui leading-snug text-ink-2">{text}</span>
      </button>
      {children && <div className="px-3 pb-3">{children}</div>}
      {status === "running" && <span aria-hidden className="absolute inset-x-3 bottom-0 h-0.5 overflow-hidden rounded-full"><span className="block h-full w-1/3 rounded-full bg-foreground/50 motion-safe:animate-[wf-progress_1.4s_ease-in-out_infinite]" /></span>}
    </div>
  );
}

// ── Le schéma : cartes par niveau, reliées par des traits pointillés ──
function Flow({ draft, agents, run, selected, onSelect, onDecide, onSkip }: { draft: Draft; agents: any[]; run?: any; selected: string | null; onSelect: (id: string) => void; onDecide?: (step: string, approve: boolean) => void; onSkip?: (step: string) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const nodes = useRef<Record<string, HTMLElement | null>>({});
  const [lines, setLines] = useState<{ x1: number; y1: number; x2: number; y2: number; on: boolean; label?: string }[]>([]);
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
          const parent = draft.steps.find((p) => p.id === from);
          const label = parent?.kind === "condition" && s.when ? (s.when === "yes" ? t("oui") : t("non")) : undefined;
          const on = from === TRIGGER ? !!run : state[from]?.status === "done" && state[s.id]?.status !== "skipped";
          out.push({ x1: a.left + a.width / 2 - root.left, y1: a.bottom - root.top, x2: to.left + to.width / 2 - root.left, y2: to.top - root.top, on, label });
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

  return (
    <div ref={box} className="relative mx-auto flex w-max min-w-full flex-col items-center gap-14 px-4 py-8">
      <svg aria-hidden className="pointer-events-none absolute inset-0 size-full overflow-visible">
        {lines.map((l, i) => (
          <g key={i}>
            <line x1={l.x1} y1={l.y1} x2={l.x2} y2={l.y2} strokeDasharray="4 5" strokeWidth={1.5} className={cn("transition-colors duration-500", l.on ? "stroke-foreground/50" : "stroke-border-strong")} />
            {l.label && (
              <g transform={`translate(${(l.x1 + l.x2) / 2} ${(l.y1 + l.y2) / 2})`}>
                <rect x={-15} y={-9} width={30} height={18} rx={9} className="fill-background stroke-border-strong" strokeWidth={1} />
                <text textAnchor="middle" dominantBaseline="central" className="fill-ink-2 text-[11px] font-semibold">{l.label}</text>
              </g>
            )}
          </g>
        ))}
      </svg>
      <div className="flex justify-center">
        <Node nodeRef={ref(TRIGGER)} icon={<KindIcon kind={draft.trigger.kind === "webhook" ? "trigger" : "trigger"} />} title={t("Déclencheur")} extra={draft.trigger.kind === "webhook" ? <Webhook size={14} className="text-ink-3" /> : null} text={triggerLabel(draft.trigger)} status={run ? "done" : undefined} selected={selected === TRIGGER} onClick={() => onSelect(TRIGGER)} />
      </div>
      {rows.map((row, i) => (
        <div key={i} className="flex justify-center gap-6">
          {row.map((s) => {
            const v = look(s, state[s.id], agents, onDecide, onSkip);
            return <Node key={s.id} nodeRef={ref(s.id)} status={v.status} selected={selected === s.id} onClick={() => onSelect(s.id)} branch={s.when} icon={v.icon} title={v.title} extra={v.extra} text={summary(s)}>{v.children}</Node>;
          })}
        </div>
      ))}
    </div>
  );
}

// Ce qu'on montre d'une étape, sur sa carte du schéma comme sur sa ligne de la liste.
function look(s: Step, st: any, agents: any[], onDecide?: (step: string, approve: boolean) => void, onSkip?: (step: string) => void) {
  const asking = !!st?.approval;
  const status = asking ? "waiting" : st?.status;
  const byPok = s.kind === "pok" || (s.kind === "condition" && s.test === "pok");
  const agent = byPok ? agents.find((a) => a.id === s.agentId) : null;
  const icon = byPok ? (agent ? <AgentAvatar agent={{ ...agent, paused: false, offline: null }} size={24} mood={asking ? "waiting" : st?.status === "running" ? "working" : st?.status === "done" ? "available" : undefined} /> : <span className="size-6 shrink-0 rounded-full bg-active" />) : <KindIcon kind={s.kind} />;
  const title = s.label || (s.kind === "condition" ? t("Condition") : s.kind === "pok" ? (agent?.name ?? t("Choisis un Pok")) : KINDS[s.kind].label);
  const extra = s.kind === "condition" && byPok ? <GitBranch size={14} className="shrink-0 text-ink-3" /> : st?.tries > 1 ? <span className="text-caption text-ink-3">{t("essai {0}", st.tries)}</span> : null;
  const parts = [
    asking && <p key="ask" className="text-caption font-medium text-[#B45309] dark:text-[#F59E0B]">{t("Attend ton accord pour une action")}</p>,
    s.kind === "approval" && st?.status === "waiting" && onDecide && (
      <div key="decide" className="flex gap-1.5">
        <Button size="sm" variant="primary" onClick={() => onDecide(s.id, true)}>{t("Approuver")}</Button>
        <Button size="sm" variant="ghost" onClick={() => onDecide(s.id, false)}>{t("Refuser")}</Button>
      </div>
    ),
    s.kind === "approval" && st?.status === "waiting" && st.until && <p key="until" className="mt-1.5 text-caption text-ink-3">{s.onExpire === "approve" ? t("Approuvé tout seul à {0}", clock(st.until)) : t("Refusé tout seul à {0}", clock(st.until))}</p>,
    s.kind === "delay" && st?.status === "waiting" && st.until && (
      <div key="delay" className="flex items-center gap-2">
        <span className="flex-1 text-caption text-ink-3">{t("Reprend à {0}", clock(st.until))}</span>
        {onSkip && <Button size="sm" variant="ghost" onClick={() => onSkip(s.id)}><SkipForward size={13} /> {t("Passer")}</Button>}
      </div>
    ),
    s.kind === "condition" && st?.result && <p key="result" className="text-caption font-semibold">{st.result === "yes" ? t("Réponse : oui") : t("Réponse : non")}</p>,
    s.kind === "approval" && st?.by && <p key="by" className="text-caption text-ink-3">{st.output}</p>,
  ].filter(Boolean);
  return { status, icon, title, extra, children: parts.length ? parts : null };
}

function ListRow({ id, icon, title, extra, text, status, branch, children, after, selected, onSelect }: { selected: string | null; onSelect: (id: string) => void; id: string; icon: React.ReactNode; title: string; extra?: React.ReactNode; text: string; status?: string; branch?: "yes" | "no"; children?: React.ReactNode; after?: string }) {
  return (
    <div className={cn("rounded-[14px] border bg-card transition-[border-color,opacity]", selected === id ? "border-foreground/60" : "border-border", status === "skipped" && "opacity-55")}>
      <button type="button" onClick={() => onSelect(id)} className="flex w-full items-start gap-2.5 rounded-[14px] p-3 text-left focus-visible:outline-2 focus-visible:outline-ring">
        {icon}
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1.5">
            <span className="min-w-0 truncate text-ui font-semibold">{title}</span>
            {branch && <span className={cn("shrink-0 rounded-full px-1.5 py-px text-[11px] font-semibold", branch === "yes" ? "bg-foreground text-background" : "border border-border-strong text-ink-2")}>{branch === "yes" ? t("Si oui") : t("Si non")}</span>}
            {extra}
          </span>
          <span className="mt-0.5 line-clamp-2 block text-caption leading-snug text-ink-2">{text}</span>
          {after && <span className="mt-1 block truncate text-[11px] text-ink-3">{t("Après : {0}", after)}</span>}
        </span>
        <Status status={status} />
      </button>
      {children && <div className="flex flex-col gap-1.5 px-3 pb-3 pl-[46px]">{children}</div>}
    </div>
  );
}

// ── La liste : les mêmes étapes, l'une sous l'autre (sur téléphone, ou au choix) ──
function StepList({ draft, agents, run, selected, onSelect, onDecide, onSkip, footer }: { draft: Draft; agents: any[]; run?: any; selected: string | null; onSelect: (id: string) => void; onDecide?: (step: string, approve: boolean) => void; onSkip?: (step: string) => void; footer?: React.ReactNode }) {
  const rows = useMemo(() => levels(draft.steps), [draft.steps]);
  const state = run?.state ?? {};
  const named = (id: string) => {
    const s = draft.steps.find((x) => x.id === id);
    return s ? look(s, undefined, agents).title : "";
  };
  return (
    <ol className="mx-auto flex w-full max-w-2xl flex-col gap-0 px-4 py-5">
      <li className="relative pb-4 pl-7">
        <span aria-hidden className="absolute bottom-0 left-[9px] top-6 w-px border-l border-dashed border-border-strong" />
        <span aria-hidden className="absolute left-0 top-4 grid size-[19px] place-items-center rounded-full bg-active text-ink-2"><Zap size={11} /></span>
        <ListRow selected={selected} onSelect={onSelect} id={TRIGGER} icon={<KindIcon kind="trigger" />} title={t("Déclencheur")} extra={draft.trigger.kind === "webhook" ? <Webhook size={13} className="text-ink-3" /> : null} text={triggerLabel(draft.trigger)} status={run ? "done" : undefined} />
      </li>
      {rows.map((row, i) => {
        const previous = rows[i - 1] ?? [];
        return (
          <li key={i} className="relative pb-4 pl-7">
            {(i < rows.length - 1 || footer) && <span aria-hidden className="absolute bottom-0 left-[9px] top-6 w-px border-l border-dashed border-border-strong" />}
            <span aria-hidden className="absolute left-0 top-4 grid size-[19px] place-items-center rounded-full bg-active text-[11px] font-semibold text-ink-2">{i + 1}</span>
            {row.length > 1 && <p className="mb-1.5 mt-0.5 text-caption text-ink-3">{t("{0} étapes en même temps", row.length)}</p>}
            <div className="flex flex-col gap-2">
              {row.map((s) => {
                const v = look(s, state[s.id], agents, onDecide, onSkip);
                // On précise ce qu'elle attend quand ce n'est pas simplement l'étape juste au-dessus.
                const plain = s.after.length === 0 || (previous.length === 1 && s.after.length === 1 && s.after[0] === previous[0].id);
                return <ListRow selected={selected} onSelect={onSelect} key={s.id} id={s.id} icon={v.icon} title={v.title} extra={v.extra} text={summary(s)} status={v.status} branch={s.when} after={plain ? undefined : s.after.map(named).join(", ")}>{v.children}</ListRow>;
              })}
            </div>
          </li>
        );
      })}
      {footer && <li className="pl-7">{footer}</li>}
    </ol>
  );
}

// ── Petits morceaux de formulaire ──
function Choice({ value, options, onChange, label }: { value: string; options: [string, string][]; onChange: (v: string) => void; label?: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex rounded-[10px] bg-active p-0.5">
      {options.map(([id, text]) => (
        <button key={id} type="button" role="radio" aria-checked={value === id} onClick={() => onChange(id)} className={cn("h-8 flex-1 rounded-[8px] px-1 text-caption font-medium transition-colors", value === id ? "bg-background text-foreground shadow-sm" : "text-ink-3 hover:text-foreground")}>
          {text}
        </button>
      ))}
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-3 border-t border-border pt-4">
      <span className="text-caption font-semibold uppercase tracking-wide text-ink-3">{title}</span>
      {children}
    </div>
  );
}

function NumberField({ label, value, min, max, unit, onChange }: { label: string; value: number; min: number; max: number; unit?: string; onChange: (n: number) => void }) {
  return (
    <label className="flex items-center justify-between gap-3 text-ui">
      <span>{label}</span>
      <span className="flex items-center gap-2">
        <input type="number" min={min} max={max} className="field h-8 w-20" value={value} onChange={(e) => onChange(Math.max(min, Math.min(max, Math.round(Number(e.target.value) || min))))} />
        {unit && <span className="w-8 text-caption text-muted-foreground">{unit}</span>}
      </span>
    </label>
  );
}

// Les variables qu'on peut glisser dans un texte : un clic les ajoute à la fin.
function Variables({ steps, step, onInsert }: { steps: Step[]; step?: Step; onInsert: (v: string) => void }) {
  const named = step ? above(steps, step).filter((s) => s.label && ["pok", "approval", "condition"].includes(s.kind)) : [];
  const vars = [[t("{{entrée}}"), t("ce qu’on a reçu au lancement")], [t("{{précédent}}"), t("le résultat des étapes juste avant")], ["{{date}}", t("la date du jour")], [t("{{heure}}"), t("l’heure")], ...named.map((s) => [`{{${s.label}}}`, t("le résultat de « {0} »", s.label)])];
  return (
    <div className="flex flex-wrap gap-1">
      {vars.map(([v, hint]) => (
        <button key={v} type="button" title={hint} onClick={() => onInsert(v)} className="rounded-full bg-active px-2 py-0.5 font-mono text-[11px] text-ink-2 transition-colors hover:text-foreground">
          {v}
        </button>
      ))}
    </div>
  );
}

function TextArea({ label, value, onChange, placeholder, max, steps, step, rows = "min-h-28" }: { label: string; value: string; onChange: (v: string) => void; placeholder?: string; max: number; steps: Step[]; step?: Step; rows?: string }) {
  return (
    <div className="flex flex-col gap-1.5">
      <label className="flex flex-col gap-1.5 text-ui font-medium">
        {label}
        <textarea className={cn("field resize-y py-2 font-normal", rows)} maxLength={max} placeholder={placeholder} value={value} onChange={(e) => onChange(e.target.value)} />
      </label>
      <Variables steps={steps} step={step} onInsert={(v) => onChange(`${value}${value && !/\s$/.test(value) ? " " : ""}${v}`)} />
    </div>
  );
}

function PokPicker({ agents, value, onChange }: { agents: any[]; value?: string; onChange: (id: string) => void }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {usableAgents(agents).map((a) => (
        <button key={a.id} type="button" aria-pressed={value === a.id} onClick={() => onChange(a.id)} className={cn("flex h-9 items-center gap-2 rounded-full border pl-1 pr-3 text-caption font-medium transition-colors", value === a.id ? "border-foreground/60 bg-accent" : "border-border hover:bg-accent/60")}>
          <AgentAvatar agent={{ ...a, paused: false, offline: null }} size={24} /> {a.name}
        </button>
      ))}
    </div>
  );
}

// ── Panneau de droite en modification : le déclencheur et les réglages ──
const DAYS = [1, 2, 3, 4, 5, 6, 7];

function TriggerForm({ draft, token, onChange }: { draft: Draft; token?: string | null; onChange: (d: Draft) => void }) {
  const toast = useToast();
  const { trigger, options } = draft;
  const schedule = trigger.kind === "schedule" ? trigger.schedule : null;
  const every = schedule && "every" in schedule;
  const setTrigger = (next: Trigger) => onChange({ ...draft, trigger: next });
  const set = (patch: any) => setTrigger({ kind: "schedule", schedule: { ...(schedule ?? { time: "09:00", days: [1, 2, 3, 4, 5] }), ...patch } });
  const setOptions = (patch: Partial<Options>) => onChange({ ...draft, options: { ...options, ...patch } });
  const address = token ? `${location.origin}/api/hook/workflow/${token}` : null;
  return (
    <div className="flex flex-col gap-4">
      <Choice
        label={t("Déclencheur")}
        value={trigger.kind}
        options={[["manual", t("À la demande")], ["schedule", t("Planifié")], ["webhook", t("Webhook")]]}
        onChange={(k) => setTrigger(k === "manual" ? { kind: "manual" } : k === "webhook" ? { kind: "webhook" } : { kind: "schedule", schedule: { time: "09:00", days: [1, 2, 3, 4, 5] } })}
      />
      {trigger.kind === "manual" && (
        <label className="flex flex-col gap-1.5 text-ui font-medium">
          {t("Demander quelque chose au lancement")}
          <input className="field font-normal" maxLength={80} placeholder={t("Facultatif : À qui écrire ?")} value={trigger.ask ?? ""} onChange={(e) => setTrigger({ kind: "manual", ask: e.target.value })} />
          <span className="text-caption font-normal text-muted-foreground">{t("Ta réponse est donnée aux étapes, et utilisable avec {{entrée}}.")}</span>
        </label>
      )}
      {trigger.kind === "webhook" && (
        <div className="flex flex-col gap-2">
          <p className="text-caption text-muted-foreground">{t("Un service (Zapier, GitHub, un raccourci iPhone…) appelle cette adresse en POST. Ce qu’il envoie devient {{entrée}}.")}</p>
          {address ? (
            <>
              <div className="flex items-center gap-1.5">
                <code className="min-w-0 flex-1 truncate rounded-control bg-active px-2 py-1.5 font-mono text-[11px]">{address}</code>
                <Button size="sm" variant="ghost" icon aria-label={t("Copier l’adresse")} onClick={async () => (await copyText(address)) && toast(t("Adresse copiée"))}><Copy size={14} /></Button>
              </div>
              <code className="block whitespace-pre-wrap break-all rounded-control bg-active px-2 py-1.5 font-mono text-[11px] text-ink-2">{`curl -X POST ${address} \\\n  -d "Nouvelle demande de Léa"`}</code>
            </>
          ) : (
            <p className="rounded-control bg-active px-2.5 py-2 text-caption text-ink-2">{t("L’adresse apparaît ici une fois le workflow enregistré.")}</p>
          )}
        </div>
      )}
      {schedule && (
        <>
          <Choice value={every ? "every" : "time"} options={[["time", t("À une heure")], ["every", t("Toutes les N heures")]]} onChange={(k) => setTrigger({ kind: "schedule", schedule: k === "every" ? { every: 4 } : { time: "09:00", days: [1, 2, 3, 4, 5] } })} />
          {every ? (
            <NumberField label={t("Toutes les")} unit={t("heures")} min={1} max={168} value={schedule.every} onChange={(n) => setTrigger({ kind: "schedule", schedule: { every: n } })} />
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
      <Section title={t("Réglages du workflow")}>
        <label className="flex flex-col gap-1.5 text-ui font-medium">
          {t("Description")}
          <textarea className="field min-h-16 resize-y py-2 font-normal" maxLength={300} placeholder={t("À quoi sert ce workflow ?")} value={options.description} onChange={(e) => setOptions({ description: e.target.value })} />
        </label>
        <SwitchRow plain title={t("Actif")} description={t("En pause, il ne part plus tout seul (horaire, webhook). Tu peux toujours le lancer.")} checked={options.enabled} onChange={(enabled) => setOptions({ enabled })} />
        <div className="flex flex-col gap-1.5">
          <span className="text-ui font-medium">{t("Me prévenir")}</span>
          <Choice value={options.notify} options={[["always", t("À la fin")], ["failures", t("Si ça échoue")], ["never", t("Jamais")]]} onChange={(notify) => setOptions({ notify: notify as Options["notify"] })} />
        </div>
      </Section>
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

// ── Panneau de droite en modification : une étape ──
function StepForm({ step, steps, agents, onChange, onRemove }: { step: Step; steps: Step[]; agents: any[]; onChange: (s: Step) => void; onRemove: () => void }) {
  const set = (patch: Partial<Step>) => onChange({ ...step, ...patch });
  const name = (s: Step) => `${s.label || (s.kind === "pok" ? (agents.find((a) => a.id === s.agentId)?.name ?? "Pok") : KINDS[s.kind].label)} · ${summary(s)}`;
  const underCondition = step.after.some((id) => steps.find((s) => s.id === id)?.kind === "condition");
  const canFail = step.kind === "pok" || step.kind === "library" || (step.kind === "condition" && step.test === "pok");
  return (
    <div className="flex flex-col gap-4">
      {step.kind === "pok" && (
        <>
          <div className="flex flex-col gap-1.5">
            <span className="text-ui font-medium">{t("Le Pok")}</span>
            <PokPicker agents={agents} value={step.agentId} onChange={(agentId) => set({ agentId })} />
          </div>
          <TextArea label={t("Son travail")} max={4000} placeholder={t("Résume les tickets de la semaine dernière")} value={step.task ?? ""} onChange={(task) => set({ task })} steps={steps} step={step} />
        </>
      )}
      {step.kind === "approval" && (
        <>
          <label className="flex flex-col gap-1.5 text-ui font-medium">
            {t("La question")}
            <input className="field font-normal" maxLength={200} placeholder={t("Publier le rapport ?")} value={step.question ?? ""} onChange={(e) => set({ question: e.target.value })} />
            <span className="text-caption font-normal text-muted-foreground">{t("Le workflow s’arrête ici jusqu’à ce que tu approuves. Si tu refuses, il s’arrête.")}</span>
          </label>
          <SwitchRow plain title={t("Décider tout seul sans réponse")} checked={!!step.expire} onChange={(on) => set(on ? { expire: 24, onExpire: "reject" } : { expire: undefined, onExpire: undefined })} />
          {!!step.expire && (
            <>
              <NumberField label={t("Après")} unit={t("h")} min={1} max={168} value={step.expire} onChange={(expire) => set({ expire })} />
              <Choice value={step.onExpire ?? "reject"} options={[["reject", t("Refuser")], ["approve", t("Approuver")]]} onChange={(v) => set({ onExpire: v as Step["onExpire"] })} />
            </>
          )}
        </>
      )}
      {step.kind === "condition" && (
        <>
          <Choice
            label={t("Comment décider")}
            value={step.test ?? "pok"}
            options={[["pok", t("Un Pok juge")], ["contains", t("Contient")], ["empty", t("Vide")]]}
            onChange={(test) => set({ test: test as Step["test"], ...(test === "pok" && !step.agentId ? { agentId: usableAgents(agents)[0]?.id } : {}) })}
          />
          {(step.test ?? "pok") === "pok" ? (
            <>
              <div className="flex flex-col gap-1.5">
                <span className="text-ui font-medium">{t("Le Pok qui juge")}</span>
                <PokPicker agents={agents} value={step.agentId} onChange={(agentId) => set({ agentId })} />
              </div>
              <TextArea label={t("La question (oui ou non)")} max={300} rows="min-h-20" placeholder={t("Y a-t-il quelque chose d’urgent ?")} value={step.question ?? ""} onChange={(question) => set({ question })} steps={steps} step={step} />
            </>
          ) : step.test === "contains" ? (
            <label className="flex flex-col gap-1.5 text-ui font-medium">
              {t("Le résultat d’avant contient")}
              <input className="field font-normal" maxLength={200} placeholder={t("urgent")} value={step.text ?? ""} onChange={(e) => set({ text: e.target.value })} />
              <span className="text-caption font-normal text-muted-foreground">{t("Sans tenir compte des majuscules.")}</span>
            </label>
          ) : (
            <p className="text-caption text-muted-foreground">{t("Oui si les étapes juste avant n’ont rien donné.")}</p>
          )}
          <p className="rounded-control bg-active px-2.5 py-2 text-caption text-ink-2">{t("Sur les étapes qui attendent cette condition, choisis « Si oui » ou « Si non ». L’autre branche est sautée.")}</p>
        </>
      )}
      {step.kind === "delay" && (
        <div className="flex flex-col gap-2">
          <span className="text-ui font-medium">{t("Durée")}</span>
          <div className="flex flex-wrap gap-1.5">
            {[5, 30, 60, 240, 1440, 2880, 10080].map((m) => (
              <button key={m} type="button" aria-pressed={step.minutes === m} onClick={() => set({ minutes: m })} className={cn("h-8 rounded-full px-3 text-caption font-medium transition-colors", step.minutes === m ? "bg-foreground text-background" : "bg-active text-ink-2 hover:text-foreground")}>
                {minutesLabel(m)}
              </button>
            ))}
          </div>
          <NumberField label={t("Ou en minutes")} min={1} max={10080} value={step.minutes ?? 60} onChange={(minutes) => set({ minutes })} />
        </div>
      )}
      {step.kind === "notify" && <TextArea label={t("Le message")} max={1000} rows="min-h-20" placeholder={t("Le rapport est prêt : {{précédent}}")} value={step.message ?? ""} onChange={(message) => set({ message })} steps={steps} step={step} />}
      {step.kind === "library" && (
        <>
          <label className="flex flex-col gap-1.5 text-ui font-medium">
            {t("Nom du document")}
            <input className="field font-normal" maxLength={80} placeholder={t("Rapport du {{date}}")} value={step.title ?? ""} onChange={(e) => set({ title: e.target.value })} />
          </label>
          <TextArea label={t("Contenu")} max={4000} rows="min-h-20" value={step.content ?? t("{{précédent}}")} onChange={(content) => set({ content })} steps={steps} step={step} />
          <p className="text-caption text-muted-foreground">{t("Un document du même nom est mis à jour.")}</p>
        </>
      )}

      {underCondition && (
        <div className="flex flex-col gap-1.5">
          <span className="text-ui font-medium">{t("Branche")}</span>
          <Choice value={step.when ?? "any"} options={[["yes", t("Si oui")], ["no", t("Si non")], ["any", t("Toujours")]]} onChange={(v) => set({ when: v === "any" ? undefined : (v as Step["when"]) })} />
        </div>
      )}

      <div className="flex flex-col gap-1.5">
        <span className="text-ui font-medium">{t("Attend")}</span>
        <div className="flex flex-col gap-0.5 rounded-card border border-border p-1">
          <p className="px-2.5 py-1.5 text-caption text-ink-3">{step.after.length ? t("Part quand ces étapes ont fini :") : t("Part dès le déclenchement.")}</p>
          {waitable(steps, step).map((s) => {
            const on = step.after.includes(s.id);
            return (
              <label key={s.id} className="flex cursor-pointer items-center gap-2.5 rounded-control px-2.5 py-1.5 hover:bg-accent">
                <input type="checkbox" className="accent-foreground" checked={on} onChange={() => set({ after: on ? step.after.filter((id) => id !== s.id) : [...step.after, s.id] })} />
                <span className="min-w-0 flex-1 truncate text-caption">{name(s)}</span>
              </label>
            );
          })}
        </div>
      </div>

      <Section title={t("Options")}>
        <label className="flex flex-col gap-1.5 text-ui font-medium">
          {t("Nom de l’étape")}
          <input className="field font-normal" maxLength={40} placeholder={t("Facultatif : Rapport")} value={step.label ?? ""} onChange={(e) => set({ label: e.target.value })} />
          <span className="text-caption font-normal text-muted-foreground">{t("Les étapes suivantes peuvent reprendre son résultat avec {{nom}}.")}</span>
        </label>
        {step.kind === "pok" && (
          <>
            <NumberField label={t("Nouveaux essais si ça échoue")} min={0} max={3} value={step.retries ?? 0} onChange={(retries) => set({ retries })} />
            <NumberField label={t("Temps maximum")} unit={t("min")} min={1} max={120} value={step.timeout ?? 15} onChange={(timeout) => set({ timeout })} />
          </>
        )}
        {canFail && <SwitchRow plain title={t("Continuer si l’étape échoue")} description={t("Sinon, tout le workflow s’arrête.")} checked={step.onFail === "continue"} onChange={(on) => set({ onFail: on ? "continue" : undefined })} />}
      </Section>
      <Button variant="ghost" onClick={onRemove} className="self-start text-destructive"><Trash2 size={14} /> {t("Supprimer l’étape")}</Button>
    </div>
  );
}

// ── Panneau de droite en lecture : ce qu'a fait une étape ──
function Details({ step, st, run, current, agents, approvals, onClose, onChange, onSkip }: { step?: Step; st?: any; run?: any; current: any; agents: any[]; approvals: any[]; onClose: () => void; onChange: () => Promise<any>; onSkip: (id: string) => void }) {
  const toast = useToast();
  const approval = st?.approval ? approvals.find((a) => a.id === st.approval) : null;
  const title = step ? step.label || (step.kind === "pok" ? (agents.find((a) => a.id === step.agentId)?.name ?? KINDS.pok.label) : KINDS[step.kind].label) : t("Déclencheur");
  return (
    <aside className="w-96 shrink-0 overflow-y-auto border-l border-border p-4 max-lg:w-80 max-md:fixed max-md:inset-0 max-md:z-40 max-md:w-full max-md:border-0 max-md:bg-background max-md:pb-[calc(var(--safe-bottom,0px)+1rem)] max-md:pt-[calc(var(--safe-top,0px)+1rem)]">
      <div className="mb-3 flex items-center gap-2">
        {step?.agentId && agents.some((a) => a.id === step.agentId) ? <AgentAvatar agent={{ ...agents.find((a) => a.id === step.agentId), paused: false, offline: null }} size={24} /> : <KindIcon kind={step?.kind ?? "trigger"} />}
        <h3 className="min-w-0 flex-1 truncate text-ui font-semibold">{title}</h3>
        <Button size="sm" variant="ghost" icon aria-label={t("Fermer")} onClick={onClose}><X size={15} /></Button>
      </div>
      {!step ? (
        <div className="flex flex-col gap-3 text-ui">
          <p className="text-ink-2">{triggerLabel(current.trigger)}</p>
          {current.options?.description && <p className="text-muted-foreground">{current.options.description}</p>}
          {run && (
            <p className="text-caption text-ink-3">
              {{ manual: t("Lancé à la main"), schedule: t("Lancé par l’horaire"), webhook: t("Lancé par le webhook") }[run.via] ?? ""} · {ago(run.startedAt)}
              {run.endedAt ? ` · ${span(run.endedAt - run.startedAt)}` : ""}
            </p>
          )}
          {run?.input && (
            <div className="flex flex-col gap-1">
              <span className="text-caption font-semibold uppercase tracking-wide text-ink-3">{t("Entrée")}</span>
              <pre className="max-h-72 overflow-auto whitespace-pre-wrap rounded-control bg-active p-2.5 text-caption">{run.input}</pre>
            </div>
          )}
          {current.token && (
            <div className="flex items-center gap-1.5">
              <code className="min-w-0 flex-1 truncate rounded-control bg-active px-2 py-1.5 font-mono text-[11px]">{`${location.origin}/api/hook/workflow/${current.token}`}</code>
              <Button size="sm" variant="ghost" icon aria-label={t("Copier l’adresse")} onClick={async () => (await copyText(`${location.origin}/api/hook/workflow/${current.token}`)) && toast(t("Adresse copiée"))}><Copy size={14} /></Button>
            </div>
          )}
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          <p className="text-caption text-ink-3">{summary(step)}</p>
          {st?.startedAt && <p className="text-caption text-ink-3">{st.endedAt ? t("A duré {0}", span(st.endedAt - st.startedAt)) : t("Depuis {0}", span(Date.now() - st.startedAt))}{st.tries > 1 ? ` · ${t("essai {0}", st.tries)}` : ""}</p>}
          {approval ? (
            <ApprovalCard
              approval={approval}
              agent={agents.find((a) => a.id === approval.agentId)}
              onDecide={async (id, approve, args) => {
                await api(`approvals/${id}`, "POST", { approve, args });
                await onChange();
              }}
            />
          ) : st?.approval ? (
            <p className="rounded-control bg-active px-2.5 py-2 text-caption">{t("Le Pok attend ton accord pour une action. Valide-la dans sa conversation.")}</p>
          ) : null}
          {step.kind === "delay" && st?.status === "waiting" && (
            <Button size="sm" variant="secondary" className="self-start" onClick={() => onSkip(step.id)}><SkipForward size={14} /> {t("Passer l’attente")}</Button>
          )}
          {st?.output ? <Markdown text={st.output} agents={agents} /> : !st?.approval && <p className="text-caption text-muted-foreground">{st?.status === "skipped" ? t("Étape sautée.") : st?.status === "running" ? t("En cours…") : st?.status === "done" ? t("Rien à signaler.") : t("Pas encore de résultat.")}</p>}
        </div>
      )}
    </aside>
  );
}

// ── Les modèles pour démarrer ──
type Template = { id: string; title: string; text: string; icon: any; make: (agents: any[]) => Draft };

function templates(): Template[] {
  const pick = (agents: any[], i: number) => {
    const usable = usableAgents(agents);
    return usable[i % Math.max(1, usable.length)]?.id;
  };
  return [
    {
      id: "blank",
      title: t("Vide"),
      text: t("Un déclencheur et une étape. À toi de jouer."),
      icon: Plus,
      make: (agents) => ({ name: t("Nouveau workflow"), trigger: { kind: "manual" }, options: DEFAULT_OPTIONS, steps: [{ id: newId(), kind: "pok", agentId: pick(agents, 0), task: "", after: [] }] }),
    },
    {
      id: "report",
      title: t("Rapport de la semaine"),
      text: t("Le lundi à 9 h : deux Poks en parallèle, un qui rédige, ton accord, puis rangé dans la Bibliothèque."),
      icon: BookOpen,
      make: (agents) => {
        const [a, b, c, d, e] = [newId(), newId(), newId(), newId(), newId()];
        return {
          name: t("Rapport de la semaine"),
          trigger: { kind: "schedule", schedule: { time: "09:00", days: [1] } },
          options: { ...DEFAULT_OPTIONS, description: t("Chaque lundi, un rapport de la semaine passée et de celle qui vient.") },
          steps: [
            { id: a, kind: "pok", agentId: pick(agents, 0), task: t("Résume ce qui s’est passé la semaine dernière (mails, agenda, tâches)"), after: [] },
            { id: b, kind: "pok", agentId: pick(agents, 1), task: t("Liste ce qui est prévu cette semaine"), after: [] },
            { id: c, kind: "pok", label: t("Rapport"), agentId: pick(agents, 2), task: t("Rédige le rapport de la semaine à partir de tout ça, en 10 lignes"), after: [a, b] },
            { id: d, kind: "approval", question: t("Publier le rapport dans la Bibliothèque ?"), after: [c], expire: 24, onExpire: "approve" },
            { id: e, kind: "library", title: t("Rapport du {{date}}"), content: `{{${t("Rapport")}}}`, after: [d] },
          ],
        };
      },
    },
    {
      id: "watch",
      title: t("Veille du matin"),
      text: t("En semaine à 8 h : un Pok fait la veille, un autre juge si c’est urgent. Urgent : notification. Sinon : Bibliothèque."),
      icon: GitBranch,
      make: (agents) => {
        const [a, b, c, d] = [newId(), newId(), newId(), newId()];
        return {
          name: t("Veille du matin"),
          trigger: { kind: "schedule", schedule: { time: "08:00", days: [1, 2, 3, 4, 5] } },
          options: { ...DEFAULT_OPTIONS, notify: "failures" },
          steps: [
            { id: a, kind: "pok", label: t("Actus"), agentId: pick(agents, 0), task: t("Trouve les 5 actualités les plus importantes du jour dans mon domaine, avec leurs liens"), after: [], retries: 1 },
            { id: b, kind: "condition", test: "pok", agentId: pick(agents, 1), question: t("Une de ces actualités demande-t-elle que je réagisse aujourd’hui ?"), after: [a] },
            { id: c, kind: "notify", when: "yes", message: t("À lire aujourd’hui : {{Actus}}"), after: [b] },
            { id: d, kind: "library", when: "no", title: t("Veille du {{date}}"), content: `{{${t("Actus")}}}`, after: [b] },
          ],
        };
      },
    },
    {
      id: "inbox",
      title: t("Demande reçue"),
      text: t("Un service appelle l’adresse du workflow. Un Pok trie la demande ; un bug devient un brouillon de ticket, le reste une notification."),
      icon: Webhook,
      make: (agents) => {
        const [a, b, c, d, e] = [newId(), newId(), newId(), newId(), newId()];
        return {
          name: t("Demande reçue"),
          trigger: { kind: "webhook" },
          options: { ...DEFAULT_OPTIONS, notify: "failures" },
          steps: [
            { id: a, kind: "pok", label: t("Tri"), agentId: pick(agents, 0), task: t("Lis la demande reçue. Dis si c’est un bug, une question ou autre chose, puis résume-la en 3 lignes."), after: [] },
            { id: b, kind: "condition", test: "contains", text: "bug", after: [a] },
            { id: c, kind: "pok", when: "yes", label: t("Ticket"), agentId: pick(agents, 1), task: t("Rédige un brouillon de ticket clair pour ce bug : titre, étapes pour reproduire, gravité."), after: [b] },
            { id: d, kind: "notify", when: "yes", message: t("Nouveau bug : {{Ticket}}"), after: [c] },
            { id: e, kind: "notify", when: "no", message: t("Nouvelle demande : {{Tri}}"), after: [b] },
          ],
        };
      },
    },
    {
      id: "followup",
      title: t("Relance"),
      text: t("Tu dis à qui et pourquoi. Un Pok rédige, tu valides, il envoie, puis il vérifie la réponse deux jours plus tard."),
      icon: Timer,
      make: (agents) => {
        const [a, b, c, d, e, f] = [newId(), newId(), newId(), newId(), newId(), newId()];
        return {
          name: t("Relance"),
          trigger: { kind: "manual", ask: t("À qui, et à propos de quoi ?") },
          options: DEFAULT_OPTIONS,
          steps: [
            { id: a, kind: "pok", label: t("Brouillon"), agentId: pick(agents, 0), task: t("Rédige un court message de relance, poli et direct, pour : {{entrée}}"), after: [] },
            { id: b, kind: "approval", question: t("Envoyer cette relance ?"), after: [a] },
            { id: c, kind: "pok", agentId: pick(agents, 0), task: t("Envoie ce message par mail : {{Brouillon}}"), after: [b] },
            { id: d, kind: "delay", minutes: 2880, after: [c] },
            { id: e, kind: "pok", label: t("Réponse"), agentId: pick(agents, 0), task: t("Regarde dans mes mails si on m’a répondu à propos de : {{entrée}}. Résume la réponse, ou dis qu’il n’y en a pas."), after: [d] },
            { id: f, kind: "notify", message: `{{${t("Réponse")}}}`, after: [e] },
          ],
        };
      },
    },
  ];
}

function Gallery({ agents, onPick, onImport, onClose }: { agents: any[]; onPick: (d: Draft) => void; onImport: () => void; onClose?: () => void }) {
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col px-6 py-10" style={{ animation: "fade-up 300ms var(--ease-out) both" }}>
      <div className="flex items-start gap-3">
        <span className="grid size-12 shrink-0 place-items-center rounded-[16px] bg-active text-ink-2"><Workflow size={22} /></span>
        <div className="min-w-0 flex-1">
          <h2 className="text-page font-semibold">{t("Nouveau workflow")}</h2>
          <p className="mt-1 text-balance text-muted-foreground">{t("Combine tes Poks, des approbations, des conditions et des attentes. Pars d’un modèle, tu pourras tout changer.")}</p>
        </div>
        {onClose && <Button size="sm" variant="ghost" icon aria-label={t("Fermer")} onClick={onClose}><X size={16} /></Button>}
      </div>
      <div className="mt-6 grid grid-cols-2 gap-3 max-sm:grid-cols-1">
        {templates().map((tpl) => (
          <button key={tpl.id} type="button" onClick={() => onPick(tpl.make(agents))} className="flex items-start gap-3 rounded-[16px] border border-border bg-card p-4 text-left transition-[border-color,box-shadow] hover:border-border-strong hover:shadow-raised focus-visible:outline-2 focus-visible:outline-ring">
            <span className="grid size-8 shrink-0 place-items-center rounded-[10px] bg-active text-ink-2"><tpl.icon size={15} /></span>
            <span className="min-w-0">
              <span className="block text-ui font-semibold">{tpl.title}</span>
              <span className="mt-0.5 block text-caption leading-snug text-muted-foreground">{tpl.text}</span>
            </span>
          </button>
        ))}
        <button type="button" onClick={onImport} className="flex items-center gap-3 rounded-[16px] border border-dashed border-border-strong p-4 text-left text-ink-2 transition-colors hover:bg-accent/60">
          <span className="grid size-8 shrink-0 place-items-center rounded-[10px] bg-active"><FileUp size={15} /></span>
          <span className="min-w-0">
            <span className="block text-ui font-semibold text-foreground">{t("Importer")}</span>
            <span className="mt-0.5 block text-caption leading-snug">{t("Colle un workflow exporté.")}</span>
          </span>
        </button>
      </div>
    </div>
  );
}

const exported = (w: any) => JSON.stringify({ pokkoWorkflow: 1, name: w.name, trigger: w.trigger, options: w.options, steps: w.steps }, null, 2);

function ImportDialog({ onClose, onDone }: { onClose: () => void; onDone: (d: Draft) => void }) {
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  function go() {
    try {
      const data = JSON.parse(text);
      if (!Array.isArray(data?.steps) || !data.trigger) throw new Error();
      onDone({ name: String(data.name ?? t("Workflow importé")), trigger: data.trigger, options: { ...DEFAULT_OPTIONS, ...data.options }, steps: data.steps });
    } catch {
      setError(t("Ce texte n’est pas un workflow exporté."));
    }
  }
  return (
    <Modal label={t("Importer un workflow")} onClose={onClose} className="max-w-lg">
      <ModalHeader title={t("Importer un workflow")} onClose={onClose} />
      <div className="flex flex-col gap-3 px-6 pb-6 max-sm:px-4">
        <textarea data-autofocus className="field min-h-48 resize-y py-2 font-mono text-[12px]" placeholder='{ "pokkoWorkflow": 1, … }' value={text} onChange={(e) => (setText(e.target.value), setError(""))} />
        {error && <p className="text-caption text-destructive">{error}</p>}
        <p className="text-caption text-muted-foreground">{t("Vérifie le Pok de chaque étape avant d’enregistrer : ceux d’une autre instance n’existent pas ici.")}</p>
        <Button variant="primary" className="self-end" disabled={!text.trim()} onClick={go}>{t("Continuer")}</Button>
      </div>
    </Modal>
  );
}

function LaunchDialog({ ask, onClose, onLaunch }: { ask?: string; onClose: () => void; onLaunch: (input: string) => Promise<void> }) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <Modal label={t("Lancer le workflow")} onClose={onClose} className="max-w-md">
      <ModalHeader title={t("Lancer le workflow")} onClose={onClose} />
      <form className="flex flex-col gap-3 px-6 pb-6 max-sm:px-4" onSubmit={async (e) => (e.preventDefault(), setBusy(true), await onLaunch(text), setBusy(false))}>
        <label className="flex flex-col gap-1.5 text-ui font-medium">
          {ask || t("Entrée")}
          <textarea data-autofocus className="field min-h-28 resize-y py-2 font-normal" maxLength={8000} value={text} onChange={(e) => setText(e.target.value)} />
          <span className="text-caption font-normal text-muted-foreground">{t("Donnée à toutes les étapes, et utilisable avec {{entrée}}.")}</span>
        </label>
        <Button type="submit" variant="primary" className="self-end" busy={busy}><Play size={14} /> {t("Lancer")}</Button>
      </form>
    </Modal>
  );
}

// ── La page ──
export function Workflows({ workflows, agents, approvals = [], onChange }: { workflows: any[]; agents: any[]; approvals?: any[]; onChange: () => Promise<any> }) {
  const toast = useToast();
  const confirm = useConfirm();
  // Sur téléphone, on arrive sur la liste ; sur ordinateur, sur le premier workflow.
  const [open, setOpen] = useState<string | null>(() => (typeof window !== "undefined" && window.matchMedia("(max-width: 767px)").matches ? null : (workflows[0]?.id ?? null)));
  const [draft, setDraft] = useState<Draft | null>(null); // en modification
  const [gallery, setGallery] = useState(false);
  const [importing, setImporting] = useState(false);
  const [launching, setLaunching] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [runId, setRunId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // Sur téléphone : la liste des workflows, puis les étapes en liste. Sur ordinateur : schéma ou liste, au choix.
  const narrow = useMedia("(max-width: 767px)");
  const [layout, setLayoutState] = useState<"flow" | "list">(() => (typeof window === "undefined" ? "flow" : store.get("pokko-workflow-layout", "flow")));
  const setLayout = (next: "flow" | "list") => (setLayoutState(next), store.set("pokko-workflow-layout", next));
  const asList = narrow || layout === "list";
  const current = workflows.find((w) => w.id === open) ?? null;
  const run = current?.runs.find((r) => r.id === runId) ?? current?.runs[0];
  const running = workflows.some((w) => live(w.runs[0]));
  const [, redraw] = useReducer((n: number) => n + 1, 0);

  // Une exécution en cours : on suit l'état de près.
  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => {
      if (document.visibilityState !== "visible") return;
      void onChange();
      redraw(); // les durées avancent même quand rien d'autre n'a changé
    }, 1500);
    return () => clearInterval(timer);
  }, [running]);
  useEffect(() => {
    if (!current && workflows[0] && !draft && !gallery && !narrow) setOpen(workflows[0].id);
  }, [workflows, current, draft, gallery, narrow]);

  const edit = (d: Draft) => {
    setDraft(d);
    setGallery(false);
    setImporting(false);
    setSelected(narrow ? null : TRIGGER);
  };

  async function save() {
    setBusy(true);
    try {
      const trigger = draft.trigger.kind === "schedule" ? { kind: "schedule", ...draft.trigger.schedule } : draft.trigger;
      const body = { name: draft.name, trigger, options: draft.options, steps: draft.steps };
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

  async function act(body: any, path = `workflows/${current.id}`, method = "POST") {
    try {
      const out = await api(path, method, body);
      if (out?.run) setRunId(out.run);
      await onChange();
      return out;
    } catch (e) {
      toast(t("Action impossible"), { tone: "error", detail: e.message });
    }
  }

  async function remove() {
    if (!(await confirm({ title: t("Supprimer « {0} » ?", current.name), body: t("Le workflow et son historique seront supprimés. Les Poks restent."), action: t("Supprimer"), danger: true }))) return;
    await act(undefined, `workflows/${current.id}`, "DELETE");
    setOpen(null);
  }

  async function renew() {
    if (!(await confirm({ title: t("Changer l’adresse ?"), body: t("L’ancienne adresse ne marchera plus : pense à mettre à jour les services qui l’appellent."), action: t("Changer") }))) return;
    await act({ renew: true }, `workflows/${current.id}`, "PATCH");
    toast(t("Nouvelle adresse prête"));
  }

  const launch = () => (current.trigger.kind === "manual" && current.trigger.ask ? setLaunching(true) : act({ action: "run" }));

  const add = (kind: Kind) => {
    const after = selected && selected !== TRIGGER ? [selected] : [];
    const first = usableAgents(agents)[0]?.id;
    const base = { id: newId(), kind, after };
    const step: Step =
      kind === "pok" ? { ...base, agentId: first, task: "" }
      : kind === "approval" ? { ...base, question: "" }
      : kind === "condition" ? { ...base, test: "pok", agentId: first, question: "" }
      : kind === "delay" ? { ...base, minutes: 60 }
      : kind === "notify" ? { ...base, message: t("{{précédent}}") }
      : { ...base, title: "", content: t("{{précédent}}") };
    setDraft((d) => ({ ...d, steps: [...d.steps, step] }));
    setSelected(step.id);
  };
  const editing = !!draft;
  const shown: Draft | null = draft ?? (current && { id: current.id, name: current.name, trigger: current.trigger, steps: current.steps, options: current.options ?? DEFAULT_OPTIONS });
  const step = (editing ? draft.steps : current?.steps ?? []).find((s) => s.id === selected);
  const paused = current && current.options?.enabled === false;
  const resumable = !editing && run && ["failed", "stopped"].includes(run.status) && run.id === current?.runs[0]?.id;

  // Téléphone, rien d'ouvert : la liste prend tout l'écran.
  const listOnly = narrow && !open && !editing && !gallery && workflows.length > 0;
  const back = () => (setDraft(null), setGallery(false), setOpen(null), setSelected(null), setRunId(null));

  return (
    <div className="flex h-full min-w-0">
      {/* La liste */}
      <aside className={cn("flex w-64 shrink-0 flex-col border-r border-border", narrow && (listOnly ? "w-full border-r-0" : "hidden"))}>
        <div className="flex h-14 shrink-0 items-center justify-between px-4">
          <h1 className="text-[15px] font-semibold tracking-tight max-md:sr-only">{t("Workflows")}</h1>
          {narrow && <span className="text-caption text-ink-3">{t("{0} workflows", workflows.length)}</span>}
          <Button size="sm" variant="ghost" icon aria-label={t("Nouveau workflow")} onClick={() => (setDraft(null), setOpen(null), setGallery(true))}><Plus size={17} /></Button>
        </div>
        <div className={cn("flex flex-col gap-0.5 overflow-y-auto px-2 pb-3", narrow && "gap-2 px-3")}>
          {workflows.map((w) => (
            <button key={w.id} type="button" onClick={() => (setDraft(null), setGallery(false), setOpen(w.id), setRunId(null), setSelected(null))} className={cn("flex flex-col items-start gap-0.5 rounded-[10px] px-2.5 py-2 text-left transition-colors", narrow && "rounded-[14px] border border-border bg-card px-3.5 py-3", open === w.id && !editing && !gallery ? "bg-accent" : "hover:bg-accent/60")}>
              <span className="flex w-full items-center gap-2">
                <span className={cn("min-w-0 flex-1 truncate text-ui font-medium", w.options?.enabled === false && "text-ink-3")}>{w.name}</span>
                {live(w.runs[0]) ? <Status status={runStatus(w.runs[0])} /> : w.options?.enabled === false ? <Pause size={13} className="text-ink-3" aria-label={t("En pause")} /> : null}
                {narrow && <ChevronRight size={16} className="shrink-0 text-ink-3" />}
              </span>
              <span className="w-full truncate text-caption text-ink-3">{triggerLabel(w.trigger)} · {t("{0} étapes", w.steps.length)}</span>
              {narrow && w.runs[0] && <span className="w-full truncate text-caption text-ink-3">{t("Dernière exécution {0}", ago(w.runs[0].startedAt))}</span>}
            </button>
          ))}
        </div>
      </aside>

      {/* Le schéma */}
      <section className={cn("flex min-w-0 flex-1 flex-col", listOnly && "hidden")}>
        {gallery || (!shown && !editing) ? (
          <div className="min-h-0 flex-1 overflow-y-auto">
            <Gallery agents={agents} onPick={edit} onImport={() => setImporting(true)} onClose={workflows.length ? () => (setGallery(false), setOpen(narrow ? null : workflows[0].id)) : undefined} />
          </div>
        ) : (
          <>
            <header className="flex h-14 shrink-0 items-center gap-2 border-b border-border px-4 max-md:px-2">
              {narrow ? <Button size="sm" variant="ghost" icon aria-label={t("Tous les workflows")} onClick={back}><ArrowLeft size={18} /></Button> : <Workflow size={17} className="shrink-0 text-ink-3" />}
              {editing ? (
                <input aria-label={t("Nom du workflow")} className="field h-8 min-w-0 max-w-xs flex-1 text-ui font-semibold" maxLength={60} value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
              ) : (
                <>
                  <h2 className="min-w-0 truncate text-[15px] font-semibold tracking-tight">{current.name}</h2>
                  {paused && <span className="shrink-0 rounded-full bg-active px-2 py-0.5 text-caption text-ink-2">{t("En pause")}</span>}
                </>
              )}
              <span className="flex-1" />
              {!narrow && (
                <div role="radiogroup" aria-label={t("Affichage")} className="flex rounded-[9px] bg-active p-0.5">
                  {([["flow", Workflow, t("Schéma")], ["list", List, t("Liste")]] as const).map(([id, Icon, label]) => (
                    <button key={id} type="button" role="radio" aria-checked={layout === id} aria-label={label} title={label} onClick={() => setLayout(id)} className={cn("grid size-7 place-items-center rounded-[7px] transition-colors", layout === id ? "bg-background text-foreground shadow-sm" : "text-ink-3 hover:text-foreground")}>
                      <Icon size={14} />
                    </button>
                  ))}
                </div>
              )}
              {editing ? (
                <>
                  {!asList && <Menu
                    label={t("Ajouter une étape")}
                    width={250}
                    items={(Object.keys(KINDS) as Kind[]).map((k) => ({ label: <span className="flex flex-col py-0.5"><span>{KINDS[k].label}</span><span className="text-caption text-muted-foreground">{KINDS[k].hint}</span></span>, icon: KINDS[k].icon, onSelect: () => add(k) }))}
                    trigger={<Button size="sm" variant="secondary" aria-label={t("Ajouter une étape")}><Plus size={14} /> <span className="max-sm:hidden">{t("Ajouter")}</span></Button>}
                  />}
                  <Button size="sm" variant="ghost" onClick={() => (setDraft(null), setSelected(null))}>{t("Annuler")}</Button>
                  <Button size="sm" variant="primary" busy={busy} onClick={save}>{t("Enregistrer")}</Button>
                </>
              ) : (
                <>
                  {live(run) ? (
                    <Button size="sm" variant="secondary" onClick={() => act({ action: "stop", run: run.id })}><Pause size={14} /> <span className="max-sm:hidden">{t("Arrêter")}</span></Button>
                  ) : (
                    <Button size="sm" variant="primary" onClick={launch}><Play size={14} /> {t("Lancer")}</Button>
                  )}
                  <Button size="sm" variant="secondary" onClick={() => edit({ id: current.id, name: current.name, trigger: current.trigger, steps: current.steps, options: current.options ?? DEFAULT_OPTIONS })} aria-label={t("Modifier")}><Pencil size={14} /> <span className="max-sm:hidden">{t("Modifier")}</span></Button>
                  <Menu
                    label={t("Actions pour {0}", current.name)}
                    width={240}
                    items={[
                      { label: t("Lancer avec une entrée…"), icon: Play, onSelect: () => setLaunching(true) },
                      { label: paused ? t("Réactiver") : t("Mettre en pause"), icon: paused ? Play : Pause, onSelect: () => act({ enabled: !!paused }, `workflows/${current.id}`, "PATCH") },
                      { label: t("Dupliquer"), icon: Copy, onSelect: async () => { const out = await act({ action: "duplicate" }); if (out?.id) setOpen(out.id); } },
                      { label: t("Exporter (copier)"), icon: FileUp, onSelect: async () => (await copyText(exported(current))) && toast(t("Workflow copié"), { detail: t("Colle-le dans « Importer » sur une autre instance.") }) },
                      ...(current.trigger.kind === "webhook" ? [{ label: t("Changer l’adresse du webhook"), icon: Webhook, onSelect: renew }] : []),
                      { label: t("Supprimer le workflow"), icon: Trash2, danger: true, onSelect: remove },
                    ]}
                    trigger={<Button size="sm" variant="ghost" icon aria-label={t("Actions pour {0}", current.name)}><Ellipsis size={17} /></Button>}
                  />
                </>
              )}
            </header>
            {!editing && current.runs.length > 0 && (
              <div className="flex shrink-0 items-center gap-1.5 overflow-x-auto border-b border-border px-4 py-2">
                <span className="mr-1 text-caption text-ink-3">{t("Exécutions")}</span>
                {current.runs.map((r) => (
                  <button key={r.id} type="button" onClick={() => setRunId(r.id)} className={cn("flex h-7 shrink-0 items-center gap-1.5 rounded-full border px-2.5 text-caption", r.id === run?.id ? "border-foreground/50 bg-accent" : "border-border hover:bg-accent/60")}>
                    <Status status={runStatus(r)} />
                    {ago(r.startedAt)}
                    {r.via === "webhook" ? <Webhook size={12} className="text-ink-3" /> : r.via === "schedule" ? <Timer size={12} className="text-ink-3" /> : null}
                  </button>
                ))}
                {resumable && <Button size="sm" variant="ghost" className="ml-auto shrink-0" onClick={() => act({ action: "resume", run: run.id })}><RotateCcw size={13} /> {t("Reprendre")}</Button>}
              </div>
            )}
            {!editing && current.options?.description && !current.runs.length && <p className="border-b border-border px-4 py-2 text-caption text-muted-foreground">{current.options.description}</p>}
            <div className="flex min-h-0 flex-1">
              <div className={cn("min-w-0 flex-1 overflow-auto", !asList && "bg-[radial-gradient(circle,var(--border)_1px,transparent_1px)] [background-size:20px_20px]")}>
                {asList ? (
                  <StepList
                    draft={shown}
                    agents={agents}
                    run={editing ? null : run}
                    selected={selected}
                    onSelect={setSelected}
                    onDecide={(s, approve) => act({ action: approve ? "approve" : "reject", run: run.id, step: s })}
                    onSkip={(s) => act({ action: "skip", run: run.id, step: s })}
                    footer={
                      editing ? (
                        <Menu
                          label={t("Ajouter une étape")}
                          width={250}
                          align="start"
                          items={(Object.keys(KINDS) as Kind[]).map((k) => ({ label: <span className="flex flex-col py-0.5"><span>{KINDS[k].label}</span><span className="text-caption text-muted-foreground">{KINDS[k].hint}</span></span>, icon: KINDS[k].icon, onSelect: () => add(k) }))}
                          trigger={<button type="button" className="flex h-11 w-full items-center justify-center gap-2 rounded-[14px] border border-dashed border-border-strong text-ui text-ink-2 transition-colors hover:bg-accent/60"><Plus size={15} /> {t("Ajouter une étape")}</button>}
                        />
                      ) : null
                    }
                  />
                ) : (
                  <Flow draft={shown} agents={agents} run={editing ? null : run} selected={selected} onSelect={setSelected} onDecide={(s, approve) => act({ action: approve ? "approve" : "reject", run: run.id, step: s })} onSkip={(s) => act({ action: "skip", run: run.id, step: s })} />
                )}
              </div>
              {editing && selected && (
                <aside className="w-80 shrink-0 overflow-y-auto border-l border-border p-4 max-lg:w-72 max-md:fixed max-md:inset-0 max-md:z-40 max-md:w-full max-md:border-0 max-md:bg-background max-md:pb-[calc(var(--safe-bottom,0px)+1rem)] max-md:pt-[calc(var(--safe-top,0px)+1rem)]">
                  <h3 className="mb-3 flex items-center gap-2 text-ui font-semibold">
                    <KindIcon kind={selected === TRIGGER ? "trigger" : (step?.kind ?? "pok")} />
                    <span className="min-w-0 flex-1 truncate">{selected === TRIGGER ? t("Déclencheur") : step ? KINDS[step.kind].label : ""}</span>
                    {narrow ? <Button size="sm" variant="primary" onClick={() => setSelected(null)}>{t("OK")}</Button> : <Button size="sm" variant="ghost" icon aria-label={t("Fermer")} onClick={() => setSelected(null)}><X size={15} /></Button>}
                  </h3>
                  {selected === TRIGGER ? (
                    <TriggerForm draft={draft} token={draft.id ? workflows.find((w) => w.id === draft.id)?.token : null} onChange={setDraft} />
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
              {!editing && selected && (selected === TRIGGER || step) && (
                <Details step={step} st={step ? run?.state[step.id] : undefined} run={run} current={current} agents={agents} approvals={approvals} onClose={() => setSelected(null)} onChange={onChange} onSkip={(s) => act({ action: "skip", run: run.id, step: s })} />
              )}
            </div>
          </>
        )}
      </section>
      {importing && <ImportDialog onClose={() => setImporting(false)} onDone={edit} />}
      {launching && current && (
        <LaunchDialog
          ask={current.trigger.kind === "manual" ? current.trigger.ask : undefined}
          onClose={() => setLaunching(false)}
          onLaunch={async (input) => {
            const out = await act({ action: "run", input });
            if (out) setLaunching(false);
          }}
        />
      )}
    </div>
  );
}
