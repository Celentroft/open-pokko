import { sanitizeBadges } from "@/lib/badges";
import { admin, closeAllSessions, fail, hashPassword } from "@/lib/server/api";
import { adminUser } from "@/lib/server/badges";
import { db } from "@/lib/server/db";

// Rôle, badges décernés et mot de passe d'un compte (Réglages → Utilisateurs, clic droit).
export const PATCH = admin(async ({ user, body, params }) => {
  const target = db().prepare("SELECT * FROM users WHERE id = ?").get(Number(params.id));
  if (!target) return fail("Utilisateur introuvable.", 404);

  if (body.password !== undefined) {
    // Le sien passe par le profil, qui demande l'ancien : une session volée ne suffit pas à prendre le compte.
    if (target.id === user.id) return fail("Ton propre mot de passe se change dans ton profil.");
    const password = String(body.password);
    if (password.length < 8) return fail("Nouveau mot de passe : 8 caractères minimum.");
    const { salt, hash } = await hashPassword(password);
    db().prepare("UPDATE users SET salt = ?, hash = ? WHERE id = ?").run(salt, hash, target.id);
    closeAllSessions(target.id);
  }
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
