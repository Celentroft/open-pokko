import { authed, fail } from "@/lib/server/api";
import { anyShared, editMiniApp, mine, openMiniApp, removeMiniApp, restoreMiniApp, updateFromFile } from "@/lib/server/mini-apps";
import { closePublic } from "@/lib/server/tailnet";

const missing = () => fail("Cette mini-app n’existe plus.", 404);

// Son code et ses données, en JSON : il ne s'exécute que dans la cage, jamais à notre adresse.
export const GET = authed(({ user, params }) => {
  const app = openMiniApp(user.id, params.id);
  return app ? Response.json(app) : missing();
});

// { fileId } : une nouvelle page du chat. { restore, data } : revenir à une version. Sinon le nom et l'icône.
export const PATCH = authed(({ user, params, body }) => {
  try {
    const done = body.fileId ? updateFromFile(user.id, params.id, body.fileId) : body.restore ? restoreMiniApp(user.id, params.id, Number(body.restore), body.data === true) : editMiniApp(user.id, params.id, body);
    return done ? Response.json(done === true ? { ok: true } : done) : missing();
  } catch (error) {
    return fail(error.message, error.status);
  }
});

// Partagée, son lien meurt avec elle ; la dernière partagée referme l'adresse publique.
export const DELETE = authed(async ({ user, params }) => {
  const shared = !!mine(user.id, params.id)?.share_hash;
  if (!removeMiniApp(user.id, params.id)) return missing();
  if (shared && !anyShared()) await closePublic().catch((e) => console.warn("[pokko] adresse publique :", e.message));
  return Response.json({ ok: true });
});
