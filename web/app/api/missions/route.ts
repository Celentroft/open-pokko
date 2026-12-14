import { authed, fail } from "@/lib/server/api";
import { AGENT_TYPES } from "@/lib/agents";
import { findAgent } from "@/lib/server/agents";
import { addMission, parseSchedule } from "@/lib/server/missions";

// Une mission prête à l'emploi, réglée dans l'agenda.
export const POST = authed(({ user, body }) => {
  const row = findAgent(user.id, String(body.agentId));
  if (!row || AGENT_TYPES[JSON.parse(row.config).type]?.tools === "none") return fail("Choisis un Pok qui a des outils.");
  const title = String(body.title ?? "").trim().slice(0, 80);
  const task = String(body.task ?? "").trim().slice(0, 2000);
  if (!title || !task) return fail("Décris la mission.");
  try {
    addMission(user.id, row.id, { title, task, schedule: parseSchedule({ time: body.time, days: body.days }) });
  } catch (error) {
    return fail(error.message);
  }
  return Response.json({ ok: true });
});
