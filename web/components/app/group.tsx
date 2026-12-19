"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ArrowDown, ArrowLeft, Check, DoorOpen, Ellipsis, Eraser, MessagesSquare, Pin, PinOff, Settings2, Trash2, UserPlus, UsersRound, Zap } from "lucide-react";
import { AgentAvatar, AvatarCluster } from "@/components/agents/agent-avatar";
import { AgentMessage, EMPTY, ErrorBox, HOUR, Separator, UserMessage, apply, calm, moment, peerOf } from "@/components/agents/agent-workspace";
import { Attachments, toUpload } from "@/components/agents/attachments";
import { Mentioned, humanPeer } from "@/components/agents/mention";
import { UserAvatar } from "@/components/settings/user-avatar";
import { useVoiceStatus } from "@/components/agents/voice";
import { LoadingState } from "@/components/beautiful-ui/loading-state";
import { PromptBar } from "@/components/beautiful-ui/prompt-bar";
import { Button } from "@/components/ui/button";
import { useConfirm, useToast } from "@/components/ui/feedback";
import { Field } from "@/components/ui/field";
import { Menu, type MenuItem } from "@/components/ui/menu";
import { Modal, ModalHeader } from "@/components/ui/modal";
import { AGENT_TYPES, offlineReason } from "@/lib/agents";
import { api, followLive, stream } from "@/lib/client";
import { MAX_FILES, type Upload } from "@/lib/files";
import { plural } from "@/lib/format";
import { togglePin, usePins } from "@/lib/hooks";
import { groupView } from "@/lib/routes";
import { cn } from "@/lib/utils";
import { t } from "@/lib/i18n";

const MAX_MEMBERS = 6;
const FOLLOW_PX = 80;

// Créer un groupe, ou changer son nom et ses membres.
export function GroupDialog({ group, agents, onClose, onSaved }: { group?: any; agents: any[]; onClose: () => void; onSaved: (id: string) => Promise<void> }) {
  const [name, setName] = useState(group?.name ?? "");
  const [chosen, setChosen] = useState<string[]>(group?.agents ?? []);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const full = chosen.length >= MAX_MEMBERS;
  const picked = chosen.map((id) => agents.find((a) => a.id === id)).filter(Boolean);
  const title = group ? t("Modifier le groupe") : t("Nouveau groupe");

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const body = { name, agents: chosen };
      const id = group ? (await api(`groups/${group.id}`, "PATCH", body), group.id) : (await api("groups", "POST", body)).id;
      await onSaved(id);
    } catch (e) {
      setError(e.message);
      setBusy(false);
    }
  }

  return (
    <Modal label={title} onClose={onClose} dismissable={!busy} className="max-w-[460px]">
      <ModalHeader title={title} onClose={onClose} />
      <form onSubmit={submit} className="flex max-h-[calc(92dvh-72px)] flex-col gap-4 overflow-y-auto px-6 pb-6 pt-2 max-sm:px-4">
        <Field label={t("Nom du groupe")}>
          {(p) => <input {...p} data-autofocus maxLength={40} autoComplete="off" className="field" placeholder={picked.map((a) => a.name).join(", ") || t("Projet vacances")} value={name} onChange={(e) => setName(e.target.value)} />}
        </Field>
        <fieldset className="flex flex-col gap-1.5">
          <legend className="mb-1.5 flex w-full items-baseline justify-between text-ui font-medium">
            {t("Les Poks")} <span className="text-caption font-normal tabular-nums text-ink-3">{chosen.length} / {MAX_MEMBERS}</span>
          </legend>
          <div className="flex flex-col gap-0.5 rounded-card border border-border p-1">
            {agents.map((a) => {
              const on = chosen.includes(a.id);
              const off = !on && (full || a.untrusted);
              return (
                <label key={a.id} className={cn("flex items-center gap-3 rounded-control px-2.5 py-2 focus-within:outline focus-within:outline-2 focus-within:outline-ring", off ? "opacity-50" : "cursor-pointer hover:bg-accent")}>
                  <input type="checkbox" className="sr-only" checked={on} disabled={off} onChange={() => setChosen((c) => (on ? c.filter((id) => id !== a.id) : [...c, a.id]))} />
                  <AgentAvatar agent={calm(a)} size={30} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-ui font-medium">{a.name}</span>
                    <span className="block truncate text-caption text-muted-foreground">{a.untrusted ? t("En mode prudent : fais-lui d’abord confiance dans ses réglages") : AGENT_TYPES[a.type]?.label}</span>
                  </span>
                  <span aria-hidden className={cn("grid size-5 shrink-0 place-items-center rounded-full border", on ? "border-transparent bg-brand text-brand-foreground" : "border-border-strong")}>{on && <Check size={13} strokeWidth={3} />}</span>
                </label>
              );
            })}
          </div>
        </fieldset>
        {error && <p role="alert" className="text-ui text-destructive">{error}</p>}
        <Button type="submit" variant="primary" size="lg" busy={busy} disabled={chosen.length < 2}>
          {chosen.length < 2 ? t("Choisis au moins deux Poks") : group ? t("Enregistrer") : t("Créer le groupe")}
        </Button>
      </form>
    </Modal>
  );
}

// Multijoueur : inviter des membres de son équipe dans le groupe.
export function InviteDialog({ group, team, onClose, onSaved, onTeam }: { group: any; team: any[]; onClose: () => void; onSaved: () => Promise<any>; onTeam: () => void }) {
  const [chosen, setChosen] = useState<number[]>(group.people.slice(1).map((p) => p.id));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api(`groups/${group.id}`, "PATCH", { people: chosen });
      await onSaved();
      onClose();
    } catch (e) {
      setError(e.message);
      setBusy(false);
    }
  }
  return (
    <Modal label={t("Inviter dans « {0} »", group.name)} onClose={onClose} dismissable={!busy} className="max-w-[440px]">
      <ModalHeader title={t("Inviter dans « {0} »", group.name)} onClose={onClose} />
      <form onSubmit={submit} className="flex flex-col gap-4 px-6 pb-6 pt-1 max-sm:px-4">
        <p className="text-ui text-muted-foreground">{t("Humains et Poks discutent dans le même fil. Quand un invité écrit, tes Poks lui répondent en invité : sans accès à tes données ni à tes services.")}</p>
        {team.length ? (
          <div className="flex flex-col gap-0.5 rounded-card border border-border p-1">
            {team.map((person) => {
              const on = chosen.includes(person.id);
              return (
                <label key={person.id} className="flex cursor-pointer items-center gap-3 rounded-control px-2.5 py-2 hover:bg-accent focus-within:outline focus-within:outline-2 focus-within:outline-ring">
                  <input type="checkbox" className="sr-only" checked={on} onChange={() => setChosen((c) => (on ? c.filter((id) => id !== person.id) : [...c, person.id]))} />
                  <UserAvatar user={person} size={30} />
                  <span className="min-w-0 flex-1 truncate text-ui font-medium">{person.name}</span>
                  <span aria-hidden className={cn("grid size-5 shrink-0 place-items-center rounded-full border", on ? "border-transparent bg-brand text-brand-foreground" : "border-border-strong")}>{on && <Check size={13} strokeWidth={3} />}</span>
                </label>
              );
            })}
          </div>
        ) : (
          <div className="flex flex-col items-start gap-3 rounded-card border border-dashed border-border-strong p-4">
            <p className="text-ui text-muted-foreground">{t("Personne dans ton équipe pour l’instant. Invite d’abord quelqu’un dans l’Équipe, puis ajoute-le ici.")}</p>
            <Button size="sm" onClick={onTeam}><UsersRound size={14} /> {t("Ouvrir l’Équipe")}</Button>
          </div>
        )}
        {error && <p role="alert" className="text-ui text-destructive">{error}</p>}
        {team.length > 0 && <Button type="submit" variant="primary" size="lg" busy={busy}>{t("Enregistrer")}</Button>}
      </form>
    </Modal>
  );
}

// Le message d'un autre humain du groupe : à gauche, avec sa photo et son nom.
function OtherHuman({ message, person, agents, follows }: { message: any; person: any; agents: any[]; follows?: boolean }) {
  return (
    <div className={cn("flex w-full items-start gap-2.5", follows ? "mt-1.5" : "mt-4")}>
      <span className="w-7 shrink-0 pt-0.5">{!follows && <UserAvatar user={person} size={28} />}</span>
      <div className="flex min-w-0 max-w-[min(72%,40rem)] flex-col items-start gap-1">
        {!follows && <p className="pl-1 text-caption font-medium text-muted-foreground">{person.name}</p>}
        {message.files?.length > 0 && <Attachments files={message.files} />}
        {message.text && <p className="min-w-0 whitespace-pre-wrap rounded-[18px] rounded-tl-md bg-muted px-3.5 py-2 text-body"><Mentioned text={message.text} agents={agents} /></p>}
      </div>
    </div>
  );
}

// Un Pok qui parle : son avatar et son nom, puis sa réponse, outils et validations compris.
function Said({ message, agents, mood, follows, children }: { message: any; agents: any[]; mood?: string; follows?: boolean; children: React.ReactNode }) {
  const peer = peerOf(agents, message.agentId, message.name);
  return (
    <div className={cn("flex w-full items-start gap-2.5", follows ? "mt-1.5" : "mt-4")} style={{ animation: mood ? "fade-up 260ms var(--ease-out) both" : undefined }}>
      <span className="w-7 shrink-0 pt-0.5">{!follows && <AgentAvatar agent={calm(peer)} size={28} mood={mood} />}</span>
      <div className="min-w-0 flex-1">
        {!follows && <p className="mb-1 pl-1 text-caption font-medium text-muted-foreground">{peer.name}</p>}
        {children}
      </div>
    </div>
  );
}

export function GroupWorkspace({ group, me, team = [], agents, approvals, shortcuts = [], draft, onDraft, onBack, onEdit, onTeam, onDecide, onChange, onActivity, onDeleted }: { group: any; me: any; team?: any[]; agents: any[]; approvals: any[]; shortcuts?: { name: string; text: string }[]; draft: string; onDraft: (text: string) => void; onBack: () => void; onEdit: () => void; onTeam: () => void; onDecide: (...args: any[]) => any; onChange: () => Promise<any>; onActivity: (state: string | null) => void; onDeleted: () => void }) {
  const toast = useToast();
  const confirm = useConfirm();
  const pins = usePins();
  const voice = useVoiceStatus();
  const pin = groupView(group.id);
  // Ce qu'on a reçu en direct ou chargé en plus ; l'état de l'app apporte les derniers messages.
  const [extra, setExtra] = useState<any[]>([]);
  const [live, setLive] = useState<{ agentId: string; reply: any } | null>(null); // le Pok qui parle
  const [talking, setTalking] = useState(false);
  const [asked, setAsked] = useState<any>(null); // envoyé, pas encore confirmé par le serveur
  const [fresh, setFresh] = useState<any[]>([]); // demandes d'accord arrivées en direct
  const [error, setError] = useState("");
  const [files, setFiles] = useState<Upload[]>([]);
  const [loading, setLoading] = useState(false);
  const [below, setBelow] = useState(false);
  const scroller = useRef<HTMLDivElement>(null);
  const follow = useRef(true);
  const [inviting, setInviting] = useState(false);
  const people: any[] = group.people ?? [];
  const shared = people.length > 1;
  // Qui a écrit un message humain : un ancien message sans auteur est celui du propriétaire.
  const authorOf = (m: any) => m.userId ?? people[0]?.id ?? me?.id;
  const personOf = (m: any) => people.find((p) => p.id === authorOf(m)) ?? { id: authorOf(m), name: m.name ?? t("Quelqu’un") };
  const mineMessage = (m: any) => m.from === "user" && authorOf(m) === me?.id;
  // Les autres humains se mentionnent avec @, comme les Poks ; tout le fil les colore.
  const humans = useMemo(() => people.filter((p) => p.id !== me?.id).map(humanPeer), [people, me?.id]);
  const named = useMemo(() => [...agents, ...humans], [agents, humans]);

  const members = group.agents.map((id) => agents.find((a) => a.id === id)).filter(Boolean);
  const ready = members.filter((a) => !offlineReason(a));
  const messages = useMemo(() => [...new Map<number, any>([...extra, ...group.messages].map((m) => [m.id, m])).values()].sort((a, b) => a.id - b.id), [extra, group.messages]);
  const known = useMemo(() => (fresh.length ? [...approvals, ...fresh.filter((f) => !approvals.some((a) => a.id === f.id))] : approvals), [approvals, fresh]);
  // Lancé d'ici, d'un autre onglet, ou avant d'avoir quitté la page.
  const busy = talking || group.busy;

  useLayoutEffect(() => {
    const el = scroller.current;
    if (follow.current) el.scrollTop = el.scrollHeight;
    else setBelow(true);
  }, [messages.at(-1)?.id, live, asked]);

  function onScroll() {
    const el = scroller.current;
    follow.current = el.scrollHeight - el.scrollTop - el.clientHeight < FOLLOW_PX;
    if (follow.current) setBelow(false);
  }

  // Un événement de la discussion : un message, un Pok qui prend la parole, un accord demandé…
  function onEvent(event: any) {
    if (event.type === "said") {
      setAsked(null);
      setExtra((all) => [...all, event.message]);
    } else if (event.type === "start") setLive({ agentId: event.agentId, reply: EMPTY });
    else if (event.type === "end") {
      if (event.message) setExtra((all) => [...all, event.message]);
      setLive(null);
    } else if (event.type === "failed") setError(event.error);
    else {
      if (event.type === "approval") setFresh((all) => [...all, event.approval]);
      if (event.type === "decided") setFresh((all) => all.map((a) => (a.id === event.id ? { ...a, status: event.status } : a)));
      setLive((l) => l && { ...l, reply: apply(l.reply, event) });
    }
  }

  // Suit une discussion, qu'elle vienne d'être lancée ou qu'elle ait commencé avant qu'on revienne sur la page.
  async function track(open: (onEvent: (event: any) => void) => Promise<void>, resumed = false) {
    follow.current = true;
    setTalking(true);
    setError("");
    onActivity("thinking");
    try {
      await open(onEvent);
    } catch (e) {
      if (!resumed) {
        setError(e.message);
        // Le message n'est pas parti : on le remet dans la zone de saisie.
        setAsked((waiting) => {
          if (waiting) {
            onDraft(waiting.text);
            setFiles(waiting.files);
          }
          return null;
        });
      }
    }
    if (left.current) return;
    await onChange();
    setLive(null);
    setTalking(false);
    onActivity(null);
  }

  // Sans texte : les Poks continuent entre eux.
  async function send(text: string | null) {
    if (busy) return;
    const attached = text === null ? [] : files;
    if (text !== null) {
      setAsked({ text, files: attached });
      setFiles([]);
      onDraft("");
    }
    await track((handle) => stream(`groups/${group.id}/chat`, text === null ? { chat: true } : { text, files: attached }, handle));
  }

  // On revient sur un groupe qui est en train de discuter : on rejoint la discussion là où elle en est.
  // En multijoueur, on la rejoint aussi quand quelqu'un d'autre vient de la lancer.
  const left = useRef(false);
  const joining = useRef(false);
  useEffect(() => {
    left.current = false;
    return () => {
      left.current = true;
    };
  }, [group.id]);
  useEffect(() => {
    if (talking || joining.current) return;
    joining.current = true;
    const controller = new AbortController();
    let feed: ((event: any) => void) | null = null;
    const streaming: Promise<void> = followLive(
      `groups/${group.id}/chat`,
      (event) => {
        if (event.type !== "resume") return feed?.(event);
        void track((handle) => new Promise<void>((resolve, reject) => {
          feed = handle;
          streaming.then(resolve, reject);
        }), true);
      },
      controller.signal,
    );
    streaming.catch(() => {}).finally(() => (joining.current = false));
    return () => {
      joining.current = false;
      // Plus personne ne suit la réponse ici : la liste se fie de nouveau au serveur (`busy`), qui sait quand
      // elle se termine. Sinon le Pok restait « Réfléchit… » pour toujours après qu'on a quitté la conversation.
      onActivity(null);
      controller.abort();
    };
  }, [group.id, shared && group.busy]);

  // Multijoueur : les messages des autres arrivent sans qu'on ait rien demandé. On relit l'état de temps en temps,
  // seulement quand l'onglet est visible et que personne ne parle ici.
  useEffect(() => {
    if (!shared) return;
    const timer = setInterval(() => {
      if (document.visibilityState === "visible" && !left.current) void onChange();
    }, 4000);
    return () => clearInterval(timer);
  }, [shared, group.id]);

  async function attach(added: File[]) {
    try {
      const ready = await Promise.all(added.slice(0, MAX_FILES).map(toUpload));
      setFiles((current) => [...current, ...ready].slice(0, MAX_FILES));
    } catch (e) {
      toast(t("Fichier non ajouté"), { tone: "error", detail: e.message });
    }
  }

  async function showOlder() {
    const el = scroller.current;
    const bottom = el.scrollHeight - el.scrollTop;
    follow.current = false;
    setLoading(true);
    try {
      const page = await api(`groups/${group.id}?before=${messages[0].id}`);
      setExtra((all) => [...page, ...all]);
      // La lecture reste où elle était, les anciens messages s'ajoutent au-dessus.
      requestAnimationFrame(() => (el.scrollTop = el.scrollHeight - bottom));
    } catch (e) {
      toast(t("Impossible de charger la suite"), { tone: "error", detail: e.message });
    }
    setLoading(false);
  }

  async function clear() {
    if (!(await confirm({ title: t("Effacer la conversation de « {0} » ?", group.name), body: t("Tous les messages du groupe seront supprimés."), action: t("Effacer"), danger: true }))) return;
    try {
      await api(`groups/${group.id}`, "PATCH", { clearMessages: true });
      setExtra([]);
    } catch (e) {
      toast(t("Impossible d’effacer"), { tone: "error", detail: e.message });
    }
    await onChange();
  }

  async function remove() {
    if (!(await confirm({ title: t("Supprimer le groupe « {0} » ?", group.name), body: t("Ses messages seront supprimés. Les Poks restent."), action: t("Supprimer"), danger: true }))) return;
    try {
      await api(`groups/${group.id}`, "DELETE");
      onDeleted();
    } catch (e) {
      toast(t("Action impossible"), { tone: "error", detail: e.message });
    }
  }

  const empty = !messages.length && !asked && !busy;
  const stop = () => api(`groups/${group.id}/chat`, "DELETE").then(onChange, () => {});
  const chatter: MenuItem = { label: t("Les laisser discuter"), icon: MessagesSquare, disabled: busy || empty || ready.length < 2, onSelect: () => send(null) };
  async function leave() {
    if (!(await confirm({ title: t("Quitter « {0} » ?", group.name), body: t("Tu ne verras plus ce groupe. Son propriétaire pourra te réinviter."), action: t("Quitter"), danger: true }))) return;
    try {
      await api(`groups/${group.id}`, "PATCH", { leave: true });
      onDeleted();
    } catch (e) {
      toast(t("Action impossible"), { tone: "error", detail: e.message });
    }
  }
  const pinItem: MenuItem = { label: pins.includes(pin) ? t("Ne plus épingler") : t("Épingler"), icon: pins.includes(pin) ? PinOff : Pin, onSelect: () => togglePin(pin) };
  const items: MenuItem[] = group.mine === false
    ? [chatter, pinItem, "separator", { label: t("Quitter le groupe"), icon: DoorOpen, danger: true, onSelect: leave }]
    : [
        chatter,
        { label: t("Inviter des personnes"), icon: UserPlus, onSelect: () => setInviting(true) },
        { label: t("Modifier le groupe"), icon: Settings2, onSelect: onEdit },
        pinItem,
        "separator",
        { label: t("Effacer la conversation"), icon: Eraser, danger: true, disabled: empty, onSelect: clear },
        { label: t("Supprimer le groupe"), icon: Trash2, danger: true, onSelect: remove },
      ];
  const sources = [
    ...ready.map((a) => ({ name: a.name, desc: AGENT_TYPES[a.type]?.label ?? "Pok", peer: a })),
    ...humans.map((h) => ({ name: h.name, desc: t("Humain du groupe"), peer: h })),
    { name: t("tous"), desc: t("Chacun répond"), icon: UsersRound },
  ];

  return (
    <div className="flex h-full min-w-0 flex-col">
      <header className="flex h-14 shrink-0 items-center gap-2.5 border-b border-border pl-2 pr-2.5 md:pl-5">
        <Button variant="ghost" icon onClick={onBack} aria-label={t("Retour aux Poks")} className="md:hidden"><ArrowLeft size={19} /></Button>
        <AvatarCluster agents={members} size={30} />
        <h1 className="min-w-0 shrink truncate text-[15px] font-semibold tracking-tight">{group.name}</h1>
        <p className="min-w-0 flex-1 truncate text-caption text-ink-3 max-sm:hidden">{members.map((a) => a.name).join(", ")}</p>
        <span className="flex-1 sm:hidden" />
        {shared && (
          <span className="flex -space-x-1.5 max-sm:hidden" title={people.map((p) => p.name).join(", ")}>
            {people.slice(0, 4).map((p) => <UserAvatar key={p.id} user={p} size={26} className="ring-2 ring-background" />)}
            {people.length > 4 && <span className="grid size-[26px] place-items-center rounded-full bg-active text-[11px] font-medium text-muted-foreground ring-2 ring-background">+{people.length - 4}</span>}
          </span>
        )}
        {group.mine !== false && <Button size="sm" variant="secondary" onClick={() => setInviting(true)} className="max-sm:hidden"><UserPlus size={14} /> {t("Inviter")}</Button>}
        <Menu label={t("Actions pour {0}", group.name)} width={250} items={items} trigger={<Button variant="ghost" icon aria-label={t("Actions pour {0}", group.name)}><Ellipsis size={18} /></Button>} />
      </header>

      <div className="relative min-h-0 flex-1">
        <div ref={scroller} onScroll={onScroll} className="h-full overflow-y-auto px-3 sm:px-6">
          <div className="flex min-h-full w-full flex-col justify-end pb-3 pt-4">
            {empty ? (
              <div className="m-auto flex flex-col items-center px-4 py-10 text-center" style={{ animation: "fade-up 300ms var(--ease-out) both" }}>
                <AvatarCluster agents={members} size={84} />
                <h2 className="mt-4 text-page font-semibold">{group.name}</h2>
                <p className="mt-1 max-w-sm text-balance text-muted-foreground">{t("Écris au groupe : chacun répond à son tour, en lisant les autres. Avec @, tu choisis qui répond.")}</p>
                {ready.length > 1 && (
                  <div className="mt-6 flex flex-wrap justify-center gap-2">
                    {[t("Présentez-vous en une phrase chacun"), t("Trouvez-moi une idée pour ce week-end, et mettez-vous d’accord")].map((idea) => <Button key={idea} size="sm" onClick={() => send(idea)} className="h-auto min-h-8 whitespace-normal py-1.5">{idea}</Button>)}
                  </div>
                )}
              </div>
            ) : (
              <>
                {!!group.first && group.first < messages[0]?.id && <Button size="sm" variant="ghost" busy={loading} onClick={showOlder} className="my-2 self-center">{t("Voir les messages précédents")}</Button>}
                {messages.map((m, i) => {
                  const before = messages[i - 1];
                  const later = !before || m.time - before.time > HOUR;
                  return (
                    <div key={m.id} className="contents">
                      {later && <Separator className="tabular-nums">{moment(m.time)}</Separator>}
                      {m.from === "user" && !mineMessage(m) ? (
                        <OtherHuman message={m} person={personOf(m)} agents={named} follows={!later && before.from === "user" && authorOf(before) === authorOf(m)} />
                      ) : m.from === "user" ? (
                        <UserMessage id={m.id} text={m.text} time={m.time} files={m.files} agents={named} above={!later && before.from === "user" && mineMessage(before)} below={messages[i + 1]?.from === "user" && mineMessage(messages[i + 1]) && messages[i + 1].time - m.time <= HOUR} />
                      ) : (
                        <Said message={m} agents={agents} follows={!later && before.agentId === m.agentId}>
                          <AgentMessage inGroup agent={peerOf(agents, m.agentId, m.name)} agents={named} message={m} approvals={known} onDecide={onDecide} />
                        </Said>
                      )}
                    </div>
                  );
                })}
                {asked && <UserMessage text={asked.text} files={asked.files} agents={named} />}
                {live ? (
                  <Said message={live} agents={agents} mood={live.reply.tools.some((x) => x.running) ? "working" : "thinking"}>
                    <AgentMessage inGroup agent={peerOf(agents, live.agentId)} agents={named} message={live.reply} streaming approvals={known} onDecide={onDecide} />
                  </Said>
                ) : (
                  busy && <div className="mt-4"><LoadingState label={t("Le groupe réfléchit")} /></div>
                )}
                {error && !busy && <div className="mt-3"><ErrorBox message={error} /></div>}
                {!busy && ready.length > 1 && messages.at(-1)?.from === "agent" && (
                  <Button size="sm" onClick={() => send(null)} className="mt-3 self-center"><MessagesSquare size={14} className="text-ink-3" /> {t("Les laisser discuter")}</Button>
                )}
              </>
            )}
          </div>
        </div>
        {below && (
          <button
            type="button"
            onClick={() => {
              follow.current = true;
              setBelow(false);
              scroller.current.scrollTo({ top: scroller.current.scrollHeight, behavior: "smooth" });
            }}
            className="absolute bottom-3 left-1/2 flex h-8 -translate-x-1/2 items-center gap-1.5 rounded-full bg-surface px-3 text-caption font-medium shadow-raised"
            style={{ animation: "slide-up 200ms var(--ease-out) both" }}
          >
            <ArrowDown size={14} /> {t("Nouveau message")}
          </button>
        )}
        <p className="sr-only" aria-live="polite">{live ? t("{0} écrit", peerOf(agents, live.agentId).name) : ""}</p>
      </div>

      <div className="w-full shrink-0 px-3 pb-[calc(16px+var(--safe-bottom))] pt-1 sm:px-6">
        {ready.length ? (
          <>
            {ready.length < members.length && <p className="mb-1.5 pl-4 text-caption text-muted-foreground">{plural(members.length - ready.length, "Pok en pause ne répondra pas", "Poks en pause ne répondront pas")}</p>}
            <PromptBar
              placeholder={t("Écrire à {0}…", group.name)}
              sources={sources}
              commands={shortcuts.map((s) => ({ name: `/${s.name}`, desc: s.text, prompt: s.text, icon: Zap }))}
              busy={busy}
              draft={draft}
              onDraft={onDraft}
              onSend={send}
              actions={["separator", chatter]}
              onVoice={voice.enabled ? send : undefined}
              files={files}
              onFiles={attach}
              onRemoveFile={(i) => setFiles((all) => all.filter((_, n) => n !== i))}
              onStop={stop}
              autoFocus
            />
          </>
        ) : (
          <div className="flex flex-wrap items-center gap-3 rounded-composer border border-input bg-surface py-2.5 pl-4 pr-2.5">
            <p className="min-w-0 flex-1 text-ui text-muted-foreground">{t("Aucun Pok de ce groupe n’est disponible.")}</p>
            <Button size="sm" onClick={onEdit}>{t("Modifier le groupe")}</Button>
          </div>
        )}
      </div>
      {inviting && <InviteDialog group={group} team={team} onClose={() => setInviting(false)} onSaved={onChange} onTeam={() => (setInviting(false), onTeam())} />}
    </div>
  );
}
