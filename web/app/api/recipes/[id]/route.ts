import { authed, fail } from "@/lib/server/api";
import { removeRecipe } from "@/lib/server/recipes";

export const DELETE = authed(({ user, params }) => (removeRecipe(user.id, params.id) ? Response.json({ ok: true }) : fail("Outil introuvable.", 404)));
