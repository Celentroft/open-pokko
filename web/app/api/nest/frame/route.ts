import { fail } from "@/lib/server/api";
import { fromNest, frame } from "@/lib/server/devices";

// Une image du bureau d'un terrier, poussée pendant que quelqu'un le regarde. La réponse dit s'il faut continuer.
export const POST = fromNest(async ({ device, body }) => {
  if (device.platform !== "burrow") return fail("Réservé aux terriers.", 403);
  const image = typeof body.image === "string" ? body.image : "";
  if (!image || image.length > 4_000_000 || !/^[A-Za-z0-9+/=]+$/.test(image.slice(0, 64))) return fail("Image illisible.");
  return Response.json({ watching: frame(device.id, image) });
});
