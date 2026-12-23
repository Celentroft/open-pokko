import { fail, sameOrigin, unlessSame } from "@/lib/server/api";
import { MiniAppError, openShared, saveShared } from "@/lib/server/mini-apps";

// Une mini-app ouverte par son lien de partage (app/s/[token]). Pas de session : le secret est dans l'adresse, et il ne
// donne que cette app et ses données. Ces routes sont les seules, avec la page, que l'adresse publique laisse passer.

const gone = () => fail("Ce lien ne marche plus. Demande-en un nouveau à la personne qui te l’a envoyé.", 404);
// Les données d'une app tiennent dans 1 Mo : un envoi bien plus gros n'est même pas lu.
const MAX_BODY = 2_500_000;

// ?peek : seulement la version et le compteur, redemandés toutes les quelques secondes pour voir ce qu'un autre a écrit.
export async function GET(request: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const peek = new URL(request.url).searchParams.has("peek");
  const app = openShared(token, peek);
  if (!app) return gone();
  return peek ? unlessSame(request, app) : Response.json(app, { headers: { "Cache-Control": "no-store" } });
}

// Ce que l'app vient d'écrire, comme pour son propriétaire (api/mini-apps/[id]/save).
export async function POST(request: Request, { params }: { params: Promise<{ token: string }> }) {
  if (!sameOrigin(request)) return fail("Origine refusée.", 403);
  if (Number(request.headers.get("content-length") ?? 0) > MAX_BODY) return fail("Données illisibles ou trop lourdes (1 Mo au plus).", 413);
  const { token } = await params;
  const text = await request.text();
  if (text.length > MAX_BODY) return fail("Données illisibles ou trop lourdes (1 Mo au plus).", 413);
  let body: any = {};
  try {
    body = JSON.parse(text);
  } catch {}
  try {
    const saved = saveShared(token, body?.base, body?.changes);
    return saved ? Response.json(saved) : gone();
  } catch (error) {
    if (error instanceof MiniAppError) return fail(error.message, error.status);
    throw error;
  }
}
