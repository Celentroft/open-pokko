import { authed, fail } from "@/lib/server/api";
import { olderMessages } from "@/lib/server/history";

// Les messages plus anciens d'une conversation : la page d'avant, ou tout depuis un message retrouvé.
export const GET = authed(({ user, request }) => {
  const query = new URL(request.url).searchParams;
  const agentId = query.get("agentId");
  const before = Number(query.get("before"));
  if (!agentId || !Number.isInteger(before)) return fail("Demande invalide.");
  return Response.json(olderMessages(user.id, agentId, before, Number(query.get("from")) || undefined));
});
