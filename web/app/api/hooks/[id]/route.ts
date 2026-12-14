import { authed, fail } from "@/lib/server/api";
import { editHook, removeHook } from "@/lib/server/hooks";

const missing = () => fail("Déclencheur introuvable.", 404);

export const PATCH = authed(({ user, params, body }) => {
  try {
    return editHook(user.id, params.id, body) ? Response.json({ ok: true }) : missing();
  } catch (error) {
    return fail(error.message);
  }
});

export const DELETE = authed(({ user, params }) => (removeHook(user.id, params.id) ? Response.json({ ok: true }) : missing()));
