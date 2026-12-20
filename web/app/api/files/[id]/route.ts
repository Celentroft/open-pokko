import { authed, fail } from "@/lib/server/api";
import { readableFile } from "@/lib/server/groups";

// Une image envoyée, ou un fichier écrit par un Pok : seulement pour qui est dans la conversation.
// Un PDF ou un document Word se télécharge tel quel ; `?text` donne son texte, pour l'aperçu.
export const GET = authed(({ user, params, request }) => {
  const file = readableFile(user.id, params.id);
  if (!file) return fail("Fichier introuvable.", 404);
  if (file.kind !== "image" && file.data && !new URL(request.url).searchParams.has("text")) {
    return new Response(new Uint8Array(file.data), { headers: { "Content-Type": file.mime, "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(file.name)}`, "Content-Security-Policy": "sandbox", "X-Content-Type-Options": "nosniff", "Cache-Control": "private, max-age=3600" } });
  }
  if (file.kind !== "image") {
    // Toujours en téléchargement et en texte brut : une page écrite par un Pok ne s'exécute jamais ici.
    return new Response(file.text.replace(/\f/g, "\n\n"), { headers: { "Content-Type": "text/plain; charset=utf-8", "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(file.name)}`, "X-Content-Type-Options": "nosniff", "Cache-Control": "private, max-age=3600" } });
  }
  return new Response(new Uint8Array(file.data), { headers: { "Content-Type": file.mime, "X-Content-Type-Options": "nosniff", "Cache-Control": "private, max-age=31536000, immutable" } });
});
