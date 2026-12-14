import { authed, fail } from "@/lib/server/api";
import { editMission, readMission, removeMission, runNow } from "@/lib/server/missions";

// « Lancer maintenant » et « Arrêter », depuis l'agenda.
export const POST = authed(({ user, params }) => (runNow(user.id, params.id) ? Response.json({ ok: true }) : fail("Mission introuvable.", 404)));

export const PATCH = authed(({ user, body, params }) => {
  try {
    return editMission(user.id, params.id, readMission(user.id, body)) ? Response.json({ ok: true }) : fail("Mission introuvable.", 404);
  } catch (error) {
    return fail(error.message);
  }
});

export const DELETE = authed(({ user, params }) => (removeMission(user.id, params.id) ? Response.json({ ok: true }) : fail("Mission introuvable.", 404)));
