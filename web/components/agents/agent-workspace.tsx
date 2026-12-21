"use client";

import { Fragment, memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ArrowDown, ArrowLeft, CalendarClock, Check, ChevronDown, Copy, Download, Egg, Ellipsis, Eraser, Globe, History, Hourglass, Laptop, LifeBuoy, Lightbulb, MessageSquarePlus, MessagesSquare, Monitor, NotebookText, Package, Pause, Pencil, Pin, PinOff, Play, Settings2, ShieldCheck, Sparkles, TriangleAlert, Video, Volume2, Vote, Workflow, Zap } from "lucide-react";
import { BrowserView } from "@/components/agents/browser-view";
import { Attachments, toUpload } from "@/components/agents/attachments";
import { MAX_FILES, type Upload } from "@/lib/files";
import { useToast } from "@/components/ui/feedback";
import { ExportPok } from "@/components/agents/pok-file";
import { AgentAvatar } from "@/components/agents/agent-avatar";
import { speakAloud, stopSpeaking, useVoiceStatus } from "@/components/agents/voice";
import { setChatBusy, takeSpoken } from "@/components/agents/hands-free";
import { ChartCard } from "@/components/agents/chart-card";
import { WeatherCard } from "@/components/agents/weather-card";
import { PassagesCard, ReadingCard } from "@/components/agents/document-cards";
import { LinkTitles, PageCard, SearchCard } from "@/components/agents/web-cards";
import { KpiCards } from "@/components/agents/kpi-cards";
import { AgendaCard, MailCard } from "@/components/agents/result-cards";
import { TableCard } from "@/components/agents/table-card";
import { FileCard } from "@/components/agents/file-card";
import { MiniAppCard } from "@/components/agents/mini-app-cards";
import { Inspector, useInspector } from "@/components/agents/inspector";
import { ApprovalCard } from "@/components/beautiful-ui/approval-card";
import { LoadingState } from "@/components/beautiful-ui/loading-state";
import { PromptBar } from "@/components/beautiful-ui/prompt-bar";
import { Markdown, StreamingText } from "@/components/beautiful-ui/streaming-text";
import { ModelIcon, ServiceIcon } from "@/components/brand/services";
import { Thinking } from "@/components/beautiful-ui/thinking";
import { ToolChips } from "@/components/beautiful-ui/tool-chips";
import { Button } from "@/components/ui/button";
import { copyText } from "@/components/ui/feedback";
import { Menu, type MenuItem } from "@/components/ui/menu";
import { Combobox } from "@/components/ui/combobox";
import { Tip } from "@/components/ui/tip";
import { AGENT_TYPES, offlineReason } from "@/lib/agents";
import { useHistory } from "@/components/agents/use-history";
import { followChat, stopChat, streamChat } from "@/lib/client";
import { TROUBLES } from "@/lib/providers";
import { api } from "@/lib/client";
import { clock, dayLabel, integer, of, plural, seconds } from "@/lib/format";
import { togglePin, usePins, useSteady } from "@/lib/hooks";
import { agentStatus, lastFailed } from "@/lib/status";
import { UndoButton, useDeeds } from "@/components/agents/deeds";
import { GuestStage, Mentioned, type Guest } from "@/components/agents/mention";
import { cn } from "@/lib/utils";
import { splitMentions } from "@/lib/mentions";
import { fromServer, t } from "@/lib/i18n";

// Les autres Poks disponibles, qu'on peut taguer avec « @ » pour que celui-ci les consulte.
const peerSources = (agents, self) =>
  agents
    .filter((a) => a.id !== self.id && !offlineReason(a))
    .map((a) => ({ name: a.name, desc: AGENT_TYPES[a.type]?.label ?? "Pok", peer: a }));
const COMMANDS = [
  { name: t("/idees"), desc: t("Trouver des idées"), prompt: t("Aide-moi à trouver des idées. Pose-moi d’abord une question sur ce que je veux faire."), icon: Lightbulb, short: t("Trouver des idées") },
  { name: t("/recherche"), desc: t("Chercher sur le web"), prompt: t("Cherche sur le web et fais-moi le point sur : "), icon: Globe },
  { name: t("/memoire"), desc: t("Ce que tu sais de moi"), prompt: t("Qu’est-ce que tu as retenu sur moi ?"), icon: History, short: t("Ce que tu sais de moi") },
  { name: t("/rappels"), desc: t("Mes rappels en attente"), prompt: t("Quels sont mes rappels en attente ?"), icon: Hourglass, short: t("Mes rappels") },
  { name: t("/capacites"), desc: t("Ce que tu sais faire"), prompt: t("Qu’est-ce que tu sais faire ? Réponds en quelques points."), icon: Sparkles, short: t("Que sais-tu faire ?") },
  { name: t("/reunion"), desc: t("Compte rendu d’une réunion"), prompt: t("Voici la transcription d’une réunion (en pièce jointe ou collée ci-dessous). Donne-moi : l’essentiel en cinq lignes, les décisions, les actions (qui, quoi, pour quand) et les questions restées ouvertes. Puis propose-moi les rappels à créer et un message de suivi pour les participants, sans rien envoyer sans mon accord."), icon: Video },
  { name: "/pok", desc: t("Créer un nouveau Pok"), prompt: t("Crée-moi un Pok qui "), icon: Egg },
  { name: t("/debat"), desc: t("Faire discuter les Poks entre eux"), prompt: t("Faites une discussion de groupe entre vous sur : "), icon: MessagesSquare },
];
// Pok d'une équipe : pas de commandes qui touchent aux données du propriétaire.
const SHARED_COMMANDS = COMMANDS.filter((c) => ["/idees", "/recherche", "/capacites", "/debat"].map((name) => t(name)).includes(c.name));
const TOOL_LABELS = {
  create_mission: t("Nouvelle mission"),
  list_missions: t("Missions"),
  stop_mission: t("Arrêter une mission"),
  computer_run: t("Commande"),
  computer_list: t("Parcourir un dossier"),
  computer_read: t("Lire sur l'ordi"),
  computer_write: t("Écrire sur l'ordi"),
  computer_open: t("Ouvrir sur l'ordi"),
  computer_screenshot: t("Capture d'écran"),
  computer_web_signin: t("Se connecter"),
  computer_mail_setup: t("Brancher la boîte mail"),
  computer_screen_read: t("Lire l'écran"),
  computer_click_text: t("Cliquer sur un texte"),
  computer_app: t("Application"),
  computer_file_get: t("Récupérer un fichier"),
  computer_file_send: t("Envoyer un fichier"),
  computer_web_fill: t("Remplir un formulaire"),
  computer_web_find: t("Trouver une page"),
  computer_web_upload: t("Joindre un fichier"),
  mail_search: t("Chercher dans les mails"),
  mail_read: t("Lire un mail"),
  mail_attachment: t("Pièce jointe d'un mail"),
  mail_wait_code: t("Attendre un code par mail"),
  computer_click: t("Clic"),
  computer_type: t("Saisie"),
  computer_key: t("Touche"),
  computer_scroll: t("Défilement"),
  computer_web_open: t("Ouvrir une page"),
  computer_web_read: t("Lire la page"),
  computer_web_click: t("Cliquer"),
  computer_web_type: t("Écrire"),
  computer_web_back: t("Page précédente"),
  computer_web_help: t("Demander ton aide"),
  computer_tool_save: t("Fabriquer un outil"),
  connector_list: t("Voir les connecteurs"),
  connector_add: t("Brancher un connecteur"),
  connector_connect: t("Connecter un service"),
  google_accounts: t("Ajouter des comptes Google"),
  read_file: t("Lire un fichier"),
  search_documents: t("Chercher dans les documents"),
  read_document: t("Lire un document"),
  add_document: t("Garder un document"),
  browser_open: t("Ouvrir une page"),
  browser_read: t("Lire l'écran"),
  browser_click: t("Cliquer"),
  browser_type: t("Écrire"),
  browser_back: t("Page précédente"),
  web_search: t("Recherche web"),
  read_page: t("Lecture d’une page"),
  discord_components: t("Mise en forme Discord"),
  ask_agent: t("Consultation d’un Pok"),
  group_discussion: t("Discussion entre Poks"),
  set_daily_meeting: t("Réunion quotidienne"),
  set_random_chat: t("Vie entre Poks"),
  send_notification: t("Envoyer une notification"),
  remember: t("Mémoriser"),
  suggest_improvement: t("Me perfectionner"),
  list_memories: t("Mémoire"),
  forget: t("Oublier"),
  set_reminder: t("Rappel"),
  list_reminders: t("Rappels en attente"),
  cancel_reminder: t("Annuler un rappel"),
  team_vote: t("Vote des Poks"),
  undo_last: t("Défaire"),
  friend_find_date: t("Trouver une date"),
  friend_dates: t("Voir les dates entre amis"),
  get_pok_card: t("Fiche d’un Pok"),
  list_poks: t("La bande"),
  create_pok: t("Créer un Pok"),
  update_pok: t("Régler un Pok"),
  delete_pok: t("Supprimer un Pok"),
  todo: t("Choses à faire"),
  create_file: t("Écrire un fichier"),
  create_pdf: t("Créer un PDF"),
  create_mini_app: t("Créer une mini-app"),
  update_mini_app: t("Changer une mini-app"),
  list_files: t("Fichiers"),
  show_chart: t("Graphique"),
  show_kpi: t("Chiffres clés"),
  show_table: t("Tableau"),
  suggest_replies: t("Réponses proposées"),
  search_chats: t("Fouiller les conversations"),
  calculate: t("Calcul"),
  date_calc: t("Dates"),
  weather: t("Météo"),
  convert_currency: t("Devises"),
  read_feed: t("Lire un flux"),
};
export const EMPTY = { text: "", reasoning: "", tools: [], approvals: [] };
const FOLLOW_PX = 80;

// Les titres des pages trouvées ou lues dans une réponse : l'aperçu de ses liens les affiche.
const titlesOf = (tools: any[]) =>
  new Map<string, string>(
    tools.flatMap((t) => [
      ...(t.search?.results ?? []).map((r) => [r.url, r.title]),
      ...(t.page ? [[t.page.url, t.page.title]] : []),
    ]).filter(([url, title]) => url && title),
  );

// Applique un événement du serveur à la réponse en cours.
export function apply(reply, event) {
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
      // Sans outil : une simple étape en cours (action validée qui travaille) qui disparaît une fois finie.
      if (!event.tool) return { ...reply, tools: reply.tools.filter((t) => !(t.id === event.id && t.running)) };
      return { ...reply, tools: reply.tools.map((t) => (t.id === event.id && t.running ? { ...event.tool, id: event.id } : t)) };
    case "approval":
      return { ...reply, approvals: [...reply.approvals, event.approval.id] };
    // Un autre fournisseur reprend : ce que le premier avait commencé à écrire s'efface.
    case "switch":
      return { ...reply, text: event.text, model: event.model, relay: event.relay, wait: null };
    case "error":
      return { ...reply, error: event.error };
    // Connexion retrouvée : la réponse est rejouée depuis le début.
    case "again":
      return EMPTY;
    default:
      return reply;
  }
}

const meta = (m) => (m.ms ? seconds(m.ms) : "");
const metaDetail = (m) =>
  [m.model, m.tokens && t("{0} ({1} en entrée, {2} en sortie)", plural(m.tokens.total, "token"), integer(m.tokens.input), integer(m.tokens.output))].filter(Boolean).join(" · ") || undefined;

const mission = (agent) => AGENT_TYPES[agent.type]?.intro ?? AGENT_TYPES[agent.type]?.hint ?? "";

const VIA_LABEL = { discord: "Discord", telegram: "Telegram", mission: t("une mission"), workflow: t("un workflow"), hook: t("un déclencheur") };

// Un message qui contient des blocs ```…``` : le texte reste en bulles, le code prend son cadre.
const FENCED = /(^```[^\n`]*\n[\s\S]*?^```[ \t]*$)/m;

export const UserMessage = memo(function UserMessage({ id, onEdit, onKeep, text, time, via, files, agents = [], above, below }: { id?: number; onKeep?: (file: any) => Promise<void>; onEdit?: () => void; agents?: any[]; files?: any[]; text?: any; time?: any; via?: any; above?: boolean; below?: boolean }) {
  const [copied, setCopied] = useState(false);
  const parts = String(text ?? "").split(FENCED).map((part) => part.trim()).filter(Boolean);
  return (
    <div data-message={id} className={cn("flex max-w-[min(72%,40rem)] flex-col items-end gap-1 self-end max-sm:max-w-[84%]", above ? "mt-[3px] joined-above" : "mt-3", below && "joined-below")}>
      {files?.length > 0 && <Attachments files={files} onKeep={onKeep} />}
      <div className={cn("group flex items-center justify-end gap-1", above && "joined-above", below && "joined-below")}>
        {onEdit && (
          <Tip label={t("Modifier")}>
            <button type="button" aria-label={t("Modifier le message")} onClick={onEdit} className="grid size-7 shrink-0 place-items-center rounded-full text-ink-3 opacity-0 transition-opacity hover:bg-accent hover:text-foreground focus-visible:opacity-100 group-hover:opacity-100 pointer-coarse:opacity-100"><Pencil size={14} /></button>
          </Tip>
        )}
        <Tip label={copied ? t("Copié") : t("Copier le message")}>
          <button
            type="button"
            aria-label={t("Copier le message")}
            onClick={async () => {
              if (await copyText(text)) {
                setCopied(true);
                setTimeout(() => setCopied(false), 1500);
              }
            }}
            className="grid size-7 shrink-0 place-items-center rounded-full text-ink-3 opacity-0 transition-opacity hover:bg-accent hover:text-foreground focus-visible:opacity-100 group-hover:opacity-100 pointer-coarse:hidden"
          >
            {copied ? <Check size={14} /> : <Copy size={14} />}
          </button>
        </Tip>
        <Tip label={time ? clock(time) : undefined} side="left">
          {FENCED.test(text) ? (
            <div className="flex min-w-0 flex-col items-end gap-1">
              {parts.map((part, i) => (FENCED.test(part) ? <div key={i} className="w-full min-w-0"><Markdown text={part} /></div> : <p key={i} className="bubble-user min-w-0 whitespace-pre-wrap"><Mentioned text={part} agents={agents} /></p>))}
            </div>
          ) : (
            <p className="bubble-user min-w-0 whitespace-pre-wrap"><Mentioned text={text} agents={agents} /></p>
          )}
        </Tip>
      </div>
      {VIA_LABEL[via] && (
        <span className="flex items-center gap-1 pr-1 text-micro text-ink-3">
          {via === "mission" ? <CalendarClock size={11} aria-hidden /> : via === "workflow" ? <Workflow size={11} aria-hidden /> : via === "hook" ? <Zap size={11} aria-hidden /> : <ServiceIcon service={via} size={11} />} {t("Depuis")} {VIA_LABEL[via]}
        </span>
      )}
    </div>
  );
});

// Fiche d'un Pok par son id (ou son nom), pour afficher son avatar.
export const peerOf = (agents, id, name?) => agents.find((a) => a.id === id) ?? agents.find((a) => a.name === name) ?? { name: name ?? "Pok", color: "#8A8A8A", shape: "circle", accessory: "none" };
export const calm = (a) => ({ ...a, paused: false, offline: null });

// Ligne centrée sans boîte : une date, une discussion, une routine créée.
export function Separator({ children, className }: { children: React.ReactNode; className?: string }) {
  return <p className={cn("my-3 flex flex-wrap items-center justify-center gap-x-1.5 gap-y-0.5 self-center px-4 text-center text-caption text-ink-3", className)}>{children}</p>;
}

function Who({ agent }: { agent: any }) {
  return (
    <span className="inline-flex items-center gap-1 font-medium text-foreground">
      <AgentAvatar agent={calm(agent)} size={16} /> {agent.name}
    </span>
  );
}

// Message reçu d'un autre agent (consultation).
function PeerMessage({ message, agents }: { message?: any; agents?: any }) {
  const peer = peerOf(agents, message.agentRef, message.agent);
  return (
    <div className="flex flex-col items-start">
      <Separator className="w-full">
        {t("Message de")} <Who agent={peer} />
        {VIA_LABEL[message.via] && <>· <ServiceIcon service={message.via} size={12} /> {VIA_LABEL[message.via]}</>}
      </Separator>
      <p className="max-w-[85%] whitespace-pre-wrap rounded-[20px] border border-border-strong px-3.5 py-2 [overflow-wrap:anywhere]" title={message.time ? clock(message.time) : undefined}>
        <Mentioned text={message.said ?? message.text} agents={agents} />
      </p>
    </div>
  );
}

// Réponse d'un collègue consulté, affichée dans la réponse du Pok qui l'a consulté.
function ConsultCard({ consult, agents }: { consult?: any; agents?: any }) {
  const peer = peerOf(agents, consult.agentId, consult.name);
  const long = consult.reply.length > 600;
  const [open, setOpen] = useState(!long);
  return (
    <div className="w-full max-w-[85%] overflow-hidden rounded-card border border-border">
      <div className="flex items-start gap-2.5 px-3.5 pt-3">
        <AgentAvatar agent={calm(peer)} size={22} className="mt-px shrink-0" />
        <div className="min-w-0 flex-1">
          <div className="text-ui font-medium">{peer.name}</div>
          <p className="line-clamp-2 text-caption text-ink-3">{t("« {0} »", consult.question)}</p>
        </div>
      </div>
      <div className={cn("relative px-3.5 pb-3 pt-2 text-ui", !open && "max-h-40 overflow-hidden")}>
        <Markdown text={consult.reply || t("(pas de réponse)")} agents={agents} />
        {!open && <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-background to-transparent" />}
      </div>
      {long && (
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
          className="flex w-full items-center justify-center gap-1 border-t border-border py-1.5 text-caption font-medium text-muted-foreground hover:bg-accent hover:text-foreground"
        >
          <ChevronDown size={13} className={cn("transition-transform", open && "rotate-180")} />
          {open ? t("Réduire") : t("Lire toute la réponse de {0}", peer.name)}
        </button>
      )}
    </div>
  );
}

// Discussion de groupe entre Poks, message par message, comme une conversation à plusieurs.
function Discussion({ discussion, agents, self }: { discussion?: any; agents?: any; self: any }) {
  const said = discussion.messages.map((m) => ({ ...m, peer: peerOf(agents, m.agentId, m.name) }));
  const others = [...new Map<string, any>(said.filter((m) => m.peer.name !== self.name).map((m) => [m.peer.name, m.peer])).values()];
  return (
    <div className="flex w-full flex-col">
      <Separator>
        {t("Discussion avec")}
        {others.map((p, i) => (
          <Fragment key={p.name}>
            {i > 0 && i === others.length - 1 && t("et")}
            <span className="inline-flex items-center"><Who agent={p} />{i < others.length - 2 && ","}</span>
          </Fragment>
        ))}
        {!others.length && t("la bande")}
        <span className="w-full truncate">{discussion.topic}</span>
      </Separator>
      {said.map((m, i) => {
        const above = said[i - 1]?.peer.name === m.peer.name;
        const below = said[i + 1]?.peer.name === m.peer.name;
        return (
          <div key={i} className={cn("flex items-end gap-2", above ? "mt-[3px]" : i > 0 && "mt-2.5")} style={{ animation: "fade-up 260ms var(--ease-out) both" }}>
            <span className="w-6 shrink-0">{!below && <AgentAvatar agent={calm(m.peer)} size={24} />}</span>
            <div className="min-w-0 max-w-[80%]">
              {!above && <p className="mb-0.5 pl-3.5 text-micro text-ink-3">{m.peer.name}</p>}
              <div className={cn("bubble-pok", above && "joined-above", below && "joined-below")}><Markdown text={m.text} agents={agents} /></div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

// Ce qu'un Pok vient d'organiser se lit comme un évènement de la conversation, pas comme un outil.
const EVENTS = {
  remember: (tool) => (/^(Retenu|Remembered) ?:/.test(tool.lines?.[0] ?? "") ? [t("Enregistré dans la mémoire"), fromServer(tool.lines[0]).replace(/^(Retenu|Remembered) ?: ?/, "")] : null),
  suggest_improvement: (tool) => [t("Mis à jour"), fromServer(tool.lines?.[0] ?? tool.chip).replace(/^(C'est noté|Noted) ?: ?/, "")],
  set_reminder: (tool) => [t("Rappel créé"), fromServer(tool.lines?.[0] ?? tool.chip).replace(/^(Rappel|Reminder) /, "")],
  forget: (tool) => tool.deed && [t("Oublié"), fromServer(tool.lines[0]).replace(/^(Oublié|Forgotten) ?: ?/, "")],
  cancel_reminder: (tool) => tool.deed && [t("Rappel annulé"), ""],
  todo: (tool) => {
    const [, what, text] = /^(Ajouté|Fait|Retiré) : ([\s\S]*)$/.exec(tool.lines?.[0] ?? "") ?? [];
    if (!tool.deed || !what) return null;
    const more = tool.lines.length > 1 ? ` (+${tool.lines.length - 1})` : "";
    return [{ Ajouté: t("Ajouté à ta liste"), Fait: t("Coché dans ta liste"), Retiré: t("Retiré de ta liste") }[what], text + more];
  },
  create_mission: (tool) => [t("Mission créée"), fromServer(tool.chip)],
  set_daily_meeting: (tool) => (tool.chip === "arrêter" ? null : [t("Routine créée"), `${t("Réunion de la bande")} (${fromServer(tool.chip)})`]),
};
const eventOf = (tool) => (tool.running || tool.pending || tool.ok === false ? null : EVENTS[tool.name]?.(tool));

export function ErrorBox({ message, onRetry }: { message?: any; onRetry?: (...args: any[]) => any }) {
  return (
    <div role="alert" className="flex w-full max-w-md items-start gap-3 self-start rounded-card border border-destructive/30 px-4 py-3">
      <TriangleAlert size={17} className="mt-0.5 shrink-0 text-destructive" />
      <div className="min-w-0 flex-1">
        <p className="text-ui font-medium">{t("La réponse n’a pas abouti")}</p>
        <p className="mt-0.5 text-caption text-muted-foreground">{fromServer(message)}</p>
      </div>
      {onRetry && <Button size="sm" onClick={onRetry}>{t("Réessayer")}</Button>}
    </div>
  );
}

// Le Pok dit que c'est fait, le serveur sait que non (lib/server/promises.ts).
function Unkept({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div role="status" className="mt-1 flex w-full max-w-md items-center gap-2.5 rounded-card border border-border py-2 pl-3.5 pr-2">
      <TriangleAlert size={15} className="shrink-0 text-warning" aria-hidden />
      <p className="min-w-0 flex-1 py-0.5 text-caption text-ink-2">{fromServer(message)}</p>
      {onRetry && <Button size="sm" onClick={onRetry}>{t("Réessayer")}</Button>}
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
      {wait.reason === "gap" ? t("Délai entre deux requêtes") : wait.reason === "retry" ? t("Le fournisseur a coupé, nouvel essai") : t("Limite du fournisseur atteinte")}{t(" : reprise dans")} {left} s
    </p>
  );
}

// inGroup : son avatar et son nom sont déjà affichés à côté.
export const AgentMessage = memo(function AgentMessage({ agent, agents = [], message, streaming, approvals, onDecide, onRetry, onScreen, onPick, onAsk, inGroup = false }: { inGroup?: boolean; onPick?: (text: string) => void; onAsk?: (text: string) => void; agent?: any; agents?: any; message?: any; streaming?: any; approvals?: any; onDecide?: (...args: any[]) => any; onRetry?: (...args: any[]) => any; onScreen?: () => void }) {
  const tools = message.tools ?? [];
  const running = tools.some((t) => t.running);
  const thinking = streaming && !message.text && !!message.reasoning && !tools.length;
  const waited = !message.reasoning && message.waitMs >= 2000 ? Math.round(message.waitMs / 1000) : 0;
  // Une demande déjà tranchée et rattachée à une étape se lit dans cette étape : seules les demandes en attente restent sous la réponse.
  // Les liens Google, eux, sont à ouvrir : ils restent sous la réponse.
  const cards = message.approvals
    ?.map((id) => approvals.find((a) => a.id === id))
    .filter((a) => a && (a.status === "pending" || (a.tool === "google_accounts" && a.status === "approved") || !tools.some((t) => t.approvalId === a.id)))
    .map((approval) => <div key={approval.id} className="mt-1.5 w-full"><ApprovalCard approval={approval} agent={agent} onDecide={onDecide} /></div>);
  const asking = streaming && message.approvals?.some((id) => approvals.find((a) => a.id === id)?.status === "pending");
  const stopped = message.error === "Réponse arrêtée.";
  // Une discussion ou un collègue consulté ont leur propre affichage : pas besoin de la ligne d'outil en plus.
  const chips = tools.filter((t) => !t.discussion && !t.chart && !t.kpis && !t.table && !t.mails && !t.agenda && !t.weather && !t.passages && !t.reading && !t.search && !t.page && !t.file && !t.miniApp && !t.choices && !eventOf(t));
  const choices = onPick && !streaming ? tools.findLast((t) => t.choices)?.choices : null;
  const deeds = useDeeds();
  const events = [
    ...tools.map((tool) => [tool, eventOf(tool)]).filter(([, e]) => e).map(([tool, [label, detail]]) => ({ label, detail, deed: deeds.find((d) => d.id === tool.deed) })),
    // Ce que tu as validé et qui se défait (une mission, une réunion…), et ce qu'il a changé sur ton PC sans avoir à demander.
    ...deeds
      .filter((d) => (d.undoable || d.undone) && ((d.approvalId && message.approvals?.includes(d.approvalId)) || (d.files && tools.some((t) => t.deed === d.id))))
      .map((deed) => ({ label: t("C’est fait"), detail: fromServer(deed.text), deed })),
  ];
  const people = useMemo(() => [agent, ...agents.filter((a) => a.id !== agent.id)], [agent, agents]);
  const titles = useMemo(() => titlesOf(message.tools ?? []), [message.tools]);
  return (
    <div data-message={message.id} className={cn("flex w-full min-w-0 flex-col items-start gap-1", !inGroup && "mt-3")}>
      {streaming && message.wait && <WaitNotice key={message.wait.until} wait={message.wait} />}
      {message.reasoning && <Thinking text={message.reasoning} working={thinking} ms={message.thinkMs} />}
      {waited > 0 && <p className="px-1 text-caption text-ink-3">{t("A réfléchi pendant")} {waited} s</p>}
      {chips.length > 0 && <div className="max-w-full sm:max-w-[85%]"><ToolChips tools={chips} approvals={approvals} /></div>}
      {tools.some((t) => t.browser) && (
        <BrowserView agent={agent} steps={tools.filter((t) => t.browser).map((t) => t.browser)} live={streaming && !message.text} onOpen={onScreen} />
      )}
      {tools.filter((t) => t.consult).map((t, i) => <ConsultCard key={i} consult={t.consult} agents={people} />)}
      {tools.filter((t) => t.discussion).map((t, i) => <Discussion key={i} discussion={t.discussion} agents={people} self={agent} />)}
      {events.map(({ label, detail, deed }, i) => (
        <Separator key={i} className="w-full">
          {label} {deed?.files ? <Laptop size={13} aria-hidden /> : <CalendarClock size={13} aria-hidden />} <span className={cn("font-medium text-foreground", deed?.undone && "text-ink-3 line-through")}>{detail}</span> {!streaming && <UndoButton deed={deed} className="ml-1" />}
          {/* Ce qui ne revient pas, ou ce qui a été laissé tel quel. */}
          {!streaming && deed?.note && <span className="basis-full text-micro [overflow-wrap:anywhere]">{fromServer(deed.note)}</span>}
        </Separator>
      ))}
      {tools.filter((t) => t.search).map((t, i) => <SearchCard key={`s${i}`} search={t.search} read={new Set(tools.filter((u) => u.page).map((u) => u.page.url))} />)}
      {tools.filter((t) => t.page).map((t, i) => <PageCard key={`w${i}`} page={t.page} />)}
      {tools.filter((t) => t.passages).map((t, i) => <PassagesCard key={`p${i}`} passages={t.passages} />)}
      {tools.filter((t) => t.reading).map((t, i) => <ReadingCard key={`r${i}`} reading={t.reading} />)}
      {tools.filter((t) => t.weather).map((t, i) => <WeatherCard key={i} weather={t.weather} />)}
      {tools.filter((t) => t.kpis).map((t, i) => <KpiCards key={i} items={t.kpis} />)}
      {tools.filter((t) => t.chart).map((t, i) => <ChartCard key={i} chart={t.chart} />)}
      {tools.filter((t) => t.table).map((t, i) => <TableCard key={i} table={t.table} />)}
      {tools.filter((t) => t.mails).map((t, i) => <MailCard key={i} mails={t.mails} onPick={streaming ? undefined : onAsk} />)}
      {tools.filter((t) => t.agenda).map((t, i) => <AgendaCard key={i} agenda={t.agenda} onPick={streaming ? undefined : onAsk} />)}
      {message.text ? (
        <LinkTitles.Provider value={titles}>
        <StreamingText className={tools.some((t) => t.discussion) && "mt-2.5"} text={message.text} sources={message.sources} streaming={streaming} agents={people} joined={chips.length > 0} meta={meta(message)} metaDetail={metaDetail(message)} onRetry={onRetry}>
          {cards}
        </StreamingText>
        </LinkTitles.Provider>
      ) : (
        cards
      )}
      {tools.filter((t) => t.file).map((t) => <FileCard key={t.file.id} file={t.file} agentId={agent?.id} />)}
      {tools.filter((t) => t.miniApp).map((t, i) => <MiniAppCard key={`m${i}`} app={t.miniApp} />)}
      {choices && (
        <div className="mt-1.5 flex flex-wrap gap-2" style={{ animation: "fade-up 260ms var(--ease-out) both" }}>
          {choices.map((choice) => <Button key={choice} size="sm" onClick={() => onPick(choice)}>{choice}</Button>)}
        </div>
      )}
      {/* La ligne d'outil ou de réflexion parle déjà : l'avatar suffit. Une demande d'accord a déjà son Pok sur la carte. */}
      {streaming && !asking && !message.text && (
        <LoadingState agent={inGroup ? undefined : agent} mood={running ? "working" : "thinking"} label={running || thinking ? null : t("Réflexion")} />
      )}
      {message.relay && <p className="flex items-center gap-1.5 px-1 text-caption text-ink-3"><LifeBuoy size={12} aria-hidden /> {t("Réponse par {0}. {1} : {2}", message.relay.to, message.relay.from, (TROUBLES[message.relay.why] ?? TROUBLES.other).toLowerCase())}</p>}
      {message.notice && <p className="px-1 text-caption text-muted-foreground">{fromServer(message.notice)}</p>}
      {message.unkept && <Unkept message={message.unkept} onRetry={onRetry} />}
      {message.kept && <p className="flex items-center gap-1.5 px-1 text-caption text-ink-3"><ShieldCheck size={12} aria-hidden /> {t("Annoncé trop vite, puis vraiment fait.")}</p>}
      {message.error && (stopped ? <p className="px-1 text-caption text-ink-3">{t("Réponse arrêtée.")}</p> : <ErrorBox message={message.error} onRetry={onRetry} />)}
    </div>
  );
});

function EmptyChat({ agent, onSend, disabled }: { agent?: any; onSend?: (...args: any[]) => any; disabled?: any }) {
  const ideas = (agent.shared ? SHARED_COMMANDS : COMMANDS).filter((c) => c.short);
  return (
    <div className="m-auto flex flex-col items-center px-4 py-10 text-center" style={{ animation: "fade-up 300ms var(--ease-out) both" }}>
      <AgentAvatar agent={agent} size={72} />
      <h2 className="mt-4 text-page font-semibold">{t("Salut, moi c’est")} {agent.name}</h2>
      <p className="mt-1 max-w-sm text-balance text-muted-foreground">{mission(agent)}</p>
      {!disabled && AGENT_TYPES[agent.type]?.tools !== "none" && (
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          {ideas.map((c) => <Button key={c.name} size="sm" onClick={() => onSend(c.prompt)}><c.icon size={14} className="text-ink-3" /> {c.short}</Button>)}
        </div>
      )}
    </div>
  );
}

function OfflineBanner({ agent, reason, onResume, onProviders }: { agent?: any; reason?: any; onResume?: (...args: any[]) => any; onProviders?: (...args: any[]) => any }) {
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-composer border border-input bg-surface py-2.5 pl-4 pr-2.5">
      <AgentAvatar agent={agent} size={24} mood="offline" />
      <p className="min-w-0 flex-1 text-ui text-muted-foreground">
        <span className="font-medium text-foreground">{agent.name} {t("n’est pas disponible")}</span>{t(" : ")}{reason.charAt(0).toLowerCase() + reason.slice(1)}
      </p>
      {agent.paused && onResume ? (
        <Button size="sm" variant="primary" onClick={onResume}><Play size={14} /> {t("Relancer")}</Button>
      ) : agent.offline && onProviders ? (
        <Button size="sm" variant="primary" onClick={onProviders}><Sparkles size={14} /> {t("Configurer un fournisseur")}</Button>
      ) : null}
    </div>
  );
}

export const HOUR = 3600e3;
// L'heure se lit dès qu'une conversation reprend après une pause, comme dans une messagerie.
export const moment = (time) => `${dayLabel(time)} ${clock(time)}`;

// « nvidia/nemotron-ultra-253b » → « nemotron-ultra-253b » : le fournisseur est dans la liste.
const short = (model?: string) => String(model ?? "").split("/").pop();

export function AgentWorkspace({
  agent, agents = [], messages: recent, approvals, focus, onFocused, firstMessage, draft, onDraft, activity, pending: pendingCount,
  computers = [], onPickComputer, topics = [], shortcuts = [], onShortcuts,
  memories = [], reminders = [], routines = [], documents = [], onDocuments, onAgenda, onBack, initial, onInitialSent, incoming, onIncoming, onDecide, onSent, onActivity, isAdmin, onChange, onConfigure, onPause, onClear, onProviders, onBrowser, onInitiative, onComputer, ai, onModel,
}: { ai?: { ready: boolean; name?: string; defaultModel?: string; models: string[] }; onModel?: (model: string) => void; documents?: any[]; onDocuments?: () => void; topics?: number[]; shortcuts?: { name: string; text: string }[]; onShortcuts?: () => void; focus?: number | null; onFocused?: () => void; firstMessage?: number; onBrowser?: (...args: any[]) => any; onInitiative?: () => void; onComputer?: () => void; computers?: any[]; onPickComputer?: (id: string) => void; } & { onBack?: () => void; initial?: string | null; onInitialSent?: () => void; incoming?: File[] | null; onIncoming?: () => void; memories?: any[]; reminders?: any[]; routines?: any[]; onAgenda?: () => void; agent?: any; agents?: any; messages?: any; approvals?: any; draft?: any; onDraft?: (...args: any[]) => any; activity?: any; pending?: any; onDecide?: (...args: any[]) => any; onSent?: (...args: any[]) => any; onActivity?: (...args: any[]) => any; isAdmin?: boolean; onChange?: () => Promise<any>; onConfigure?: (...args: any[]) => any; onPause?: (...args: any[]) => any; onClear?: (...args: any[]) => any; onProviders?: (...args: any[]) => any }) {
  const [panel, setPanel] = useInspector();
  const { messages, loadOlder, loading, more } = useHistory(agent.id, recent, firstMessage);
  const [pending, setPending] = useState(null); // { after, question, reply, approvals }
  // Les Poks cités dans la question : ils arrivent, puis repartent quand la réponse est finie.
  const [guests, setGuests] = useState<Guest[]>([]);
  const guestTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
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
  const [editing, setEditing] = useState<number | null>(null); // id de la question qu'on réécrit
  const [exporting, setExporting] = useState(false);
  const toast = useToast();

  async function attach(added: File[]) {
    try {
      const ready = await Promise.all(added.slice(0, MAX_FILES).map(toUpload));
      setFiles((current) => {
        if (current.length + ready.length > MAX_FILES) toast(t("{0} fichiers au maximum", MAX_FILES), { tone: "info" });
        return [...current, ...ready].slice(0, MAX_FILES);
      });
    } catch (e) {
      toast(t("Fichier non ajouté"), { tone: "error", detail: e.message });
    }
  }
  // Partagés depuis une autre app : joints, et l'utilisateur envoie quand il veut.
  useEffect(() => {
    if (!incoming) return;
    onIncoming?.();
    attach(incoming);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [incoming]);
  const scroller = useRef(null);
  const composer = useRef<HTMLDivElement>(null);
  const follow = useRef(true);
  const offline = offlineReason(agent);
  // Pendant la réponse, on masque ce que le serveur a déjà enregistré pour ne rien afficher en double.
  const shown = pending ? messages.filter((m) => m.id <= pending.after) : messages;
  const status = agentStatus(agent, { activity: activity ?? (agent.busy ? "thinking" : null), pending: pendingCount, failed: !pending && lastFailed(messages) });
  const asked = pending?.approvals;
  const known = useMemo(() => (asked?.length ? [...approvals, ...asked.filter((p) => !approvals.some((a) => a.id === p.id))] : approvals), [approvals, asked]);

  // Ne suit la réponse que si l'on est déjà en bas : on peut relire pendant qu'elle s'écrit.
  useLayoutEffect(() => {
    const el = scroller.current;
    if (!el) return;
    if (follow.current) el.scrollTop = el.scrollHeight;
    else setBelow(true);
    // Le dernier message seulement : charger les anciens n'est pas une nouveauté.
  }, [shown.at(-1)?.id, pending?.reply]);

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

  async function send(question, attached: Upload[] = [], replace: number | null = null) {
    if (pending) return;
    setEditing(null);
    question ||= fromServer("Regarde ce que je t’envoie.");
    const kept = replace ? messages.find((m) => m.id === replace)?.files : null;
    const base = { after: replace ? replace - 1 : (messages.at(-1)?.id ?? 0), question, files: attached.length ? attached : (kept ?? []), reply: EMPTY, approvals: [] };
    setFiles([]);
    follow.current = true;
    const cited = [...new Map(splitMentions(question, agents.filter((a) => a.id !== agent.id)).filter((p) => p.agent).map((p) => [p.agent.id, p.agent])).values()];
    setGuests(cited.map((a) => ({ agent: a })));
    setError(null);
    stopSpeaking();
    onDraft("");
    await track(base, (onEvent, signal) => streamChat(agent.id, question, onEvent, signal, attached, replace), { question, attached });
  }

  // Suit une réponse, qu'elle vienne d'être demandée ou qu'elle ait commencé avant qu'on revienne sur la conversation.
  async function track(base, open: (onEvent: (event: any) => void, signal: AbortSignal) => Promise<void>, { question = "", attached = [] as Upload[], resumed = false } = {}) {
    setPending(base);
    latest.current = base;
    clearTimeout(guestTimer.current);
    onActivity("thinking");
    abort.current = new AbortController();
    const mine = abort.current;
    let failed = false;
    try {
      await open((event) => {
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
                : event.type === "again" ? [] : p.approvals,
        }));
      }, mine.signal);
    } catch (e) {
      if (e.name !== "AbortError") {
        failed = true;
        // Une réponse qu'on rejoignait : rien à remettre dans la zone de saisie, le serveur la garde.
        if (!resumed) {
          setError({ message: e.message, question, files: attached });
          // Le message n'est pas parti : on le remet dans la zone de saisie.
          onDraft(question);
          setFiles(attached);
        }
      } else if (!left.current) await new Promise((r) => setTimeout(r, 400)); // laisse le serveur enregistrer la réponse partielle
    }
    // On a quitté la conversation : la suivante reprend la réponse là où elle en est.
    if (left.current) return;
    await onSent();
    const answer = latest.current?.reply?.text;
    if (!failed && answer && (reading || spokenTo.current)) speakAloud(answer, { agentId: agent.id, server: voice.speaks });
    spokenTo.current = false;
    setPending(null);
    setGuests((g) => g.map((x) => ({ ...x, leaving: true })));
    guestTimer.current = setTimeout(() => setGuests([]), 1100);
    onActivity(failed ? null : "done");
    if (!failed && !resumed) setAnnounce(t("{0} a répondu.", agent.name));
  }

  // On revient sur une conversation dont le Pok est en train de répondre : on rejoint sa réponse.
  const left = useRef(false);
  useEffect(() => {
    left.current = false;
    const controller = new AbortController();
    let feed: ((event: any) => void) | null = null;
    const streaming: Promise<void> = followChat(
      agent.id,
      (event) => {
        if (event.type !== "resume") return feed?.(event);
        const base = { after: event.after, question: event.question, files: event.files ?? [], reply: EMPTY, approvals: [] };
        // Le reste du flux (ce qui est déjà arrivé, puis le direct) alimente cette réponse jusqu'à sa fin.
        void track(base, (onEvent, signal) => new Promise<void>((resolve, reject) => {
          feed = onEvent;
          signal.addEventListener("abort", () => reject(new DOMException("", "AbortError")));
          streaming.then(resolve, reject);
        }), { resumed: true });
      },
      controller.signal,
    );
    streaming.catch(() => {});
    return () => {
      left.current = true;
      // Plus personne ne suit la réponse ici : la liste se fie de nouveau au serveur (`busy`), qui sait quand
      // elle se termine. Sinon le Pok restait « Réfléchit… » pour toujours après qu'on a quitté la conversation.
      onActivity(null);
      controller.abort();
      abort.current?.abort();
    };
  }, [agent.id]);

  useEffect(() => {
    setChatBusy(!!pending);
    return () => void setChatBusy(false);
  }, [!!pending]);

  // « Hey Akali, … » : ce qui a été dit part comme un message, et la réponse est lue.
  useEffect(() => {
    const say = () => {
      // Sinon plus tard : après la réponse en cours, ou une fois le serveur de voix connu (pour lire la réponse).
      if (pending || !voice.enabled) return;
      const text = takeSpoken(agent.id);
      if (!text) return;
      spokenTo.current = true;
      send(text);
    };
    say();
    window.addEventListener("pokko-spoken", say);
    return () => window.removeEventListener("pokko-spoken", say);
  });

  // Message tapé à la bande : il part dès l'ouverture, une seule fois.
  const launched = useRef(false);
  useEffect(() => {
    if (!initial || launched.current) return;
    launched.current = true;
    onInitialSent?.();
    send(initial);
  }, []);

  const mine = (m) => m?.from === "user" && !m.agent;
  // Seule la dernière question se réécrit : la suite de la conversation en dépend.
  const lastAsked = shown.findLast((m) => m.from === "user");
  const editable = !pending && !offline && mine(lastAsked) && !lastAsked.via && lastAsked.outsider === undefined && !topics.some((id) => id > lastAsked.id) ? lastAsked.id : null;

  // Message retrouvé par la recherche : on le charge s'il est vieux, puis on le montre.
  const searched = useRef<number | null>(null);
  useEffect(() => {
    if (!focus) return;
    if (!messages.some((m) => m.id === focus)) {
      // Une seule tentative : il a pu être effacé entre-temps.
      if (searched.current === focus) return void (!loading && onFocused?.());
      searched.current = focus;
      return void loadOlder(focus);
    }
    searched.current = null;
    follow.current = false;
    const el = scroller.current?.querySelector(`[data-message="${focus}"]`);
    el?.scrollIntoView({ block: "center" });
    el?.animate([{ backgroundColor: "var(--active)" }, { backgroundColor: "transparent" }], { duration: 1800, easing: "ease-out" });
    onFocused?.();
  }, [focus, messages, loading]);

  // Une pièce jointe que le Pok doit garder, au-delà de cette conversation.
  async function keep(file) {
    try {
      const doc = await api("documents", "POST", { fileId: file.id, agents: [agent.id] });
      toast(t("{0} garde « {1} » dans ses documents", agent.name, doc.name));
      await onChange();
    } catch (e) {
      toast(t("Fichier non ajouté"), { tone: "error", detail: e.message });
    }
  }

  function edit(m) {
    setEditing(m.id);
    onDraft(m.text);
    setTimeout(() => composer.current?.querySelector("textarea")?.focus(), 50);
  }

  async function showOlder() {
    const el = scroller.current;
    const bottom = el.scrollHeight - el.scrollTop;
    follow.current = false;
    await loadOlder();
    // La lecture reste où elle était, les anciens messages s'ajoutent au-dessus.
    requestAnimationFrame(() => (el.scrollTop = el.scrollHeight - bottom));
  }
  const openScreen = useSteady(() => setPanel("screen"));
  const screen = agent.shared ? undefined : openScreen;
  // Toujours les mêmes fonctions : les messages déjà affichés ne se redessinent pas pendant qu'une réponse s'écrit.
  const reply = useSteady(send);
  const keepFile = useSteady(keep);
  const items = [];
  // Un nouveau sujet commence ici : le Pok ne tient plus compte de ce qui est au-dessus.
  const fresh = !pending && !!shown.length && topics.some((id) => id > shown.at(-1).id);
  const newTopic = async (undo = false) => {
    try {
      await api(`agents/${agent.id}/topic`, undo ? "DELETE" : "POST");
      follow.current = true;
      await onChange();
      if (!undo) composer.current?.querySelector("textarea")?.focus();
    } catch (e) {
      toast(t("Impossible"), { tone: "error", detail: e.message });
    }
  };
  const topicLine = (key: string, action?: React.ReactNode) => (
    <div key={key} role="separator" className="my-4 flex w-full items-center gap-3 text-caption text-ink-3">
      <span className="h-px flex-1 bg-border" />
      <MessageSquarePlus size={13} aria-hidden /> {t("Nouveau sujet")}
      {action}
      <span className="h-px flex-1 bg-border" />
    </div>
  );
  shown.forEach((m, i) => {
    const before = shown[i - 1];
    const next = shown[i + 1];
    if (before && topics.some((id) => id > before.id && id < m.id)) items.push(topicLine(`s${m.id}`));
    if (m.time && (!before?.time || m.time - before.time > HOUR)) items.push(<Separator key={`t${m.id}`} className="tabular-nums">{moment(m.time)}</Separator>);
    const follows = (a, b) => mine(a) && mine(b) && b.time - a.time <= HOUR;
    items.push(
      m.from === "user" && m.agent ? (
        <PeerMessage key={m.id} message={m} agents={agents} />
      ) : m.from === "user" ? (
        <UserMessage key={m.id} id={m.id} onKeep={agent.shared || !onDocuments ? undefined : keepFile} onEdit={m.id === editable ? () => edit(m) : undefined} text={m.text} time={m.time} via={m.via} files={m.files} agents={agents} above={follows(before, m)} below={follows(m, next)} />
      ) : (
        <AgentMessage
          key={m.id}
          agent={agent}
          agents={agents}
          message={m}
          approvals={known}
          onDecide={onDecide}
          onScreen={screen}
          onPick={!pending && !offline && i === shown.length - 1 ? reply : undefined}
          onAsk={!pending && !offline ? reply : undefined}
          onRetry={i === shown.length - 1 && before && before.id === editable ? () => send(before.text, [], before.id) : undefined}
        />
      ),
    );
  });
  const empty = !shown.length && !pending && !agent.busy;
  const tools = AGENT_TYPES[agent.type]?.tools !== "none";
  // Seul un état qui demande ton attention s'écrit ; le reste se lit sur l'avatar.
  const state = ["offline", "waiting", "blocked"].includes(status.mood) ? status.label : "";

  const setRead = (on) => {
    if (!on) stopSpeaking();
    setReading(on);
    localStorage.setItem(`pokko-read-${agent.id}`, on ? "1" : "0");
  };
  const read: MenuItem = { label: t("Lire les réponses à voix haute"), icon: Volume2, checked: reading, onSelect: () => setRead(!reading) };
  const clear: MenuItem = { label: t("Effacer la conversation"), icon: Eraser, danger: true, onSelect: onClear };
  const pins = usePins();
  const topic: MenuItem = { label: t("Nouveau sujet"), icon: MessageSquarePlus, disabled: empty || fresh || !!pending, onSelect: () => newTopic() };
  const save: MenuItem = { label: t("Télécharger la conversation"), icon: Download, disabled: empty, onSelect: () => window.location.assign(`/api/agents/${agent.id}/transcript`) };
  const pin: MenuItem = { label: pins.includes(agent.id) ? t("Ne plus épingler") : t("Épingler"), icon: pins.includes(agent.id) ? PinOff : Pin, onSelect: () => togglePin(agent.id) };
  const menuItems: MenuItem[] = agent.shared
    ? [topic, pin, read, save, "separator", clear]
    : [
        topic,
        { label: t("Configurer"), icon: Settings2, onSelect: onConfigure },
        pin,
        read,
        save,
        { label: t("Exporter en .pok"), icon: Package, onSelect: () => setExporting(true) },
        { label: agent.paused ? t("Relancer") : t("Mettre en pause"), icon: agent.paused ? Play : Pause, onSelect: onPause },
        "separator",
        clear,
      ];
  // Les siens d'abord ; un raccourci du même nom remplace celui d'origine.
  const commands = [...shortcuts.map((s) => ({ name: `/${s.name}`, desc: s.text, prompt: s.text, icon: Zap })), ...(agent.shared ? SHARED_COMMANDS : COMMANDS).filter((c) => !shortcuts.some((s) => `/${s.name}` === c.name))];
  const start = (prompt) => () => {
    onDraft(prompt);
    // Le menu rend le focus à son bouton : on le reprend juste après.
    setTimeout(() => composer.current?.querySelector("textarea")?.focus(), 50);
  };
  const composerActions: MenuItem[] = !tools
    ? []
    : [
        ...(agent.shared ? [] : [{ label: t("Navigateur"), icon: Globe, checked: !!agent.browser, onSelect: onBrowser }]),
        ...(!agent.shared && onInitiative ? [{ label: t("Initiative"), icon: Lightbulb, checked: !!agent.initiative, onSelect: onInitiative }] : []),
        ...(!agent.shared && onComputer ? [{ label: t("Ordinateur"), icon: Laptop, checked: !!agent.computer, onSelect: onComputer }] : []),
        ...(agents.length > 1
          ? (["separator", { label: t("Lancer un débat"), icon: MessagesSquare, onSelect: start(COMMANDS.find((c) => c.name === t("/debat")).prompt) }, { label: t("Faire voter la bande"), icon: Vote, onSelect: start(t("Fais voter la bande : ")) }] as MenuItem[])
          : []),
      ];

  const toggle = (id: "notes" | "screen", label: string, Icon: any) => (
    <Tip label={panel === id ? t("Fermer le panneau") : label}>
      <Button variant="ghost" icon aria-label={label} aria-pressed={panel === id} onClick={() => setPanel(panel === id ? null : id)} className={cn(panel === id && "bg-active text-foreground")}>
        <Icon size={18} />
      </Button>
    </Tip>
  );

  return (
    <div className="flex h-full">
      <div
        className="relative flex min-w-0 flex-1 flex-col"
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
        {dragging && (
          <div aria-hidden className="pointer-events-none absolute inset-2 z-20 grid place-items-center rounded-panel border border-dashed border-border-strong bg-background/85 text-title font-medium">
            {t("Dépose tes fichiers ici")}
          </div>
        )}
        {/* La place manque selon la largeur de la conversation (liste, panneau ouvert), pas celle de la fenêtre :
            le rôle se coupe puis s'efface, le modèle aussi, et le nom du Pok reste. */}
        <header className="@container/head h-14 shrink-0 border-b border-border">
         <div className="flex h-full items-center gap-2.5 pl-2 pr-2.5 md:pl-5">
          <Button variant="ghost" icon onClick={onBack} aria-label={t("Retour aux Poks")} className="md:hidden"><ArrowLeft size={19} /></Button>
          {/* Le Pok ouvert, comme un onglet : son nom, son rôle, ce qu'il fait. */}
          <div className="flex min-w-0 shrink items-center gap-2 rounded-[9px] md:bg-surface md:py-1 md:pl-1.5 md:pr-3 md:ring-1 md:ring-border">
            <AgentAvatar agent={agent} size={24} mood={status.mood} />
            <h1 className="min-w-0 shrink truncate text-ui font-semibold tracking-tight">{agent.name}</h1>
            <p className="min-w-0 shrink-[9999] truncate text-caption text-ink-3 md:@max-[560px]/head:hidden">
              <span className={cn(state && "max-sm:hidden")}>· {AGENT_TYPES[agent.type].label}{agent.shared && ` ${of(agent.shared.ownerName)}`}</span>{state && <span className={cn("ml-1", status.mood !== "offline" && "text-warning")}>· {state}</span>}
            </p>
          </div>
          <span className="flex-1" />
          {ai?.ready && onModel && !agent.shared && AGENT_TYPES[agent.type]?.tools !== "none" && (
            // Le modèle du Pok, en haut à droite : on en change sans ouvrir ses réglages.
            <Combobox
              value={ai.models.includes(agent.model) ? agent.model : ""}
              onChange={onModel}
              options={[{ value: "", label: short(ai.defaultModel) || t("Par défaut"), hint: t("par défaut"), lead: <ModelIcon model={ai.defaultModel} provider={ai} /> }, ...ai.models.filter((m) => m !== ai.defaultModel).map((m) => ({ value: m, label: short(m), hint: m.includes("/") ? m.split("/")[0] : undefined, lead: <ModelIcon model={m} provider={ai} /> }))]}
              searchLabel={t("Chercher un modèle…")}
              hideHint
              className="!h-8 !w-auto min-w-0 max-w-[240px] shrink-0 gap-1.5 @max-[560px]/head:max-w-[160px] @max-[560px]/head:shrink-[9999] @max-[400px]/head:hidden rounded-[9px] border-0 bg-transparent px-2.5 text-caption font-medium text-ink-2 shadow-none ring-0 hover:bg-accent hover:text-foreground max-md:hidden"
            />
          )}
          <div className="flex shrink-0 items-center gap-0.5">
            <Menu label={t("Actions pour {0}", agent.name)} width={250} items={menuItems} trigger={<Button variant="ghost" icon aria-label={t("Actions pour {0}", agent.name)}><Ellipsis size={18} /></Button>} />
            {!agent.shared && toggle("screen", t("Voir son écran"), Monitor)}
            {toggle("notes", t("Ouvrir son carnet"), NotebookText)}
          </div>
         </div>
        </header>

        <div className="relative min-h-0 flex-1">
          <div ref={scroller} onScroll={onScroll} className="relative h-full overflow-y-auto px-3 sm:px-6">
            <div className="flex min-h-full w-full flex-col justify-end pb-3 pt-4">
              {empty ? (
                <EmptyChat agent={agent} onSend={send} disabled={!!offline} />
              ) : (
                <>
                  {more && <Button size="sm" variant="ghost" busy={loading} onClick={showOlder} className="my-2 self-center">{t("Voir les messages précédents")}</Button>}
                  {items}
                  {fresh && <>{topicLine("fresh", <button type="button" onClick={() => newTopic(true)} className="rounded-chip font-medium underline underline-offset-2 hover:text-foreground">{t("Annuler")}</button>)}<p className="-mt-2 mb-2 self-center text-center text-caption text-ink-3">{t("{0} repart de zéro. Ses souvenirs restent.", agent.name)}</p></>}
                  {pending && (
                    <>
                      <UserMessage text={pending.question} files={pending.files} agents={agents} />
                      <GuestStage guests={guests} />
                      <AgentMessage agent={agent} agents={agents} message={pending.reply} streaming approvals={known} onDecide={onDecide} onScreen={screen} />
                    </>
                  )}
                  {!pending && agent.busy && agent.busy.via !== "web" && (
                    // Le Pok répond ailleurs (Discord, collègue) : sa réponse arrivera au prochain rafraîchissement.
                    <div className="mt-3"><LoadingState agent={agent} label={agent.busy.via === "mission" ? t("En mission") : agent.busy.via === "workflow" ? t("Dans un workflow") : agent.busy.from ? t("Répond à {0}", agent.busy.from) : t("Répond sur {0}", VIA_LABEL[agent.busy.via] ?? t("un autre canal"))} /></div>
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
              <ArrowDown size={14} /> {t("Nouveau message")}
            </button>
          )}
          <p className="sr-only" aria-live="polite">{announce}</p>
        </div>

        <div ref={composer} className="w-full shrink-0 px-3 pb-[calc(16px+var(--safe-bottom))] pt-1 sm:px-6">
          {offline ? (
            <OfflineBanner agent={agent} reason={offline} onResume={onPause} onProviders={onProviders} />
          ) : (
            <>
            {editing && (
              <p className="mb-1.5 flex items-center gap-2 pl-4 text-caption text-muted-foreground">
                <Pencil size={13} aria-hidden /> <span className="min-w-0 flex-1 truncate">{t("Tu modifies ton dernier message : sa réponse sera refaite.")}</span>
                <Button size="sm" variant="ghost" onClick={() => { setEditing(null); onDraft(""); }}>{t("Annuler")}</Button>
              </p>
            )}
            <PromptBar
              placeholder={t("Écrire à {0}…", agent.name)}
              sources={peerSources(agents, agent)}
              commands={commands}
              onEditCommands={onShortcuts}
              busy={!!pending}
              draft={draft}
              onDraft={onDraft}
              onSend={(text) => send(text, files, editing)}
              actions={composerActions}
              onVoice={voice.enabled ? (text) => {
                // Quand on parle, on attend une réponse à voix haute.
                spokenTo.current = true;
                send(text);
              } : undefined}
              files={files}
              onFiles={attach}
              onRemoveFile={(i) => setFiles((all) => all.filter((_, n) => n !== i))}
              onStop={() => { abort.current?.abort(); void stopChat(agent.id); }}
              autoFocus
            />
            </>
          )}
        </div>
      </div>

      {exporting && <ExportPok agent={agent} onClose={() => setExporting(false)} />}
      <Inspector
        documents={documents}
        onDocuments={onDocuments}
        tab={panel}
        onTab={setPanel}
        agent={agent}
        messages={messages}
        approvals={known}
        live={!!pending || !!agent.busy}
        memories={memories}
        reminders={reminders}
        routines={routines}
        computers={computers}
        isAdmin={isAdmin}
        crew={agents}
        onChange={onChange}
        onAgenda={onAgenda}
        onExport={() => setExporting(true)}
        onBrowser={onBrowser}
        onInitiative={onInitiative}
        onComputer={onComputer}
        onPickComputer={onPickComputer}
      />
    </div>
  );
}
