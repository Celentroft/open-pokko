import { fromNest } from "@/lib/server/devices";
import { receiveMail } from "@/lib/server/mailbox";

// Ce qui arrive sur un ordinateur sans qu'on l'ait demandé : un nouveau mail dans Thunderbird.
export const POST = fromNest(({ device, body }) => {
  if (body.kind === "mail" && body.mail && typeof body.mail === "object") receiveMail(device, body.mail);
  return Response.json({ ok: true });
});
