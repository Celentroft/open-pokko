import { LANGUAGES } from "@/lib/i18n";
import { sanitizeTheme } from "@/lib/theme";
import { authed, checkPassword, fail, hashPassword } from "@/lib/server/api";
import { db, setSetting } from "@/lib/server/db";

export const PATCH = authed(async ({ user, body }) => {
  const set = (column, value) => db().prepare(`UPDATE users SET ${column} = ? WHERE id = ?`).run(value, user.id);

  if (body.name !== undefined) {
    const name = String(body.name).trim().slice(0, 40);
    if (!name) return fail("Le nom ne peut pas être vide.");
    set("name", name);
  }
  if (body.avatar !== undefined) {
    const ok =
      body.avatar === null ||
      (typeof body.avatar === "string" &&
        body.avatar.length < 300_000 &&
        /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(body.avatar));
    if (!ok) return fail("Image invalide ou trop lourde.");
    set("avatar", body.avatar);
  }
  if (body.theme !== undefined) {
    const theme = sanitizeTheme(body.theme);
    set("theme", JSON.stringify(theme));
    // Le thème de l'admin sert de thème par défaut à l'instance.
    if (user.role === "admin") setSetting("theme", theme);
  }
  // Langue de l'interface : les Poks répondent dans la même.
  if (body.lang !== undefined) {
    if (!LANGUAGES.some((l) => l.id === body.lang)) return fail("Langue inconnue.");
    set("lang", body.lang);
  }
  if (body.password !== undefined) {
    const password = String(body.password);
    if (!(await checkPassword(String(body.currentPassword ?? ""), user))) return fail("Mot de passe actuel incorrect.", 403);
    if (password.length < 8) return fail("Nouveau mot de passe : 8 caractères minimum.");
    const { salt, hash } = await hashPassword(password);
    db().prepare("UPDATE users SET salt = ?, hash = ? WHERE id = ?").run(salt, hash, user.id);
  }
  return Response.json({ ok: true });
});
