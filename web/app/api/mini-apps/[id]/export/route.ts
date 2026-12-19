import { authed, fail } from "@/lib/server/api";
import { exportMiniApp } from "@/lib/server/pokapp-file";

// Télécharge une mini-app en .pokapp. Ses données n'en font partie qu'avec ?data=1.
export const GET = authed(({ request, user, params }) => {
  const asked = new URL(request.url).searchParams;
  try {
    const file = exportMiniApp(user.id, params.id, { data: asked.get("data") === "1", author: asked.get("author"), description: asked.get("description") });
    if (!file) return fail("Cette mini-app n’existe plus.", 404);
    return new Response(new Uint8Array(file.bytes), { headers: { "Content-Type": "application/octet-stream", "Content-Disposition": `attachment; filename="${file.name}"`, "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } });
  } catch (error) {
    return fail(error.message, error.status);
  }
});
