import { admin, fail } from "@/lib/server/api";
import { backup, listBackups } from "@/lib/server/backup";
import { chooseCopy, copyNow, copyState } from "@/lib/server/backup-copy";

const state = (user) => Response.json({ backups: listBackups(), ...copyState(user.id) });

export const GET = admin(({ user }) => state(user));

// Sauvegarder maintenant : remplace celle du jour.
export const POST = admin(async ({ user }) => {
  try {
    backup();
    await copyNow();
  } catch (error) {
    return fail(`Sauvegarde impossible : ${error.message}`, 500);
  }
  return state(user);
});

// Où envoyer les copies : un de ses serveurs, ou nulle part.
export const PATCH = admin(async ({ user, body }) => {
  try {
    if (body.server && !listBackups().length) backup();
    await chooseCopy(user.id, body);
  } catch (error) {
    return fail(error.message);
  }
  return state(user);
});
