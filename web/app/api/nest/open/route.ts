import { fail } from "@/lib/server/api";
import { fromNest, sessionCode } from "@/lib/server/devices";

// Réservé à Pokko Nest. Le jeton d'un terrier est lisible par le Pok qui y travaille.
export const POST = fromNest(({ device }) => (device.platform === "burrow" ? fail("Un terrier ne peut pas ouvrir de session.", 403) : Response.json({ code: sessionCode(device.user_id) })));
