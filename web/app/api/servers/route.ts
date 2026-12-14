import { admin, fail } from "@/lib/server/api";
import { addHost, keyCommand, learnSystems, listHosts, removeHost } from "@/lib/server/mcp";
import { KeyNeeded } from "@/lib/server/servers";
import { tailnet } from "@/lib/server/tailnet";

// Les serveurs joignables en SSH, et le réseau Tailscale qui y mène.
export const GET = admin(async ({ request, user }) => {
  if (new URL(request.url).searchParams.has("systems")) await learnSystems(user.id);
  return Response.json({ hosts: listHosts(user.id), tailscale: await tailnet() });
});

export const POST = admin(async ({ user, body }) => {
  try {
    await addHost(user.id, body);
    return Response.json({ ok: true });
  } catch (error) {
    // Le serveur ne connaît pas encore notre clé : on donne la commande qui l'ajoute.
    if (error instanceof KeyNeeded) return Response.json({ needsKey: true, reason: error.message, command: keyCommand(user.id, body) });
    return fail(error.message);
  }
});

export const DELETE = admin(({ user, body }) => {
  removeHost(user.id, String(body.name ?? ""));
  return Response.json({ ok: true });
});
