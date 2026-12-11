import { authed, fail } from "@/lib/server/api";
import { findFile } from "@/lib/server/files";

// L'image d'une pièce jointe, visible par la personne qui l'a envoyée.
export const GET = authed(({ user, params }) => {
  const file = findFile(user.id, params.id);
  if (file?.kind !== "image") return fail("Fichier introuvable.", 404);
  return new Response(new Uint8Array(file.data), { headers: { "Content-Type": file.mime, "X-Content-Type-Options": "nosniff", "Cache-Control": "private, max-age=31536000, immutable" } });
});
