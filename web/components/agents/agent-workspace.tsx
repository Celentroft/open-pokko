"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { CalendarClock, ArrowDown, ArrowLeft, Brain, Check, ChevronDown, Copy, Hourglass, Ellipsis, Eraser, History, PanelRight, Pause, Play, Settings2, Sparkles, TriangleAlert, Lightbulb, Globe, MessagesSquare, Package, Laptop } from "lucide-react";
import { BrowserView } from "@/components/agents/browser-view";
import { Attachments, toUpload } from "@/components/agents/attachments";
import { MAX_FILES, type Upload } from "@/lib/files";
import { useToast } from "@/components/ui/feedback";
import { ExportPok } from "@/components/agents/pok-file";
import { AgentAvatar } from "@/components/agents/agent-avatar";
import { speakAloud, stopSpeaking, useVoiceStatus } from "@/components/agents/voice";
import { Notebook } from "@/components/agents/notebook";
import { ApprovalCard } from "@/components/beautiful-ui/approval-card";
import { LoadingState } from "@/components/beautiful-ui/loading-state";
import { PromptBar } from "@/components/beautiful-ui/prompt-bar";
import { Markdown, StreamingText } from "@/components/beautiful-ui/streaming-text";
import { ServiceIcon } from "@/components/brand/services";
import { Thinking } from "@/components/beautiful-ui/thinking";
import { ToolChips } from "@/components/beautiful-ui/tool-chips";
import { Button } from "@/components/ui/button";
import { copyText } from "@/components/ui/feedback";
import { Menu } from "@/components/ui/menu";
import { Tip } from "@/components/ui/tip";
import { AGENT_TYPES, offlineReason } from "@/lib/agents";
import { streamChat } from "@/lib/client";
import { clock, integer, of, plural, seconds } from "@/lib/format";
import { agentStatus } from "@/lib/status";
import { cn } from "@/lib/utils";

// Les autres Poks disponibles, qu'on peut taguer avec « @ » pour que celui-ci les consulte.
const peerSources = (agents, self) =>
  agents
    .filter((a) => a.id !== self.id && !offlineReason(a))
    .map((a) => ({ name: a.name, desc: AGENT_TYPES[a.type]?.label ?? "Pok", peer: a }));
const COMMANDS = [
  { name: "/idees", desc: "Trouver des idées", prompt: "Aide-moi à trouver des idées. Pose-moi d’abord une question sur ce que je veux faire.", icon: Lightbulb, short: "Trouver des idées" },
  { name: "/recherche", desc: "Chercher sur le web", prompt: "Cherche sur le web et fais-moi le point sur : ", icon: Globe },
  { name: "/memoire", desc: "Ce que tu sais de moi", prompt: "Qu’est-ce que tu as retenu sur moi ?", icon: History, short: "Ce que tu sais de moi" },
  { name: "/rappels", desc: "Mes rappels en attente", prompt: "Quels sont mes rappels en attente ?", icon: Hourglass, short: "Mes rappels" },
  { name: "/capacites", desc: "Ce que tu sais faire", prompt: "Qu’est-ce que tu sais faire ? Réponds en quelques points.", icon: Sparkles, short: "Que sais-tu faire ?" },
  { name: "/debat", desc: "Faire discuter les Poks entre eux", prompt: "Faites une discussion de groupe entre vous sur : ", icon: MessagesSquare },
];
const SUGGESTIONS = COMMANDS.filter((c) => c.short);
// Pok d'une équipe : pas de commandes qui touchent aux données du propriétaire.
const SHARED_COMMANDS = COMMANDS.filter((c) => ["/idees", "/recherche", "/capacites", "/debat"].includes(c.name));
const TOOL_LABELS = {
  create_mission: "Nouvelle mission",
  list_missions: "Missions",
  stop_mission: "Arrêter une mission",
  computer_run: "Commande",
  computer_list: "Parcourir un dossier",
  computer_read: "Lire sur l'ordi",
  computer_write: "Écrire sur l'ordi",
  computer_open: "Ouvrir sur l'ordi",
  computer_screenshot: "Capture d'écran",
  computer_click: "Clic",
  computer_type: "Saisie",
  computer_key: "Touche",
  computer_scroll: "Défilement",
  computer_web_open: "Ouvrir une page",
  computer_web_read: "Lire la page",
  computer_web_click: "Cliquer",
  computer_web_type: "Écrire",
  computer_web_back: "Page précédente",
  computer_web_help: "Demander ton aide",
  computer_tool_save: "Fabriquer un outil",
  connector_list: "Voir les connecteurs",
  connector_add: "Brancher un connecteur",
  connector_connect: "Connecter un service",
  read_file: "Lire un fichier",
  browser_open: "Ouvrir une page",
  browser_read: "Lire l'écran",
  browser_click: "Cliquer",
  browser_type: "Écrire",
  browser_back: "Page précédente",
  web_search: "Recherche web",
  read_page: "Lecture d’une page",
  discord_components: "Mise en forme Discord",
  ask_agent: "Consultation d’un Pok",
  group_discussion: "Discussion entre Poks",
  set_daily_meeting: "Réunion quotidienne",
  set_random_chat: "Vie entre Poks",
  send_notification: "Envoyer une notification",
  remember: "Mémoriser",
  list_memories: "Mémoire",
  forget: "Oublier",
  set_reminder: "Rappel",
  list_reminders: "Rappels en attente",
  cancel_reminder: "Annuler un rappel",
  team_vote: "Vote des Poks",
  get_pok_card: "Fiche d’un Pok",
};
const EMPTY = { text: "", reasoning: "", tools: [], approvals: [] };
const FOLLOW_PX = 80;

// Applique un événement du serveur à la réponse en cours.
function apply(reply, event) {
  // Le modèle a repris : l'attente de débit est finie.
  if (reply.wait && ["reasoning", "text", "tool_start"].includes(event.type)) reply = { ...reply, wait: null };
  switch (event.type) {
    case "wait":
      return { ...reply, wait: { until: Date.now() + event.ms, reason: event.reason } };
    case "reasoning":
      return { ...reply, reasoning: reply.reasoning + event.text, thinkStart: reply.thinkStart ?? Date.now() };
    case "text":
      return { ...reply, text: reply.text + event.text, thinkMs: reply.thinkMs ?? (reply.thinkStart && Date.now() - reply.thinkStart) };
    case "tool_start":
      return { ...reply, tools: [...reply.tools, { id: event.id, name: event.name, label: TOOL_LABELS[event.name] ?? event.name, running: true }] };
    case "tool_progress":
      return { ...reply, tools: reply.tools.map((t) => (t.id === event.id && t.running ? { ...t, ...event.view } : t)) };
    case "tool_end":
      return { ...reply, tools: reply.tools.map((t) => (t.id === event.id && t.running ? { ...event.tool, id: event.id } : t)) };
    case "approval":
      return { ...reply, approvals: [...reply.approvals, event.approval.id] };
    case "error":
      return { ...reply, error: event.error };
    default:
      return reply;
  }
}

const meta = (m) => (m.ms ? seconds(m.ms) : "");
const metaDetail = (m) =>
  [m.model, m.tokens && `${plural(m.tokens.total, "token")} (${integer(m.tokens.input)} en entrée, ${integer(m.tokens.output)} en sortie)`].filter(Boolean).join(" · ") || undefined;

const mission = (agent) => AGENT_TYPES[agent.type]?.intro ?? AGENT_TYPES[agent.type]?.hint ?? "";

const VIA_LABEL = { discord: "Discord", telegram: "Telegram", mission: "une mission" };

function UserMessage({ text, time, via, files }: { files?: any[]; text?: any; time?: any; via?: any }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex flex-col items-end gap-1 self-end" style={{ maxWidth: "80%" }}>
    {files?.length > 0 && <Attachments files={files} />}
    <div className="group flex items-center justify-end gap-1">
      <Tip label={copied ? "Copié" : "Copier le message"}>
        <button
          type="button"
          aria-label="Copier le message"
          onClick={async () => {
            if (await copyText(text)) {
              setCopied(true);
              setTimeout(() => setCopied(false), 1500);
            }
          }}
          className="grid size-8 shrink-0 place-items-center rounded-control text-ink-3 opacity-0 transition-opacity hover:bg-hover-2 hover:text-ink focus-visible:opacity-100 group-hover:opacity-100"
        >
          {copied ? <Check size={14} /> : <Copy size={14} />}
        </button>
      </Tip>
      <Tip label={time ? clock(time) : undefined} side="left">
        <p className="bubble-user min-w-0 whitespace-pre-wrap break-words">{text}</p>
      </Tip>
    </div>
    {VIA_LABEL[via] && (
      <span className="flex items-center gap-1 pr-1 text-micro text-ink-3">
        {via === "mission" ? <CalendarClock size={11} aria-hidden /> : <ServiceIcon service={via} size={11} />} Depuis {VIA_LABEL[via]}
      </span>
    )}
    </div>
  );
}

// Fiche d'un Pok par son id (ou son nom), pour afficher son avatar.
const peerOf = (agents, id, name) => agents.find((a) => a.id === id) ?? agents.find((a) => a.name === name) ?? { name: name ?? "Pok", color: "#8A8A8A", shape: "circle", accessory: "none" };
const calm = (a) => ({ ...a, paused: false, offline: null });

// Message reçu d'un autre agent (consultation) : à gauche, avec son avatar.
function PeerMessage({ message, agent, agents }: { message?: any; agent?: any; agents?: any }) {
  const peer = peerOf(agents, message.agentRef, message.agent);
  return (
    <div className="flex items-start gap-3" style={{ maxWidth: "min(92%, 640px)" }}>
      <AgentAvatar agent={calm(peer)} size={28} className="mt-0.5 shrink-0" />
      <div className="min-w-0">
        <div className="mb-1 flex flex-wrap items-center gap-x-1.5 text-caption text-ink-3">
          <span className="font-medium text-ink">{peer.name}</span>
          <span>consulte {agent.name}</span>
          {VIA_LABEL[message.via] && <><span aria-hidden>·</span><ServiceIcon service={message.via} size={11} /> {VIA_LABEL[message.via]}</>}
          {message.time && <><span aria-hidden>·</span>{clock(message.time)}</>}
        </div>
        <p className="whitespace-pre-wrap break-words rounded-[8px_22px_22px_22px] border-2 bg-surface px-4 py-2.5 text-ink" style={{ borderColor: peer.color }}>
          {message.said ?? message.text}
        </p>
      </div>
    </div>
  );
}

// Réponse d'un collègue consulté, affichée dans la réponse du Pok qui l'a consulté.
function ConsultCard({ consult, agents }: { consult?: any; agents?: any }) {
  const peer = peerOf(agents, consult.agentId, consult.name);
  const long = consult.reply.length > 600;
  const [open, setOpen] = useState(!long);
  return (
    <div className="w-full overflow-hidden rounded-[26px] border-2 border-border bg-surface" style={{ borderColor: peer.color }}>
      <div className="flex items-start gap-2.5 px-3.5 pt-3">
        <AgentAvatar agent={calm(peer)} size={22} className="shrink-0" />
        <div className="min-w-0 flex-1">
          <div className="text-ui font-medium text-ink">{peer.name}</div>
          <p className="line-clamp-2 text-caption text-ink-3">« {consult.question} »</p>
        </div>
      </div>
      <div className={cn("relative px-3.5 pb-3 pt-2 text-ui", !open && "max-h-40 overflow-hidden")}>
        <Markdown text={consult.reply || "(pas de réponse)"} />
        {!open && <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-surface to-transparent" />}
      </div>
      {long && (
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
          className="flex w-full items-center justify-center gap-1 border-t border-border py-1.5 text-caption font-medium text-ink-2 hover:bg-hover-2 hover:text-ink"
        >
          <ChevronDown size={13} className={cn("transition-transform", open && "rotate-180")} />
          {open ? "Réduire" : `Lire toute la réponse de ${peer.name}`}
        </button>
      )}
    </div>
  );
}

// Discussion de groupe entre Poks, message par message.
function DiscussionCard({ discussion, agents }: { discussion?: any; agents?: any }) {
  return (
    <div className="flex w-full flex-col gap-3 rounded-[26px] border-2 border-border bg-surface p-[18px] text-body">
      <p className="font-semibold">La bande en discute <span className="font-normal text-muted-foreground">· {discussion.topic}</span></p>
      {discussion.messages.map((m, i) => {
        const peer = peerOf(agents, m.agentId, m.name);
        return (
          <div key={i} className="flex items-start gap-2.5">
            <span title={peer.name} className="shrink-0">
              <AgentAvatar agent={calm(peer)} size={32} />
            </span>
            <div className="min-w-0 flex-1 break-words pt-0.5">
              <span className="sr-only">{peer.name} : </span>
              <Markdown text={m.text} />
            </div>
          </div>
        );
      })}
    </div>
  );
}

function ErrorBox({ message, onRetry }: { message?: any; onRetry?: (...args: any[]) => any }) {
  return (
    <div role="alert" className="flex w-full max-w-md items-start gap-3 rounded-card border border-destructive/30 bg-red-tint px-4 py-3">
      <TriangleAlert size={18} className="mt-0.5 shrink-0 text-destructive" />
      <div className="min-w-0 flex-1">
        <p className="text-ui font-medium text-foreground">La réponse n’a pas abouti</p>
        <p className="mt-0.5 text-ui text-muted-foreground">{message}</p>
      </div>
      {onRetry && <Button size="sm" onClick={onRetry}>Réessayer</Button>}
    </div>
  );
}

// Attente imposée par le contrôle de débit du fournisseur, avec compte à rebours.
function WaitNotice({ wait }: { wait?: any }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(timer);
  }, []);
  const left = Math.max(0, Math.ceil((wait.until - now) / 1000));
  if (!left) return null;
  return (
    <p role="status" className="flex min-h-8 items-center gap-2 text-ui text-ink-2">
      <Hourglass size={15} className="text-warning" />
      {wait.reason === "gap" ? "Délai entre deux requêtes" : "Limite du fournisseur atteinte"} : reprise dans {left} s
    </p>
  );
}

function AgentMessage({ agent, agents = [], message, streaming, approvals, onDecide, onRetry }: { agent?: any; agents?: any; message?: any; streaming?: any; approvals?: any; onDecide?: (...args: any[]) => any; onRetry?: (...args: any[]) => any }) {
  const running = message.tools?.some((t) => t.running);
  const thinking = streaming && !message.text && !!message.reasoning && !message.tools?.length;
  // L'avatar suit la réponse : il réfléchit, consulte ses outils, puis écrit.
  const mood = !streaming ? "available" : running ? "working" : message.text ? "working" : "thinking";
  const waited = !message.reasoning && message.waitMs >= 2000 ? Math.round(message.waitMs / 1000) : 0;
  const cards = message.approvals
    ?.map((id) => approvals.find((a) => a.id === id))
    .filter(Boolean)
    .map((approval) => <div key={approval.id} className="mt-3"><ApprovalCard approval={approval} onDecide={onDecide} /></div>);
  const asking = streaming && message.approvals?.some((id) => approvals.find((a) => a.id === id)?.status === "pending");
  const stopped = message.error === "Réponse arrêtée.";
  return (
    <div className="flex max-w-[84%] flex-col items-start gap-2 self-start">
      {streaming && !message.text && (
        <div className="flex items-center gap-2">
          <AgentAvatar agent={{ ...agent, paused: false, offline: null }} size={22} mood={mood} />
          <span className="text-caption font-medium text-ink-2">{agent.name}</span>
        </div>
      )}
      {streaming && message.wait && <WaitNotice key={message.wait.until} wait={message.wait} />}
      {message.reasoning && <Thinking text={message.reasoning} working={thinking} ms={message.thinkMs} />}
      {waited > 0 && (
        <p className="flex min-h-8 items-center gap-2 text-ui font-medium text-ink-3">
          <Brain size={16} /> A réfléchi pendant {waited} s
        </p>
      )}
      {message.tools?.length > 0 && <ToolChips tools={message.tools} approvals={approvals} />}
      {message.tools?.some((t) => t.browser) && (
        <BrowserView agent={agent} steps={message.tools.filter((t) => t.browser).map((t) => t.browser)} live={streaming && !message.text} />
      )}
      {message.tools?.filter((t) => t.consult).map((t, i) => <ConsultCard key={i} consult={t.consult} agents={agents} />)}
      {message.tools?.filter((t) => t.discussion).map((t, i) => <DiscussionCard key={i} discussion={t.discussion} agents={agents} />)}
      {message.text ? (
        <StreamingText text={message.text} streaming={streaming} meta={meta(message)} metaDetail={metaDetail(message)} onRetry={onRetry}>
          {cards}
        </StreamingText>
      ) : (
        cards
      )}
      {streaming && (asking || (!message.text && !thinking)) && <LoadingState label={asking ? "J’attends ton accord" : running ? "Consultation des données" : "Réflexion"} />}
      {message.notice && <p className="text-caption text-ink-2">{message.notice}</p>}
      {message.error && (stopped ? <p className="text-caption text-ink-2">Réponse arrêtée.</p> : <ErrorBox message={message.error} onRetry={onRetry} />)}
    </div>
  );
}

const CHOICE = "h-[46px] rounded-full px-[22px] text-[16px] font-semibold transition-transform active:translate-y-0.5";
const CHOICE_OTHER = `${CHOICE} border-2 border-border-strong bg-surface text-foreground hover:bg-accent`;

function EmptyChat({ agent, onSend, disabled }: { agent?: any; onSend?: (...args: any[]) => any; disabled?: any }) {
  const ideas = (agent.shared ? SHARED_COMMANDS : COMMANDS).filter((c) => c.short);
  return (
    <>
      <div className="bubble-pok self-start" style={{ animation: "fade-up 300ms var(--ease-out) both" }}>
        Salut, moi c’est {agent.name} ! {mission(agent)}
      </div>
      {!disabled && AGENT_TYPES[agent.type]?.tools !== "none" && (
        <div className="flex flex-wrap gap-2.5">
          {ideas.map((c) => (
            <button type="button" key={c.name} onClick={() => onSend(c.prompt)} className={CHOICE_OTHER}>
              {c.short}
            </button>
          ))}
        </div>
      )}
    </>
  );
}

function OfflineBanner({ agent, reason, onResume, onProviders }: { agent?: any; reason?: any; onResume?: (...args: any[]) => any; onProviders?: (...args: any[]) => any }) {
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-composer border border-border bg-muted px-4 py-3.5">
      <AgentAvatar agent={agent} size={28} mood="offline" />
      <p className="min-w-0 flex-1 text-ui text-muted-foreground">
        <span className="font-medium text-foreground">{agent.name} n’est pas disponible</span> : {reason.charAt(0).toLowerCase() + reason.slice(1)}
      </p>
      {agent.paused && onResume ? (
        <Button size="sm" variant="primary" onClick={onResume}><Play size={14} /> Relancer</Button>
      ) : agent.offline && onProviders ? (
        <Button size="sm" variant="primary" onClick={onProviders}><Sparkles size={14} /> Configurer un fournisseur</Button>
      ) : null}
    </div>
  );
}

export function AgentWorkspace({
  agent, agents = [], messages, approvals, draft, onDraft, activity, pending: pendingCount,
  computers = [], onPickComputer,
  memories = [], reminders = [], onAgenda, onBack, initial, onInitialSent, onDecide, onSent, onActivity, panelOpen, onTogglePanel, onConfigure, onPause, onClear, onProviders, onBrowser, onComputer,
}: { onBrowser?: (...args: any[]) => any; onComputer?: () => void; computers?: any[]; onPickComputer?: (id: string) => void; } & { onBack?: () => void; initial?: string | null; onInitialSent?: () => void; memories?: any[]; reminders?: any[]; onAgenda?: () => void; agent?: any; agents?: any; messages?: any; approvals?: any; draft?: any; onDraft?: (...args: any[]) => any; activity?: any; pending?: any; onDecide?: (...args: any[]) => any; onSent?: (...args: any[]) => any; onActivity?: (...args: any[]) => any; panelOpen?: any; onTogglePanel?: (...args: any[]) => any; onConfigure?: (...args: any[]) => any; onPause?: (...args: any[]) => any; onClear?: (...args: any[]) => any; onProviders?: (...args: any[]) => any }) {
  const [pending, setPending] = useState(null); // { after, question, reply, approvals }
  // La voix : lire les réponses à voix haute (un choix par Pok), et toujours répondre à voix haute quand on a parlé.
  const voice = useVoiceStatus();
  const [reading, setReading] = useState(false);
  useEffect(() => setReading(localStorage.getItem(`pokko-read-${agent.id}`) === "1"), [agent.id]);
  useEffect(() => () => stopSpeaking(), [agent.id]);
  const spokenTo = useRef(false);
  const latest = useRef(null);
  const [error, setError] = useState(null); // { message, question }
  const [below, setBelow] = useState(false);
  const [announce, setAnnounce] = useState("");
  const abort = useRef(null);
  const [files, setFiles] = useState<Upload[]>([]);
  const [dragging, setDragging] = useState(false);
  const [exporting, setExporting] = useState(false);
  const toast = useToast();

  async function attach(added: File[]) {
    try {
      const ready = await Promise.all(added.slice(0, MAX_FILES).map(toUpload));
      setFiles((current) => {
        if (current.length + ready.length > MAX_FILES) toast(`${MAX_FILES} fichiers au maximum`, { tone: "info" });
        return [...current, ...ready].slice(0, MAX_FILES);
      });
    } catch (e) {
      toast("Fichier non ajouté", { tone: "error", detail: e.message });
    }
  }
  const scroller = useRef(null);
  const follow = useRef(true);
  const offline = offlineReason(agent);
  // Pendant la réponse, on masque ce que le serveur a déjà enregistré pour ne rien afficher en double.
  const shown = pending ? messages.filter((m) => m.id <= pending.after) : messages;
  const status = agentStatus(agent, { activity, pending: pendingCount });
  const known = pending ? [...approvals, ...pending.approvals.filter((p) => !approvals.some((a) => a.id === p.id))] : approvals;

  // Ne suit la réponse que si l'on est déjà en bas : on peut relire pendant qu'elle s'écrit.
  useLayoutEffect(() => {
    const el = scroller.current;
    if (!el) return;
    if (follow.current) el.scrollTop = el.scrollHeight;
    else setBelow(true);
  }, [shown.length, pending?.reply]);

  useEffect(() => {
    const el = scroller.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, []);

  function onScroll() {
    const el = scroller.current;
    const near = el.scrollHeight - el.scrollTop - el.clientHeight < FOLLOW_PX;
    follow.current = near;
    if (near) setBelow(false);
  }

  function toBottom() {
    const el = scroller.current;
    follow.current = true;
    setBelow(false);
    el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }

  async function send(question, attached: Upload[] = []) {
    if (pending) return;
    question ||= "Regarde ce que je t’envoie.";
    const base = { after: messages.at(-1)?.id ?? 0, question, files: attached, reply: EMPTY, approvals: [] };
    setFiles([]);
    follow.current = true;
    setPending(base);
    latest.current = base;
    setError(null);
    stopSpeaking();
    onDraft("");
    onActivity("thinking");
    abort.current = new AbortController();
    let failed = false;
    try {
      await streamChat(
        agent.id,
        question,
        (event) => {
          if (event.type === "tool_start") onActivity("working");
          if (event.type === "text") onActivity("thinking");
          setPending((p) => p && (latest.current = {
            ...p,
            reply: apply(p.reply, event),
            approvals:
              event.type === "approval"
                ? [...p.approvals, event.approval]
                : event.type === "decided"
                  ? p.approvals.map((a) => (a.id === event.id ? { ...a, status: event.status } : a))
                  : p.approvals,
          }));
        },
        abort.current.signal,
        attached,
      );
    } catch (e) {
      if (e.name !== "AbortError") {
        failed = true;
        setError({ message: e.message, question, files: attached });
        // Le message n'est pas parti : on le remet dans la zone de saisie.
        onDraft(question);
        setFiles(attached);
      } else await new Promise((r) => setTimeout(r, 400)); // laisse le serveur enregistrer la réponse partielle
    }
    await onSent();
    const answer = latest.current?.reply?.text;
    if (!failed && answer && (reading || spokenTo.current)) speakAloud(answer, { agentId: agent.id, server: voice.enabled });
    spokenTo.current = false;
    setPending(null);
    onActivity(failed ? null : "done");
    if (!failed) setAnnounce(`${agent.name} a répondu.`);
  }

  // Message tapé sur la place : il part dès l'ouverture, une seule fois.
  const launched = useRef(false);
  useEffect(() => {
    if (!initial || launched.current) return;
    launched.current = true;
    onInitialSent?.();
    send(initial);
  }, []);

  const items = [];
  shown.forEach((m, i) => {
    items.push(
      m.from === "user" && m.agent ? (
        <PeerMessage key={m.id} message={m} agent={agent} agents={agents} />
      ) : m.from === "user" ? (
        <UserMessage key={m.id} text={m.text} time={m.time} via={m.via} files={m.files} />
      ) : (
        <AgentMessage
          key={m.id}
          agent={agent}
          agents={agents}
          message={m}
          approvals={known}
          onDecide={onDecide}
          onRetry={!pending && !offline && i === shown.length - 1 && shown[i - 1]?.from === "user" && !shown[i - 1].agent && !shown[i - 1].files ? () => send(shown[i - 1].text) : undefined}
        />
      ),
    );
  });
  const empty = !shown.length && !pending && !agent.busy;
  const state = agent.paused || agent.offline ? "endormi" : pendingCount ? "attend ton OK" : pending || agent.busy ? "réfléchit…" : "réveillé";

  const clear = { label: "Effacer la conversation", icon: Eraser, danger: true, onSelect: onClear };
  const menuItems = agent.shared
    ? [clear]
    : [
        { label: "Configurer", icon: Settings2, onSelect: onConfigure },
        ...(AGENT_TYPES[agent.type]?.tools === "none" ? [] : [{ label: agent.browser ? "Retirer le navigateur" : "Donner un navigateur", icon: Globe, onSelect: onBrowser }]),
        { label: panelOpen ? "Fermer son écran" : "Voir son écran", icon: PanelRight, onSelect: onTogglePanel },
        ...(onComputer && AGENT_TYPES[agent.type]?.tools !== "none" ? [{ label: agent.computer ? "Retirer l’ordinateur" : "Donner l’ordinateur", icon: Laptop, onSelect: onComputer }] : []),
        { label: "Exporter en .pok", icon: Package, onSelect: () => setExporting(true) },
        { label: agent.paused ? "Relancer" : "Mettre en pause", icon: agent.paused ? Play : Pause, onSelect: onPause },
        "separator",
        clear,
      ];

  const menu = (
    <Menu
      label={`Actions pour ${agent.name}`}
      items={menuItems}
      trigger={(props) => (
        <button {...props} aria-label={`Actions pour ${agent.name}`} className="btn btn-ghost btn-icon">
          <Ellipsis size={20} />
        </button>
      )}
    />
  );

  return (
    <div className="flex h-full gap-5 p-3 sm:p-5">
      <div
        className={cn("flex min-w-0 flex-1 flex-col gap-[18px] rounded-[30px]", dragging && "outline-dashed outline-[3px] outline-brand")}
        // Glisser-déposer des fichiers n'importe où sur la conversation.
        onDragOver={(e) => {
          if (offline || !e.dataTransfer.types.includes("Files")) return;
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={(e) => !e.currentTarget.contains(e.relatedTarget as Node) && setDragging(false)}
        onDrop={(e) => {
          if (offline || !e.dataTransfer.files.length) return;
          e.preventDefault();
          setDragging(false);
          attach(Array.from(e.dataTransfer.files));
        }}
      >
        <header className="flex shrink-0 items-center gap-3.5">
          <button onClick={onBack} aria-label="Retour à la place" className="grid size-[46px] shrink-0 place-items-center rounded-full border-2 border-border bg-surface hover:border-border-strong">
            <ArrowLeft size={20} strokeWidth={2.5} />
          </button>
          <AgentAvatar agent={agent} size={52} mood={status.mood} />
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-[24px] font-bold leading-7">{agent.name}</h1>
            <p className="truncate text-ui text-muted-foreground">
              {AGENT_TYPES[agent.type].label}{agent.shared && ` ${of(agent.shared.ownerName)}`} · {state}
            </p>
          </div>
          {/* Sur grand écran, ces actions sont dans le carnet. */}
          <div className={cn(!panelOpen && "lg:hidden")}>{menu}</div>
        </header>

        <div className="relative min-h-0 flex-1">
          <div ref={scroller} onScroll={onScroll} className="relative h-full overflow-y-auto px-1 [mask-image:linear-gradient(to_bottom,transparent,#000_28px)]">
            <div className="mx-auto flex min-h-full max-w-[720px] flex-col justify-end gap-4 pb-1 pt-7">
              {empty ? (
                <EmptyChat agent={agent} onSend={send} disabled={!!offline} />
              ) : (
                <>
                  {items}
                  {pending && (
                    <>
                      <UserMessage text={pending.question} files={pending.files} />
                      <AgentMessage agent={agent} agents={agents} message={pending.reply} streaming approvals={known} onDecide={onDecide} />
                    </>
                  )}
                  {!pending && agent.busy && agent.busy.via !== "web" && (
                    // Le Pok répond ailleurs (Discord, collègue) : sa réponse arrivera au prochain rafraîchissement.
                    <LoadingState label={agent.busy.via === "mission" ? "En mission" : agent.busy.from ? `Répond à ${agent.busy.from}` : `Répond sur ${VIA_LABEL[agent.busy.via] ?? "un autre canal"}`} />
                  )}
                  {error && !pending && <ErrorBox message={error.message} onRetry={() => send(error.question, error.files)} />}
                </>
              )}
            </div>
          </div>
          {below && (
            <button
              type="button"
              onClick={toBottom}
              className="absolute bottom-3 left-1/2 flex h-8 -translate-x-1/2 items-center gap-1.5 rounded-full bg-surface px-3 text-caption font-medium shadow-raised"
              style={{ animation: "slide-up 200ms var(--ease-out) both" }}
            >
              <ArrowDown size={14} /> Nouveau message
            </button>
          )}
          <p className="sr-only" aria-live="polite">{announce}</p>
        </div>

        <div className="mx-auto w-full max-w-[720px] shrink-0 pb-[var(--safe-bottom)]">
          {offline ? (
            <OfflineBanner agent={agent} reason={offline} onResume={onPause} onProviders={onProviders} />
          ) : (
            <PromptBar
              placeholder={`Écris à ${agent.name}…`}
              sources={peerSources(agents, agent)}
              commands={agent.shared ? SHARED_COMMANDS : COMMANDS}
              busy={!!pending}
              draft={draft}
              onDraft={onDraft}
              onSend={(text) => send(text, files)}
              onReading={(on) => {
                setReading(on);
                localStorage.setItem(`pokko-read-${agent.id}`, on ? "1" : "0");
              }}
              reading={reading}
              onVoice={voice.enabled ? (text) => {
                // Quand on parle, on attend une réponse à voix haute.
                spokenTo.current = true;
                send(text);
              } : undefined}
              files={files}
              onFiles={attach}
              onRemoveFile={(i) => setFiles((all) => all.filter((_, n) => n !== i))}
              onStop={() => abort.current?.abort()}
              autoFocus
            />
          )}
        </div>
      </div>

      {exporting && <ExportPok agent={agent} onClose={() => setExporting(false)} />}
      {!panelOpen && <Notebook computers={computers} onPickComputer={agent.shared ? undefined : onPickComputer} agent={agent} memories={memories} reminders={reminders} onAgenda={onAgenda} menu={menu} onBrowser={agent.shared ? undefined : onBrowser} onComputer={agent.shared ? undefined : onComputer} />}
    </div>
  );
}
