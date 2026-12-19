import { authed, fail } from "@/lib/server/api";
import { sourcesOf } from "@/lib/server/pokapp-file";

// Les sources d'une mini-app, rangées pour le dépôt du catalogue. Rien n'est envoyé : la personne reçoit un .zip.
export const GET = authed(({ user, params }) => {
  const file = sourcesOf(user.id, params.id);
  if (!file) return fail("Cette mini-app n’existe plus.", 404);
  return new Response(new Uint8Array(file.bytes), { headers: { "Content-Type": "application/zip", "Content-Disposition": `attachment; filename="${file.name}"`, "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } });
});
