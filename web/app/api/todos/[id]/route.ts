import { authed, fail } from "@/lib/server/api";
import { checkTodo, removeTodo } from "@/lib/server/handy-tools";

export const PATCH = authed(({ user, body, params }) => (checkTodo(user.id, Number(params.id), body.done === true) ? Response.json({ ok: true }) : fail("Introuvable.", 404)));
export const DELETE = authed(({ user, params }) => (removeTodo(user.id, Number(params.id)) ? Response.json({ ok: true }) : fail("Introuvable.", 404)));
