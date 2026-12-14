import { authed, closeOtherSessions, otherSessions } from "@/lib/server/api";

// Les autres navigateurs où ce compte est ouvert.
export const GET = authed(async ({ user }) => Response.json({ others: await otherSessions(user.id) }));

// `endpoint` : l'appareil d'où vient la demande garde ses notifications.
export const DELETE = authed(async ({ user, body }) => {
  await closeOtherSessions(user.id, body.endpoint);
  return Response.json({ ok: true });
});
