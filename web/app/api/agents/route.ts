import { sanitizeConfig } from "@/lib/agents";
import { insertAgent } from "@/lib/server/agents";
import { authed, fail } from "@/lib/server/api";
import { PLATFORMS, buildChannel } from "@/lib/server/bots";
import { logActivity } from "@/lib/server/db";
import { refreshDiscord } from "@/lib/server/discord";
import { refreshSlack } from "@/lib/server/slack";
import { refreshTelegram } from "@/lib/server/telegram";

export const POST = authed(async ({ user, body }) => {
  const config = sanitizeConfig(body.config);
  if (!config.name) return fail("Donne un nom à ton Pok.");
  const channels: Record<string, any> = {};
  try {
    for (const platform of PLATFORMS) {
      if (body[platform]) channels[platform] = await buildChannel(platform, body[platform]);
    }
  } catch (error) {
    return fail(error.message);
  }
  const id = insertAgent(user.id, config, channels);
  logActivity(user.id, id, "agent");
  // Le bot Discord démarre tout de suite, sans attendre le prochain passage.
  if (channels.discord) refreshDiscord();
  if (channels.telegram) refreshTelegram();
  if (channels.slack) refreshSlack();
  return Response.json({ id });
});
