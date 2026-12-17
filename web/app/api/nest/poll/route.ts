import { fromNest, poll, watching } from "@/lib/server/devices";

// `stream` : quelqu'un regarde le bureau de ce terrier, il peut lui envoyer ses images.
export const POST = fromNest(async ({ device, body, request }) => {
  const job = await poll(device.id, body, request.signal);
  return Response.json({ job, stream: watching(device.id) });
});
