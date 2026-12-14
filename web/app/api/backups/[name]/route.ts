import { createReadStream } from "node:fs";
import path from "node:path";
import { Readable } from "node:stream";
import { admin, fail } from "@/lib/server/api";
import { listBackups } from "@/lib/server/backup";
import { dataDir } from "@/lib/server/secret";

// Le nom doit être celui d'une sauvegarde existante : rien d'autre ne sort du dossier.
export const GET = admin(({ params }) => {
  const found = listBackups().find((b) => b.name === params.name);
  if (!found) return fail("Sauvegarde introuvable.", 404);
  return new Response(Readable.toWeb(createReadStream(path.join(dataDir(), "backups", found.name))) as any, {
    headers: {
      "Content-Type": "application/octet-stream",
      "Content-Length": String(found.size),
      "Content-Disposition": `attachment; filename="${found.name}"`,
      "Cache-Control": "no-store",
    },
  });
});
