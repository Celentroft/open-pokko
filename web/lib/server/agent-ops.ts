import { sanitizeConfig } from "@/lib/agents";
import { closeBrowser } from "./browser";
import { db } from "./db";
import { forgetDeeds } from "./deeds";
import { dropRole, refreshDiscord } from "./discord";
import { refreshSlack } from "./slack";
import { forgetSummary } from "./summary";
import { refreshTelegram } from "./telegram";

// Changer ou supprimer un Pok, depuis l'app ou par un autre Pok.

export async function saveConfig(row: any, changes: any) {
  const config = sanitizeConfig({ ...JSON.parse(row.config), ...changes });
  if (!config.name) throw new Error("Donne un nom à ton Pok.");
  db().prepare("UPDATE agents SET config = ? WHERE id = ?").run(JSON.stringify(config), row.id);
  if (!config.browser) await closeBrowser(row.id);
  if (row.discord) refreshDiscord();
  if (row.telegram) refreshTelegram();
  if (row.slack) refreshSlack();
  return config;
}

// Efface la conversation d'une personne avec un Pok, et les demandes restées sans réponse : plus aucune carte ne les montre.
export function clearMessages(userId: number, agentId: string) {
  db().prepare("UPDATE approvals SET status = 'rejected' WHERE agent_id = ? AND user_id = ? AND status = 'pending'").run(agentId, userId);
  db().prepare("DELETE FROM activity WHERE agent_id = ? AND user_id = ? AND kind IN ('message', 'reply', 'topic')").run(agentId, userId);
  db().prepare("DELETE FROM files WHERE agent_id = ? AND user_id = ?").run(agentId, userId);
  forgetSummary(userId, agentId);
  forgetDeeds(userId, agentId);
}

export async function removeAgent(row: any) {
  if (row.discord) await dropRole(JSON.parse(row.discord));
  db().prepare("DELETE FROM agents WHERE id = ?").run(row.id);
  db().prepare("DELETE FROM files WHERE agent_id = ?").run(row.id);
  // Sa conversation part avec lui : celle de son propriétaire, et celles des membres de l'équipe.
  for (const { user_id } of db().prepare("SELECT user_id FROM activity WHERE agent_id = ? UNION SELECT user_id FROM approvals WHERE agent_id = ?").all(row.id, row.id) as any[]) clearMessages(user_id, row.id);
  if (row.discord) refreshDiscord();
  if (row.telegram) refreshTelegram();
  if (row.slack) refreshSlack();
}
