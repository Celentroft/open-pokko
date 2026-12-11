import { findAgent } from "@/lib/server/agents";
import { authed, fail } from "@/lib/server/api";
import { readShot } from "@/lib/server/browser";

// Une capture du navigateur d'un Pok : visible par son propriétaire seulement.
export const GET = authed(async ({ user, params }) => {
  const image = findAgent(user.id, params.id) ? await readShot(params.id, params.shot) : null;
  if (!image) return fail("Capture introuvable.", 404);
  return new Response(new Uint8Array(image), { headers: { "Content-Type": image[0] === 0x89 ? "image/png" : "image/jpeg", "Cache-Control": "private, max-age=31536000, immutable" } });
});
