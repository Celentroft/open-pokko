import { authed, fail } from "@/lib/server/api";
import { removeMission, runNow } from "@/lib/server/missions";

// « Lancer maintenant » et « Arrêter », depuis l'agenda.
export const POST = authed(({ user, params }) => (runNow(user.id, params.id) ? Response.json({ ok: true }) : fail("Mission introuvable.", 404)));

export const DELETE = authed(({ user, params }) => (removeMission(user.id, params.id) ? Response.json({ ok: true }) : fail("Mission introuvable.", 404)));
