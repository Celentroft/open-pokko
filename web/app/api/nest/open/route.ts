import { fromNest, sessionCode } from "@/lib/server/devices";

export const POST = fromNest(({ device }) => Response.json({ code: sessionCode(device.user_id) }));
