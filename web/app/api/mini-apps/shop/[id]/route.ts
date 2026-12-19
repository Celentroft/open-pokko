import { authed, fail } from "@/lib/server/api";
import { inspectShop, installFromShop } from "@/lib/server/mini-app-shop";

// La fiche, le code (pour l'essayer dans la cage) et ce que le contrôle en pense.
export const GET = authed(async ({ user, params }) => {
  try {
    return Response.json(await inspectShop(params.id, user.lang ?? "fr"));
  } catch (error) {
    return fail(error.message, error.status);
  }
});

// Installer, ou mettre à jour l'app `into`.
export const POST = authed(async ({ user, params, body }) => {
  try {
    return Response.json(await installFromShop(user.id, params.id, body.into ? String(body.into) : undefined));
  } catch (error) {
    return fail(error.message, error.status);
  }
});
