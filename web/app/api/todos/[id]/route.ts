import { authed, fail } from "@/lib/server/api";
import { checkTodo, editTodo, removeTodo } from "@/lib/server/handy-tools";

const answer = (found: boolean) => (found ? Response.json({ ok: true }) : fail("Introuvable.", 404));

// Cocher (`done`), ou corriger (`text`, `due`).
export const PATCH = authed(({ user, body, params }) => {
  const id = Number(params.id);
  if (body.text === undefined) return answer(checkTodo(user.id, id, body.done === true));
  try {
    return answer(editTodo(user.id, id, body.text, body.due));
  } catch (error) {
    return fail(error.message);
  }
});
export const DELETE = authed(({ user, params }) => answer(removeTodo(user.id, Number(params.id))));
