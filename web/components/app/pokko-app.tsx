"use client";

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, Home, LayoutGrid, LogOut, MessagesSquare, Plus, Settings, Smartphone, UsersRound, WifiOff } from "lucide-react";
import { AgentWorkspace } from "@/components/agents/agent-workspace";
import { DocumentViewer } from "@/components/app/document-viewer";
import { DeedsContext } from "@/components/agents/deeds";
import { MiniAppsContext } from "@/components/agents/mini-app-cards";
import { Place, pickPok } from "@/components/app/place";
import { QUICK, Roster, THEME_MODES } from "@/components/app/roster";
import { ShareSheet } from "@/components/app/share-sheet";
import { Rail } from "@/components/app/rail";
import { LogoMark } from "@/components/brand/logo";
import { Invitation, TeamView, useInvitations } from "@/components/team/team-view";
import { Button } from "@/components/ui/button";
import { HandsFree } from "@/components/agents/hands-free";
import { FeedbackProvider, useConfirm, useToast } from "@/components/ui/feedback";
import { IconDefaults } from "@/components/ui/icon-provider";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AGENT_TYPES } from "@/lib/agents";
import { api, loadState } from "@/lib/client";
import { scheduleLabel } from "@/lib/format";
import { disablePush, pushState } from "@/lib/push";
import { useMedia, useShortcut, useSteady } from "@/lib/hooks";
import { later, warmUp } from "@/lib/later";
import { appView, groupView, isPage, joinFromHash, useRoute } from "@/lib/routes";
import { sendDrafts } from "@/lib/mini-app-link";
import "@/lib/install"; // écoute dès le chargement la proposition d’installation de Chrome
import { applyTheme } from "@/lib/theme";
import { cn } from "@/lib/utils";
import { fromServer, language, t } from "@/lib/i18n";
import { READY } from "@/components/splash";

// Ce qui ne se voit pas tout de suite se charge à part.
const Agenda = later(() => import("@/components/app/agenda").then((m) => m.Agenda));
const AuthScreen = later(() => import("@/components/auth/auth-screen").then((m) => m.AuthScreen));
const CommandPalette = later(() => import("@/components/app/command-palette").then((m) => m.CommandPalette));
const Computers = later(() => import("@/components/app/computers").then((m) => m.Computers));
const Documents = later(() => import("@/components/app/documents").then((m) => m.Documents));
const GroupDialog = later(() => import("@/components/app/group").then((m) => m.GroupDialog));
const GroupWorkspace = later(() => import("@/components/app/group").then((m) => m.GroupWorkspace));
const Hatch = later(() => import("@/components/agents/hatch").then((m) => m.Hatch));
const Marketplace = later(() => import("@/components/app/marketplace").then((m) => m.Marketplace));
const House = later(() => import("@/components/app/house").then((m) => m.House));
const MiniApp = later(() => import("@/components/app/mini-app").then((m) => m.MiniApp));
const MiniApps = later(() => import("@/components/app/mini-apps").then((m) => m.MiniApps));
const Onboarding = later(() => import("@/components/onboarding/onboarding").then((m) => m.Onboarding));
const ScreenPage = later(() => import("@/components/app/screen-page").then((m) => m.ScreenPage));
const SettingsDialog = later(() => import("@/components/settings/settings-dialog").then((m) => m.SettingsDialog));
const Usage = later(() => import("@/components/app/usage").then((m) => m.Usage));
const Arena = later(() => import("@/components/app/arena").then((m) => m.Arena));
const Workflows = later(() => import("@/components/app/workflows").then((m) => m.Workflows));

const NAV: { id: string; label: string; icon: any; admin?: boolean }[] = [
  { id: "band", label: t("La bande"), icon: Home },
  ...QUICK,
  { id: "team", label: t("Équipe"), icon: UsersRound },
];

function Boot({ error, onRetry }: { error?: any; onRetry?: (...args: any[]) => any }) {
  const [slow, setSlow] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setSlow(true), 8000);
    return () => clearTimeout(t);
  }, []);
  if (error) {
    return (
      <main className="grid h-dvh place-items-center bg-background p-6 text-foreground">
        <div className="flex max-w-sm flex-col items-center text-center" style={{ animation: "fade-up 300ms var(--ease-out) both" }}>
          <span className="grid size-12 place-items-center rounded-full bg-muted text-muted-foreground ring-1 ring-border"><WifiOff size={20} /></span>
          <h1 className="mt-5 text-heading font-semibold">{t("Impossible de joindre ton serveur")}</h1>
          <p className="mt-1.5 text-muted-foreground">{t("Vérifie que Open-Pokko tourne toujours, puis réessaie.")}</p>
          <p className="mt-3 rounded-chip bg-muted px-2 py-1 font-mono text-micro text-ink-2">{error}</p>
          <Button
            variant="primary"
            className="mt-6"
            busy={busy}
            onClick={async () => {
              setBusy(true);
              await onRetry();
              setBusy(false);
            }}
          >
            {t("Réessayer")}
          </Button>
        </div>
      </main>
    );
  }
  return (
    <main className="grid h-dvh place-items-center bg-background text-foreground" aria-busy>
      <div className="flex flex-col items-center gap-5">
        <LogoMark size={48} className="motion-safe:animate-[pulse-soft_1.6s_ease-in-out_300ms_infinite]" />
        <p className={cn("text-ui text-muted-foreground transition-opacity duration-500", slow ? "opacity-100" : "opacity-0")} role="status">
          {slow ? t("Le serveur met du temps à répondre…") : t("Chargement")}
        </p>
      </div>
    </main>
  );
}

// Ces pages ont leur propre colonne : sur grand écran, la liste des conversations s'efface.
const FULL_PAGES = ["documents", "mini-apps", "usage", "arena", "workflows", "shop", "app-shop", "connectors"];

// Charge les données du compte, puis affiche la connexion, l'onboarding ou l'app.
export default function PokkoApp() {
  return (
    <IconDefaults>
      <TooltipProvider>
        <FeedbackProvider>
          <Suspense fallback={null}>
            <App />
          </Suspense>
        </FeedbackProvider>
      </TooltipProvider>
    </IconDefaults>
  );
}

function App() {
  const [data, setData] = useState(undefined); // undefined : chargement, null : déconnecté
  const [setup, setSetup] = useState(null);
  const [error, setError] = useState("");
  // Les données (ou l'écran de connexion) sont là : l'écran de lancement peut s'effacer.
  useEffect(() => {
    if (data !== undefined || error) window.dispatchEvent(new Event(READY));
  }, [data === undefined, error]);
  const open = !!data;
  useEffect(() => {
    if (open) warmUp();
  }, [open]);
  const [lost, setLost] = useState(false);
  // Les heures affichées (« il y a 3 min ») avancent même quand l'état n'a pas changé.
  const [, setMinute] = useState(0);
  const [restartSetup, setRestartSetup] = useState(false);
  const toast = useToast();

  const reload = useCallback(async () => {
    try {
      setData(await loadState());
      setMinute(Math.floor(Date.now() / 60_000));
      setError("");
      setLost(false);
    } catch (e) {
      if (e.status !== 401) {
        setLost(true);
        return setError(e.message);
      }
      try {
        setSetup(await api("setup"));
        setData(null);
      } catch (failure) {
        setError(failure.message);
      }
    }
  }, []);

  useEffect(() => {
    const first = setTimeout(reload, 0);
    return () => clearTimeout(first);
  }, [reload]);

  // Les Poks écrivent aussi d'eux-mêmes : on rafraîchit régulièrement, sauf onglet caché.
  const connected = !!data;
  useEffect(() => {
    if (!connected) return;
    let timer = setInterval(reload, 5000);
    const visibility = () => {
      clearInterval(timer);
      if (document.visibilityState === "visible") {
        reload();
        timer = setInterval(reload, 5000);
      }
    };
    document.addEventListener("visibilitychange", visibility);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", visibility);
    };
  }, [connected, reload]);

  const theme = data ? data.user.theme : setup?.theme;
  const themeKey = theme ? JSON.stringify(theme) : "";
  useEffect(() => {
    if (!themeKey) return;
    const apply = () => applyTheme(JSON.parse(themeKey));
    apply();
    const system = window.matchMedia("(prefers-color-scheme: dark)");
    system.addEventListener("change", apply);
    return () => system.removeEventListener("change", apply);
  }, [themeKey]);

  const saveTheme = useCallback(
    async (next) => {
      setData((d) => ({ ...d, user: { ...d.user, theme: next } }));
      try {
        await api("account", "PATCH", { theme: next });
      } catch (e) {
        toast(t("Thème non enregistré"), { tone: "error", detail: e.message });
      }
    },
    [toast],
  );

  if (data) {
    if (data.user.role === "admin" && (!data.instance.setupDone || restartSetup)) {
      return <Onboarding data={data} reload={reload} onTheme={saveTheme} onDone={() => setRestartSetup(false)} />;
    }
    return (
      <Workspace
        data={data}
        setData={setData}
        lost={lost}
        reload={reload}
        onTheme={saveTheme}
        onRestartSetup={() => setRestartSetup(true)}
        onLogout={async () => {
          // Cet appareil ne doit plus recevoir les messages de ce compte.
          await disablePush().catch(() => {});
          await api("auth", "DELETE");
          window.location.hash = "";
          await reload();
        }}
      />
    );
  }
  if (data === null) return <AuthScreen setup={setup} onDone={reload} />;
  return <Boot error={error} onRetry={reload} />;
}

// Une mission vient de se terminer : on le dit, même si l'onglet est caché.
function useMissionAlerts(data: any) {
  const toast = useToast();
  const pushed = useRef(false);
  useEffect(() => {
    pushState().then((s) => (pushed.current = s === "on"), () => {});
    // Un clic sur une notification ouvre la bonne conversation.
    // Prêt avant qu'on en ait besoin : c'est lui qui reçoit ce qu'une autre app partage.
    if (window.isSecureContext) navigator.serviceWorker?.register("/sw.js", { updateViaCache: "none" }).catch(() => {});
    const open = (e: MessageEvent) => e.data?.go && (window.location.hash = e.data.go.replace(/^\//, ""));
    navigator.serviceWorker?.addEventListener("message", open);
    return () => navigator.serviceWorker?.removeEventListener("message", open);
  }, []);
  const seen = useRef<number | null>(null);
  useEffect(() => {
    const done = data.messages.filter((m) => m.from === "agent" && m.via === "mission");
    const latest = Math.max(0, ...done.map((m) => m.id));
    // Au premier chargement, rien n'est nouveau.
    if (seen.current !== null) {
      for (const m of done.filter((m) => m.id > seen.current)) {
        const name = data.agents.find((a) => a.id === m.agentId)?.name ?? t("Un Pok");
        const detail = String(m.error ? fromServer(m.error) : m.text).replace(/[*#`_]/g, "").slice(0, 140);
        toast(t("{0} a fini sa mission", name), { detail });
        if (!pushed.current && typeof Notification !== "undefined" && Notification.permission === "granted" && document.hidden) new Notification(t("{0} a fini sa mission", name), { body: detail, icon: "/icon-192.png" });
      }
    }
    seen.current = latest;
  }, [data.messages, data.agents, toast]);
}

function Workspace({ data, setData, lost, reload, onTheme, onRestartSetup, onLogout }: { data?: any; setData?: any; lost?: any; reload?: any; onTheme?: (...args: any[]) => any; onRestartSetup?: (...args: any[]) => any; onLogout?: (...args: any[]) => any }) {
  // Les Poks répondent dans la langue de l'interface : le serveur doit la connaître.
  useEffect(() => {
    if (data.user.lang !== language()) api("account", "PATCH", { lang: language() }).catch(() => {});
  }, [data.user.lang]);
  const [view, go] = useRoute();
  const [settings, setSettings] = useState(null); // { tab, agentId }
  const [creating, setCreating] = useState(false);
  const [grouping, setGrouping] = useState<{ group?: any } | null>(null); // créer ou modifier un groupe
  const [palette, setPalette] = useState(false);
  const wide = useMedia("(min-width: 768px)");
  const [drafts, setDrafts] = useState(() => (typeof window === "undefined" ? {} : JSON.parse(sessionStorage.getItem("pokko-drafts") ?? "{}")));
  const [activity, setActivity] = useState({}); // agentId → thinking | working | done
  const [outbox, setOutbox] = useState(null); // message tapé à la bande, envoyé à l'ouverture du chat
  const [incoming, setIncoming] = useState<{ agentId: string; files: File[] } | null>(null); // fichiers partagés depuis une autre app
  const [focus, setFocus] = useState<{ agentId: string; id: number } | null>(null); // message retrouvé, à montrer
  const toast = useToast();
  const confirm = useConfirm();
  const invitations = useInvitations(reload);
  const [handsFreeSlot, setHandsFreeSlot] = useState<HTMLElement | null>(null);
  const [joinToken, setJoinToken] = useState(joinFromHash);
  const joinDone = useCallback(() => setJoinToken(null), []);
  useEffect(() => {
    const sync = () => joinFromHash() && setJoinToken(joinFromHash());
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, []);
  useEffect(() => {
    if (joinToken) go("team");
  }, [joinToken, go]);

  // Le sien, ou celui d'une équipe rejointe.
  const agent = data.agents.find((a) => a.id === view) ?? data.shared.find((a) => a.id === view);
  const group = data.groups.find((g) => groupView(g.id) === view);
  const miniApp = data.miniApps.find((a) => appView(a.id) === view);
  const isAdmin = data.user.role === "admin";
  const ownerId = agent?.shared?.ownerId;
  const crew = useMemo(() => (ownerId ? data.shared.filter((a) => a.shared.ownerId === ownerId) : data.agents), [ownerId, data.shared, data.agents]);

  // Ce qu'une mini-app fermée trop vite n'a pas pu enregistrer part maintenant.
  useEffect(() => sendDrafts(data.miniApps.map((a) => a.id)), [data.miniApps]);
  const miniApps = useMemo(() => ({ apps: data.miniApps, me: data.user.name as string, open: (id: string) => go(appView(id)), changed: reload }), [data.miniApps, data.user.name, go, reload]);

  const deeds = useMemo(() => ({ deeds: data.deeds, changed: reload }), [data.deeds, reload]);

  useEffect(() => {
    sessionStorage.setItem("pokko-drafts", JSON.stringify(drafts));
  }, [drafts]);

  // Un Pok supprimé ou inconnu dans l'URL : retour à l'accueil.
  useEffect(() => {
    if (view.startsWith("app/")) return miniApp ? undefined : go("mini-apps");
    if (!isPage(view) && !agent && !group && !view.startsWith("screen/")) go("overview");
  }, [view, agent, group, miniApp, go]);

  // Une demande faite dans un groupe se règle dans le groupe, pas dans la conversation du Pok.
  const asking = useMemo(() => new Map<string, string>(data.groups.flatMap((g) => g.messages.flatMap((m) => (m.approvals ?? []).map((id) => [id, groupView(g.id)] as const)))), [data.groups]);
  const pendingFor = useCallback((id) => data.approvals.filter((a) => a.status === "pending" && (asking.get(a.id) ?? a.agentId) === id).length, [data.approvals, asking]);

  // Titre de l'onglet : page courante.
  useEffect(() => {
    const page = agent?.name ?? group?.name ?? miniApp?.name ?? NAV.find((n) => n.id === (view === "app-shop" ? "shop" : view))?.label ?? "Open-Pokko";
    const instance = data.instance.name !== "Open-Pokko" ? ` · ${data.instance.name}` : "";
    // Ce qui attend un accord se voit dans l'onglet, et sur l'icône de l'app installée.
    const waiting = data.approvals.filter((a) => a.status === "pending").length;
    (navigator as any).setAppBadge?.(waiting).catch(() => {});
    document.title = `${waiting ? `(${waiting}) ` : ""}${view === "overview" || view === "band" ? "Open-Pokko" : `${page} · Open-Pokko`}${instance}`;
  }, [agent, group, miniApp, view, data.instance.name, data.approvals]);

  useShortcut("k", useCallback(() => setPalette((p) => !p), []));

  const patchAgent = useCallback(
    async (target, config, message?) => {
      // Optimiste : l'interface change tout de suite, le serveur suit.
      setData((d) => ({ ...d, agents: d.agents.map((a) => (a.id === target.id ? { ...a, ...config } : a)) }));
      try {
        await api(`agents/${target.id}`, "PATCH", { config });
        if (message) toast(message);
      } catch (e) {
        toast(t("Modification impossible"), { tone: "error", detail: e.message });
      }
      await reload();
    },
    [setData, toast, reload],
  );

  const togglePause = useCallback((a) => patchAgent(a, { paused: !a.paused }, a.paused ? t("{0} est relancé", a.name) : t("{0} est en pause", a.name)), [patchAgent]);

  const decide = useSteady(async (id, approve, args?) => {
    // Optimiste : la carte passe tout de suite à « approuvé » ou « refusé ».
    setData((d) => ({ ...d, approvals: d.approvals.map((a) => (a.id === id ? { ...a, status: approve ? "approved" : "rejected" } : a)) }));
    try {
      await api(`approvals/${id}`, "POST", { approve, args });
    } catch (e) {
      toast(approve ? t("Action non exécutée") : t("Refus non enregistré"), { tone: "error", detail: e.message });
    }
    await reload();
  });

  async function logout() {
    if (await confirm({ title: t("Se déconnecter ?"), body: t("Tes Poks continuent de tourner sur ton serveur."), action: t("Se déconnecter") })) onLogout();
  }

  async function clearConversation(a) {
    if (!(await confirm({ title: t("Effacer la conversation avec {0} ?", a.name), body: t("Les messages et réponses de ce Pok seront supprimés. Ses souvenirs et ses rappels sont gardés."), action: t("Effacer"), danger: true }))) return;
    try {
      await api(`agents/${a.id}`, "PATCH", { clearMessages: true });
      toast(t("Conversation effacée"));
    } catch (e) {
      toast(t("Impossible d’effacer"), { tone: "error", detail: e.message });
    }
    await reload();
  }

  const openSettings = useCallback((tab, agentId?) => setSettings({ tab, agentId }), []);
  const commands = useMemo(
    () => [
      ...[...data.agents, ...data.shared].map((a) => ({ group: t("Poks"), label: a.name, hint: a.shared ? t("chez {0}", a.shared.ownerName) : AGENT_TYPES[a.type]?.label, avatar: a, run: () => go(a.id) })),
      ...data.groups.map((g) => ({ group: t("Groupes"), label: g.name, icon: MessagesSquare, run: () => go(groupView(g.id)) })),
      ...data.miniApps.map((a) => ({ group: t("Mini-apps"), label: a.name, icon: LayoutGrid, run: () => go(appView(a.id)) })),
      ...NAV.filter((n) => !n.admin || isAdmin).map((n) => ({ group: t("Aller à"), label: n.label, icon: n.icon, run: () => go(n.id) })),
      { group: t("Actions"), label: t("Nouveau Pok"), icon: Plus, run: () => setCreating(true) },
      ...(data.agents.length > 1 ? [{ group: t("Actions"), label: t("Nouveau groupe"), icon: MessagesSquare, run: () => setGrouping({}) }] : []),
      { group: t("Actions"), label: t("Réglages"), icon: Settings, run: () => openSettings("general") },
      { group: t("Actions"), label: t("Mettre sur mon téléphone"), icon: Smartphone, run: () => openSettings("phone") },
      ...THEME_MODES.map((m) => ({ group: t("Thème"), label: t("Thème {0}", m.label.toLowerCase()), icon: m.icon, run: () => onTheme({ ...data.user.theme, mode: m.id }) })),
      { group: t("Actions"), label: t("Se déconnecter"), icon: LogOut, run: logout },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [data.agents, data.shared, data.groups, data.miniApps, data.user.theme, go, openSettings, onTheme],
  );

  const page = agent || group ? null : view;
  const everyone = [...data.agents, ...data.shared];
  const ask = (target, text) => {
    setOutbox({ agentId: target.id, text });
    go(target.id);
  };
  // Depuis l'agenda : ouvre le bon Pok avec le début de la phrase.
  const addMission = () => {
    const target = pickPok(t("Tous les matins"), everyone);
    if (!target) return setCreating(true);
    setDrafts((d) => ({ ...d, [target.id]: t("Tous les matins à 8 h, ") }));
    go(target.id);
  };
  useMissionAlerts(data);

  // « Prendre la main » sur un terrier : un onglet à part, rien que son bureau.
  if (view.startsWith("screen/")) {
    const computer = data.computers.find((c) => c.id === view.slice(7));
    return <ScreenPage computer={computer} onBack={() => go("computers")} />;
  }

  return (
    <div className="relative flex h-dvh overflow-hidden bg-background pl-[var(--safe-left)] pr-[var(--safe-right)] text-foreground">
      <a href="#contenu" className="sr-only z-50 rounded-control bg-surface px-3 py-2 text-ui font-medium shadow-raised focus:not-sr-only focus:fixed focus:left-3 focus:top-3">
        {t("Aller au contenu")}
      </a>

      {wide && (
        <Rail
          data={data}
          view={miniApp ? "mini-apps" : view === "app-shop" ? "shop" : view}
          // Les réglages couvrent la page : aller ailleurs depuis la barre les referme.
          onGo={(id) => {
            setSettings(null);
            go(id);
          }}
          settingsOpen={!!settings}
          onSettings={(tab) => (settings && !tab ? setSettings(null) : openSettings(tab ?? "general"))}
          onTheme={(mode) => onTheme({ ...data.user.theme, mode })}
          onLogout={logout}
          handsFreeSlot={setHandsFreeSlot}
        />
      )}
      <Roster
        // Sur mobile, la liste des Poks est l'accueil : elle laisse la place à ce qu'on ouvre.
        // Sur grand écran, les pages qui ont leur propre colonne (bibliothèque, Marketplace…) la cachent aussi.
        className={cn(view !== "overview" && "max-md:hidden", (FULL_PAGES.includes(view) || miniApp) && "md:hidden")}
        data={data}
        view={view}
        activity={activity}
        pendingFor={pendingFor}
        onGo={go}
        onNew={() => setCreating(true)}
        onNewGroup={() => setGrouping({})}
        onSearch={() => setPalette(true)}
        onSettings={openSettings}
        onTheme={(mode) => onTheme({ ...data.user.theme, mode })}
        onLogout={logout}
        onAsk={ask}
        onDecide={decide}
        onChange={reload}
        handsFreeSlot={setHandsFreeSlot}
      />
      <HandsFree agents={data.agents} view={view} onOpen={go} slot={handsFreeSlot} />

      <div className={cn("relative flex min-w-0 flex-1 flex-col pt-[var(--safe-top)]", view === "overview" && "max-md:hidden")}>
        {lost && (
          <div role="status" className="flex shrink-0 items-center justify-center gap-2 bg-warning-tint px-4 py-1.5 text-caption font-medium text-warning">
            <WifiOff size={14} /> {t("Connexion au serveur perdue, nouvelle tentative…")}
          </div>
        )}
        {view !== "team" &&
          !miniApp &&
          data.team.invitations.map((i) => (
            <Invitation key={i.id} className="mx-3 mt-3 shrink-0" from={i.from} onAccept={() => invitations.accept(i)} onDecline={() => invitations.decline(i)} />
          ))}
        {!agent && !group && !miniApp && (
          <header className="flex h-14 shrink-0 items-center gap-1 border-b border-border px-2 md:hidden">
            <Button variant="ghost" icon onClick={() => go("overview")} aria-label={t("Retour aux Poks")}><ArrowLeft size={19} /></Button>
            <span className="font-medium">{NAV.find((n) => n.id === (view === "app-shop" ? "shop" : view))?.label}</span>
          </header>
        )}
        <main id="contenu" tabIndex={-1} key={page ?? "agent"} className="min-h-0 flex-1 outline-none">
          <DeedsContext value={deeds}>
          <MiniAppsContext value={miniApps}>
            <Suspense fallback={null}>
              {miniApp ? (
                <MiniApp key={miniApp.id} app={miniApp} agents={data.agents} onBack={() => go("mini-apps")} onAsk={ask} onChange={reload} />
              ) : agent ? (
                <AgentWorkspace
                  key={agent.id}
                  agent={agent}
                  memories={data.memories.filter((m) => m.agentId === agent.id)}
                  reminders={data.agenda.reminders.filter((r) => r.agentId === agent.id)}
                  routines={[
                    ...data.agenda.missions.filter((m) => m.agentId === agent.id).map((m) => ({ key: m.id, title: m.title, detail: scheduleLabel(m.schedule) })),
                    ...data.agenda.meetings.filter((m) => m.agentId === agent.id).map((m) => ({ key: "meeting", title: t("Réunion de la bande"), detail: t("Tous les jours à {0}", m.time) })),
                  ]}
                  documents={data.documents.filter((d) => d.everyone || d.agents.includes(agent.id))}
                  onDocuments={() => go("documents")}
                  onAgenda={() => go("agenda")}
                  onBack={() => go("overview")}
                  initial={outbox?.agentId === agent.id ? outbox.text : null}
                  onInitialSent={() => setOutbox(null)}
                  incoming={incoming?.agentId === agent.id ? incoming.files : null}
                  onIncoming={() => setIncoming(null)}
                  focus={focus?.agentId === agent.id ? focus.id : null}
                  onFocused={() => setFocus(null)}
                  firstMessage={data.firstMessages[agent.id]}
                  // Pok partagé : ses collègues sont ceux du même propriétaire.
                  agents={crew}
                  messages={data.messages.filter((m) => m.agentId === agent.id)}
                  approvals={data.approvals}
                  pending={pendingFor(agent.id)}
                  activity={activity[agent.id]}
                  draft={drafts[agent.id] ?? ""}
                  onDraft={(text) => setDrafts((d) => ({ ...d, [agent.id]: text }))}
                  onActivity={(state) => {
                    setActivity((m) => (m[agent.id] === state ? m : { ...m, [agent.id]: state }));
                    if (state === "done") setTimeout(() => setActivity((m) => (m[agent.id] === "done" ? { ...m, [agent.id]: null } : m)), 1500);
                  }}
                  onDecide={decide}
                  onSent={reload}
                  topics={data.topics.filter((x) => x.agentId === agent.id).map((x) => x.id)}
                  shortcuts={data.user.shortcuts}
                  onShortcuts={() => openSettings("shortcuts")}
                  isAdmin={isAdmin}
                  onChange={reload}
                  onConfigure={() => openSettings("agents", agent.id)}
                  onPause={agent.shared ? null : () => togglePause(agent)}
                  onClear={() => clearConversation(agent)}
                  computers={data.computers}
                  onPickComputer={(computerId) => patchAgent(agent, { computerId }, computerId ? t("{0} n’utilise plus que cet ordinateur", agent.name) : t("{0} peut utiliser tous tes ordinateurs", agent.name))}
                  onComputer={data.computers.length ? () => patchAgent(agent, { computer: !agent.computer }, agent.computer ? t("{0} n’a plus accès à tes ordinateurs", agent.name) : t("{0} peut travailler sur tes ordinateurs", agent.name)) : undefined}
                  onBrowser={() => patchAgent(agent, { browser: !agent.browser }, agent.browser ? t("{0} n’a plus de navigateur", agent.name) : t("{0} a un navigateur", agent.name))}
                  onInitiative={() => patchAgent(agent, { initiative: !agent.initiative }, agent.initiative ? t("{0} n’a plus d’initiative", agent.name) : t("{0} proposera ce qu’il peut prendre en charge", agent.name))}
                  onProviders={isAdmin ? () => openSettings("providers") : null}
                  ai={data.ai}
                  onModel={(model) => patchAgent(agent, { model }, t("{0} utilise maintenant {1}", agent.name, model || data.ai.defaultModel || t("le modèle par défaut")))}
                />
              ) : group ? (
                <GroupWorkspace
                  key={group.id}
                  group={group}
                  me={data.user}
                  team={data.team.members}
                  agents={group.mine === false ? [...data.agents, ...(data.shared ?? [])] : data.agents}
                  approvals={data.approvals}
                  shortcuts={data.user.shortcuts}
                  draft={drafts[view] ?? ""}
                  onDraft={(text) => setDrafts((d) => ({ ...d, [view]: text }))}
                  onActivity={(state) => setActivity((m) => ({ ...m, [view]: state }))}
                  onDecide={decide}
                  onChange={reload}
                  onEdit={() => setGrouping({ group })}
                  onTeam={() => go("team")}
                  onBack={() => go("overview")}
                  onDeleted={() => {
                    go("overview");
                    reload();
                  }}
                />
              ) : view === "team" ? (
                <TeamView data={data} joinToken={joinToken} onJoinDone={joinDone} onBots={() => openSettings("agents")} onChange={reload} />
              ) : view === "documents" ? (
                <Documents documents={data.documents} agents={data.agents} onChange={reload} onNewAgent={() => setCreating(true)} />
              ) : ["shop", "app-shop"].includes(view) || (view === "connectors" && isAdmin) ? (
                <Marketplace key={view} admin={isAdmin} start={view === "shop" ? "poks" : view === "app-shop" ? "mini-apps" : "apps"} miniApps={data.miniApps} onOpenApp={miniApps.open} onChange={reload} agents={data.agents} computers={data.computers} email={data.user.email} onAsk={ask} onAllow={(a) => patchAgent(a, { computer: true })} onInstalled={async (id) => { await reload(); go(id); }} />
              ) : view === "mini-apps" ? (
                <MiniApps apps={data.miniApps} agents={data.agents} onOpen={(id) => go(appView(id))} onAsk={ask} onChange={reload} onNewAgent={() => setCreating(true)} onShop={() => go("app-shop")} />
              ) : view === "usage" ? (
                <Usage data={data} />
              ) : view === "arena" ? (
                <Arena admin={isAdmin} agents={data.agents} stamp={`${data.ai?.name}|${data.ai?.models?.join()}|${(data.providers ?? []).map((p) => `${p.id}:${p.models.join()}`).join("|")}`} onAssign={(agent, c) => patchAgent(agent, { provider: c.provider, model: c.model }, t("{0} répond maintenant avec {1}", agent.name, String(c.model).split("/").pop()))} />
              ) : view === "workflows" ? (
                <Workflows workflows={data.workflows ?? []} agents={data.agents} approvals={data.approvals ?? []} onChange={reload} />
              ) : view === "house" && isAdmin ? (
                <House data={data} onGo={go} onSettings={openSettings} onChange={reload} />
              ) : view === "computers" ? (
                <Computers computers={data.computers} onChange={reload} />
              ) : view === "agenda" ? (
                <Agenda onChange={reload} agenda={data.agenda} plans={data.friends.plans} agents={data.agents} computers={data.computers} email={data.user.email} isAdmin={isAdmin} onAsk={ask} onAllow={(a) => patchAgent(a, { computer: true })} onComputers={() => go("computers")} onOpen={go} onNewAgent={() => setCreating(true)} onMission={addMission} />
              ) : (
                <Place
                  user={data.user}
                  agents={everyone}
                  agenda={data.agenda}
                  activity={activity}
                  pendingFor={pendingFor}
                  ready={data.ai.ready}
                  messages={data.messages}
                  approvals={data.approvals}
                  plans={data.friends.plans}
                  talks={data.friends.talks}
                  onChange={reload}
                  onAsk={ask}
                  onOpen={go}
                  onDecide={decide}
                  onNewAgent={() => setCreating(true)}
                  onAgenda={() => go("agenda")}
                  onProviders={isAdmin ? () => openSettings("providers") : null}
                />
              )}
            </Suspense>
          </MiniAppsContext>
          </DeedsContext>
        </main>
      </div>

      <DocumentViewer />
      <ShareSheet
        agents={everyone}
        onPick={(target, shared) => {
          if (shared.text) setDrafts((d) => ({ ...d, [target.id]: [d[target.id], shared.text].filter(Boolean).join("\n") }));
          if (shared.files.length) setIncoming({ agentId: target.id, files: shared.files });
          go(target.id);
        }}
      />
      <Suspense fallback={null}>
        {settings && (
          <SettingsDialog
            tab={settings.tab}
            initialId={settings.agentId}
            onClose={() => setSettings(null)}
            onLogout={logout}
            onArena={() => {
              setSettings(null);
              go("arena");
            }}
            onNewAgent={() => {
              setSettings(null);
              setCreating(true);
            }}
            data={data}
            onChange={reload}
            onTheme={onTheme}
            onHouse={() => {
              setSettings(null);
              go("house");
            }}
            onRestartSetup={() => {
              setSettings(null);
              onRestartSetup();
            }}
          />
        )}
        {creating && (
          <Hatch
            agents={data.agents}
            onClose={() => setCreating(false)}
            onCreated={async (id) => {
              await reload();
              setCreating(false);
              go(id);
            }}
          />
        )}
        {grouping && (
          <GroupDialog
            group={grouping.group}
            agents={data.agents}
            onClose={() => setGrouping(null)}
            onSaved={async (id) => {
              await reload();
              setGrouping(null);
              go(groupView(id));
            }}
          />
        )}
        {palette && <CommandPalette commands={commands} agents={everyone} onMessage={(hit) => {
          setFocus({ agentId: hit.agentId, id: hit.id });
          go(hit.agentId);
        }} onClose={() => setPalette(false)} />}
      </Suspense>
    </div>
  );
}
