import { fetchModels, insertProvider } from "@/lib/server/ai";
import { admin, fail } from "@/lib/server/api";

export const POST = admin(async ({ body }) => {
  const name = String(body.name ?? "").trim().slice(0, 40);
  if (!name) return fail("Donne un nom au fournisseur.");
  const apiKey = String(body.apiKey ?? "").trim();
  try {
    const { baseUrl, models } = await fetchModels(body.baseUrl, apiKey);
    const defaultModel = models.includes(body.defaultModel) ? body.defaultModel : models[0];
    return Response.json({ id: insertProvider({ name, baseUrl, apiKey, models, defaultModel, backup: body.backup === true }) });
  } catch (error) {
    return fail(error.message);
  }
});
