import { admin, authed, fail } from "@/lib/server/api";
import { removeStt, removeVoice, saveStt, saveVoice, sttConfig, voiceConfig, voices } from "@/lib/server/voice";

// Ce que l'app sait de la voix : les voix disponibles, et pour l'administrateur l'adresse du serveur.
export const GET = authed(async ({ user }) => {
  const config = voiceConfig();
  const cloud = sttConfig();
  const found = await voices();
  return Response.json({
    // enabled : le micro marche. speaks : un serveur lit les réponses. handsFree : le mot de réveil, qui reste chez toi.
    enabled: !!config || !!cloud,
    speaks: !!config,
    handsFree: !!config,
    cloud: !!cloud,
    voices: found?.voices ?? [],
    default: found?.default ?? "",
    ...(user.role === "admin" ? { url: config?.url ?? "", hasToken: !!config?.token, stt: cloud ? { url: cloud.url, model: cloud.model, hasToken: !!cloud.token } : null } : {}),
  });
});

export const PUT = admin(async ({ body }) => {
  try {
    if (body.stt) await saveStt(body.stt);
    else await saveVoice(body);
    return Response.json({ ok: true });
  } catch (error) {
    return fail(error.message);
  }
});

export const DELETE = admin(({ body }) => {
  if (body.stt) removeStt();
  else removeVoice();
  return Response.json({ ok: true });
});
