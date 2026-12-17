import { fail } from "@/lib/server/api";
import { WorkflowHookError, receiveWorkflow } from "@/lib/server/workflows";

// L'adresse qu'un service appelle pour lancer un workflow. Pas de session : le secret est dans l'adresse.
// Ce qu'on envoie devient l'entrée du workflow ({{entrée}}). Répond tout de suite avec l'exécution lancée.
export async function POST(request: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (Number(request.headers.get("content-length") ?? 0) > 64_000) return fail("Trop de données : 64 Ko au maximum.", 413);
  try {
    const run = receiveWorkflow(token, request.headers.get("content-type") ?? "", (await request.text()).slice(0, 64_000));
    return Response.json({ ok: true, run }, { status: 202 });
  } catch (error) {
    if (error instanceof WorkflowHookError) return fail(error.message, error.status);
    return fail("Le workflow n'a pas pu partir.", 500);
  }
}
