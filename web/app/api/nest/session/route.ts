import { fail, fromInternet, startSession } from "@/lib/server/api";
import { useCode } from "@/lib/server/devices";

// L'appli ouvre cette adresse avec un code à usage unique : la fenêtre est alors connectée.
export async function GET(request: Request) {
  if (await fromInternet()) return fail("Connexion impossible depuis un lien de partage.", 403);
  const userId = useCode(new URL(request.url).searchParams.get("code") ?? "");
  if (!userId) return fail("Ce lien a expiré : rouvre Open-Pokko depuis Pokko Nest.", 401);
  await startSession(userId);
  return new Response(null, { status: 303, headers: { Location: "/" } });
}
