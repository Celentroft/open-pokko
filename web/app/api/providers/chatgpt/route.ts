import { getProvider, insertProvider, refreshModels } from "@/lib/server/ai";
import { admin, fail } from "@/lib/server/api";
import { CHATGPT_URL, chatgptModels, finishSignIn, startSignIn } from "@/lib/server/chatgpt";
import { db } from "@/lib/server/db";
import { recovered } from "@/lib/server/relay";
import { encrypt } from "@/lib/server/secret";

// Connexion avec un abonnement ChatGPT, en deux temps (voir lib/server/chatgpt.ts).
// { step: "start" } → { url } à ouvrir ; { step: "finish", url, backup?, providerId? } → le fournisseur.
export const POST = admin(async ({ body }) => {
  if (body.step === "start") return Response.json({ url: startSignIn() });
  try {
    const creds = await finishSignIn(body.url);
    // Reconnexion d'un fournisseur existant : on garde ses réglages.
    const old = body.providerId && getProvider(body.providerId);
    if (old?.kind === "chatgpt") {
      db().prepare("UPDATE providers SET api_key = ? WHERE id = ?").run(encrypt(JSON.stringify(creds)), old.id);
      recovered(old.id);
      await refreshModels(getProvider(old.id)).catch(() => {});
      return Response.json({ id: old.id });
    }
    const models = await chatgptModels(creds.access);
    const defaultModel = models.includes(body.defaultModel) ? body.defaultModel : models[0];
    const id = insertProvider({ name: "ChatGPT", baseUrl: CHATGPT_URL, apiKey: JSON.stringify(creds), models, defaultModel, backup: body.backup === true, kind: "chatgpt" });
    return Response.json({ id, models });
  } catch (error) {
    return fail(error.message);
  }
});
