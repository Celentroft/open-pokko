import { authed } from "@/lib/server/api";
import { db } from "@/lib/server/db";

export const DELETE = authed(({ user }) => {
  db().prepare("DELETE FROM activity WHERE user_id = ? AND kind != 'account'").run(user.id);
  db().prepare("DELETE FROM approvals WHERE user_id = ?").run(user.id);
  return Response.json({ ok: true });
});
