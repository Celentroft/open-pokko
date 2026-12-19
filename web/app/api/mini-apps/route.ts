import { authed, fail } from "@/lib/server/api";
import { keepMiniApp } from "@/lib/server/mini-apps";

// Garder une page écrite dans le chat.
export const POST = authed(({ user, body }) => {
  try {
    return Response.json({ id: keepMiniApp(user.id, body.fileId) });
  } catch (error) {
    return fail(error.message, error.status);
  }
});
