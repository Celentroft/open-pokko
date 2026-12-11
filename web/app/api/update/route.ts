import { admin, fail } from "@/lib/server/api";
import { requestUpdate, updateState } from "@/lib/server/update";

// Réglages → Mises à jour : état de la version et actions du superviseur.
export const GET = admin(() => Response.json(updateState()));

export const POST = admin(({ body }) => {
  const action = body.action === "apply" ? "apply" : body.action === "retry" ? "retry" : "check";
  if (!requestUpdate(action)) return fail("Les mises à jour à chaud demandent de lancer Open-Pokko avec npm run serve.", 409);
  return Response.json(updateState());
});
