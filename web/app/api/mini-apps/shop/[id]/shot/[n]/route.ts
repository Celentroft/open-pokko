import { authed, fail } from "@/lib/server/api";
import { shopShot } from "@/lib/server/mini-app-shop";

// Une capture du catalogue. Elle passe par ici : le navigateur de la personne ne contacte jamais le catalogue.
export const GET = authed(async ({ params }) => {
  try {
    return new Response(new Uint8Array(await shopShot(params.id, Number(params.n))), { headers: { "Content-Type": "image/png", "Cache-Control": "private, max-age=86400", "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "default-src 'none'; sandbox" } });
  } catch (error) {
    return fail(error.message, error.status);
  }
});
