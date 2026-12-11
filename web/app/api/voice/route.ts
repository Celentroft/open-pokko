import { admin, authed, fail } from "@/lib/server/api";
import { removeVoice, saveVoice, voiceConfig, voices } from "@/lib/server/voice";

// Ce que l'app sait de la voix : les voix disponibles, et pour l'administrateur l'adresse du serveur.
export const GET = authed(async ({ user }) => {
  const config = voiceConfig();
  const found = await voices();
  return Response.json({ enabled: !!config, voices: found?.voices ?? [], default: found?.default ?? "", ...(user.role === "admin" ? { url: config?.url ?? "", hasToken: !!config?.token } : {}) });
});

export const PUT = admin(async ({ body }) => {
  try {
    await saveVoice(body);
    return Response.json({ ok: true });
  } catch (error) {
    return fail(error.message);
  }
});

export const DELETE = admin(() => {
  removeVoice();
  return Response.json({ ok: true });
});
