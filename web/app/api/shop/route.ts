import { authed, fail } from "@/lib/server/api";
import { catalog, inLanguage } from "@/lib/server/shop";

export const GET = authed(async ({ user }) => {
  try {
    return Response.json({ poks: inLanguage(await catalog(), user.lang) });
  } catch (error) {
    return fail(error.message, 502);
  }
});
