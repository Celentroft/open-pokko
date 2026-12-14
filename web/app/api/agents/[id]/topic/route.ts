import { authed, fail } from "@/lib/server/api";
import { startTopic, undoTopic } from "@/lib/server/history";
import { accessibleAgent } from "@/lib/server/team";

// Nouveau sujet : la conversation reste à l'écran, mais le Pok n'en tient plus compte.
export const POST = authed(({ user, params }) => {
  if (!accessibleAgent(user.id, params.id)) return fail("Pok introuvable.", 404);
  startTopic(user.id, params.id);
  return Response.json({ ok: true });
});

// Tant que rien n'a été dit depuis, on peut revenir en arrière.
export const DELETE = authed(({ user, params }) => (undoTopic(user.id, params.id) ? Response.json({ ok: true }) : fail("Le nouveau sujet a déjà commencé.", 409)));
