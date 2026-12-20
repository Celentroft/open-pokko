import { authed, fail } from "@/lib/server/api";
import { undoDeed } from "@/lib/server/deeds";

// Défaire ce qu'un Pok a fait, depuis le journal ou la conversation.
export const POST = authed(async ({ user, params }) => {
  try {
    await undoDeed(user.id, Number(params.id));
    return Response.json({ ok: true });
  } catch (error) {
    return fail(error.message, 409);
  }
});
