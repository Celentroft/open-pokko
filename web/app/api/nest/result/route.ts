import { fromNest, receive } from "@/lib/server/devices";

export const POST = fromNest(({ device, body }) => {
  receive(device.id, String(body.id), body.result);
  return Response.json({ ok: true });
});
