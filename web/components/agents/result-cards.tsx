"use client";

import { useState } from "react";
import { AlarmClock, AtSign, CalendarClock, CalendarPlus, CalendarX, ChevronDown, Copy, MailOpen, MapPin, Paperclip, Reply, Search, Sparkles, TriangleAlert } from "lucide-react";
import { copyText, useToast } from "@/components/ui/feedback";
import { ContextMenu, type MenuItem } from "@/components/ui/menu";
import { cleanPreview } from "@/lib/server/result-views";
import { clock, dayLabel, shortDate } from "@/lib/format";
import { language, t } from "@/lib/i18n";
import { cn } from "@/lib/utils";

// Les cartes que montrent d'eux-mêmes les outils de mails et d'agenda (lib/server/result-views.ts).
// Un bouton envoie la demande au Pok, comme si l'utilisateur l'avait écrite.

type MailItem = { id: string; from: string; address: string; subject: string; date: number; preview: string; group: "todo" | "codes" | "bills" | "news"; unread?: boolean; attachments?: number; code?: string; amount?: string };
type Mails = { query: string; total: number; items: MailItem[] };

const GROUPS = [
  { id: "todo", label: t("À traiter") },
  { id: "codes", label: t("Codes & sécurité") },
  { id: "bills", label: t("Factures & commandes") },
  { id: "news", label: t("Newsletters & pubs") },
] as const;

const TINTS = ["#60A5FA", "#4ADE80", "#C084FC", "#FBBF24", "#FB923C", "#2DD4BF", "#F472B6"];
const tint = (text: string) => TINTS[[...text].reduce((sum, c) => sum + c.charCodeAt(0), 0) % TINTS.length];
const startOfDay = (time: number) => new Date(time).setHours(0, 0, 0, 0);

// « 9:42 » aujourd'hui, « hier », puis la date.
function when(time: number) {
  if (!time) return "";
  const days = Math.round((startOfDay(Date.now()) - startOfDay(time)) / 864e5);
  return days === 0 ? clock(time) : days === 1 ? t("hier") : shortDate(time);
}

function Head({ title, detail, chips }: { title: string; detail?: string; chips?: { text: string; hot?: boolean }[] }) {
  return (
    <div className="flex flex-wrap items-start gap-x-3 gap-y-1.5 px-4 pb-2.5 pt-3.5">
      <div className="min-w-0 flex-1 basis-44">
        <div className="text-ui font-semibold">{title}</div>
        {detail && <div className="text-caption text-ink-3">{detail}</div>}
      </div>
      {!!chips?.length && (
        <div className="flex flex-wrap gap-1.5">
          {chips.map((c) => <span key={c.text} className={cn("whitespace-nowrap rounded-full px-2 py-0.5 text-micro font-medium", c.hot ? "bg-accent-tint text-brand-text" : "bg-muted text-ink-2")}>{c.text}</span>)}
        </div>
      )}
    </div>
  );
}

function Suggestions({ items, onPick }: { items: string[]; onPick?: (text: string) => void }) {
  if (!onPick || !items.length) return null;
  return (
    <div className="flex flex-wrap gap-2 border-t border-border px-4 py-2.5">
      {items.map((text) => (
        <button key={text} type="button" onClick={() => onPick(text)} className="rounded-full border border-border-strong px-3 py-1 text-caption font-medium hover:bg-accent">{text}</button>
      ))}
    </div>
  );
}

// Clic, clic droit, touche Menu ou Maj+F10 : le menu s'ouvre là où on a cliqué.
type Open = (x: number, y: number, el: HTMLElement) => void;
const opens = (open: Open) => ({
  onClick: (e: React.MouseEvent<HTMLElement>) => open(e.clientX, e.clientY, e.currentTarget),
  onContextMenu: (e: React.MouseEvent<HTMLElement>) => {
    e.preventDefault();
    open(e.clientX, e.clientY, e.currentTarget);
  },
  onKeyDown: (e: React.KeyboardEvent<HTMLElement>) => {
    if (e.key !== "ContextMenu" && !(e.shiftKey && e.key === "F10")) return;
    e.preventDefault();
    const box = e.currentTarget.getBoundingClientRect();
    open(box.left + 40, box.bottom, e.currentTarget);
  },
});

function Mail({ mail, onMenu }: { mail: MailItem; onMenu: (mail: MailItem, x: number, y: number, el: HTMLElement) => void }) {
  return (
    <li className="relative">
      <button
        type="button"
        {...opens((x, y, el) => onMenu(mail, x, y, el))}
        className="grid w-full grid-cols-[30px_1fr_auto] items-center gap-x-3 gap-y-0.5 px-4 py-2 text-left hover:bg-accent/40"
      >
        {mail.unread && <span className="absolute left-1.5 top-1/2 size-1.5 -translate-y-1/2 rounded-full bg-brand" aria-label={t("Non lu")} />}
        <span className="row-span-2 grid size-[30px] place-items-center rounded-full text-caption font-semibold text-black" style={{ background: tint(mail.address || mail.from) }} aria-hidden>
          {[...mail.from][0]?.toUpperCase()}
        </span>
        <span className="flex min-w-0 items-baseline gap-2 max-sm:flex-col max-sm:gap-0">
          <span className={cn("shrink-0 truncate max-sm:max-w-full", mail.unread === false ? "font-medium text-ink-2" : "font-semibold")}>{mail.from}</span>
          <span className={cn("min-w-0 truncate max-sm:max-w-full", mail.unread === false && "text-ink-2")}>{mail.subject}</span>
        </span>
        <span className="row-span-2 flex flex-col items-end gap-1 whitespace-nowrap text-caption text-ink-3">
          {when(mail.date)}
          <span className="flex gap-1">
            {mail.code && <span className="rounded-[6px] bg-[color-mix(in_oklab,var(--chart-1)_28%,transparent)] px-1.5 font-mono text-micro tracking-wider text-foreground">{mail.code}</span>}
            {mail.amount && <span className="rounded-[6px] bg-warning/15 px-1.5 text-micro font-medium text-warning">{mail.amount}</span>}
            {!!mail.attachments && <span className="flex items-center gap-0.5 rounded-[6px] bg-muted px-1.5 text-micro text-ink-2"><Paperclip size={10} aria-hidden />{mail.attachments}</span>}
          </span>
        </span>
        <span className="col-start-2 min-w-0 truncate text-caption text-ink-3 max-sm:hidden">{cleanPreview(mail.preview)}</span>
      </button>
    </li>
  );
}

export function MailCard({ mails, onPick }: { mails: Mails; onPick?: (text: string) => void }) {
  const [closed, setClosed] = useState<Record<string, boolean>>({ news: true });
  const [menu, setMenu] = useState<{ mail: MailItem; x: number; y: number; returnFocus: HTMLElement } | null>(null);
  const toast = useToast();
  // Un clic sur un mail : on demande au Pok de s'en occuper, comme si on l'avait écrit.
  const actions = (mail: MailItem): MenuItem[] => {
    const about = `${mail.from} « ${mail.subject} »`;
    const ask = (text: string) => onPick?.(text);
    return [
      ...(mail.code ? [{ label: t("Copier le code {0}", mail.code), icon: Copy, onSelect: async () => (await copyText(mail.code)) && toast(t("Code copié"), { detail: mail.code }) }] : []),
      ...(onPick
        ? [
            { label: t("Résume-moi ce mail"), icon: Sparkles, onSelect: () => ask(t("Résume-moi le mail de {0}", about)) },
            { label: t("Lis-le en entier"), icon: MailOpen, onSelect: () => ask(t("Lis-moi le mail de {0} en entier", about)) },
            ...(mail.group === "news" ? [] : [{ label: t("Prépare une réponse"), icon: Reply, onSelect: () => ask(t("Prépare une réponse au mail de {0}", about)) }]),
            { label: t("Les autres mails de {0}", mail.from), icon: Search, onSelect: () => ask(t("Montre-moi les autres mails de {0}", mail.address || mail.from)) },
          ]
        : []),
      ...(mail.address ? ["separator" as const, { label: t("Copier l’adresse"), icon: AtSign, onSelect: async () => (await copyText(mail.address)) && toast(t("Adresse copiée"), { detail: mail.address }) }] : []),
    ];
  };
  const items = mails.items ?? [];
  const unread = items.filter((m) => m.unread).length;
  const count = (group: string) => items.filter((m) => m.group === group).length;
  const oldest = items.reduce((min, m) => (m.date && m.date < min ? m.date : min), Date.now());
  const chips = [
    ...(unread ? [{ text: t("{0} non lus", unread), hot: true }] : []),
    ...(count("codes") ? [{ text: count("codes") > 1 ? t("{0} codes", count("codes")) : t("1 code") }] : []),
    ...(count("bills") ? [{ text: count("bills") > 1 ? t("{0} factures ou commandes", count("bills")) : t("1 facture ou commande") }] : []),
  ];
  const title = mails.query ? t("Mails · « {0} »", mails.query) : t("Boîte de réception");
  const detail = items.length < mails.total ? t("{0} mails sur {1}", items.length, mails.total) : t("{0} mails depuis {1}", items.length, when(oldest));
  const todo = items.filter((m) => m.group === "todo");
  return (
    <figure className="my-1.5 w-full overflow-hidden rounded-card border border-border bg-surface" style={{ animation: "fade-up 320ms var(--ease-out) both" }}>
      <Head title={title} detail={detail} chips={chips} />
      {GROUPS.filter((g) => count(g.id)).map((g) => (
        <section key={g.id} className="border-t border-border py-1">
          <button type="button" onClick={() => setClosed({ ...closed, [g.id]: !closed[g.id] })} aria-expanded={!closed[g.id]} className="flex w-full items-center gap-2 px-4 pb-1 pt-2 text-micro font-semibold uppercase tracking-wide text-ink-3 hover:text-foreground">
            {g.label} <span className="font-medium normal-case tracking-normal">· {count(g.id)}</span>
            <ChevronDown size={13} className={cn("ml-auto transition-transform", closed[g.id] && "-rotate-90")} aria-hidden />
          </button>
          {!closed[g.id] && <ul>{items.filter((m) => m.group === g.id).map((m) => <Mail key={m.id || `${m.from}${m.date}`} mail={m} onMenu={(mail, x, y, el) => setMenu({ mail, x, y, returnFocus: el })} />)}</ul>}
        </section>
      ))}
      <ContextMenu point={menu} label={menu ? menu.mail.subject : undefined} items={menu ? actions(menu.mail) : []} onClose={() => setMenu(null)} />
      <Suggestions
        onPick={onPick}
        items={[
          ...(todo.length > 1 ? [t("Résume-moi les mails à traiter")] : []),
          ...(mails.total > items.length ? [t("Montre-moi les mails plus anciens")] : []),
        ]}
      />
    </figure>
  );
}

type Event = { title: string; start: string; end?: string; allDay?: boolean; location?: string };
type Timed = Event & { from: number; to: number; clash?: string };

const DAY_START = 8;
const minutes = (ms: number) => Math.round(ms / 60000);
function duration(ms: number) {
  const m = minutes(ms);
  const h = Math.floor(m / 60);
  return h ? (m % 60 ? `${h} h ${String(m % 60).padStart(2, "0")}` : `${h} h`) : `${m} min`;
}
// « 2026-12-18 » est un jour local, pas minuit UTC.
const parse = (value: string) => (value.length === 10 ? new Date(`${value}T00:00:00`).getTime() : new Date(value).getTime());

function dayTitle(day: number) {
  const days = Math.round((startOfDay(day) - startOfDay(Date.now())) / 864e5);
  if (days === 1) return t("Demain") + " · " + new Date(day).toLocaleDateString(language(), { weekday: "long", day: "numeric", month: "long" });
  return dayLabel(day);
}

type Pick = { event?: Timed; free?: { from: number; to: number } };
type DayMenu = (pick: Pick, x: number, y: number, el: HTMLElement) => void;

function Day({ day, events, full, onMenu }: { day: number; events: Event[]; full: boolean; onMenu: DayMenu }) {
  const allDay = events.filter((e) => e.allDay);
  const timed: Timed[] = events.filter((e) => !e.allDay).map((e) => {
    const from = parse(e.start);
    return { ...e, from, to: e.end ? Math.max(parse(e.end), from) : from + 3600e3 };
  });
  // Deux rendez-vous qui se chevauchent.
  for (const a of timed) a.clash = timed.find((b) => b !== a && b.from < a.to && a.from < b.to)?.title;
  // Les trous d'au moins une heure entre deux rendez-vous, à partir de 8 h.
  const rows: ({ kind: "event"; event: Timed } | { kind: "free"; from: number; to: number })[] = [];
  let cursor = new Date(day).setHours(DAY_START, 0, 0, 0);
  for (const event of timed) {
    if (full && rows.length && event.from - cursor >= 3600e3) rows.push({ kind: "free", from: cursor, to: event.from });
    rows.push({ kind: "event", event });
    cursor = Math.max(cursor, event.to);
  }
  const now = Date.now();
  const nowAt = startOfDay(now) === startOfDay(day) ? rows.findIndex((r) => (r.kind === "event" ? r.event.from : r.from) > now) : -1;
  return (
    <div className="px-4 pb-3">
      {!full && <div className="pb-1 pt-2 text-caption font-semibold">{dayTitle(day)}</div>}
      {allDay.length > 0 && (
        <div className="mb-1.5 flex flex-wrap gap-1.5">
          {allDay.map((e, i) => {
            const from = parse(e.start);
            return <button type="button" key={i} {...opens((x, y, el) => onMenu({ event: { ...e, from, to: from } }, x, y, el))} className="rounded-full px-2.5 py-0.5 text-caption font-medium hover:brightness-125" style={{ background: `color-mix(in oklab, ${tint(e.title)} 16%, transparent)` }}>{e.title}</button>;
          })}
        </div>
      )}
      {rows.map((row, i) => (
        <div key={i}>
          {i === nowAt && <div className="my-0.5 flex items-center gap-2 text-micro font-semibold text-brand-text after:h-[1.5px] after:flex-1 after:bg-brand">{t("Maintenant")}</div>}
          {row.kind === "free" ? (
            <div className="grid grid-cols-[46px_14px_1fr] gap-x-2.5">
              <span className="pt-1.5 text-right text-caption tabular-nums text-ink-3">{clock(row.from)}</span>
              <span className="relative before:absolute before:inset-y-0 before:left-1.5 before:w-0.5 before:bg-border" />
              <button type="button" {...opens((x, y, el) => onMenu({ free: { from: row.from, to: row.to } }, x, y, el))} className="my-1 rounded-[10px] border border-dashed border-border-strong px-3 py-1.5 text-left text-caption text-ink-3 hover:bg-accent/40">{t("Libre · {0}", duration(row.to - row.from))}</button>
            </div>
          ) : (
            <div className="grid grid-cols-[46px_14px_1fr] gap-x-2.5" style={{ "--c": row.event.clash ? "var(--destructive)" : tint(row.event.title) } as React.CSSProperties}>
              <span className="pt-2.5 text-right text-caption tabular-nums text-ink-3">{clock(row.event.from)}</span>
              <span className="relative before:absolute before:inset-y-0 before:left-1.5 before:w-0.5 before:bg-border">
                <i className="absolute left-0.5 top-3.5 size-2.5 rounded-full bg-[var(--c)] shadow-[0_0_0_3px_var(--surface)]" />
              </span>
              <button type="button" {...opens((x, y, el) => onMenu({ event: row.event }, x, y, el))} className={cn("my-1 rounded-[10px] border-l-[3px] border-[var(--c)] bg-[color-mix(in_oklab,var(--c)_13%,transparent)] px-3 py-2 text-left hover:bg-[color-mix(in_oklab,var(--c)_20%,transparent)]", row.event.clash && "ring-1 ring-destructive/50", row.event.to < now && "opacity-55")}>
                <div className="font-semibold">{row.event.title}</div>
                <div className="text-caption text-ink-2">
                  {clock(row.event.from)} – {clock(row.event.to)}
                  {row.event.location && ` · ${row.event.location}`}
                </div>
                {row.event.clash && <div className="mt-1 flex items-center gap-1 text-micro text-destructive"><TriangleAlert size={11} aria-hidden />{t("Même heure que « {0} »", row.event.clash)}</div>}
              </button>
            </div>
          )}
        </div>
      ))}
      {!timed.length && !allDay.length && <p className="py-2 text-caption text-ink-3">{t("Rien de prévu.")}</p>}
    </div>
  );
}

// « vendredi 18 décembre à 14:00 », pour que le Pok retrouve l'événement.
const at = (time: number, allDay = false) => {
  const day = new Date(time).toLocaleDateString(language(), { weekday: "long", day: "numeric", month: "long" });
  return allDay ? day : t("{0} à {1}", day, clock(time));
};

export function AgendaCard({ agenda, onPick }: { agenda: { events: Event[] }; onPick?: (text: string) => void }) {
  const [menu, setMenu] = useState<Pick & { x: number; y: number; returnFocus: HTMLElement } | null>(null);
  const toast = useToast();
  const actions = ({ event, free }: Pick): MenuItem[] => {
    const ask = (text: string) => onPick?.(text);
    if (free) {
      const span = t("{0} – {1}", at(free.from), clock(free.to));
      return onPick ? [{ label: t("Bloque ce créneau"), icon: CalendarPlus, onSelect: () => ask(t("Ajoute un événement dans mon agenda {0}. Demande-moi le titre.", span)) }] : [];
    }
    const about = t("« {0} » ({1})", event.title, at(event.from, event.allDay));
    const time = event.allDay ? at(event.from, true) : t("{0} – {1}", at(event.from), clock(event.to));
    return [
      ...(onPick
        ? [
            { label: t("Prépare-moi pour ça"), icon: Sparkles, onSelect: () => ask(t("Prépare-moi pour {0} : ce qu'il faut savoir, apporter ou relire.", about)) },
            ...(event.allDay ? [] : [{ label: t("Rappelle-le-moi avant"), icon: AlarmClock, onSelect: () => ask(t("Rappelle-moi {0} 15 minutes avant.", about)) }]),
            { label: t("Déplace-le"), icon: CalendarClock, onSelect: () => ask(t("Je veux déplacer {0}. Propose-moi un autre créneau libre.", about)) },
            { label: t("Annule-le"), icon: CalendarX, danger: true, onSelect: () => ask(t("Annule {0} dans mon agenda.", about)) },
            ...(event.location ? [{ label: t("Comment j'y vais ?"), icon: MapPin, onSelect: () => ask(t("Comment aller à {0} pour {1} ?", event.location, about)) }] : []),
            "separator" as const,
          ]
        : []),
      { label: t("Copier"), icon: Copy, onSelect: async () => (await copyText([event.title, time, event.location].filter(Boolean).join("\n"))) && toast(t("Copié"), { detail: event.title }) },
    ];
  };
  const events = agenda.events ?? [];
  const byDay = new Map<number, Event[]>();
  for (const e of events) {
    const day = startOfDay(parse(e.start));
    if (Number.isNaN(day)) continue;
    byDay.set(day, [...(byDay.get(day) ?? []), e]);
  }
  const days = [...byDay.keys()].sort((a, b) => a - b).slice(0, 7);
  if (!days.length) return null;
  const single = days.length === 1;
  const timed = events.filter((e) => !e.allDay);
  const clashes = new Set<string>();
  for (const day of days) {
    const list = byDay.get(day).filter((e) => !e.allDay).map((e) => ({ from: parse(e.start), to: e.end ? parse(e.end) : parse(e.start) + 3600e3, title: e.title }));
    for (const a of list) if (list.some((b) => b !== a && b.from < a.to && a.from < b.to)) clashes.add(`${day}${a.title}`);
  }
  const first = timed[0];
  const last = timed.at(-1);
  const detail = single
    ? [t("{0} événements", events.length), first && t("premier à {0}", clock(parse(first.start))), last && t("fini à {0}", clock(parse(last.end ?? last.start)))].filter(Boolean).join(" · ")
    : t("{0} événements sur {1} jours", events.length, days.length);
  return (
    <figure className="my-1.5 w-full overflow-hidden rounded-card border border-border bg-surface" style={{ animation: "fade-up 320ms var(--ease-out) both" }}>
      <Head title={single ? dayTitle(days[0]) : t("Agenda")} detail={detail} chips={clashes.size ? [{ text: Math.ceil(clashes.size / 2) > 1 ? t("{0} conflits", Math.ceil(clashes.size / 2)) : t("1 conflit"), hot: true }] : []} />
      <div className={cn(!single && "divide-y divide-border border-t border-border")}>
        {days.map((day) => <Day key={day} day={day} events={byDay.get(day)} full={single} onMenu={(pick, x, y, el) => setMenu({ ...pick, x, y, returnFocus: el })} />)}
      </div>
      <ContextMenu point={menu} label={menu ? (menu.event?.title ?? t("Libre")) : undefined} items={menu ? actions(menu) : []} onClose={() => setMenu(null)} />
      <Suggestions onPick={onPick} items={clashes.size ? [t("Aide-moi à régler les conflits")] : []} />
    </figure>
  );
}
