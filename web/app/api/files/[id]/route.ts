import { authed, fail } from "@/lib/server/api";
import { findFile } from "@/lib/server/files";

// Une image envoyée, ou un fichier écrit par un Pok : seulement pour la personne à qui est la conversation.
export const GET = authed(({ user, params }) => {
  const file = findFile(user.id, params.id);
  if (!file) return fail("Fichier introuvable.", 404);
  if (file.kind !== "image") {
    // Toujours en téléchargement et en texte brut : une page écrite par un Pok ne s'exécute jamais ici.
    return new Response(file.text.replace(/\f/g, "\n\n"), { headers: { "Content-Type": "text/plain; charset=utf-8", "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(file.name)}`, "X-Content-Type-Options": "nosniff", "Cache-Control": "private, max-age=3600" } });
  }
  return new Response(new Uint8Array(file.data), { headers: { "Content-Type": file.mime, "X-Content-Type-Options": "nosniff", "Cache-Control": "private, max-age=31536000, immutable" } });
});
