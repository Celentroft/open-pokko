import { admin, fail } from "@/lib/server/api";
import { addConnector, listConnectors, reconnect } from "@/lib/server/mcp";

// Réservé à l'administrateur : un connecteur peut lancer un programme sur le serveur.
export const GET = admin(({ user }) => Response.json({ connectors: listConnectors(user.id) }));

// Renvoie { id }, ou { redirect } quand il faut d'abord se connecter chez le service.
export const POST = admin(async ({ request, user, body }) => {
  const origin = request.headers.get("origin") ?? "";
  try {
    return Response.json(body.reconnect ? await reconnect(user.id, String(body.reconnect), origin) : await addConnector(user.id, body, origin));
  } catch (error) {
    return fail(error.message);
  }
});
