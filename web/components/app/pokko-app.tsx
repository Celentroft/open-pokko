"use client";

import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CalendarClock, Home, LogOut, Plus, Settings, UserRound, UsersRound, WifiOff, Plug, Laptop, Store } from "lucide-react";
import { AgentScreen } from "@/components/agents/agent-screen";
import { AgentWorkspace } from "@/components/agents/agent-workspace";
import { Hatch } from "@/components/agents/hatch";
import { CommandPalette } from "@/components/app/command-palette";
import { Agenda } from "@/components/app/agenda";
import { Shop } from "@/components/app/shop";
import { Computers } from "@/components/app/computers";
import { Connectors } from "@/components/app/connectors";
import { Place, pickPok } from "@/components/app/place";
import { THEME_MODES, TopBar } from "@/components/app/top-bar";
import { AuthScreen } from "@/components/auth/auth-screen";
import { LogoMark } from "@/components/brand/logo";
import { Onboarding } from "@/components/onboarding/onboarding";
import { Invitation, TeamView, useInvitations } from "@/components/team/team-view";
import { Button } from "@/components/ui/button";
import { HandsFree } from "@/components/agents/hands-free";
import { FeedbackProvider, useConfirm, useToast } from "@/components/ui/feedback";
import { IconDefaults } from "@/components/ui/icon-provider";
import { api } from "@/lib/client";
import { applyTheme, isDark } from "@/lib/theme";
import { cn } from "@/lib/utils";
import { language, t } from "@/lib/i18n";

const SettingsDialog = lazy(() => import("@/components/settings/settings-dialog").then((m) => ({ default: m.SettingsDialog })));

const NAV = [
  { id: "overview", label: t("La place"), icon: Home },
  { id: "agenda", label: t("Agenda"), icon: CalendarClock },
  { id: "shop", label: t("Shop"), icon: Store },
  { id: "connectors", label: t("Connecteurs"), icon: Plug },
  { id: "computers", label: t("Mes ordinateurs"), icon: Laptop },
  { id: "team", label: t("Équipe"), icon: UsersRound },
];
const PAGES = new Set(NAV.map((n) => n.id));
const store = {
  get: (key, fallback) => {
    try {
      const v = localStorage.getItem(key);
      return v === null ? fallback : JSON.parse(v);
    } catch {
      return fallback;
    }
  },
  set: (key, value) => {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {}
  },
};

// Vue courante dans l'URL : #/team, #/agent/<id>… Le rechargement et « Précédent » fonctionnent.
const parseRoute = (hash) => {
  const [page, id] = hash.replace(/^#\/?/, "").split("/");
  if (page === "agent" && id) return id;
  return PAGES.has(page) ? page : "overview";
};
const routeHash = (view) => (view === "overview" ? "#/" : PAGES.has(view) ? `#/${view}` : `#/agent/${view}`);

function useRoute() {
  const [view, setView] = useState(() => (typeof window === "undefined" ? "overview" : parseRoute(window.location.hash)));
  useEffect(() => {
    const sync = () => setView(parseRoute(window.location.hash));
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, []);
  const go = useCallback((next) => {
    if (window.location.hash !== routeHash(next)) window.location.hash = routeHash(next);
    setView(next);
  }, []);
  return [view, go];
}

// Lien d'invitation ouvert : #/join/<jeton>.
const joinFromHash = () => (typeof window === "undefined" ? null : (window.location.hash.match(/^#\/join\/([\w-]+)/)?.[1] ?? null));

function useSystemDark() {
  const [dark, setDark] = useState(() => typeof window !== "undefined" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const change = () => setDark(media.matches);
    media.addEventListener("change", change);
    return () => media.removeEventListener("change", change);
  }, []);
  return dark;
}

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

// Charge les données du compte, puis affiche la connexion, l'onboarding ou l'app.
export default function PokkoApp() {
  return (
    <IconDefaults>
      <FeedbackProvider>
        <App />
      </FeedbackProvider>
    </IconDefaults>
  );
}

function App() {
  const [data, setData] = useState(undefined); // undefined : chargement, null : déconnecté
  const [setup, setSetup] = useState(null);
  const [error, setError] = useState("");
  const [lost, setLost] = useState(false);
  const [restartSetup, setRestartSetup] = useState(false);
  const toast = useToast();

  const reload = useCallback(async () => {
    try {
      setData(await api("state"));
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
  const seen = useRef<number | null>(null);
  useEffect(() => {
    const done = data.messages.filter((m) => m.from === "agent" && m.via === "mission");
    const latest = Math.max(0, ...done.map((m) => m.id));
    // Au premier chargement, rien n'est nouveau.
    if (seen.current !== null) {
      for (const m of done.filter((m) => m.id > seen.current)) {
        const name = data.agents.find((a) => a.id === m.agentId)?.name ?? t("Un Pok");
        const detail = String(m.error ?? m.text).replace(/[*#`_]/g, "").slice(0, 140);
        toast(t("{0} a fini sa mission", name), { detail });
        if (typeof Notification !== "undefined" && Notification.permission === "granted" && document.hidden) new Notification(t("{0} a fini sa mission", name), { body: detail, icon: "/icon-192.png" });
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
  const [panelOpen, setPanelState] = useState(() => store.get("pokko-panel", false));
  const [settings, setSettings] = useState(null); // { tab, agentId }
  const [creating, setCreating] = useState(false);
  const [palette, setPalette] = useState(false);
  const [drafts, setDrafts] = useState(() => (typeof window === "undefined" ? {} : JSON.parse(sessionStorage.getItem("pokko-drafts") ?? "{}")));
  const [activity, setActivity] = useState({}); // agentId → thinking | working | done
  const [outbox, setOutbox] = useState(null); // message tapé sur la place, envoyé à l'ouverture du chat
  const toast = useToast();
  const confirm = useConfirm();
  const invitations = useInvitations(reload);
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
  const isAdmin = data.user.role === "admin";

  const setPanel = useCallback((v) => {
    setPanelState(v);
    store.set("pokko-panel", v);
  }, []);
  const closePanel = useCallback(() => setPanel(false), [setPanel]);

  useEffect(() => {
    sessionStorage.setItem("pokko-drafts", JSON.stringify(drafts));
  }, [drafts]);

  // Un Pok supprimé ou inconnu dans l'URL : retour à la place.
  useEffect(() => {
    if (!PAGES.has(view) && !agent) go("overview");
  }, [view, agent, go]);

  const pendingFor = useCallback((id) => data.approvals.filter((a) => a.agentId === id && a.status === "pending").length, [data.approvals]);

  // Titre de l'onglet : page courante.
  useEffect(() => {
    const page = agent?.name ?? NAV.find((n) => n.id === view)?.label ?? "Open-Pokko";
    const instance = data.instance.name !== "Open-Pokko" ? ` · ${data.instance.name}` : "";
    document.title = `${view === "overview" ? "Open-Pokko" : `${page} · Open-Pokko`}${instance}`;
  }, [agent, view, data.instance.name]);

  // Palette de commandes : Ctrl/⌘ K.
  useEffect(() => {
    const key = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPalette((p) => !p);
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);

  async function switchProvider(id) {
    try {
      const result = await api(`providers/${id}`, "PATCH", { activate: true });
      if (result.warning) toast(t("Fournisseur activé"), { tone: "info", detail: result.warning });
    } catch (e) {
      toast(t("Changement de fournisseur impossible"), { tone: "error", detail: e.message });
    }
    await reload();
  }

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

  async function logout() {
    if (await confirm({ title: t("Se déconnecter ?"), body: t("Tes Poks continuent de tourner sur ton serveur."), action: t("Se déconnecter") })) onLogout();
  }

  async function clearConversation(a) {
    if (!(await confirm({ title: t("Effacer la conversation avec {0} ?", a.name), body: t("Les messages et réponses de ce Pok seront supprimés. Ses souvenirs et ses rappels sont gardés."), action: "Effacer", danger: true }))) return;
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
      ...NAV.filter((n) => n.id !== "connectors" || isAdmin).map((n) => ({ group: t("Aller à"), label: n.label, icon: n.icon, run: () => go(n.id) })),
      ...[...data.agents, ...data.shared].map((a) => ({ group: t("Poks"), label: a.name, hint: t("Discuter"), avatar: a, run: () => go(a.id) })),
      { group: t("Actions"), label: t("Nouveau Pok"), icon: Plus, run: () => setCreating(true) },
      { group: t("Actions"), label: t("Réglages"), icon: Settings, run: () => openSettings("agents") },
      { group: t("Actions"), label: t("Mon compte"), icon: UserRound, run: () => openSettings("account") },
      ...THEME_MODES.map((m) => ({ group: t("Thème"), label: t("Thème {0}", m.label.toLowerCase()), icon: m.icon, run: () => onTheme({ ...data.user.theme, mode: m.id }) })),
      { group: t("Actions"), label: t("Se déconnecter"), icon: LogOut, run: logout },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [data.agents, data.shared, data.user.theme, go, openSettings, onTheme],
  );

  const page = agent ? null : view;
  const everyone = [...data.agents, ...data.shared];
  const ask = (target, text) => {
    setOutbox({ agentId: target.id, text });
    go(target.id);
  };
  // Depuis l'agenda : ouvre le bon Pok avec le début de la phrase.
  const addToAgenda = () => {
    const target = pickPok(t("Rappelle-moi"), everyone);
    if (!target) return setCreating(true);
    setDrafts((d) => ({ ...d, [target.id]: t("Rappelle-moi de ") }));
    go(target.id);
  };

  const addMission = () => {
    const target = pickPok(t("Tous les matins"), everyone);
    if (!target) return setCreating(true);
    setDrafts((d) => ({ ...d, [target.id]: t("Tous les matins à 8 h, ") }));
    go(target.id);
  };
  useMissionAlerts(data);

  return (
    <div className="relative flex h-dvh overflow-hidden bg-background text-foreground">
      <a href="#contenu" className="sr-only z-50 rounded-control bg-surface px-3 py-2 text-ui font-medium shadow-raised focus:not-sr-only focus:fixed focus:left-3 focus:top-3">
        {t("Aller au contenu")}
      </a>

      <div className="dots relative flex min-w-0 flex-1 flex-col">
        {lost && (
          <div role="status" className="flex shrink-0 items-center justify-center gap-2 bg-warning-tint px-4 py-2 text-caption font-medium text-warning">
            <WifiOff size={14} /> {t("Connexion au serveur perdue, nouvelle tentative…")}
          </div>
        )}
        {view !== "team" &&
          data.team.invitations.map((i) => (
            <Invitation key={i.id} className="mx-3 mt-3 shrink-0" from={i.from} onAccept={() => invitations.accept(i)} onDecline={() => invitations.decline(i)} />
          ))}
        {!agent && (
          <TopBar
            view={view}
            hasComputers={data.computers.length > 0}
            user={data.user}
            invitations={data.team.invitations.length}
            onGo={go}
            onSearch={() => setPalette(true)}
            onSettings={openSettings}
            onTheme={(mode) => onTheme({ ...data.user.theme, mode })}
            onLogout={logout}
          />
        )}
        <HandsFree agents={data.agents} view={view} onOpen={go} />
        <div className="relative flex min-h-0 flex-1">
          <main id="contenu" tabIndex={-1} key={page ?? "agent"} className="min-w-0 flex-1 outline-none">
            {agent ? (
              <AgentWorkspace
                key={agent.id}
                agent={agent}
                memories={data.memories.filter((m) => m.agentId === agent.id)}
                reminders={data.agenda.reminders.filter((r) => r.agentId === agent.id)}
                onAgenda={() => go("agenda")}
                onBack={() => go("overview")}
                initial={outbox?.agentId === agent.id ? outbox.text : null}
                onInitialSent={() => setOutbox(null)}
                // Pok partagé : ses collègues sont ceux du même propriétaire.
                agents={agent.shared ? data.shared.filter((a) => a.shared.ownerId === agent.shared.ownerId) : data.agents}
                messages={data.messages.filter((m) => m.agentId === agent.id)}
                approvals={data.approvals}
                pending={pendingFor(agent.id)}
                activity={activity[agent.id]}
                draft={drafts[agent.id] ?? ""}
                onDraft={(text) => setDrafts((d) => ({ ...d, [agent.id]: text }))}
                onActivity={(state) => {
                  setActivity((m) => ({ ...m, [agent.id]: state }));
                  if (state === "done") setTimeout(() => setActivity((m) => (m[agent.id] === "done" ? { ...m, [agent.id]: null } : m)), 1500);
                }}
                onDecide={async (id, approve, args) => {
                  // Optimiste : la carte passe tout de suite à « approuvé » ou « refusé ».
                  setData((d) => ({ ...d, approvals: d.approvals.map((a) => (a.id === id ? { ...a, status: approve ? "approved" : "rejected" } : a)) }));
                  try {
                    await api(`approvals/${id}`, "POST", { approve, args });
                  } catch (e) {
                    toast(approve ? t("Action non exécutée") : t("Refus non enregistré"), { tone: "error", detail: e.message });
                  }
                  await reload();
                }}
                onSent={reload}
                panelOpen={panelOpen}
                onTogglePanel={() => setPanel(!panelOpen)}
                onConfigure={() => openSettings("agents", agent.id)}
                onPause={agent.shared ? null : () => togglePause(agent)}
                onClear={() => clearConversation(agent)}
                computers={data.computers}
                onPickComputer={(computerId) => patchAgent(agent, { computerId }, computerId ? t("{0} n’utilise plus que cet ordinateur", agent.name) : t("{0} peut utiliser tous tes ordinateurs", agent.name))}
                onComputer={data.computers.length ? () => patchAgent(agent, { computer: !agent.computer }, agent.computer ? t("{0} n’a plus accès à tes ordinateurs", agent.name) : t("{0} peut travailler sur tes ordinateurs", agent.name)) : undefined}
                onBrowser={() => patchAgent(agent, { browser: !agent.browser }, agent.browser ? t("{0} n’a plus de navigateur", agent.name) : t("{0} a un navigateur", agent.name))}
                onProviders={isAdmin ? () => openSettings("providers") : null}
              />
            ) : view === "team" ? (
              <TeamView data={data} joinToken={joinToken} onJoinDone={joinDone} onChange={reload} />
            ) : view === "shop" ? (
              <Shop onInstalled={async (id) => { await reload(); go(id); }} />
            ) : view === "connectors" && isAdmin ? (
              <Connectors agents={data.agents} />
            ) : view === "computers" ? (
              <Computers computers={data.computers} onChange={reload} />
            ) : view === "agenda" ? (
              <Agenda onChange={reload} agenda={data.agenda} agents={data.agents} onOpen={go} onAdd={addToAgenda} onMission={addMission} />
            ) : (
              <Place
                user={data.user}
                agents={everyone}
                messages={data.messages}
                agenda={data.agenda}
                activity={activity}
                pendingFor={pendingFor}
                ready={data.ai.ready}
                onAsk={ask}
                onOpen={go}
                onNewAgent={() => setCreating(true)}
                onAgenda={() => go("agenda")}
                onProviders={isAdmin ? () => openSettings("providers") : null}
              />
            )}
          </main>
          {agent && !agent.shared && panelOpen && (
            <AgentScreen agent={agent} approvals={data.approvals} messages={data.messages.filter((m) => m.agentId === agent.id)} onClose={closePanel} />
          )}
        </div>
      </div>

      {settings && (
        <Suspense fallback={null}>
          <SettingsDialog
            tab={settings.tab}
            onTab={(tab) => setSettings({ ...settings, tab })}
            initialId={settings.agentId}
            onClose={() => setSettings(null)}
            onLogout={logout}
            onNewAgent={() => {
              setSettings(null);
              setCreating(true);
            }}
            data={data}
            onChange={reload}
            onTheme={onTheme}
            onRestartSetup={() => {
              setSettings(null);
              onRestartSetup();
            }}
          />
        </Suspense>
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
      {palette && <CommandPalette commands={commands} onClose={() => setPalette(false)} />}
    </div>
  );
}
