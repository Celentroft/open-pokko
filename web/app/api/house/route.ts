import { admin, fail } from "@/lib/server/api";
import { ACTIONS, houseState, isService } from "@/lib/server/house";

// La maison des Poks. Réservé à l'administrateur : installer, c'est lancer un conteneur sur sa machine.
export const GET = admin(async ({ user }) => Response.json(await houseState(user.id)));

// Deux mots, pris dans deux listes. Rien d'autre de la requête n'est lu.
export const POST = admin(async ({ user, body }) => {
  const { service, action } = body;
  if (!isService(service) || typeof action !== "string" || !Object.hasOwn(ACTIONS, action)) return fail("Action inconnue.");
  try {
    await ACTIONS[action as keyof typeof ACTIONS](service, user.id);
    return Response.json(await houseState(user.id));
  } catch (error) {
    return fail(String(error.message).startsWith("Docker :") ? "Docker ne répond pas comme prévu. Réessaie dans un instant." : error.message, 409);
  }
});
