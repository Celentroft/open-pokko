"use client";

import { createContext, useContext, useState } from "react";
import { Check, Copy, MessageCircle, Pencil, X } from "lucide-react";
import { AgentAvatar } from "@/components/agents/agent-avatar";
import { tint } from "@/components/agents/result-cards";
import { SiteMark } from "@/components/agents/web-cards";
import { bodyOf } from "@/lib/avatar";
import { TrialView } from "./trial-view";
import { Button } from "@/components/ui/button";
import { clock } from "@/lib/format";
import { language, t, translateApproval } from "@/lib/i18n";
import { cn } from "@/lib/utils";

const RESULT = {
  approved: { badge: "bg-green-tint text-green", label: t("Approuvé"), icon: Check },
  rejected: { badge: "bg-accent text-ink-3", label: t("Refusé"), icon: X },
  failed: { badge: "bg-red-tint text-red", label: t("Échec"), icon: X },
};

// Champs modifiables avant validation, selon l'outil.
const EDITABLE = {
  send_notification: [{ key: "message", label: t("Message"), type: "textarea" }],
  create_pok: [{ key: "name", label: t("Nom"), type: "text" }, { key: "instructions", label: t("Consignes"), type: "textarea" }],
  update_pok: [{ key: "instructions", label: t("Consignes"), type: "textarea", optional: true }],
};

const MAIL = [{ key: "to", label: t("À"), type: "text" }, { key: "subject", label: t("Objet"), type: "text" }, { key: "body", label: t("Message"), type: "textarea", rows: 7 }];

// Les paramètres les plus courants des connecteurs, en clair. Les autres gardent leur nom.
const PARAMS = { to: t("À"), cc: t("Copie"), subject: t("Objet"), body: t("Message"), title: t("Titre"), start: t("Début"), end: t("Fin"), location: t("Lieu"), description: t("Description"), reply_to: t("En réponse au mail") };
const plain = (name: string) => PARAMS[name] ?? (name[0]?.toUpperCase() + name.slice(1)).replace(/_/g, " ");

// Ce que l'action fera, montré comme ce que c'est : un mail, une commande, un rendez-vous, un message, une page.
// On ne reconnaît un champ que s'il est aussi dans les détails de la demande ; tout le reste s'affiche en lignes : rien n'est caché.
function preview(raw: any, details: [string, any][]) {
  const left = new Set(details.map((_, i) => i));
  const input = raw.input ?? {};
  const find = (key: string) => {
    if (typeof input[key] !== "string" || !input[key].trim()) return -1;
    // Les longs textes arrivent coupés dans les détails : la demande, elle, les a en entier.
    return (raw.details ?? []).findIndex(([, v], i) => left.has(i) && typeof v === "string" && (v === input[key] || (v.length >= 200 && input[key].startsWith(v))));
  };
  const has = (...keys: string[]) => keys.every((k) => find(k) >= 0);
  const take = (key: string): string => {
    const at = find(key);
    if (at < 0) return "";
    left.delete(at);
    return input[key];
  };
  const connector = raw.tool?.includes("__");
  // L'essai a son dessin : sa phrase est pour Discord et les autres.
  if (raw.trial) (raw.details ?? []).forEach(([name], i) => name === "Essai" && left.delete(i));
  const rest = () => [...left].map((i): [string, any] => [connector ? plain(details[i][0]) : details[i][0], details[i][1]]);
  if (has("to", "subject")) return { kind: "mail", to: take("to"), subject: take("subject"), text: take("body"), rest: rest() };
  if (has("command")) return { kind: "command", text: take("command"), rest: rest() };
  if (has("title", "start") && !Number.isNaN(Date.parse(input.start))) return { kind: "event", title: take("title"), start: take("start"), end: Number.isNaN(Date.parse(input.end)) ? "" : take("end"), rest: rest() };
  if (has("message")) return { kind: "message", text: take("message"), rest: rest() };
  if (has("url") && /^https?:\/\//.test(input.url)) return { kind: "page", url: take("url"), rest: rest() };
  return { kind: "other", rest: rest() };
}

// Un long texte commence replié, plus court encore sur l'accueil.
const Compact = createContext(false);
function Long({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  const compact = useContext(Compact);
  const long = compact ? text.length > 140 || text.split("\n").length > 3 : text.length > 420 || text.split("\n").length > 8;
  return (
    <>
      <p className={cn("whitespace-pre-wrap text-ui [overflow-wrap:anywhere]", long && !open && (compact ? "line-clamp-3" : "line-clamp-6"))}>{text}</p>
      {long && <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="tap mt-1 text-caption font-medium text-ink-2 hover:text-foreground">{open ? t("Réduire") : t("Tout lire")}</button>}
    </>
  );
}

const when = (value: string) => {
  // Une date seule est une journée entière : la lire en heure locale, sinon elle recule d'un jour à l'ouest.
  const day = /^\d{4}-\d{2}-\d{2}$/.test(value);
  return { day, date: new Date(day ? `${value}T00:00` : value) };
};

function Event({ title, start, end }: { title: string; start: string; end: string }) {
  const from = when(start), to = end ? when(end) : null;
  const say = (d: Date, how: Intl.DateTimeFormatOptions) => d.toLocaleDateString(language(), how);
  const full = { weekday: "long", day: "numeric", month: "long" } as const;
  const same = !to || to.date.toDateString() === from.date.toDateString();
  const moment = (w: ReturnType<typeof when>) => `${say(w.date, full)}${w.day ? "" : `, ${clock(w.date.getTime())}`}`;
  return (
    <div className="flex items-center gap-3.5 px-4 py-3.5">
      <span aria-hidden className="grid w-12 shrink-0 overflow-hidden rounded-[12px] bg-surface text-center">
        <span className="bg-destructive py-0.5 text-[10px] font-semibold uppercase leading-[14px] text-white dark:text-[#1c0f0f]">{say(from.date, { month: "short" })}</span>
        <span className="py-1 text-heading font-semibold tabular-nums">{from.date.getDate()}</span>
      </span>
      <div className="min-w-0">
        <p className="font-semibold [overflow-wrap:anywhere]">{title}</p>
        <p className="text-caption text-ink-2 first-letter:uppercase">
          {same ? `${moment(from)}${to && !to.day ? ` – ${clock(to.date.getTime())}` : ""}` : `${moment(from)} → ${moment(to)}`}
        </p>
      </div>
    </div>
  );
}

function Rows({ rows }: { rows: [string, any][] }) {
  return (
    <dl className="divide-y divide-border">
      {rows.map(([k, v], i) => {
        const text = String(v ?? "");
        const short = text.length <= 36 && !text.includes("\n");
        return (
          <div key={i} className={cn("px-4 py-2.5", short && "flex items-baseline justify-between gap-4")}>
            <dt className="shrink-0 text-caption text-ink-3">{k}</dt>
            <dd className={cn("min-w-0 tabular-nums", short ? "text-right text-ui font-medium [overflow-wrap:anywhere]" : "mt-0.5")}>{short ? text : <Long text={text} />}</dd>
          </div>
        );
      })}
    </dl>
  );
}

function Preview({ raw, details, agent }: { raw: any; details: [string, any][]; agent?: any }) {
  const p: any = preview(raw, details);
  return (
    <div className="divide-y divide-border overflow-hidden rounded-[14px] bg-muted dark:bg-background">
      {p.kind === "mail" && (
        <>
          <div className="flex items-center gap-3 px-4 py-3">
            <span aria-hidden className="grid size-[30px] shrink-0 place-items-center rounded-full text-caption font-semibold text-black" style={{ background: tint(p.to) }}>{[...p.to][0]?.toUpperCase()}</span>
            <div className="min-w-0">
              <p className="text-micro text-ink-3">{t("À")}</p>
              <p className="text-ui font-medium [overflow-wrap:anywhere]">{p.to}</p>
            </div>
          </div>
          <div className="px-4 py-3">
            <p className="font-semibold [overflow-wrap:anywhere]">{p.subject}</p>
            {p.text && <div className="mt-1 text-ink-2"><Long text={p.text} /></div>}
          </div>
        </>
      )}
      {p.kind === "command" && (
        <pre className="max-h-64 overflow-auto whitespace-pre-wrap px-4 py-3 font-mono text-caption [overflow-wrap:anywhere]"><span aria-hidden className="select-none text-ink-3">$ </span>{p.text}</pre>
      )}
      {p.kind === "event" && <Event {...p} />}
      {p.kind === "message" && (
        <div className="flex items-end gap-2 px-4 py-3.5">
          {agent && <AgentAvatar agent={{ ...agent, paused: false, offline: null }} size={22} />}
          <div className="min-w-0 rounded-[16px] rounded-bl-[5px] bg-surface px-3.5 py-2"><Long text={p.text} /></div>
        </div>
      )}
      {p.kind === "page" && (
        <div className="flex items-center gap-3 px-4 py-3">
          <SiteMark url={p.url} />
          <div className="min-w-0">
            <p className="text-ui font-semibold">{new URL(p.url).hostname}</p>
            <p className="text-caption text-ink-3 [overflow-wrap:anywhere]">{p.url}</p>
          </div>
        </div>
      )}
      {raw.trial && <TrialView trial={raw.trial} />}
      {!!p.rest.length && <Rows rows={p.rest} />}
    </div>
  );
}

// Le message qu'un ami recevra sur Discord, en entier : c'est lui qu'on valide, rien n'est replié.
function FriendLetter({ friend }: { friend: any }) {
  return (
    <div className="divide-y divide-border overflow-hidden rounded-[14px] bg-muted dark:bg-background">
      {friend.letters.map((l, i) => (
        <div key={i} className="px-4 py-3">
          <p className="text-caption text-ink-3">{t("À {0}", l.to.join(", "))}</p>
          <p className="text-caption text-ink-3">{t("Message privé Discord, de la part de {0}", l.pok)}</p>
          <div className="mt-2 rounded-[14px] rounded-tl-[5px] bg-surface px-3.5 py-2.5 text-ui [overflow-wrap:anywhere]">
            <p className="whitespace-pre-line">{l.head}</p>
            {l.slots && <p className="my-2 whitespace-pre-line font-medium tabular-nums">{l.slots}</p>}
            <p className={cn("whitespace-pre-line text-caption text-ink-2", !l.slots && "mt-1.5")}>{l.tail}</p>
          </div>
          <p className="mt-2 flex flex-wrap gap-1.5">{friend.buttons.map((b) => <span key={b} className="rounded-[6px] border border-border px-2 py-0.5 text-micro text-ink-2">{b}</span>)}</p>
        </div>
      ))}
      {friend.talk ? (
        <div className="flex flex-col gap-1 px-4 py-3 text-caption text-ink-2">
          {friend.talk.details && <p className="[overflow-wrap:anywhere]"><span className="text-ink-3">{t("Peut aussi dire :")}</span> {friend.talk.details}</p>}
          <p>{friend.talk.expects ? t("Ensuite, il discute seul avec chacun et te rapporte les réponses ici.") : t("Si quelqu’un répond, il te le rapporte ici.")}</p>
          <p>{t("Dans ces conversations, il ne connaît que ce qui est écrit sur cette carte : ni ton agenda, ni ce qu’il sait de toi.")}</p>
        </div>
      ) : (
      <div className="flex flex-col gap-1 px-4 py-3 text-caption text-ink-2">
        <p>{friend.calendar ? t("Ces moments sont libres dans ton agenda. Il n’est jamais envoyé.") : t("Ton agenda n’a pas été lu : vérifie que ces moments te vont.")}</p>
        {friend.days.map((d) => <p key={d.start} className="text-warning">{t("Le {0}, tu as aussi : {1}", new Date(d.start).toLocaleDateString(language(), { day: "numeric", month: "long" }), d.title || "…")}</p>)}
        <p className="text-ink-3">{t("Heure de {0}. Chacun lira le message à l’heure de son appareil.", friend.zone)}</p>
      </div>
      )}
    </div>
  );
}

// La place laissée au-dessus de la carte, la même pour tous : celle du Pok aux yeux les plus bas.
const PEEK = 37;

// Un lien d'autorisation par compte Google, à ouvrir ou à copier pour un autre appareil.
function GoogleLinks({ result }: { result: string }) {
  const [copied, setCopied] = useState("");
  const lines = result.split("\n").map((line) => ({ line, found: line.match(/^(\S+@\S+) : (https?:\/\/[^\s/]+\/api\/google\/link\?t=[\w-]+)$/) }));
  return (
    <section aria-label={t("Comptes Google à autoriser")} className="bui w-full max-w-md rounded-[20px] border border-border bg-surface p-2" style={{ animation: "fade-up 320ms var(--ease-out) both" }}>
      <div className="px-3 pb-3 pt-2.5">
        <p className="text-ui font-semibold">{t("Comptes Google à autoriser")}</p>
        <p className="text-caption text-ink-2">{t("Ouvre chaque lien et choisis le compte indiqué. Ils marchent 24 heures, une seule fois.")}</p>
      </div>
      <ul className="divide-y divide-border overflow-hidden rounded-[14px] bg-muted">
        {lines.map(({ line, found }) =>
          found ? (
            <li key={line} className="flex items-center gap-1.5 py-2 pl-3.5 pr-2">
              <span className="min-w-0 flex-1 text-ui font-medium [overflow-wrap:anywhere]">{found[1]}</span>
              <button type="button" aria-label={t("Copier le lien de {0}", found[1])} onClick={() => void navigator.clipboard?.writeText(found[2]).then(() => setCopied(found[1]))} className="grid size-10 shrink-0 place-items-center rounded-full text-ink-2 hover:bg-accent hover:text-foreground">
                {copied === found[1] ? <Check size={16} aria-hidden /> : <Copy size={16} aria-hidden />}
              </button>
              <a href={found[2]} target="_blank" rel="noreferrer" aria-label={t("Autoriser {0}", found[1])} className="inline-flex h-10 shrink-0 items-center rounded-full bg-foreground px-4 text-caption font-semibold text-background hover:opacity-90">{t("Autoriser")}</a>
            </li>
          ) : (
            <li key={line} className="px-3.5 py-2.5 text-caption text-warning [overflow-wrap:anywhere]">{line}</li>
          ),
        )}
      </ul>
      <span role="status" className="sr-only">{copied ? t("Lien copié") : ""}</span>
    </section>
  );
}

// Demande de validation : le Pok passe la tête au-dessus de la carte et montre ce qu'il veut faire.
// `onOpen` : hors de la conversation (sur l'accueil), la carte se resserre et un bouton y mène.
export function ApprovalCard({ approval: raw, agent, onDecide, onOpen }: { approval?: any; agent?: any; onOpen?: () => void; onDecide?: (...args: any[]) => any }) {
  const approval = translateApproval(raw);
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState("");
  const [draft, setDraft] = useState(null);
  const mail = ["to", "subject", "body"].every((k) => typeof approval.input?.[k] === "string");
  // Un champ facultatif ne se modifie que si le Pok l’a rempli.
  const editable = (mail ? MAIL : EDITABLE[approval.tool])?.filter((f) => !f.optional || approval.input?.[f.key]);
  const fields = editable?.length ? editable : null;
  // Le Pok ne demande pas une permission mais un coup de main (captcha, mot de passe).
  const help = approval.tool === "computer_web_help";
  // Ce qui ne se rattrape pas a un bouton rouge.
  const danger = raw.action === "Supprimer" || /(^|_)(delete|remove|trash)(_|$)/.test(raw.tool ?? "") || raw.trial?.deleted.count > 0;

  async function decide(approve) {
    setBusy(approve ? "approve" : "reject");
    setError("");
    try {
      const args = draft && approve ? Object.fromEntries(fields.map((f) => [f.key, draft[f.key]])) : undefined;
      await onDecide(approval.id, approve, args);
    } catch (e) {
      setError(e.message);
    }
    setBusy(null);
  }

  // Le bord de la carte passe juste sous ses yeux, quelle que soit sa forme.
  const peek = agent ? Math.round((bodyOf(agent.shape).eye[1] + 7) * 1.15) : 0;

  const done = RESULT[approval.status];
  // Les liens viennent du serveur, pas du modèle, qui pourrait mal les recopier.
  if (done && approval.tool === "google_accounts" && approval.status === "approved" && approval.result) return <GoogleLinks result={approval.result} />;
  if (done) {
    const Icon = done.icon;
    return (
      <p className="bui flex w-fit max-w-full items-start gap-2 rounded-[16px] bg-muted py-2 dark:bg-surface pl-2.5 pr-3.5 text-caption text-muted-foreground" style={{ animation: "pop-in 260ms var(--ease-out) both" }}>
        <span aria-hidden className={cn("grid size-[18px] shrink-0 place-items-center rounded-full", done.badge)}><Icon size={11} strokeWidth={3} /></span>
        <span className="min-w-0 [overflow-wrap:anywhere]">
          <span className="font-medium text-foreground">{help ? { approved: t("C’est fait"), rejected: t("Passé"), failed: t("Échec") }[approval.status] : done.label}</span>
          {" · "}{approval.result || approval.title}
        </span>
      </p>
    );
  }

  return (
    <section
      aria-label={help ? approval.title : t("Validation demandée : {0}", approval.title)}
      className="bui relative isolate w-full max-w-md"
      style={{ paddingTop: agent && PEEK, animation: "fade-up 320ms var(--ease-out) both" }}
    >
      {agent && (
        <span aria-hidden className="ask-peek absolute left-5 -z-10" style={{ top: PEEK - peek }}>
          <AgentAvatar agent={{ ...agent, paused: false, offline: null }} size={46} mood={busy ? "working" : "waiting"} />
        </span>
      )}
      <div className="rounded-[20px] border border-border bg-surface p-2">
        {agent && [26, 50].map((left) => <span key={left} aria-hidden className="ask-paw absolute h-[9px] w-[13px] rounded-full" style={{ left, top: PEEK - 4, background: agent.color }} />)}
        <div className="flex items-start gap-3 px-3 pb-3 pt-3">
          <div className="min-w-0 flex-1">
            <p className="text-caption text-ink-3">
              {agent ? <><span className="font-medium text-ink-2">{agent.name}</span> {help ? t("a besoin d’un coup de main") : t("attend ton accord")}</> : help ? t("J’attends que tu aies fini.") : t("En attente de ta validation")}
              {approval.createdAt && <time className="tabular-nums"> · {clock(approval.createdAt)}</time>}
            </p>
            <h3 className="mt-0.5 text-title font-semibold [overflow-wrap:anywhere]">{approval.title}{help ? "" : t(" ?")}</h3>
          </div>
          {onOpen && !draft && <Button variant="ghost" size="sm" icon className={cn(fields && "-mr-2")} aria-label={t("Voir la conversation")} title={t("Voir la conversation")} onClick={onOpen}><MessageCircle size={15} /></Button>}
          {fields && (
            <Button variant="ghost" size="sm" icon={!draft} aria-label={draft ? undefined : t("Modifier")} title={draft ? undefined : t("Modifier")} onClick={() => setDraft(draft ? null : { ...approval.input })} disabled={!!busy}>
              {draft ? t("Annuler") : <Pencil size={15} />}
            </Button>
          )}
        </div>
        {draft ? (
          <div className="flex flex-col gap-3 px-3 pb-1">
            {fields.map((f) => (
              <label key={f.key} className="flex flex-col gap-1.5 text-caption font-medium text-ink-2">
                {f.label}
                {f.type === "textarea" ? (
                  <textarea className="field resize-y" rows={f.rows ?? 3} value={draft[f.key] ?? ""} onChange={(e) => setDraft({ ...draft, [f.key]: e.target.value })} />
                ) : (
                  <input className="field" type={f.type} value={draft[f.key] ?? ""} onChange={(e) => setDraft({ ...draft, [f.key]: e.target.value })} />
                )}
              </label>
            ))}
          </div>
        ) : (
          raw.friend ? <FriendLetter friend={raw.friend} /> : approval.details.length > 0 && <Compact.Provider value={!!onOpen}><Preview raw={raw} details={approval.details} agent={agent} /></Compact.Provider>
        )}
        {error && <p role="alert" className="px-3 pt-2 text-caption text-red">{error}</p>}
        <div className="mt-2 grid grid-cols-[1fr_1.6fr] gap-2">
          <Button variant="ghost" className="h-10 bg-accent text-foreground hover:bg-active" onClick={() => decide(false)} busy={busy === "reject"} disabled={!!busy}>{help ? t("Laisse tomber") : t("Refuser")}</Button>
          <Button variant={danger ? "danger-solid" : "primary"} className="h-10" onClick={() => decide(true)} busy={busy === "approve"} disabled={!!busy}>
            {approval.action ?? t("Autoriser")}
          </Button>
        </div>
      </div>
    </section>
  );
}
