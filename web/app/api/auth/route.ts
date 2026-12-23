import { checkPassword, endSession, fail, fromInternet, hashPassword, sameOrigin, startSession, throttled } from "@/lib/server/api";
import { db, getSetting, logActivity } from "@/lib/server/db";

export async function POST(request) {
  if (!sameOrigin(request)) return fail("Origine refusée.", 403);
  // L'adresse publique des liens de partage n'a pas de comptes : ni connexion, ni inscription.
  if (await fromInternet()) return fail("Connexion impossible depuis un lien de partage.", 403);
  const body = await request.json().catch(() => ({}));
  const email = String(body.email ?? "").trim().toLowerCase();
  const password = String(body.password ?? "");

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return fail("Adresse e-mail invalide.");
  if (throttled(email)) return fail("Trop d'essais, attends une minute.", 429);
  const existing = db().prepare("SELECT * FROM users WHERE email = ?").get(email);

  if (body.mode === "register") {
    const name = String(body.name ?? "").trim().slice(0, 40);
    if (!name) return fail("Choisis un nom.");
    if (password.length < 8) return fail("Mot de passe : 8 caractères minimum.");
    if (existing) return fail("Un compte existe déjà avec cet e-mail.");
    const { salt, hash } = await hashPassword(password);
    // Pas d'await entre ce comptage et l'insertion : il ne peut y avoir qu'un premier compte.
    const first = db().prepare("SELECT COUNT(*) AS count FROM users").get().count === 0;
    if (!first && !getSetting("registrationOpen", false)) return fail("Les inscriptions sont fermées sur cette instance.", 403);
    const { lastInsertRowid } = db()
      .prepare("INSERT INTO users (email, name, salt, hash, created_at, role) VALUES (?, ?, ?, ?, ?, ?)")
      .run(email, name, salt, hash, Date.now(), first ? "admin" : "user");
    const userId = Number(lastInsertRowid);
    logActivity(userId, null, "account");
    await startSession(userId);
  } else {
    if (!existing || !(await checkPassword(password, existing))) return fail("E-mail ou mot de passe incorrect.", 401);
    await startSession(existing.id);
  }
  return Response.json({ ok: true });
}

export async function DELETE(request) {
  if (!sameOrigin(request)) return fail("Origine refusée.", 403);
  await endSession();
  return Response.json({ ok: true });
}
