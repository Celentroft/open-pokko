import { checkPassword, fail, throttled } from "@/lib/server/api";
import { db } from "@/lib/server/db";
import { createDevice, sessionCode } from "@/lib/server/devices";

// Pokko Nest se connecte avec l'e-mail et le mot de passe, et reçoit un jeton pour cet ordinateur.
export async function POST(request: Request) {
  // Appelée par l'appli seulement : un navigateur enverrait toujours une origine.
  if (request.headers.get("origin")) return fail("Origine refusée.", 403);
  const body = await request.json().catch(() => ({}));
  const email = String(body.email ?? "").trim().toLowerCase();
  if (throttled(email)) return fail("Trop d'essais, attends une minute.", 429);
  const user: any = db().prepare("SELECT * FROM users WHERE email = ?").get(email);
  if (!user || !(await checkPassword(String(body.password ?? ""), user))) return fail("E-mail ou mot de passe incorrect.", 401);
  const name = String(body.name ?? "").trim().slice(0, 40) || "Mon ordi";
  const platform = String(body.platform ?? "").slice(0, 20);
  const { token } = createDevice(user.id, name, platform);
  // Un terrier n'ouvre jamais l'interface web : ce qui tourne dedans ne doit pas pouvoir se connecter à ton compte.
  return Response.json(platform === "burrow" ? { token } : { token, code: sessionCode(user.id) });
}
