import { authed, fail } from "@/lib/server/api";
import { verifyBot } from "@/lib/server/bots";

export const POST = authed(async ({ body }) => {
  try {
    return Response.json({ botName: await verifyBot(body.platform, String(body.token ?? "").trim()) });
  } catch (error) {
    return fail(error.message);
  }
});
