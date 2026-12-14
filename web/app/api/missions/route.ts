import { authed, fail } from "@/lib/server/api";
import { addMission, readMission } from "@/lib/server/missions";

// Une mission réglée dans l'agenda.
export const POST = authed(({ user, body }) => {
  try {
    const { agentId, ...mission } = readMission(user.id, body);
    addMission(user.id, agentId, mission);
  } catch (error) {
    return fail(error.message);
  }
  return Response.json({ ok: true });
});
