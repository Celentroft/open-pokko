import { removeAgent, saveConfig } from "@/lib/server/agent-ops";
import { findAgent } from "@/lib/server/agents";
import { authed, fail } from "@/lib/server/api";
import { PLATFORMS, buildChannel } from "@/lib/server/bots";
import { db } from "@/lib/server/db";
import { dropRole, refreshDiscord } from "@/lib/server/discord";
import { refreshSlack } from "@/lib/server/slack";
import { refreshTelegram } from "@/lib/server/telegram";
import { decrypt } from "@/lib/server/secret";
import { forgetDeeds } from "@/lib/server/deeds";
import { forgetSummary } from "@/lib/server/summary";
import { accessibleAgent } from "@/lib/server/team";

const clearMessages = (userId, agentId) => {
  db().prepare("DELETE FROM activity WHERE agent_id = ? AND user_id = ? AND kind IN ('message', 'reply', 'topic')").run(agentId, userId);
  db().prepare("DELETE FROM files WHERE agent_id = ? AND user_id = ?").run(agentId, userId);
  forgetSummary(userId, agentId);
  forgetDeeds(userId, agentId);
};

export const PATCH = authed(async ({ user, body, params }) => {
  // Un membre d'équipe ne peut qu'effacer sa propre conversation.
  if (Object.keys(body).join() === "clearMessages" && accessibleAgent(user.id, params.id)) {
    if (body.clearMessages === true) clearMessages(user.id, params.id);
    return Response.json({ ok: true });
  }
  const row = findAgent(user.id, params.id);
  if (!row) return fail("Pok introuvable.", 404);

  if (body.config) {
    try {
      await saveConfig(row, body.config);
    } catch (error) {
      return fail(error.message);
    }
  }
  // Efface la conversation de ce Pok (messages et réponses), sans toucher au reste.
  if (body.clearMessages === true) clearMessages(user.id, row.id);
  // Canal : un objet pour le (re)configurer, null pour le retirer.
  // Un token vide garde l'actuel : on peut changer de salon sans le ressaisir.
  for (const platform of PLATFORMS) {
    if (body[platform] === undefined) continue;
    const old = row[platform] ? JSON.parse(row[platform]) : null;
    let next = null;
    if (body[platform] !== null) {
      const input = { ...body[platform] };
      if (!String(input.token ?? "").trim()) {
        if (!old) return fail("Colle le token du bot.");
        input.token = decrypt(old.token);
      }
      // Slack : le jeton d'application se garde comme l'autre.
      if (platform === "slack" && !String(input.appToken ?? "").trim() && old?.appToken) input.appToken = decrypt(old.appToken);
      try {
        next = await buildChannel(platform, input);
      } catch (error) {
        return fail(error.message);
      }
      // Même bot, même salon : on garde l'identité déjà synchronisée et son rôle.
      if (old && decrypt(old.token) === input.token.trim() && old.target === next.target) {
        next = { ...old, ...next, token: old.token };
      }
    }
    // Autre bot ou bot retiré : son rôle coloré ne sert plus.
    if (platform === "discord" && old?.roleId && next?.roleId !== old.roleId) await dropRole(old);
    db().prepare(`UPDATE agents SET ${platform} = ? WHERE id = ?`).run(next ? JSON.stringify(next) : null, row.id);
  }
  if (body.discord !== undefined) refreshDiscord();
  if (body.telegram !== undefined) refreshTelegram();
  if (body.slack !== undefined) refreshSlack();
  return Response.json({ ok: true });
});

export const DELETE = authed(async ({ user, params }) => {
  const row = findAgent(user.id, params.id);
  if (row) await removeAgent(row);
  return Response.json({ ok: true });
});
