import { fetchModels } from "@/lib/server/ai";
import { admin, fail } from "@/lib/server/api";

// Teste une URL et une clé, et renvoie les modèles disponibles.
export const POST = admin(async ({ body }) => {
  try {
    return Response.json(await fetchModels(body.baseUrl, String(body.apiKey ?? "").trim(), body.kind === "anthropic" ? "anthropic" : "openai"));
  } catch (error) {
    return fail(error.message);
  }
});
