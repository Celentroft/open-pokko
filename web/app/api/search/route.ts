import { authed } from "@/lib/server/api";
import { searchMessages } from "@/lib/server/history";

// Le passage trouvé, sans la mise en forme, coupé entre deux mots.
function excerpt(text: string, at: number) {
  const from = at > 30 ? text.slice(0, at - 25).search(/\S+$/) : 0;
  return `${from > 0 ? "…" : ""}${text.slice(Math.max(0, from), at + 120)}`.replace(/[*#`_]/g, "").replace(/\s+/g, " ");
}

// Recherche dans toutes ses conversations, pour la palette de commandes.
export const GET = authed(({ user, request }) => {
  const q = (new URL(request.url).searchParams.get("q") ?? "").trim().slice(0, 100);
  if (q.length < 2) return Response.json([]);
  return Response.json(searchMessages(user.id, q, { limit: 12 }).map((m) => ({ id: m.id, agentId: m.agentId, time: m.time, mine: m.kind === "message" && !m.by, text: excerpt(m.text, m.at) })));
});
