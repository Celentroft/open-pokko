import { authed, fail } from "@/lib/server/api";
import { deleteBurrow } from "@/lib/server/burrows";
import { listComputers, removeComputer, send } from "@/lib/server/devices";

// Contrôle à distance depuis le web : voir l'écran, taper une commande, et pour un terrier
// utiliser la souris et le clavier. C'est l'ordinateur qui accepte ou non.
const KINDS = ["screen", "run", "click", "type", "key", "scroll", "drag"];

export const POST = authed(async ({ user, body, params }) => {
  const computer = listComputers(user.id).find((c) => c.id === params.id);
  if (!computer) return fail("Ordinateur introuvable.", 404);
  const kind = KINDS.includes(body.kind) ? body.kind : "screen";
  if (!computer.burrow && kind !== "screen" && kind !== "run") return fail("La souris et le clavier sont réservés aux terriers.");
  const args = {
    command: String(body.command ?? "").slice(0, 4000),
    x: Number(body.x),
    y: Number(body.y),
    x2: Number(body.x2),
    y2: Number(body.y2),
    button: String(body.button ?? "left"),
    double: body.double === true,
    text: String(body.text ?? "").slice(0, 4000),
    keys: String(body.keys ?? "").slice(0, 60),
    direction: body.direction === "up" ? "up" : "down",
  };
  try {
    const result = await send(params.id, { kind, from: "user", args }, kind === "run" ? 150_000 : 20_000);
    return result.error ? fail(result.error) : Response.json(result);
  } catch (error) {
    return fail(error.message, 502);
  }
});

export const DELETE = authed(async ({ user, params }) => {
  if (!removeComputer(user.id, params.id)) return fail("Ordinateur introuvable.", 404);
  // Un terrier créé par Open-Pokko est supprimé avec ses fichiers.
  await deleteBurrow(params.id).catch(() => false);
  return Response.json({ ok: true });
});
