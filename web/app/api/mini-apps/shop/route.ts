import { authed, fail } from "@/lib/server/api";
import { listShop } from "@/lib/server/mini-app-shop";

export const GET = authed(async ({ user }) => {
  try {
    return Response.json(await listShop(user.lang ?? "fr"));
  } catch (error) {
    return fail(error.message, error.status);
  }
});
