"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Activity, CalendarClock, ChevronDown, ChevronRight, ChevronUp, Folder, HousePlug, Laptop, LayoutGrid, Library, LogOut, MessagesSquare, Monitor, Moon, Pin, Plug, Plus, Search, Settings, Store, Sun, Swords, UsersRound, Workflow, X } from "lucide-react";
import { AgentAvatar, AvatarCluster } from "@/components/agents/agent-avatar";
import { AskBar, NowCards, Scene, hello } from "@/components/app/home-scene";
import { LogoMark } from "@/components/brand/logo";
import { Wordmark } from "@/components/brand/pok";
import { UserAvatar } from "@/components/settings/user-avatar";
import { Plans } from "@/components/team/plans";
import { Talks } from "@/components/team/talks";
import { Button } from "@/components/ui/button";
import { Menu } from "@/components/ui/menu";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { Tip } from "@/components/ui/tip";
import { AGENT_TYPES } from "@/lib/agents";
import { clock, dayLabel, excerpt, shortDate } from "@/lib/format";
import { store, useMedia, usePins } from "@/lib/hooks";
import { groupView } from "@/lib/routes";
import { agentStatus, lastFailed } from "@/lib/status";
import { isDark } from "@/lib/theme";
import { cn } from "@/lib/utils";
import { t } from "@/lib/i18n";

export const THEME_MODES = [
  { id: "light", label: t("Clair"), icon: Sun },
  { id: "dark", label: t("Sombre"), icon: Moon },
  { id: "system", label: t("Système"), icon: Monitor },
];

export const QUICK = [
  { id: "agenda", label: t("Agenda"), icon: CalendarClock },
  { id: "documents", label: t("Bibliothèque"), icon: Library },
  { id: "mini-apps", label: t("Mini-apps"), icon: LayoutGrid },
  { id: "usage", label: t("Utilisation"), icon: Activity },
  { id: "arena", label: t("Arène"), icon: Swords },
  { id: "workflows", label: t("Workflows"), icon: Workflow },
  { id: "shop", label: t("Marketplace"), icon: Store },
  { id: "connectors", label: t("Apps"), icon: Plug, admin: true },
  { id: "computers", label: t("Ordinateurs"), icon: Laptop },
  { id: "house", label: t("La maison"), icon: HousePlug, admin: true },
];

// « ⌘K » sur Mac, « Ctrl K » ailleurs.
const SHORTCUT = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform) ? "⌘K" : "Ctrl K";
const normalize = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
const when = (time: number) => {
  const day = dayLabel(time);
  return day === t("Aujourd’hui") ? clock(time) : day === t("Hier") ? day : shortDate(time);
};

// Dernière réponse vue pour chaque Pok : au-delà, une pastille signale du nouveau.
function useSeen(view: string, last: Record<string, number>) {
  const [seen, setSeen] = useState<Record<string, number>>(() => store.get("pokko-seen", {}));
  useEffect(() => {
    setSeen((s) => {
      const next = { ...s };
      // Un Pok découvert à l'instant n'a rien de « nouveau ».
      for (const [id, message] of Object.entries(last)) if (id === view || next[id] === undefined) next[id] = message;
      if (Object.keys(next).every((id) => next[id] === s[id])) return s;
      store.set("pokko-seen", next);
      return next;
    });
  }, [view, last]);
  return (id: string) => id !== view && seen[id] !== undefined && (last[id] ?? 0) > seen[id];
}

const ROW = "flex w-full items-center gap-3 rounded-control px-2.5 py-2 text-left outline-offset-[-2px] transition-colors duration-100 hover:bg-accent aria-[current=page]:bg-active";

function Row({ active, avatar, name, role, time, preview, live, dot, pinned, onClick, wide }: { active: boolean; pinned?: boolean; avatar: React.ReactNode; name: string; role?: string; time?: string; preview: string; live?: boolean; dot?: { className: string; label: string } | null; onClick: () => void; wide?: boolean }) {
  if (wide) {
    return (
      <li>
        <button onClick={onClick} aria-current={active ? "page" : undefined} className="flex w-full items-center gap-3 rounded-[10px] px-2 py-2 text-left outline-offset-[-2px] transition-colors duration-100 hover:bg-accent/70 aria-[current=page]:bg-accent" data-roster>
          {avatar}
          <span className="min-w-0 flex-1">
            <span className="flex items-center gap-1.5">
              <span className="min-w-0 shrink truncate text-ui font-semibold">{name}</span>
              {role && <span className="shrink-0 truncate rounded-[5px] border border-border-strong px-1.5 text-[10.5px] font-medium leading-4 text-ink-2">{role}</span>}
              <span className="flex-1" />
              {pinned && <Pin size={11} role="img" aria-label={t("Épinglé")} className="shrink-0 text-ink-3" />}
              {time && <span className="shrink-0 text-micro tabular-nums text-ink-3">{time}</span>}
            </span>
            <span className="mt-0.5 flex items-center gap-2">
              <span className={cn("min-w-0 flex-1 truncate text-caption", live ? "text-foreground" : "text-ink-3")}>{preview}</span>
              {dot && <span role="img" aria-label={dot.label} title={dot.label} className={cn("size-2 shrink-0 rounded-full", dot.className)} />}
            </span>
          </span>
        </button>
      </li>
    );
  }
  return (
    <li>
      <button onClick={onClick} aria-current={active ? "page" : undefined} className={ROW} data-roster>
        {avatar}
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline gap-2">
            <span className="min-w-0 flex-1 truncate text-ui font-medium">{name}</span>
            {pinned && <Pin size={11} role="img" aria-label={t("Épinglé")} className="shrink-0 self-center text-ink-3" />}
            {time && <span className="shrink-0 text-micro tabular-nums text-ink-3">{time}</span>}
          </span>
          <span className="flex items-center gap-2">
            <span className={cn("min-w-0 flex-1 truncate text-caption", live ? "text-foreground" : "text-muted-foreground")}>{preview}</span>
            {dot && <span role="img" aria-label={dot.label} title={dot.label} className={cn("size-2 shrink-0 rounded-full", dot.className)} />}
          </span>
        </span>
      </button>
    </li>
  );
}

// Le roster : la bande, puis chaque Pok avec son état et son dernier message. C'est aussi l'accueil sur mobile.
export function Roster({ data, view, activity, pendingFor, onGo, onNew, onNewGroup, onSearch, onSettings, onTheme, onLogout, onAsk, onDecide, onChange, handsFreeSlot, className }: { onChange: () => Promise<void>; data: any; view: string; activity: Record<string, string | null>; pendingFor: (id: string) => number; onGo: (id: string) => void; onNew: () => void; onNewGroup: () => void; onSearch: () => void; onSettings: (tab: string) => void; onTheme: (mode: string) => void; onLogout: () => void; onAsk: (agent: any, text: string) => void; onDecide: (id: string, approve: boolean, args?: any) => Promise<void>; handsFreeSlot: (el: HTMLElement | null) => void; className?: string }) {
  const [query, setQuery] = useState("");
  const [only, setOnly] = useState<"all" | "unread">("all");
  const [closed, setClosed] = useState<Record<string, boolean>>(() => store.get("pokko-folders", {}));
  const fold = (id: string) => setClosed((c) => {
    const next = { ...c, [id]: !c[id] };
    store.set("pokko-folders", next);
    return next;
  });
  const [drawer, setDrawer] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const wide = useMedia("(min-width: 768px)");
  const pins = usePins();
  const { user } = data;
  const agents = useMemo(() => [...data.agents, ...data.shared], [data.agents, data.shared]);
  // Vrai dans l'application de bureau.
  const [inNest, setInNest] = useState(false);
  useEffect(() => setInNest(!!(window as any).__POKKO_NEST__), []);

  const threads = useMemo(() => {
    const map: Record<string, any[]> = {};
    for (const m of data.messages) (map[m.agentId] ??= []).push(m);
    return map;
  }, [data.messages]);
  const lastReply = useMemo(
    () => Object.fromEntries([...agents.map((a) => [a.id, threads[a.id] ?? []]), ...data.groups.map((g) => [groupView(g.id), g.messages])].map(([id, thread]: any) => [id, thread.findLast((m) => m.from === "agent")?.id ?? 0])),
    [agents, threads, data.groups],
  );
  const unread = useSeen(view, lastReply);

  const q = normalize(query.trim());
  const signal = (id: string, pending: number) => (pending ? { className: "bg-[#F59E0B]", label: t("Attend ta validation") } : unread(id) ? { className: "bg-foreground", label: t("Nouveau message") } : null);
  const groups = data.groups.map((g) => {
    const id = groupView(g.id);
    const members = g.agents.map((a) => agents.find((x) => x.id === a)).filter(Boolean);
    const last = g.messages.at(-1);
    const named = !q || normalize(`${g.name} ${members.map((a) => a.name).join(" ")}`).includes(q);
    const hit = named ? null : g.messages.findLast((m) => normalize(m.text ?? "").includes(q));
    if (!named && !hit) return null;
    const shown = hit ?? last;
    const pending = pendingFor(id);
    const live = !hit && (g.busy || !!activity[id]);
    const by = shown?.from === "user" ? (shown.userId && shown.userId !== user.id ? `${shown.name} : ` : t("Toi : ")) : shown ? `${agents.find((a) => a.id === shown.agentId)?.name ?? shown.name} : ` : "";
    return {
      id,
      name: g.name,
      avatar: <AvatarCluster agents={members} size={wide ? 40 : 36} />,
      role: g.people?.length > 1 ? t("{0} Poks · {1} personnes", members.length, g.people.length) : t("{0} Poks", members.length),
      group: true,
      time: shown ? when(shown.time) : "",
      // Un groupe tout neuf se range en haut.
      at: last?.time ?? g.createdAt,
      live: live || (!hit && !!pending),
      preview: pending && !hit ? t("Attend ta validation") : live ? t("Le groupe discute…") : shown ? `${by}${excerpt(shown.text ?? "", 80) || (shown.error ? t("La réponse n’a pas abouti") : t(shown.tools?.at(-1)?.label ?? "Pièce jointe"))}` : members.map((a) => a.name).join(", "),
      dot: signal(id, pending),
    };
  });
  const rows = agents
    .map((a) => {
      const thread = threads[a.id] ?? [];
      const last = thread.at(-1);
      // La recherche regarde aussi dans les messages, et montre celui qu'elle a trouvé.
      const named = !q || normalize(`${a.name} ${AGENT_TYPES[a.type]?.label ?? ""}`).includes(q);
      const hit = named ? null : thread.findLast((m) => normalize(m.said ?? m.text ?? "").includes(q));
      if (!named && !hit) return null;
      const pending = pendingFor(a.id);
      const busy = activity[a.id] ?? (a.busy ? "thinking" : null);
      const status = agentStatus(a, { activity: busy, pending, failed: lastFailed(thread) });
      const shown = hit ?? last;
      const text = shown ? `${shown.from === "user" && !shown.agent ? t("Toi : ") : ""}${excerpt(shown.said ?? shown.text ?? "", 80) || (shown.error ? t("La réponse n’a pas abouti") : t("Pièce jointe"))}` : "";
      const speaks = !hit && ["thinking", "working", "waiting"].includes(status.mood);
      return {
        id: a.id,
        name: a.name,
        avatar: <AgentAvatar agent={a} size={wide ? 40 : 36} mood={status.mood} />,
        role: a.shared ? t("chez {0}", a.shared.ownerName) : AGENT_TYPES[a.type]?.label,
        group: false,
        time: shown ? when(shown.time) : "",
        at: last?.time ?? 0,
        live: speaks,
        preview: speaks || (!hit && status.mood === "offline") ? status.label : text || (a.shared ? t("chez {0}", a.shared.ownerName) : AGENT_TYPES[a.type]?.label),
        dot: signal(a.id, pending),
      };
    })
    .concat(groups)
    .filter(Boolean)
    .sort((a, b) => Number(pins.includes(b.id)) - Number(pins.includes(a.id)) || b.at - a.at);

  const bandShown = agents.length > 1 && (!q || normalize(t("La bande")).includes(q));
  const reminders = data.agenda.reminders.filter((r) => dayLabel(r.at) === t("Aujourd’hui")).length + data.agenda.meetings.filter((m) => m.time >= clock(Date.now())).length;

  // Flèches haut et bas : on passe d'une conversation à l'autre.
  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    const all = [...(list.current?.querySelectorAll<HTMLElement>("[data-roster]") ?? [])];
    if (!all.length) return;
    e.preventDefault();
    const at = all.indexOf(document.activeElement as HTMLElement);
    if (at === 0 && e.key === "ArrowUp") return input.current?.focus();
    all[at < 0 ? 0 : Math.min(all.length - 1, Math.max(0, at + (e.key === "ArrowDown" ? 1 : -1)))].focus();
  }

  const searchBox = (
      <div className="shrink-0 px-2.5 pb-2">
          <div className="relative">
            <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-3" />
            <input
              ref={input}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape") setQuery("");
                if (e.key === "Enter" && rows[0]) {
                  // Sans ça, la touche finit dans la zone de saisie qui prend le focus.
                  e.preventDefault();
                  onGo(rows[0].id);
                }
              }}
              placeholder={t("Rechercher")}
              aria-label={t("Rechercher un Pok ou un message")}
              className="field h-9 pl-9 pr-14"
            />
            {query ? (
              <button type="button" onClick={() => (setQuery(""), input.current?.focus())} aria-label={t("Effacer la recherche")} className="absolute right-1.5 top-1/2 grid size-6 -translate-y-1/2 place-items-center rounded-full text-ink-3 hover:text-foreground"><X size={14} /></button>
            ) : (
              <button type="button" onClick={onSearch} aria-label={t("Palette de commandes")} className="kbd absolute right-2 top-1/2 -translate-y-1/2 hover:text-foreground max-md:hidden">{SHORTCUT}</button>
            )}
          </div>
        </div>
  );

  if (wide) {
    const shown = rows.filter((r) => only === "all" || r.dot);
    const folders = [
      { id: "groups", label: t("Groupes"), rows: shown.filter((r) => r.group), band: bandShown && only === "all" },
      { id: "poks", label: t("Poks"), rows: shown.filter((r) => !r.group), band: false },
    ].filter((f) => f.rows.length || f.band);
    return (
      <aside aria-label={t("Tes Poks")} onKeyDown={onKeyDown} className={cn("flex w-[300px] shrink-0 flex-col bg-sidebar pt-[calc(10px+var(--safe-top))]", className)}>
        <div className="flex shrink-0 items-center gap-2 px-2.5">
          <div className="min-w-0 flex-1 [&>div]:p-0">{searchBox}</div>
          <Menu
            label={t("Ajouter")}
            width={200}
            items={[
              { label: t("Nouveau Pok"), icon: Plus, onSelect: onNew },
              { label: t("Nouveau groupe"), icon: MessagesSquare, disabled: data.agents.length < 2, onSelect: onNewGroup },
              { label: t("Parcourir le Shop"), icon: Store, onSelect: () => onGo("shop") },
            ]}
            trigger={<Button variant="ghost" icon aria-label={t("Ajouter")} className="size-9 shrink-0 rounded-[10px] border border-border bg-surface"><Plus size={17} /></Button>}
          />
        </div>
        <div role="tablist" aria-label={t("Filtre")} className="mx-2.5 mt-2.5 flex shrink-0 gap-4 border-b border-border px-1">
          {([["all", t("Tous")], ["unread", t("Non lus")]] as const).map(([id, label]) => (
            <button key={id} role="tab" aria-selected={only === id} onClick={() => setOnly(id)} className="-mb-px border-b-2 border-transparent pb-2 text-caption font-medium text-ink-3 hover:text-foreground aria-selected:border-foreground aria-selected:text-foreground">{label}</button>
          ))}
        </div>
        <nav aria-label={t("Conversations")} className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto px-2.5 py-2.5">
          <ul ref={list} className="contents">
            {folders.map((f) => (
              <li key={f.id} className="rounded-[12px] bg-surface/70 p-1 ring-1 ring-border/60">
                <button type="button" onClick={() => fold(f.id)} aria-expanded={!closed[f.id]} className="flex w-full items-center gap-2 rounded-[8px] px-2 py-1.5 text-caption font-medium text-ink-2 hover:text-foreground">
                  <Folder size={14} strokeWidth={1.75} className="text-ink-3" />
                  <span className="flex-1 text-left">{f.label}</span>
                  <ChevronDown size={14} className={cn("text-ink-3 transition-transform", closed[f.id] && "-rotate-90")} />
                </button>
                {!closed[f.id] && (
                  <ul className="flex flex-col gap-0.5">
                    {f.band && <Row wide active={view === "band" || view === "overview"} avatar={<AvatarCluster agents={agents} size={40} />} name={t("La bande")} role={t("{0} Poks", agents.length)} preview={t("Demande, le bon Pok répond")} onClick={() => onGo("band")} />}
                    {f.rows.map((r) => (
                      <Row key={r.id} wide active={view === r.id} avatar={r.avatar} name={r.name} role={r.role} time={r.time} preview={r.preview} live={r.live} dot={r.dot} pinned={pins.includes(r.id)} onClick={() => onGo(r.id)} />
                    ))}
                  </ul>
                )}
              </li>
            ))}
          </ul>
          {only === "unread" && !shown.length && <p className="px-3 py-8 text-center text-caption text-ink-3">{t("Tout est lu.")}</p>}
          {!rows.length && !bandShown && q && <p className="px-3 py-8 text-center text-caption text-ink-3">{t("Aucun résultat pour «")} {query} »</p>}
          {!agents.length && (
            <div className="px-3 py-8 text-center">
              <p className="text-caption text-muted-foreground">{t("Personne pour l’instant.")}</p>
              <Button size="sm" className="mt-3" onClick={onNew}><Plus size={14} /> {t("Nouveau Pok")}</Button>
            </div>
          )}
        </nav>
      </aside>
    );
  }

  return (
    <aside aria-label={t("Tes Poks")} onKeyDown={onKeyDown} className={cn("flex w-full shrink-0 flex-col bg-sidebar pt-[var(--safe-top)] md:w-[280px] md:border-r md:border-border", className)}>
      <header className="flex h-14 shrink-0 items-center gap-1 pl-4 pr-2.5">
        {/* Sur téléphone, le logo est au centre ; le nom de l'instance reste dans le titre de l'onglet. */}
        {!wide && <span aria-hidden className="w-9 shrink-0" />}
        <button onClick={() => onGo("overview")} aria-label={t("Open-Pokko, accueil")} className={cn("flex min-w-0 flex-1 items-center gap-2 rounded-chip", wide ? "text-left" : "justify-center")}>
          <LogoMark size={wide ? 26 : 30} />
          <Wordmark className="block text-title" />
        </button>
        <Menu
          label={t("Ajouter")}
          width={200}
          items={[
            { label: t("Nouveau Pok"), icon: Plus, onSelect: onNew },
            { label: t("Nouveau groupe"), icon: MessagesSquare, disabled: data.agents.length < 2, onSelect: onNewGroup },
            { label: t("Parcourir le Shop"), icon: Store, onSelect: () => onGo("shop") },
          ]}
          trigger={<Button variant="ghost" icon aria-label={t("Ajouter")}><Plus size={19} /></Button>}
        />
      </header>

      {wide && searchBox}

      <nav aria-label={t("Conversations")} className="flex min-h-0 flex-1 flex-col overflow-y-auto px-2.5 py-1 [&>*]:shrink-0">
        {!wide && (
          // L'accueil sur téléphone : la bande sur sa scène, ce qui attend maintenant, puis les conversations.
          <div className="-mx-2.5 pb-3">
            <div className="px-5 pb-3 pt-1">
              <p className="text-body text-muted-foreground">{hello()},</p>
              <p className="text-title font-semibold tracking-tight">{t("ta bande est là.")}</p>
            </div>
            <Scene agents={agents} threads={threads} activity={activity} pendingFor={pendingFor} unread={unread} onGo={onGo} />
            <NowCards agents={agents} approvals={data.approvals} messages={data.messages} agenda={data.agenda} unread={unread} onGo={onGo} onDecide={onDecide} />
            <Talks talks={data.friends.talks} className="px-3 pt-6" onChange={onChange} />
            <Plans plans={data.friends.plans} className="px-3 pt-6" onChange={onChange} />
          </div>
        )}
        {!wide && <div className="-mx-2.5">{searchBox}</div>}
        <ul ref={list} className="flex flex-col gap-0.5">
          {bandShown && (
            <Row active={view === "band" || (wide && view === "overview")} avatar={<AvatarCluster agents={agents} size={36} />} name={t("La bande")} preview={t("Demande, le bon Pok répond")} onClick={() => onGo("band")} />
          )}
          {rows.map((r) => (
            <Row
              key={r.id}
              active={view === r.id}
              avatar={r.avatar}
              name={r.name}
              time={r.time}
              preview={r.preview}
              live={r.live}
              dot={r.dot}
              pinned={pins.includes(r.id)}
              onClick={() => onGo(r.id)}
            />
          ))}
        </ul>
        {!rows.length && !bandShown && q && <p className="px-3 py-8 text-center text-caption text-ink-3">{t("Aucun résultat pour «")} {query} »</p>}
        {!agents.length && (
          <div className="px-3 py-8 text-center">
            <p className="text-caption text-muted-foreground">{t("Personne pour l’instant.")}</p>
            <Button size="sm" className="mt-3" onClick={onNew}><Plus size={14} /> {t("Nouveau Pok")}</Button>
          </div>
        )}
        {!wide && <AskBar agents={agents.filter((a) => !a.shared)} onAsk={onAsk} />}
      </nav>

      {wide ? (
        <nav aria-label={t("Accès rapides")} className="grid shrink-0 gap-0.5 border-t border-border px-2.5 py-2">
          {QUICK.filter((n) => !n.admin || user.role === "admin").map((n) => (
            <button key={n.id} onClick={() => onGo(n.id)} aria-current={view === n.id ? "page" : undefined} className="flex h-8 items-center gap-2.5 rounded-control px-2.5 text-caption font-medium text-muted-foreground transition-colors duration-100 hover:bg-accent hover:text-foreground aria-[current=page]:bg-active aria-[current=page]:text-foreground pointer-coarse:h-10">
              <n.icon size={16} />
              <span className="flex-1 text-left">{n.label}</span>
              {n.id === "agenda" && reminders > 0 && <span className="text-micro tabular-nums text-ink-3" title={t("Prévu aujourd’hui")}>{reminders}</span>}
            </button>
          ))}
        </nav>
      ) : null}

      <footer className="flex shrink-0 items-center gap-0.5 border-t border-border px-2.5 py-2 max-md:pb-[calc(8px+var(--safe-bottom))]">
        {!wide && (
          // Sur téléphone, tout ce qui n'est pas une conversation est derrière ton nom : un tap ouvre le tiroir.
          <button onClick={() => setDrawer(true)} aria-label={t("Menu de {0}", user.name)} className="relative flex min-w-0 flex-1 items-center gap-2.5 rounded-control px-1.5 py-1.5 text-left active:bg-accent">
            <UserAvatar user={user} size={30} />
            <span className="min-w-0 flex-1 truncate text-ui font-medium">{user.name}</span>
            {(reminders > 0 || data.team.invitations.length > 0) && <span className="size-2 rounded-full bg-foreground" aria-hidden />}
            <ChevronUp size={18} className="text-ink-3" />
          </button>
        )}
        {wide && <Menu
          label={t("Menu")}
          side="top"
          align="start"
          width={232}
          items={[
            { heading: user.email },
            { label: t("Réglages"), icon: Settings, onSelect: () => onSettings("account") },
            { label: t("Équipe"), icon: UsersRound, hint: data.team.invitations.length || undefined, onSelect: () => onGo("team") },
            "separator",
            { heading: t("Thème") },
            ...THEME_MODES.map((m) => ({ label: m.label, icon: m.icon, checked: user.theme.mode === m.id, onSelect: () => onTheme(m.id) })),
            "separator",
            { label: t("Se déconnecter"), icon: LogOut, danger: true, onSelect: onLogout },
          ]}
          trigger={
            <button aria-label={t("Menu de {0}", user.name)} className="relative flex min-w-0 flex-1 items-center gap-2.5 rounded-control px-1.5 py-1.5 text-left hover:bg-accent">
              <UserAvatar user={user} size={28} />
              <span className="min-w-0 flex-1 truncate text-ui font-medium">{user.name}</span>
              {data.team.invitations.length > 0 && <span className="size-2 rounded-full bg-foreground" aria-label={t("Équipe ({0})", data.team.invitations.length)} role="img" />}
            </button>
          }
        />}
        <span ref={handsFreeSlot} className="contents" />
        {inNest && (
          // Pokko Nest intercepte cette adresse et montre les réglages de l'ordinateur.
          <Button asChild variant="ghost" icon size="sm">
            <a href="https://nest.pokko.invalid/settings" aria-label={t("Réglages de cet ordinateur")} title={t("Réglages de cet ordinateur (Ctrl + ,)")}><Laptop size={17} /></a>
          </Button>
        )}
        {wide && (<>
        <Tip label={isDark(user.theme) ? t("Passer en clair") : t("Passer en sombre")}>
          <Button variant="ghost" icon size="sm" aria-label={isDark(user.theme) ? t("Passer en clair") : t("Passer en sombre")} onClick={() => onTheme(isDark(user.theme) ? "light" : "dark")}>
            {isDark(user.theme) ? <Sun size={17} /> : <Moon size={17} />}
          </Button>
        </Tip>
        <Tip label={t("Réglages")}>
          <Button variant="ghost" icon size="sm" aria-label={t("Réglages")} onClick={() => onSettings("account")}><Settings size={17} /></Button>
        </Tip>
        </>)}
      </footer>
      {!wide && (
        <Drawer
          open={drawer}
          onClose={() => setDrawer(false)}
          user={user}
          reminders={reminders}
          invitations={data.team.invitations.length}
          isAdmin={user.role === "admin"}
          onGo={(id) => (setDrawer(false), onGo(id))}
          onSettings={() => (setDrawer(false), onSettings("account"))}
          onTheme={onTheme}
          onLogout={() => (setDrawer(false), onLogout())}
        />
      )}
    </aside>
  );
}

// Le tiroir du téléphone : les pages de l'app en grandes tuiles, puis le compte.
function Drawer({ open, onClose, user, reminders, invitations, isAdmin, onGo, onSettings, onTheme, onLogout }: { open: boolean; onClose: () => void; user: any; reminders: number; invitations: number; isAdmin: boolean; onGo: (id: string) => void; onSettings: () => void; onTheme: (mode: string) => void; onLogout: () => void }) {
  const tiles = [...QUICK.filter((n) => !n.admin || isAdmin), { id: "team", label: t("Équipe"), icon: UsersRound }];
  const badge = (id: string) => (id === "agenda" ? reminders : id === "team" ? invitations : 0);
  return (
    <Sheet open={open} onOpenChange={(o) => !o && onClose()}>
      <SheetContent side="bottom" aria-describedby={undefined} className="rounded-t-[24px] border-border px-4 pb-[calc(16px+var(--safe-bottom))] pt-2">
        <span aria-hidden className="mx-auto mb-3 h-1 w-10 rounded-full bg-border-strong" />
        <div className="flex items-center gap-3 px-1">
          <UserAvatar user={user} size={40} />
          <div className="min-w-0 flex-1">
            <SheetTitle className="truncate text-body font-semibold">{user.name}</SheetTitle>
            <p className="truncate text-caption text-muted-foreground">{user.email}</p>
          </div>
        </div>
        <div className="mt-4 grid grid-cols-3 gap-2">
          {tiles.map((n, i) => (
            <button key={n.id} onClick={() => onGo(n.id)} className="drawer-tile relative flex flex-col items-start gap-3 rounded-[18px] bg-surface p-3 text-left ring-1 ring-border active:scale-95" style={{ animationDelay: `${60 + i * 35}ms` }}>
              <n.icon size={20} />
              <span className="text-caption font-medium">{n.label}</span>
              {badge(n.id) > 0 && <span className="absolute right-2.5 top-2.5 grid h-5 min-w-5 place-items-center rounded-full bg-foreground px-1.5 text-micro font-bold tabular-nums text-background">{badge(n.id)}</span>}
            </button>
          ))}
        </div>
        <div className="mt-3 overflow-hidden rounded-[16px] bg-surface ring-1 ring-border">
          <button onClick={onSettings} className="flex w-full items-center gap-3 px-3.5 py-3 text-left text-ui active:bg-accent">
            <Settings size={18} className="text-muted-foreground" />
            <span className="flex-1">{t("Réglages")}</span>
            <ChevronRight size={17} className="text-ink-3" />
          </button>
          <div className="flex items-center gap-3 border-t border-border px-3.5 py-2.5 text-ui">
            {isDark(user.theme) ? <Moon size={18} className="text-muted-foreground" /> : <Sun size={18} className="text-muted-foreground" />}
            <span className="flex-1">{t("Thème")}</span>
            <span className="flex gap-1 rounded-full bg-background p-1">
              {THEME_MODES.map((m) => (
                <button key={m.id} onClick={() => onTheme(m.id)} aria-label={m.label} aria-pressed={user.theme.mode === m.id} className="grid size-8 place-items-center rounded-full text-muted-foreground aria-pressed:bg-foreground aria-pressed:text-background">
                  <m.icon size={15} />
                </button>
              ))}
            </span>
          </div>
          <button onClick={onLogout} className="flex w-full items-center gap-3 border-t border-border px-3.5 py-3 text-left text-ui text-destructive active:bg-accent">
            <LogOut size={18} />
            <span className="flex-1">{t("Se déconnecter")}</span>
          </button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
