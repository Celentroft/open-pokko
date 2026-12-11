import { admin, fail } from "@/lib/server/api";
import { setSetting } from "@/lib/server/db";

export const PATCH = admin(({ body }) => {
  if (body.name !== undefined) {
    const name = String(body.name).trim().slice(0, 40);
    if (!name) return fail("Donne un nom à ton instance.");
    setSetting("instanceName", name);
  }
  if (body.registrationOpen !== undefined) setSetting("registrationOpen", Boolean(body.registrationOpen));
  if (body.setupDone !== undefined) setSetting("setupDone", Boolean(body.setupDone));
  return Response.json({ ok: true });
});
