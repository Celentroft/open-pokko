import { authed, fail } from "@/lib/server/api";
import { findAgent } from "@/lib/server/agents";
import { editReminder } from "@/lib/server/pok-tools";
import { db } from "@/lib/server/db";

export const PATCH = authed(({ user, body, params }) => {
  const row = findAgent(user.id, String(body.agentId));
  if (!row) return fail("Pok introuvable.", 404);
  try {
    return editReminder(user.id, Number(params.id), row.id, body.text, Number(body.at)) ? Response.json({ ok: true }) : fail("Rappel introuvable.", 404);
  } catch (error) {
    return fail(error.message);
  }
});

// « C'est fait » depuis l'agenda : le rappel est retiré.
export const DELETE = authed(({ user, params }) => {
  const { changes } = db().prepare("DELETE FROM reminders WHERE id = ? AND user_id = ?").run(Number(params.id), user.id);
  return changes ? Response.json({ ok: true }) : fail("Rappel introuvable.", 404);
});
