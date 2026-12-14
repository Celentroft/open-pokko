import { admin, fail } from "@/lib/server/api";
import { backup, listBackups } from "@/lib/server/backup";

export const GET = admin(() => Response.json({ backups: listBackups() }));

// Sauvegarder maintenant : remplace celle du jour.
export const POST = admin(() => {
  try {
    backup();
  } catch (error) {
    return fail(`Sauvegarde impossible : ${error.message}`, 500);
  }
  return Response.json({ backups: listBackups() });
});
