import { authed, fail } from "@/lib/server/api";
import { verifyBot } from "@/lib/server/bots";
import { recentChats } from "@/lib/server/telegram";

export const POST = authed(async ({ body }) => {
  const token = String(body.token ?? "").trim();
  try {
    const botName = await verifyBot(body.platform, token, { appToken: String(body.appToken ?? "").trim(), appId: String(body.appId ?? ""), tenant: String(body.tenant ?? "") });
    // Telegram : qui vient d'écrire au bot ? Ça évite de chercher son identifiant.
    return Response.json({ botName, chats: body.platform === "telegram" ? await recentChats(token) : [] });
  } catch (error) {
    return fail(error.message);
  }
});
