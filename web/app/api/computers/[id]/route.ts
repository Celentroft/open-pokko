import { authed, fail } from "@/lib/server/api";
import { listComputers, removeComputer, send } from "@/lib/server/devices";

// Contrôle à distance depuis le web : voir l'écran, ou taper une commande (si l'ordinateur l'autorise).
export const POST = authed(async ({ user, body, params }) => {
  if (!listComputers(user.id).some((c) => c.id === params.id)) return fail("Ordinateur introuvable.", 404);
  const kind = body.kind === "run" ? "run" : "screen";
  try {
    const result = await send(params.id, { kind, from: "user", args: { command: String(body.command ?? "").slice(0, 4000) } });
    return result.error ? fail(result.error) : Response.json(result);
  } catch (error) {
    return fail(error.message, 502);
  }
});

export const DELETE = authed(({ user, params }) => (removeComputer(user.id, params.id) ? Response.json({ ok: true }) : fail("Ordinateur introuvable.", 404)));
