import { knowsShare, receiveShare } from "@/lib/server/hooks";

// L'adresse du raccourci iPhone. Pas de session : le secret est dans l'adresse.
// Répond toujours par une phrase, que le raccourci affiche telle quelle.
export async function POST(request: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const headers: Record<string, string> = { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" };
  // Le bouton « Tester » vient parfois d'une autre adresse de la même app (http://localhost), d'où l'en-tête.
  if (new URL(request.url).searchParams.has("test")) return new Response(null, { status: knowsShare(token) ? 204 : 404, headers: { ...headers, "Access-Control-Allow-Origin": "*" } });
  const { status, text } = await receiveShare(token, request);
  return new Response(text, { status, headers });
}
