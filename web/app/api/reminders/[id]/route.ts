import { authed, fail } from "@/lib/server/api";
import { db } from "@/lib/server/db";

// « C'est fait » depuis l'agenda : le rappel est retiré.
export const DELETE = authed(({ user, params }) => {
  const { changes } = db().prepare("DELETE FROM reminders WHERE id = ? AND user_id = ?").run(Number(params.id), user.id);
  return changes ? Response.json({ ok: true }) : fail("Rappel introuvable.", 404);
});
