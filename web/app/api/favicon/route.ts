import { authed, fail } from "@/lib/server/api";
import { siteIcon } from "@/lib/server/web";

// L'icône d'un site pour les cartes web du chat, servie par Open-Pokko (le site ne voit jamais l'utilisateur).
// En bac à sable : une icône SVG ouverte seule ne peut rien exécuter.
export const GET = authed(async ({ request }) => {
  const host = new URL(request.url).searchParams.get("host") ?? "";
  const icon = await siteIcon(host);
  if (!icon) return fail("Pas d'icône.", 404);
  return new Response(new Uint8Array(icon.bytes), {
    headers: { "Content-Type": icon.type, "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; sandbox", "X-Content-Type-Options": "nosniff", "Cache-Control": "private, max-age=604800" },
  });
});
