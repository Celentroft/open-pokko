import { authed, fail } from "@/lib/server/api";
import { createGroup } from "@/lib/server/groups";

export const POST = authed(({ user, body }) => {
  try {
    return Response.json({ id: createGroup(user.id, body) });
  } catch (error) {
    return fail(error.message);
  }
});
