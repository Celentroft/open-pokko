import { sanitizeConfig } from "@/lib/agents";
import { closeBrowser } from "./browser";
import { db } from "./db";
import { dropRole, refreshDiscord } from "./discord";
import { refreshSlack } from "./slack";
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

export async function removeAgent(row: any) {
  if (row.discord) await dropRole(JSON.parse(row.discord));
  db().prepare("DELETE FROM agents WHERE id = ?").run(row.id);
  db().prepare("DELETE FROM files WHERE agent_id = ?").run(row.id);
  if (row.discord) refreshDiscord();
  if (row.telegram) refreshTelegram();
  if (row.slack) refreshSlack();
}
