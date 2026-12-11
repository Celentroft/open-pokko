import { authed, fail } from "@/lib/server/api";
import { exportPok } from "@/lib/server/pok-file";

// Télécharge un Pok : /export/full (tout) ou /export/soul (qui il est).
export const GET = authed(({ user, params }) => {
  const pok = exportPok(user.id, params.id, params.mode === "full");
  if (!pok) return fail("Pok introuvable.", 404);
  return new Response(new Uint8Array(pok.bytes), {
    headers: {
      "Content-Type": "application/octet-stream",
      "Content-Disposition": `attachment; filename="pok.pok"; filename*=UTF-8''${encodeURIComponent(pok.name)}.pok`,
      "Cache-Control": "no-store",
    },
  });
});
