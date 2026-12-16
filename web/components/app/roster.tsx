"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { CalendarClock, Laptop, Library, LogOut, MessagesSquare, Monitor, Moon, Pin, Plug, Plus, Search, Settings, Store, Sun, UsersRound, X } from "lucide-react";
import { AgentAvatar, AvatarCluster } from "@/components/agents/agent-avatar";
import { AskBar, NowCards, Scene, hello } from "@/components/app/home-scene";
import { LogoMark } from "@/components/brand/logo";
import { Wordmark } from "@/components/brand/pok";
import { UserAvatar } from "@/components/settings/user-avatar";
import { Button } from "@/components/ui/button";
import { Menu } from "@/components/ui/menu";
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
  { id: "documents", label: t("Documents"), icon: Library },
  { id: "shop", label: t("Shop"), icon: Store },
  { id: "connectors", label: t("Connecteurs"), icon: Plug, admin: true },
  { id: "computers", label: t("Ordinateurs"), icon: Laptop },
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

function Row({ active, avatar, name, time, preview, live, dot, pinned, onClick }: { active: boolean; pinned?: boolean; avatar: React.ReactNode; name: string; time?: string; preview: string; live?: boolean; dot?: { className: string; label: string } | null; onClick: () => void }) {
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
export function Roster({ data, view, activity, pendingFor, onGo, onNew, onNewGroup, onSearch, onSettings, onTheme, onLogout, onAsk, onDecide, handsFreeSlot, className }: { data: any; view: string; activity: Record<string, string | null>; pendingFor: (id: string) => number; onGo: (id: string) => void; onNew: () => void; onNewGroup: () => void; onSearch: () => void; onSettings: (tab: string) => void; onTheme: (mode: string) => void; onLogout: () => void; onAsk: (agent: any, text: string) => void; onDecide: (id: number, approve: boolean) => Promise<void>; handsFreeSlot: (el: HTMLElement | null) => void; className?: string }) {
  const [query, setQuery] = useState("");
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
    const by = shown?.from === "user" ? t("Toi : ") : shown ? `${agents.find((a) => a.id === shown.agentId)?.name ?? shown.name} : ` : "";
    return {
      id,
      name: g.name,
      avatar: <AvatarCluster agents={members} size={36} />,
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
        avatar: <AgentAvatar agent={a} size={36} mood={status.mood} />,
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

  return (
    <aside aria-label={t("Tes Poks")} onKeyDown={onKeyDown} className={cn("flex w-full shrink-0 flex-col bg-sidebar md:w-[280px] md:border-r md:border-border", className)}>
      <header className="flex h-14 shrink-0 items-center gap-1 pl-4 pr-2.5">
        {/* Sur téléphone, le logo est au centre ; le nom de l'instance reste dans le titre de l'onglet. */}
        {!wide && <span aria-hidden className="w-9 shrink-0" />}
        <button onClick={() => onGo("overview")} aria-label={t("Open-Pokko, accueil")} className={cn("flex min-w-0 flex-1 items-center gap-2 rounded-chip", wide ? "text-left" : "justify-center")}>
          <LogoMark size={wide ? 22 : 26} />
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

      <nav aria-label={t("Conversations")} className="min-h-0 flex-1 overflow-y-auto px-2.5 py-1">
        {!wide && (
          // L'accueil sur téléphone : la bande sur sa scène, ce qui attend maintenant, puis les conversations.
          <div className="-mx-2.5 pb-3">
            <div className="px-5 pb-3 pt-1">
              <p className="text-body text-muted-foreground">{hello()},</p>
              <p className="text-title font-semibold tracking-tight">{t("ta bande est là.")}</p>
            </div>
            <Scene agents={agents} threads={threads} activity={activity} pendingFor={pendingFor} unread={unread} onGo={onGo} />
            <NowCards agents={agents} approvals={data.approvals} messages={data.messages} agenda={data.agenda} unread={unread} onGo={onGo} onDecide={onDecide} />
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
      ) : (
        // Sur téléphone : une rangée d'icônes, comme un dock.
        <nav aria-label={t("Accès rapides")} className="flex shrink-0 justify-around border-t border-border px-2 pb-1 pt-2.5">
          {QUICK.filter((n) => !n.admin || user.role === "admin").map((n) => (
            <button key={n.id} onClick={() => onGo(n.id)} className="group relative flex w-16 flex-col items-center gap-1 text-micro font-medium text-muted-foreground">
              <span className="grid size-11 place-items-center rounded-[14px] bg-surface text-foreground ring-1 ring-border transition-transform duration-150 group-active:scale-90">
                <n.icon size={19} />
              </span>
              <span className="max-w-full truncate">{n.label}</span>
              {n.id === "agenda" && reminders > 0 && <span className="absolute -top-1 right-2 grid h-4 min-w-4 place-items-center rounded-full bg-foreground px-1 text-[10px] font-bold tabular-nums text-background" aria-label={t("Prévu aujourd’hui")}>{reminders}</span>}
            </button>
          ))}
        </nav>
      )}

      <footer className="flex shrink-0 items-center gap-0.5 border-t border-border px-2.5 py-2 max-md:pb-[calc(8px+var(--safe-bottom))]">
        <Menu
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
        />
        <span ref={handsFreeSlot} className="contents" />
        {inNest && (
          // Pokko Nest intercepte cette adresse et montre les réglages de l'ordinateur.
          <Button asChild variant="ghost" icon size="sm">
            <a href="https://nest.pokko.invalid/settings" aria-label={t("Réglages de cet ordinateur")} title={t("Réglages de cet ordinateur (Ctrl + ,)")}><Laptop size={17} /></a>
          </Button>
        )}
        <Tip label={isDark(user.theme) ? t("Passer en clair") : t("Passer en sombre")}>
          <Button variant="ghost" icon size="sm" aria-label={isDark(user.theme) ? t("Passer en clair") : t("Passer en sombre")} onClick={() => onTheme(isDark(user.theme) ? "light" : "dark")}>
            {isDark(user.theme) ? <Sun size={17} /> : <Moon size={17} />}
          </Button>
        </Tip>
        <Tip label={t("Réglages")}>
          <Button variant="ghost" icon size="sm" aria-label={t("Réglages")} onClick={() => onSettings("account")}><Settings size={17} /></Button>
        </Tip>
      </footer>
    </aside>
  );
}
