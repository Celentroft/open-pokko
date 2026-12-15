import { authed, fail } from "@/lib/server/api";
import { forgetSummary, summaryFor } from "@/lib/server/summary";
import { accessibleAgent } from "@/lib/server/team";

// Le résumé des échanges anciens, tel que le Pok le reçoit : on peut le lire et l'effacer.
export const GET = authed(({ user, params }) => {
  if (!accessibleAgent(user.id, params.id)) return fail("Pok introuvable.", 404);
  return Response.json({ text: summaryFor(user.id, params.id) });
});

export const DELETE = authed(({ user, params }) => {
  if (!accessibleAgent(user.id, params.id)) return fail("Pok introuvable.", 404);
  forgetSummary(user.id, params.id);
  return Response.json({ ok: true });
});
