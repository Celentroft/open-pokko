import { authed, fail } from "@/lib/server/api";
import { saveData } from "@/lib/server/mini-apps";

// Ce que l'app vient d'écrire. `data` dans la réponse : un autre appareil a écrit avant, rien n'a été enregistré.
export const POST = authed(({ user, params, body }) => {
  try {
    const saved = saveData(user.id, params.id, body.base, body.changes);
    return saved ? Response.json(saved) : fail("Cette mini-app n’existe plus.", 404);
  } catch (error) {
    return fail(error.message, error.status);
  }
});
