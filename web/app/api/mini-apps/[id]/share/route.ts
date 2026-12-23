import { authed, fail } from "@/lib/server/api";
import { anyShared, mine, shareMiniApp, sharedToken, unshareMiniApp } from "@/lib/server/mini-apps";
import { closePublic, openPublic, publicAddress } from "@/lib/server/tailnet";

const missing = () => fail("Cette mini-app n’existe plus.", 404);

// Le lien de partage de l'app, s'il y en a un. `open` faux : l'adresse publique est fermée pour l'instant (Tailscale arrêté).
export const GET = authed(async ({ user, params }) => {
  if (!mine(user.id, params.id)) return missing();
  const token = sharedToken(user.id, params.id);
  const base = token ? await publicAddress() : "";
  return Response.json({ link: token ? `${base}/s/${token}` : null, open: !!base });
});

// Crée le lien, ou redonne celui qui existe. L'adresse publique s'ouvre d'abord : si elle ne peut pas, aucun lien n'est créé.
export const POST = authed(async ({ user, params }) => {
  if (!mine(user.id, params.id)) return missing();
  let base: string;
  try {
    base = await openPublic();
  } catch (error) {
    return fail(error.message, 409);
  }
  const token = shareMiniApp(user.id, params.id);
  return token ? Response.json({ link: `${base}/s/${token}`, open: true }) : missing();
});

// Coupe le lien : il ne mène plus nulle part, tout de suite. Le dernier coupé referme l'adresse publique.
export const DELETE = authed(async ({ user, params }) => {
  if (!unshareMiniApp(user.id, params.id)) return missing();
  if (!anyShared()) await closePublic().catch((e) => console.warn("[pokko] adresse publique :", e.message));
  return Response.json({ ok: true });
});
