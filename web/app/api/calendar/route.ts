import { authed } from "@/lib/server/api";
import { askGoogle } from "@/lib/server/google";
import { googleCalendars } from "@/lib/server/mcp";

// Les 7 prochains jours de Google Agenda, tous comptes confondus, pour la page Agenda.
export const GET = authed(async ({ user }) => {
  const rows = googleCalendars(user.id);
  if (!rows.length) return Response.json({ status: "off" });
  const all = await Promise.allSettled(rows.map((row) => askGoogle(row, "list_events", {}) as Promise<any[]>));
  const read = all.flatMap((r) => (r.status === "fulfilled" ? [r.value] : []));
  if (!read.length) return Response.json({ status: "error", error: (all[0] as PromiseRejectedResult).reason.message });
  // Un événement partagé entre deux comptes n'y est qu'une fois.
  const events = [...new Map(read.flat().map((e) => [`${e.id}|${e.start}`, e])).values()].sort((a, b) => Date.parse(a.start) - Date.parse(b.start));
  return Response.json({ status: "on", events });
});
