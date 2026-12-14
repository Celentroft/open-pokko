import { authed, fail } from "@/lib/server/api";
import { db } from "@/lib/server/db";

const missing = () => fail("Souvenir introuvable.", 404);

// Depuis le carnet : corriger ou effacer ce qu'un Pok a retenu.
export const PATCH = authed(({ user, body, params }) => {
  const text = String(body.text ?? "").replace(/\s+/g, " ").trim().slice(0, 240);
  if (!text) return fail("Écris quelque chose à retenir.");
  const { changes } = db().prepare("UPDATE memories SET text = ? WHERE id = ? AND user_id = ?").run(text, Number(params.id), user.id);
  return changes ? Response.json({ ok: true }) : missing();
});

export const DELETE = authed(({ user, params }) => {
  const { changes } = db().prepare("DELETE FROM memories WHERE id = ? AND user_id = ?").run(Number(params.id), user.id);
  return changes ? Response.json({ ok: true }) : missing();
});
