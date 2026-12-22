import { activeProvider, listProviders, publicProvider } from "@/lib/server/ai";
import { publicAgent } from "@/lib/server/agents";
import { authed, unlessSame } from "@/lib/server/api";
import { adminUser, badgesFor } from "@/lib/server/badges";
import { db, getSetting } from "@/lib/server/db";
import { listDeeds } from "@/lib/server/deeds";
import { listComputers } from "@/lib/server/devices";
import { listDocuments } from "@/lib/server/documents";
import { talksState } from "@/lib/server/friend-talks";
import { friendsState } from "@/lib/server/friends";
import { listGroups } from "@/lib/server/groups";
import { listWorkflows } from "@/lib/server/workflows";
import { listTodos } from "@/lib/server/handy-tools";
import { firstMessages, listTopics, recentMessages, yearLog } from "@/lib/server/history";
import { withNews } from "@/lib/server/mini-app-shop";
import { listMiniApps } from "@/lib/server/mini-apps";
import { listMissions } from "@/lib/server/missions";
import { dataDir } from "@/lib/server/secret";
import { sharedAgents, teamState } from "@/lib/server/team";
import { publicApproval } from "@/lib/server/tools";
import { sanitizeTheme } from "@/lib/theme";

export const GET = authed(({ user, request }) => {
  const provider = activeProvider();
  const agents = db().prepare("SELECT * FROM agents WHERE user_id = ? ORDER BY created_at, rowid").all(user.id);
  const isAdmin = user.role === "admin";

  return unlessSame(request, {
    user: {
      id: user.id,
      badges: badgesFor(user),
      email: user.email,
      name: user.name,
      avatar: user.avatar,
      role: user.role,
      lang: user.lang ?? null,
      shortcuts: JSON.parse(user.shortcuts ?? "[]"),
      theme: sanitizeTheme(user.theme ? JSON.parse(user.theme) : getSetting("theme", null)),
      createdAt: user.created_at,
    },
    instance: {
      name: getSetting("instanceName", "Open-Pokko"),
      registrationOpen: getSetting("registrationOpen", false),
      setupDone: getSetting("setupDone", false),
      // Emplacement réel des données, montré seulement à l'admin.
      dataDir: isAdmin ? dataDir() : null,
      users: isAdmin
        ? db().prepare("SELECT * FROM users ORDER BY id").all().map(adminUser)
        : [],
    },
    ai: provider
      ? {
          ready: true,
          id: provider.id,
          name: provider.name,
          defaultModel: provider.default_model,
          models: JSON.parse(provider.models),
          // Les autres fournisseurs : un Pok peut répondre avec l'un de leurs modèles (choisi ici ou dans l'Arène).
          others: listProviders().filter((p) => !p.active).map((p) => ({ id: p.id, name: p.name, models: JSON.parse(p.models) })),
        }
      : { ready: false, models: [] },
    providers: isAdmin ? listProviders().map(publicProvider) : [],
    agents: agents.map((a) => publicAgent(a, !!provider)),
    // Poks des équipes rejointes.
    shared: sharedAgents(user.id, !!provider),
    groups: listGroups(user.id),
    workflows: listWorkflows(user.id),
    team: teamState(user.id),
    friends: { ...friendsState(user.id), talks: talksState(user.id) },
    computers: listComputers(user.id),
    agenda: {
      missions: listMissions(user.id),
      todos: listTodos(user.id),
      reminders: db()
        .prepare("SELECT id, agent_id AS agentId, text, due_at AS at FROM reminders WHERE user_id = ? ORDER BY due_at LIMIT 50")
        .all(user.id)
        .map((r) => ({ ...r })),
      meetings: db()
        .prepare("SELECT agent_id AS agentId, time, topic FROM meetings WHERE user_id = ? ORDER BY time")
        .all(user.id)
        .map((r) => ({ ...r })),
    },
    miniApps: withNews(listMiniApps(user.id), user.lang ?? "fr"),
    documents: listDocuments(user.id),
    // Ce que chaque Pok a retenu, pour son carnet.
    memories: db()
      .prepare("SELECT id, agent_id AS agentId, text FROM memories WHERE user_id = ? ORDER BY id DESC LIMIT 200")
      .all(user.id)
      .map((r) => ({ ...r })),
    messages: recentMessages(user.id),
    deeds: listDeeds(user.id),
    topics: listTopics(user.id),
    firstMessages: firstMessages(user.id),
    approvals: db()
      .prepare("SELECT * FROM approvals WHERE user_id = ? ORDER BY created_at DESC LIMIT 100")
      .all(user.id)
      .map(publicApproval),
    // Une page ouverte avant la mise à jour ne dit pas log=0 : elle attend encore le journal ici.
    ...(new URL(request.url).searchParams.get("log") !== "0" && { log: yearLog(user.id) }),
  });
});
