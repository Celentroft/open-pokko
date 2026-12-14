import { LANGUAGES } from "@/lib/i18n";
import { sanitizeTheme } from "@/lib/theme";
import { authed, checkPassword, closeOtherSessions, fail, hashPassword } from "@/lib/server/api";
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
  // Ses commandes « / » : un nom court, et le texte à mettre dans la zone de saisie.
  if (body.shortcuts !== undefined) {
    if (!Array.isArray(body.shortcuts) || body.shortcuts.length > 30) return fail("Trop de raccourcis (30 au maximum).");
    const shortcuts = body.shortcuts.map((s) => ({ name: String(s?.name ?? "").trim().toLowerCase(), text: String(s?.text ?? "").trim().slice(0, 2000) }));
    if (shortcuts.some((s) => !/^[\p{L}\p{N}_-]{1,24}$/u.test(s.name))) return fail("Le nom d'un raccourci : un seul mot, de 24 caractères au plus.");
    if (shortcuts.some((s) => !s.text)) return fail("Écris le texte du raccourci.");
    if (new Set(shortcuts.map((s) => s.name)).size !== shortcuts.length) return fail("Tu as déjà un raccourci de ce nom.");
    set("shortcuts", JSON.stringify(shortcuts));
  }
  if (body.password !== undefined) {
    const password = String(body.password);
    if (!(await checkPassword(String(body.currentPassword ?? ""), user))) return fail("Mot de passe actuel incorrect.", 403);
    if (password.length < 8) return fail("Nouveau mot de passe : 8 caractères minimum.");
    const { salt, hash } = await hashPassword(password);
    db().prepare("UPDATE users SET salt = ?, hash = ? WHERE id = ?").run(salt, hash, user.id);
    // Qui connaissait l'ancien mot de passe ne reste pas connecté.
    await closeOtherSessions(user.id, body.endpoint);
  }
  return Response.json({ ok: true });
});
