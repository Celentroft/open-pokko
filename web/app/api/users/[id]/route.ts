import { sanitizeBadges } from "@/lib/badges";
import { admin, fail } from "@/lib/server/api";
import { adminUser } from "@/lib/server/badges";
import { db } from "@/lib/server/db";

// Rôle et badges décernés d'un compte (Réglages → Utilisateurs, clic droit).
export const PATCH = admin(({ user, body, params }) => {
  const target = db().prepare("SELECT * FROM users WHERE id = ?").get(Number(params.id));
  if (!target) return fail("Utilisateur introuvable.", 404);

  if (body.role !== undefined) {
    const role = body.role === "admin" ? "admin" : "user";
    if (role === "user" && target.role === "admin") {
      if (target.id === user.id) return fail("Tu ne peux pas retirer ton propre rôle d’admin : demande à un autre admin.");
      const admins = db().prepare("SELECT COUNT(*) AS n FROM users WHERE role = 'admin'").get().n;
      if (admins <= 1) return fail("Il faut au moins un admin sur l’instance.");
    }
    db().prepare("UPDATE users SET role = ? WHERE id = ?").run(role, target.id);
  }
  if (body.badges !== undefined) {
    db().prepare("UPDATE users SET badges = ? WHERE id = ?").run(JSON.stringify(sanitizeBadges(body.badges)), target.id);
  }
  return Response.json({ user: adminUser(db().prepare("SELECT * FROM users WHERE id = ?").get(target.id)) });
});
