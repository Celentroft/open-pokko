import { authed } from "@/lib/server/api";
import { db } from "@/lib/server/db";
import { forgetDeeds } from "@/lib/server/deeds";
import { clearGroup } from "@/lib/server/groups";
import { yearLog } from "@/lib/server/history";

export const GET = authed(({ user }) => Response.json({ log: yearLog(user.id) }));

export const DELETE = authed(({ user }) => {
  db().prepare("DELETE FROM activity WHERE user_id = ? AND kind != 'account'").run(user.id);
  db().prepare("DELETE FROM approvals WHERE user_id = ?").run(user.id);
  forgetDeeds(user.id);
  for (const group of db().prepare("SELECT * FROM groups WHERE user_id = ?").all(user.id) as any[]) clearGroup(group);
  return Response.json({ ok: true });
});
