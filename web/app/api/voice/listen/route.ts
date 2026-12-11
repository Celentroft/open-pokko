import { currentUser, fail, sameOrigin } from "@/lib/server/api";
import { listen } from "@/lib/server/voice";

const MAX_BYTES = 10 * 1024 * 1024;

// Transcrit ce que l'utilisateur vient de dire (le corps est le son brut).
export async function POST(request: Request) {
  if (!(await currentUser())) return fail("Non connecté.", 401);
  if (!sameOrigin(request)) return fail("Origine refusée.", 403);
  if (Number(request.headers.get("content-length") ?? 0) > MAX_BYTES) return fail("Enregistrement trop long.", 413);
  const audio = await request.arrayBuffer();
  if (!audio.byteLength || audio.byteLength > MAX_BYTES) return fail("Enregistrement vide ou trop long.");
  try {
    return Response.json({ text: await listen(audio, request.headers.get("content-type") ?? "") });
  } catch (error) {
    return fail(error.message, 502);
  }
}
