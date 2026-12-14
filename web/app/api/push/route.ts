import { authed, fail } from "@/lib/server/api";
import { addDevice, hasDevice, notify, publicKey, removeDevice } from "@/lib/server/push";

export const GET = authed(() => Response.json({ key: publicKey() }));

// `test` : envoie un essai. Sinon, enregistre l'appareil.
export const POST = authed(async ({ user, body }) => {
  if (body.test) {
    const en = user.lang === "en";
    const sent = await notify(user.id, { title: "Open-Pokko", body: en ? "It works! Your Poks can reach you here." : "Ça marche ! Tes Poks peuvent te joindre ici.", tag: "test" });
    return sent ? Response.json({ sent }) : fail("Aucun appareil n'a pu être prévenu. Désactive puis réactive les notifications.", 502);
  }
  try {
    addDevice(user.id, body.subscription);
  } catch (error) {
    return fail(error.message);
  }
  return Response.json({ ok: true });
});

export const PUT = authed(({ user, body }) => Response.json({ known: hasDevice(user.id, String(body.endpoint)) }));

export const DELETE = authed(({ user, body }) => {
  removeDevice(user.id, String(body.endpoint));
  return Response.json({ ok: true });
});
