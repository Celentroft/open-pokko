"use client";

import { useEffect, useState } from "react";
import { AlarmClock, AtSign, CalendarClock, CalendarPlus, CalendarX, ChevronDown, Copy, MailOpen, MapPin, Paperclip, Plus, Reply, Search, Sparkles, TriangleAlert } from "lucide-react";
import { copyText, useToast } from "@/components/ui/feedback";
import { ContextMenu, type MenuItem } from "@/components/ui/menu";
import { cleanPreview } from "@/lib/server/result-views";
import { clock, dayLabel, shortDate } from "@/lib/format";
import { language, t } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { useTween } from "@/lib/use-tween";

// Les cartes que montrent d'eux-mêmes les outils de mails et d'agenda (lib/server/result-views.ts).
// Un bouton envoie la demande au Pok, comme si l'utilisateur l'avait écrite.

type MailItem = { id: string; from: string; address: string; subject: string; date: number; preview: string; group: "todo" | "codes" | "bills" | "news"; unread?: boolean; attachments?: number; code?: string; amount?: string; account?: string };
type Mails = { query: string; total: number; items: MailItem[] };

const GROUPS = [
  { id: "todo", label: t("À traiter") },
  { id: "codes", label: t("Codes & sécurité") },
  { id: "bills", label: t("Factures & commandes") },
  { id: "news", label: t("Newsletters & pubs") },
] as const;

const TINTS = ["#60A5FA", "#4ADE80", "#C084FC", "#FBBF24", "#FB923C", "#2DD4BF", "#F472B6"];
export const tint = (text: string) => TINTS[[...text].reduce((sum, c) => sum + c.charCodeAt(0), 0) % TINTS.length];
const startOfDay = (time: number) => new Date(time).setHours(0, 0, 0, 0);

// « 9:42 » aujourd'hui, « hier », puis la date.
function when(time: number) {
  if (!time) return "";
  const days = Math.round((startOfDay(Date.now()) - startOfDay(time)) / 864e5);
  return days === 0 ? clock(time) : days === 1 ? t("hier") : shortDate(time);
}

// Un bloc qui s'ouvre et se ferme en glissant (la hauteur suit le contenu).
function Expand({ open, children }: { open: boolean; children: React.ReactNode }) {
  return (
    <div className="grid transition-[grid-template-rows,opacity] duration-300 ease-out" style={{ gridTemplateRows: open ? "1fr" : "0fr", opacity: open ? 1 : 0 }} inert={!open}>
      <div className="min-h-0 overflow-hidden">{children}</div>
    </div>
  );
}

// Les actions d'un élément, en pastilles sous lui (le menu du clic droit les a aussi).
function Actions({ items }: { items: MenuItem[] }) {
  const buttons = items.filter((i): i is Extract<MenuItem, { onSelect: () => void }> => typeof i === "object" && "onSelect" in i);
  if (!buttons.length) return null;
  return (
    <div className="mt-2 flex flex-wrap gap-1.5">
      {buttons.map((a, i) => {
        const Icon = a.icon;
        return (
          <button
            key={i}
            type="button"
            onClick={a.onSelect}
            className={cn("tap card-rise inline-flex items-center gap-1.5 rounded-full border border-border-strong bg-surface px-2.5 py-1 text-caption font-medium transition-[background-color,transform] hover:bg-accent active:scale-95", a.danger && "text-destructive")}
            style={{ animationDelay: `${i * 40}ms` }}
          >
            {Icon && <Icon size={12} aria-hidden />}
            {a.label}
          </button>
        );
      })}
    </div>
  );
}

// Le clic simple ouvre l'élément ; le clic droit et la touche Menu, le menu.
const menuKeys = (open: Open) => ({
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

// L'heure qu'il est, remise à jour toutes les 30 secondes.
function useNow() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, []);
  return now;
}

function Count({ value }: { value: number }) {
  return <>{Math.round(useTween(value))}</>;
}

type Chip = { id?: string; text: React.ReactNode; hot?: boolean };
function Head({ title, detail, chips, active, onChip }: { title: string; detail?: React.ReactNode; chips?: Chip[]; active?: string | null; onChip?: (id: string) => void }) {
  return (
    <div className="flex flex-wrap items-start gap-x-3 gap-y-1.5 px-4 pb-2.5 pt-3.5">
      <div className="min-w-0 flex-1 basis-44">
        <div className="text-ui font-semibold">{title}</div>
        {detail && <div className="text-caption text-ink-3">{detail}</div>}
      </div>
      {!!chips?.length && (
        <div className="flex flex-wrap gap-1.5">
          {chips.map((c, i) => {
            const on = !!c.id && active === c.id;
            const look = cn("tap whitespace-nowrap rounded-full px-2 py-0.5 text-micro font-medium transition-[background-color,color,box-shadow,transform]", on ? "bg-foreground text-background" : c.hot ? "bg-accent-tint text-brand-text" : "bg-muted text-ink-2");
            return c.id && onChip ? (
              <button key={i} type="button" aria-pressed={on} onClick={() => onChip(c.id)} className={cn(look, "hover:ring-1 hover:ring-border-strong active:scale-95")}>{c.text}</button>
            ) : (
              <span key={i} className={look}>{c.text}</span>
            );
          })}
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
        <button key={text} type="button" onClick={() => onPick(text)} className="tap rounded-full border border-border-strong px-3 py-1 text-caption font-medium transition-transform hover:bg-accent active:scale-95">{text}</button>
      ))}
    </div>
  );
}

// Clic droit, touche Menu ou Maj+F10 : le menu s'ouvre là où on a cliqué.
type Open = (x: number, y: number, el: HTMLElement) => void;

function Mail({ mail, index, open, onToggle, onMenu, actions }: { mail: MailItem; index: number; open: boolean; onToggle: () => void; onMenu: (mail: MailItem, x: number, y: number, el: HTMLElement) => void; actions: MenuItem[] }) {
  const preview = cleanPreview(mail.preview);
  return (
    <li className={cn("card-rise relative transition-colors", open && "bg-accent/30")} style={{ animationDelay: `${Math.min(index, 10) * 35}ms` }}>
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        {...menuKeys((x, y, el) => onMenu(mail, x, y, el))}
        className="group grid w-full grid-cols-[30px_1fr_auto] items-center gap-x-3 gap-y-0.5 px-4 py-2 text-left transition-colors hover:bg-accent/40"
      >
        {mail.unread && <span className="absolute left-1.5 top-[22px] size-1.5 rounded-full bg-brand" aria-label={t("Non lu")} />}
        <span className="row-span-2 grid size-[30px] place-items-center rounded-full text-caption font-semibold text-black transition-transform duration-200 group-hover:scale-110" style={{ background: tint(mail.address || mail.from) }} aria-hidden>
          {[...mail.from][0]?.toUpperCase()}
        </span>
        <span className="flex min-w-0 items-baseline gap-2 max-sm:flex-col max-sm:gap-0">
          <span className={cn("shrink-0 truncate max-sm:max-w-full", mail.unread === false ? "font-medium text-ink-2" : "font-semibold")}>{mail.from}</span>
          <span className={cn("min-w-0 truncate max-sm:max-w-full", mail.unread === false && "text-ink-2")}>{mail.subject}</span>
        </span>
        <span className="row-span-2 flex flex-col items-end gap-1 whitespace-nowrap text-caption text-ink-3">
          <span className="flex items-center gap-1">
            {when(mail.date)}
            <ChevronDown size={12} className={cn("transition-transform duration-300", open ? "rotate-180" : "mouse:opacity-0 mouse:group-hover:opacity-100")} aria-hidden />
          </span>
          <span className="flex gap-1">
            {mail.account && <span title={mail.account} className="max-w-28 truncate rounded-[6px] bg-muted px-1.5 text-micro text-ink-2 max-sm:hidden">{mail.account}</span>}
            {mail.code && <span className="rounded-[6px] bg-[color-mix(in_oklab,var(--chart-1)_28%,transparent)] px-1.5 font-mono text-micro tracking-wider text-foreground">{mail.code}</span>}
            {mail.amount && <span className="rounded-[6px] bg-warning/15 px-1.5 text-micro font-medium text-warning">{mail.amount}</span>}
            {!!mail.attachments && <span className="flex items-center gap-0.5 rounded-[6px] bg-muted px-1.5 text-micro text-ink-2"><Paperclip size={10} aria-hidden />{mail.attachments}</span>}
          </span>
        </span>
        <span className={cn("col-start-2 min-w-0 truncate text-caption text-ink-3 transition-opacity max-sm:hidden", open && "opacity-0")}>{preview}</span>
      </button>
      <Expand open={open}>
        <div className="px-4 pb-3 pl-[58px]">
          {preview && <p className="text-caption leading-relaxed text-ink-2">{preview}</p>}
          <p className="mt-1 text-micro text-ink-3">{[mail.address, mail.account && t("reçu sur {0}", mail.account), mail.date && new Date(mail.date).toLocaleString(language(), { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" })].filter(Boolean).join(" · ")}</p>
          {open && <Actions items={actions} />}
        </div>
      </Expand>
    </li>
  );
}

export function MailCard({ mails, onPick }: { mails: Mails; onPick?: (text: string) => void }) {
  const [closed, setClosed] = useState<Record<string, boolean>>({ news: true });
  const [menu, setMenu] = useState<{ mail: MailItem; x: number; y: number; returnFocus: HTMLElement } | null>(null);
  const toast = useToast();
  // Un clic sur un mail : on demande au Pok de s'en occuper, comme si on l'avait écrit.
  const actions = (mail: MailItem): MenuItem[] => {
    const about = t("{0} « {1} »", mail.from, mail.subject);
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
  const [filter, setFilter] = useState<string | null>(null);
  const [opened, setOpened] = useState<string | null>(null);
  const all = mails.items ?? [];
  const key = (m: MailItem) => m.id || `${m.from}${m.date}`;
  const unread = all.filter((m) => m.unread).length;
  const count = (group: string, list = all) => list.filter((m) => m.group === group).length;
  // Une pastille du haut filtre la liste : non lus, codes, factures.
  const items = all.filter((m) => !filter || (filter === "unread" ? m.unread : m.group === filter));
  const oldest = all.reduce((min, m) => (m.date && m.date < min ? m.date : min), Date.now());
  const chips: Chip[] = [
    ...(unread ? [{ id: "unread", text: unread > 1 ? <>{<Count value={unread} />} {t("non lus")}</> : t("1 non lu"), hot: true }] : []),
    ...(count("codes") ? [{ id: "codes", text: count("codes") > 1 ? t("{0} codes", count("codes")) : t("1 code") }] : []),
    ...(count("bills") ? [{ id: "bills", text: count("bills") > 1 ? t("{0} factures ou commandes", count("bills")) : t("1 facture ou commande") }] : []),
  ];
  const title = mails.query ? t("Mails · « {0} »", mails.query) : t("Boîte de réception");
  const detail = all.length < mails.total ? t("{0} mails sur {1}", all.length, mails.total) : t("{0} mails depuis {1}", all.length, when(oldest));
  const todo = all.filter((m) => m.group === "todo");
  let index = 0;
  return (
    <figure className="my-1.5 w-full overflow-hidden rounded-card border border-border bg-surface" style={{ animation: "fade-up 320ms var(--ease-out) both" }}>
      <Head title={title} detail={detail} chips={chips} active={filter} onChip={(id) => setFilter(filter === id ? null : id)} />
      {GROUPS.filter((g) => count(g.id, items)).map((g) => {
        // Un filtre ouvre tout ce qu'il montre, même les newsletters.
        const open = !!filter || !closed[g.id];
        return (
          <section key={`${filter}${g.id}`} className="border-t border-border py-1">
            <button type="button" onClick={() => setClosed({ ...closed, [g.id]: !closed[g.id] })} aria-expanded={open} className="flex w-full items-center gap-2 px-4 pb-1 pt-2 touch:py-2.5 text-micro font-semibold uppercase tracking-wide text-ink-3 transition-colors hover:text-foreground">
              {g.label} <span className="font-medium normal-case tracking-normal">· {count(g.id, items)}</span>
              <ChevronDown size={13} className={cn("ml-auto transition-transform duration-300", !open && "-rotate-90")} aria-hidden />
            </button>
            <Expand open={open}>
              <ul>
                {items.filter((m) => m.group === g.id).map((m) => (
                  <Mail
                    key={key(m)}
                    mail={m}
                    index={open ? index++ : 0}
                    open={opened === key(m)}
                    onToggle={() => setOpened(opened === key(m) ? null : key(m))}
                    onMenu={(mail, x, y, el) => setMenu({ mail, x, y, returnFocus: el })}
                    actions={actions(m)}
                  />
                ))}
              </ul>
            </Expand>
          </section>
        );
      })}
      <ContextMenu point={menu} label={menu ? menu.mail.subject : undefined} items={menu ? actions(menu.mail) : []} onClose={() => setMenu(null)} />
      <Suggestions
        onPick={onPick}
        items={[
          ...(todo.length > 1 ? [t("Résume-moi les mails à traiter")] : []),
          ...(mails.total > all.length ? [t("Montre-moi les mails plus anciens")] : []),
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

// « dans 25 min », « dans 2 h 10 ».
const soon = (ms: number) => t("dans {0}", duration(ms));

function Day({ day, events, full, onMenu, opened, onOpen, actions }: { day: number; events: Event[]; full: boolean; onMenu: DayMenu; opened: string | null; onOpen: (id: string | null) => void; actions: (pick: Pick) => MenuItem[] }) {
  const now = useNow();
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
  const today = startOfDay(now) === startOfDay(day);
  const nowAt = today ? rows.findIndex((r) => (r.kind === "event" ? r.event.from : r.from) > now) : -1;
  // Le prochain rendez-vous d'aujourd'hui, s'il approche.
  const next = today ? timed.find((e) => e.from > now && e.from - now < 3 * 3600e3) : null;
  const toggle = (id: string) => onOpen(opened === id ? null : id);
  return (
    <div className="px-4 pb-3">
      {!full && <div className="pb-1 pt-2 text-caption font-semibold">{dayTitle(day)}</div>}
      {allDay.length > 0 && (
        <div className="mb-1.5 flex flex-wrap gap-1.5">
          {allDay.map((e, i) => {
            const from = parse(e.start);
            const id = `all${i}${e.title}`;
            return (
              <button
                type="button"
                key={i}
                onClick={() => toggle(id)}
                aria-expanded={opened === id}
                {...menuKeys((x, y, el) => onMenu({ event: { ...e, from, to: from } }, x, y, el))}
                className={cn("card-rise rounded-full px-2.5 py-0.5 text-caption font-medium transition-[filter,transform] hover:brightness-125 active:scale-95", opened === id && "ring-1 ring-border-strong")}
                style={{ background: `color-mix(in oklab, ${tint(e.title)} 16%, transparent)`, animationDelay: `${i * 40}ms` }}
              >
                {e.title}
              </button>
            );
          })}
          {allDay.map((e, i) => {
            const id = `all${i}${e.title}`;
            const from = parse(e.start);
            return opened === id ? <div key={id} className="w-full"><Actions items={actions({ event: { ...e, from, to: from } })} /></div> : null;
          })}
        </div>
      )}
      {rows.map((row, i) => {
        const delay = { animationDelay: `${Math.min(i, 10) * 45}ms` };
        return (
          <div key={i} className="card-rise" style={delay}>
            {i === nowAt && (
              <div className="my-0.5 flex items-center gap-2 text-micro font-semibold text-brand-text after:h-[1.5px] after:flex-1 after:bg-brand">
                <span className="relative flex size-2"><span className="absolute inset-0 animate-ping rounded-full bg-brand opacity-60" /><span className="relative size-2 rounded-full bg-brand" /></span>
                {t("Maintenant")}
                {next && <span className="font-medium text-ink-3">· {t("« {0} » {1}", next.title, soon(next.from - now))}</span>}
              </div>
            )}
            {row.kind === "free" ? (
              <div className="grid grid-cols-[46px_14px_1fr] gap-x-2.5">
                <span className="pt-1.5 text-right text-caption tabular-nums text-ink-3">{clock(row.from)}</span>
                <span className="relative before:absolute before:inset-y-0 before:left-1.5 before:w-0.5 before:bg-border" />
                <div>
                  <button
                    type="button"
                    onClick={() => toggle(`free${row.from}`)}
                    aria-expanded={opened === `free${row.from}`}
                    {...menuKeys((x, y, el) => onMenu({ free: { from: row.from, to: row.to } }, x, y, el))}
                    className="group my-1 flex w-full items-center rounded-[10px] border border-dashed border-border-strong px-3 py-1.5 text-left text-caption text-ink-3 transition-colors hover:border-solid hover:bg-accent/40"
                  >
                    {t("Libre · {0}", duration(row.to - row.from))}
                    <span className="ml-auto inline-flex items-center gap-1 font-medium text-foreground transition-opacity mouse:opacity-0 mouse:group-hover:opacity-100"><Plus size={12} aria-hidden />{t("Bloquer")}</span>
                  </button>
                  <Expand open={opened === `free${row.from}`}>{opened === `free${row.from}` && <div className="pb-1"><Actions items={actions({ free: { from: row.from, to: row.to } })} /></div>}</Expand>
                </div>
              </div>
            ) : (
              <EventRow event={row.event} now={now} open={opened === `ev${row.event.from}${row.event.title}`} onToggle={() => toggle(`ev${row.event.from}${row.event.title}`)} onMenu={onMenu} actions={actions} />
            )}
          </div>
        );
      })}
      {!timed.length && !allDay.length && <p className="py-2 text-caption text-ink-3">{t("Rien de prévu.")}</p>}
    </div>
  );
}

function EventRow({ event, now, open, onToggle, onMenu, actions }: { event: Timed; now: number; open: boolean; onToggle: () => void; onMenu: DayMenu; actions: (pick: Pick) => MenuItem[] }) {
  const live = event.from <= now && now < event.to;
  const done = event.to <= now;
  const progress = live ? ((now - event.from) / (event.to - event.from)) * 100 : 0;
  return (
    <div className="grid grid-cols-[46px_14px_1fr] gap-x-2.5" style={{ "--c": event.clash ? "var(--destructive)" : tint(event.title) } as React.CSSProperties}>
      <span className="pt-2.5 text-right text-caption tabular-nums text-ink-3">{clock(event.from)}</span>
      <span className="relative before:absolute before:inset-y-0 before:left-1.5 before:w-0.5 before:bg-border">
        <i className={cn("absolute left-0.5 top-3.5 size-2.5 rounded-full bg-[var(--c)] shadow-[0_0_0_3px_var(--surface)]", live && "animate-pulse")} />
      </span>
      <div className="min-w-0">
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={open}
          {...menuKeys((x, y, el) => onMenu({ event }, x, y, el))}
          className={cn(
            "group relative my-1 w-full overflow-hidden rounded-[10px] border-l-[3px] border-[var(--c)] bg-[color-mix(in_oklab,var(--c)_13%,transparent)] px-3 py-2 text-left transition-[background-color,transform,opacity] hover:translate-x-0.5 hover:bg-[color-mix(in_oklab,var(--c)_20%,transparent)] active:scale-[0.99]",
            event.clash && "ring-1 ring-destructive/50",
            done && !open && "opacity-55",
            live && "ring-1 ring-[var(--c)]",
          )}
        >
          {/* Le temps déjà passé d'un rendez-vous en cours. */}
          {live && <span aria-hidden className="absolute inset-y-0 left-0 bg-[color-mix(in_oklab,var(--c)_14%,transparent)] transition-[width] duration-1000" style={{ width: `${progress}%` }} />}
          <div className="relative flex items-center gap-2 max-sm:flex-wrap max-sm:gap-y-1 max-sm:pr-5">
            <span className="min-w-0 flex-1 truncate font-semibold max-sm:basis-full">{event.title}</span>
            {live && <span className="shrink-0 rounded-full bg-[var(--c)] px-2 py-0.5 text-micro font-semibold text-black">{t("En cours · reste {0}", duration(event.to - now))}</span>}
            <ChevronDown size={13} className={cn("shrink-0 text-ink-3 max-sm:absolute max-sm:right-0 max-sm:top-1 transition-transform duration-300", open ? "rotate-180" : "mouse:opacity-0 mouse:group-hover:opacity-100")} aria-hidden />
          </div>
          <div className="relative text-caption text-ink-2">
            {clock(event.from)} – {clock(event.to)} · {duration(event.to - event.from)}
            {event.location && ` · ${event.location}`}
          </div>
          {event.clash && <div className="relative mt-1 flex items-center gap-1 text-micro text-destructive"><TriangleAlert size={11} aria-hidden />{t("Même heure que « {0} »", event.clash)}</div>}
        </button>
        <Expand open={open}>{open && <div className="pb-1.5"><Actions items={actions({ event })} /></div>}</Expand>
      </div>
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
  const [opened, setOpened] = useState<string | null>(null);
  const events = agenda.events ?? [];
  const byDay = new Map<number, Event[]>();
  for (const e of events) {
    const day = startOfDay(parse(e.start));
    if (Number.isNaN(day)) continue;
    byDay.set(day, [...(byDay.get(day) ?? []), e]);
  }
  const days = [...byDay.keys()].sort((a, b) => a - b).slice(0, 7);
  const todayAt = days.indexOf(startOfDay(Date.now()));
  const [picked, setPicked] = useState(Math.max(0, todayAt));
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
  const day = days[Math.min(picked, days.length - 1)];
  const onMenu: DayMenu = (pick, x, y, el) => setMenu({ ...pick, x, y, returnFocus: el });
  return (
    <figure className="my-1.5 w-full overflow-hidden rounded-card border border-border bg-surface" style={{ animation: "fade-up 320ms var(--ease-out) both" }}>
      <Head title={single ? dayTitle(days[0]) : t("Agenda")} detail={detail} chips={clashes.size ? [{ text: Math.ceil(clashes.size / 2) > 1 ? t("{0} conflits", Math.ceil(clashes.size / 2)) : t("1 conflit"), hot: true }] : []} />
      {!single && (
        // Les jours en pastilles : on en choisit un, sa journée s'affiche en entier.
        <div className="flex gap-1.5 overflow-x-auto border-t border-border px-4 py-2.5 [scrollbar-width:none]" role="tablist">
          {days.map((d, i) => {
            const list = byDay.get(d);
            const on = d === day;
            return (
              <button
                key={d}
                type="button"
                role="tab"
                aria-selected={on}
                onClick={() => (setPicked(i), setOpened(null))}
                className={cn("card-rise flex min-w-[3.25rem] shrink-0 flex-col items-center gap-1 rounded-[12px] px-2 py-1.5 transition-[background-color,color,transform] active:scale-95", on ? "bg-foreground text-background" : "hover:bg-accent")}
                style={{ animationDelay: `${i * 40}ms` }}
              >
                <span className={cn("text-micro font-medium uppercase", on ? "text-background/70" : "text-ink-3")}>{new Date(d).toLocaleDateString(language(), { weekday: "short" }).replace(/\.$/, "")}</span>
                <span className="text-ui font-semibold tabular-nums leading-none">{new Date(d).getDate()}</span>
                <span className="flex h-1.5 gap-0.5">
                  {list.slice(0, 4).map((e, j) => <i key={j} className="size-1.5 rounded-full" style={{ background: clashes.has(`${d}${e.title}`) ? "var(--destructive)" : tint(e.title) }} />)}
                </span>
              </button>
            );
          })}
        </div>
      )}
      <div className={cn(!single && "border-t border-border")}>
        {!single && <div className="px-4 pt-2.5 text-caption font-semibold">{dayTitle(day)}</div>}
        <Day key={day} day={day} events={byDay.get(day)} full onMenu={onMenu} opened={opened} onOpen={setOpened} actions={actions} />
      </div>
      <ContextMenu point={menu} label={menu ? (menu.event?.title ?? t("Libre")) : undefined} items={menu ? actions(menu) : []} onClose={() => setMenu(null)} />
      <Suggestions onPick={onPick} items={clashes.size ? [t("Aide-moi à régler les conflits")] : []} />
    </figure>
  );
}
