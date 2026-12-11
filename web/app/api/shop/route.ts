import { authed, fail } from "@/lib/server/api";
import { catalog } from "@/lib/server/shop";

export const GET = authed(async () => {
  try {
    return Response.json({ poks: await catalog() });
  } catch (error) {
    return fail(error.message, 502);
  }
});
