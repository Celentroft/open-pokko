import { authed } from "@/lib/server/api";
import { askGoogle } from "@/lib/server/google";
import { googleCalendar } from "@/lib/server/mcp";

// Les 7 prochains jours de Google Agenda, pour la page Agenda.
export const GET = authed(async ({ user }) => {
  const row = googleCalendar(user.id);
  if (!row) return Response.json({ status: "off" });
  try {
    return Response.json({ status: "on", events: await askGoogle(row, "list_events", {}) });
  } catch (error) {
    return Response.json({ status: "error", error: error.message });
  }
});
