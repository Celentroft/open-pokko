import { fail } from "@/lib/server/api";
import { HookError, receive } from "@/lib/server/hooks";

// L'adresse qu'un service appelle. Pas de session : le secret est dans l'adresse.
// Répond tout de suite ; avec ?wait=1, attend la réponse du Pok et la renvoie en texte (raccourcis iPhone).
export async function POST(request: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (Number(request.headers.get("content-length") ?? 0) > 64_000) return fail("Trop de données : 64 Ko au maximum.", 413);
  try {
    const answer = receive(token, request.headers.get("content-type") ?? "", await request.text());
    if (new URL(request.url).searchParams.has("wait")) return new Response(await answer, { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });
    answer.catch((e) => console.warn("[pokko] déclencheur :", e.message));
    return Response.json({ ok: true }, { status: 202 });
  } catch (error) {
    if (error instanceof HookError) return fail(error.message, error.status);
    return fail("Le Pok n'a pas pu répondre.", 500);
  }
}
