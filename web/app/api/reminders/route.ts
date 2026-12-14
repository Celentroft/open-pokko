import { findAgent } from "@/lib/server/agents";
import { authed, fail } from "@/lib/server/api";
import { addReminder } from "@/lib/server/pok-tools";

export const POST = authed(({ user, body }) => {
  const row = findAgent(user.id, String(body.agentId));
  if (!row) return fail("Pok introuvable.", 404);
  try {
    return Response.json({ id: addReminder(user.id, row.id, body.text, Number(body.at)).id });
  } catch (error) {
    return fail(error.message);
  }
});
