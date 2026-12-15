import { authed, fail } from "@/lib/server/api";
import { giveAccount } from "@/lib/server/handoff";
import { accessibleAgent } from "@/lib/server/team";

// Le compte à utiliser pour la tâche qu'on confie au Pok (voir lib/server/handoff.ts).
export const POST = authed(({ user, params, body }) => {
  if (!accessibleAgent(user.id, params.id)) return fail("Pok introuvable.", 404);
  const email = String(body.email ?? "").trim();
  const password = String(body.password ?? "");
  if (!/^[\w.+-]+@[\w-]+\.[\w.-]+$/.test(email)) return fail("Adresse e-mail invalide.");
  if (password.length > 200 || /[\r\n]/.test(password)) return fail("Mot de passe illisible.");
  giveAccount(user.id, params.id, email, password);
  return Response.json({ ok: true });
});
