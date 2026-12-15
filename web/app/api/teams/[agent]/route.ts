import { receive } from "@/lib/server/teams";

// Microsoft Teams appelle cette adresse à chaque message. Pas de session : c'est la signature de l'appel qui prouve
// qu'il vient de Microsoft, et l'identifiant Entra du message qui prouve qu'il vient du propriétaire (lib/server/teams.ts).
export async function POST(request: Request, { params }: { params: Promise<{ agent: string }> }) {
  const { agent } = await params;
  const activity = await request.json().catch(() => null);
  if (!activity || typeof activity !== "object") return new Response(null, { status: 400 });
  const { status } = await receive(agent, request.headers.get("authorization"), activity);
  return new Response(null, { status });
}
