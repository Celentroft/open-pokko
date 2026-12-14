import { findAgent } from "@/lib/server/agents";
import { authed, fail } from "@/lib/server/api";
import { PLATFORMS, escapeHtml, sendMessage } from "@/lib/server/bots";
import { logActivity } from "@/lib/server/db";
import { inLang } from "@/lib/server/lang";

export const POST = authed(async ({ user, body, params }) => {
  const row = findAgent(user.id, params.id);
  if (!row || !PLATFORMS.includes(body.platform) || !row[body.platform]) return fail("Canal introuvable.", 404);
  const { name } = JSON.parse(row.config);
  const title = inLang(user.lang, `👋 Test de ${name}`);
  const ready = inLang(user.lang, `Tout est prêt : les messages de ${name} arriveront ici.`);
  try {
    await sendMessage(body.platform, JSON.parse(row[body.platform]), {
      text: `${title}\n\n${ready}\n\n— Open-Pokko`,
      html: `<b>${escapeHtml(title)}</b>\n\n${escapeHtml(ready)}\n\n— Open-Pokko`,
      embed: { title, description: ready, color: 0xff7a59, footer: { text: "Open-Pokko" } },
    });
  } catch (error) {
    return fail(error.message, 502);
  }
  logActivity(user.id, row.id, "notification", { platform: body.platform });
  return Response.json({ ok: true });
});
