import { activeProvider, listProviders, publicProvider } from "@/lib/server/ai";
import { publicAgent } from "@/lib/server/agents";
import { authed } from "@/lib/server/api";
import { adminUser, badgesFor } from "@/lib/server/badges";
import { db, getSetting } from "@/lib/server/db";
import { listComputers } from "@/lib/server/devices";
import { listDocuments } from "@/lib/server/documents";
import { listGroups } from "@/lib/server/groups";
import { listWorkflows } from "@/lib/server/workflows";
import { listTodos } from "@/lib/server/handy-tools";
import { firstMessages, listTopics, recentMessages } from "@/lib/server/history";
import { withNews } from "@/lib/server/mini-app-shop";
import { listMiniApps } from "@/lib/server/mini-apps";
import { listMissions } from "@/lib/server/missions";
import { dataDir } from "@/lib/server/secret";
import { sharedAgents, teamState } from "@/lib/server/team";
import { publicApproval } from "@/lib/server/tools";
import { sanitizeTheme } from "@/lib/theme";

export const GET = authed(({ user }) => {
  const provider = activeProvider();
  const agents = db().prepare("SELECT * FROM agents WHERE user_id = ? ORDER BY created_at, rowid").all(user.id);
  // Une ligne par action : sert à calculer les stats dans le fuseau du navigateur.
  const log = db()
    .prepare(
      `SELECT kind, agent_id AS agentId, created_at AS time,
        CASE WHEN kind = 'tokens' THEN json_extract(data, '$.total') END AS tokens,
        CASE WHEN kind = 'tokens' THEN json_extract(data, '$.input') END AS input,
        CASE WHEN kind = 'tokens' THEN json_extract(data, '$.output') END AS output,
        CASE WHEN kind = 'tokens' THEN json_extract(data, '$.model') END AS model
       FROM activity WHERE user_id = ? AND kind != 'topic' AND created_at > ?`,
    )
    .all(user.id, Date.now() - 366 * 864e5);
  const isAdmin = user.role === "admin";

  return Response.json({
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
      ? { ready: true, name: provider.name, defaultModel: provider.default_model, models: JSON.parse(provider.models) }
      : { ready: false, models: [] },
    providers: isAdmin ? listProviders().map(publicProvider) : [],
    agents: agents.map((a) => publicAgent(a, !!provider)),
    // Poks des équipes rejointes.
    shared: sharedAgents(user.id, !!provider),
    groups: listGroups(user.id),
    workflows: listWorkflows(user.id),
    team: teamState(user.id),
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
    topics: listTopics(user.id),
    firstMessages: firstMessages(user.id),
    log: log.map((r) => ({ ...r })),
    approvals: db()
      .prepare("SELECT * FROM approvals WHERE user_id = ? ORDER BY created_at DESC LIMIT 100")
      .all(user.id)
      .map(publicApproval),
  });
});
