import { admin, fail } from "@/lib/server/api";
import { addConnector, listConnectors } from "@/lib/server/mcp";

// Réservé à l'administrateur : un connecteur peut lancer un programme sur le serveur.
export const GET = admin(({ user }) => Response.json({ connectors: listConnectors(user.id) }));

export const POST = admin(async ({ user, body }) => {
  try {
    return Response.json({ id: await addConnector(user.id, body) });
  } catch (error) {
    return fail(error.message);
  }
});
