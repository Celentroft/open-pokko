import { fromNest, poll } from "@/lib/server/devices";

export const POST = fromNest(async ({ device, body, request }) => Response.json({ job: await poll(device.id, body, request.signal) }));
