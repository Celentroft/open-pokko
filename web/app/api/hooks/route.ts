import { authed, fail } from "@/lib/server/api";
import { addHook, listHooks } from "@/lib/server/hooks";

export const GET = authed(({ user }) => Response.json({ hooks: listHooks(user.id) }));

export const POST = authed(({ user, body }) => {
  try {
    return Response.json({ id: addHook(user.id, body) });
  } catch (error) {
    return fail(error.message);
  }
});
