import { saveConfig } from "@/lib/server/agent-ops";
import { findAgent } from "@/lib/server/agents";
import { admin, authed, fail } from "@/lib/server/api";
import { burrowsAvailable, createBurrow } from "@/lib/server/burrows";

// Ce serveur sait-il créer un terrier tout seul ? Réservé à l'administrateur : ce sont des conteneurs sur sa machine.
export const GET = authed(async ({ user }) => Response.json({ burrows: user.role === "admin" && (await burrowsAvailable()) }));

// Crée un terrier. Avec agentId : il porte le nom du Pok et devient son ordinateur.
export const POST = admin(async ({ user, body }) => {
  const row = body.agentId ? findAgent(user.id, String(body.agentId)) : null;
  if (body.agentId && !row) return fail("Pok introuvable.", 404);
  const name = String(row ? JSON.parse(row.config).name : (body.name ?? "")).trim() || "Terrier";
  try {
    const id = await createBurrow(user.id, name);
    if (row) await saveConfig(row, { computer: true, computerId: id });
    return Response.json({ id });
  } catch (error) {
    return fail(error.message, 502);
  }
});
