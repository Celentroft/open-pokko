import { authed } from "@/lib/server/api";
import { db } from "@/lib/server/db";
import { clearGroup } from "@/lib/server/groups";

// Une ligne par action sur un an : sert à calculer les stats dans le fuseau du navigateur. À part de /api/state :
// des milliers de lignes, que seules quelques pages regardent.
export const GET = authed(({ user }) => {
  const since = Date.now() - 366 * 864e5;
  const log = db().prepare("SELECT kind, agent_id AS agentId, created_at AS time, CASE WHEN kind = 'tokens' THEN data END AS data FROM activity WHERE user_id = ? AND kind != 'topic' AND created_at > ?").all(user.id, since);
  return Response.json({
    log: log.map(({ data, ...action }: any) => {
      if (!data) return action;
      const { total: tokens, input, output, model } = JSON.parse(data);
      return { ...action, tokens, input, output, model };
    }),
  });
});

export const DELETE = authed(({ user }) => {
  db().prepare("DELETE FROM activity WHERE user_id = ? AND kind != 'account'").run(user.id);
  db().prepare("DELETE FROM approvals WHERE user_id = ?").run(user.id);
  for (const group of db().prepare("SELECT * FROM groups WHERE user_id = ?").all(user.id) as any[]) clearGroup(group);
  return Response.json({ ok: true });
});
