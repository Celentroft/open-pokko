import { findAgent } from "@/lib/server/agents";
import { authed, fail } from "@/lib/server/api";
import { PLATFORMS, escapeHtml, sendMessage } from "@/lib/server/bots";
import { logActivity } from "@/lib/server/db";

export const POST = authed(async ({ user, body, params }) => {
  const row = findAgent(user.id, params.id);
  if (!row || !PLATFORMS.includes(body.platform) || !row[body.platform]) return fail("Canal introuvable.", 404);
  const { name } = JSON.parse(row.config);
  try {
    await sendMessage(body.platform, JSON.parse(row[body.platform]), {
      text: `👋 Test de ${name}\n\nTout est prêt : les messages de ${name} arriveront ici.\n\n— Open-Pokko`,
      html: `👋 <b>Test de ${escapeHtml(name)}</b>\n\nTout est prêt : les messages de ${escapeHtml(name)} arriveront ici.\n\n— Open-Pokko`,
      embed: { title: `👋 Test de ${name}`, description: `Tout est prêt : les messages de ${name} arriveront ici.`, color: 0xff7a59, footer: { text: "Open-Pokko" } },
    });
  } catch (error) {
    return fail(error.message, 502);
  }
  logActivity(user.id, row.id, "notification", { platform: body.platform });
  return Response.json({ ok: true });
});
