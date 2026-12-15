import { randomUUID } from "node:crypto";
import { AGENT_TYPES } from "@/lib/agents";
import { db } from "./db";

// État du bot Discord, lu dans l'état partagé de lib/server/discord.js (sans l'importer : il dépend de ce module).
function busyState(agentId) {
  const entry = globalThis.__pokkoBusy?.get(agentId);
  if (!entry || Date.now() - entry.at > 15 * 60_000) return null;
  return { via: entry.via, from: entry.from };
}

function botStatus(agentId) {
  const bot = globalThis.__pokkoDiscord?.bots.get(agentId);
  return bot ? { status: bot.status, error: bot.error ?? null } : null;
}

// Même principe pour Telegram. Vers un groupe, le bot ne fait qu'envoyer : pas d'état.
function telegramStatus(agentId) {
  const bot = (globalThis as any).__pokkoTelegram?.bots.get(agentId);
  return bot ? { status: bot.status, error: bot.error ?? null } : null;
}

// Slack : même principe, l'état est celui de lib/server/slack.ts.
function slackStatus(agentId) {
  const bot = (globalThis as any).__pokkoSlack?.bots.get(agentId);
  return bot ? { status: bot.status, error: bot.error ?? null } : null;
}

// Teams n'a pas de connexion ouverte : « en ligne » veut dire qu'on sait où répondre au propriétaire.
function teamsStatus(row) {
  return { status: JSON.parse(row.teams).ref ? "online" : "waiting", error: null };
}

export type Channels = { telegram?: any; discord?: any; slack?: any; teams?: any };

export function insertAgent(userId, config, channels: Channels = {}) {
  const id = randomUUID();
  db()
    .prepare("INSERT INTO agents (id, user_id, config, telegram, discord, created_at, slack, teams) VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
    .run(
      id,
      userId,
      JSON.stringify(config),
      channels.telegram ? JSON.stringify(channels.telegram) : null,
      channels.discord ? JSON.stringify(channels.discord) : null,
      Date.now(),
      channels.slack ? JSON.stringify(channels.slack) : null,
      channels.teams ? JSON.stringify(channels.teams) : null,
    );
  return id;
}

export function findAgent(userId, id) {
  return db().prepare("SELECT * FROM agents WHERE id = ? AND user_id = ?").get(id, userId);
}

// Version publique d'un agent : sans les tokens.
export function publicAgent(row, aiReady) {
  const channel = (raw, live?) => {
    if (!raw) return null;
    const { target, botName, appId, tenant } = JSON.parse(raw);
    // Pas des secrets : l'identifiant de l'application Teams et son locataire se modifient à l'écran.
    return { target, botName, ...(appId ? { appId, tenant } : {}), ...(live ? { live } : {}) };
  };
  const config = JSON.parse(row.config);
  const type = AGENT_TYPES[config.type];
  return {
    id: row.id,
    ...config,
    offline: type.offline ?? (aiReady ? null : "Aucun fournisseur IA n'est configuré."),
    telegram: channel(row.telegram, telegramStatus(row.id)),
    // busy : l'agent répond ailleurs (Discord, consultation par un collègue).
    busy: busyState(row.id),
    // live : état de la connexion du bot au Gateway (null quand l'agent est en pause).
    discord: channel(row.discord, botStatus(row.id)),
    slack: channel(row.slack, slackStatus(row.id)),
    teams: channel(row.teams, row.teams ? teamsStatus(row) : null),
  };
}
