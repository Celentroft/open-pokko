import { authed, fail } from "@/lib/server/api";
import { addTodo } from "@/lib/server/handy-tools";

export const POST = authed(({ user, body }) => {
  try {
    return Response.json({ id: addTodo(user.id, null, body.text, body.due || undefined) });
  } catch (error) {
    return fail(error.message);
  }
});
