import { fromNest, removeComputer } from "@/lib/server/devices";

export const POST = fromNest(({ device }) => {
  removeComputer(device.user_id, device.id);
  return Response.json({ ok: true });
});
