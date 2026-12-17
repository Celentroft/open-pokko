import { authed, fail } from "@/lib/server/api";
import { createWorkflow } from "@/lib/server/workflows";

export const POST = authed(({ user, body }) => {
  try {
    return Response.json({ id: createWorkflow(user.id, body) });
  } catch (error) {
    return fail(error.message);
  }
});
