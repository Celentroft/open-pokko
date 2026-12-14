import { authed, fail } from "@/lib/server/api";
import { transcript } from "@/lib/server/history";

// Télécharge sa conversation avec un Pok, en Markdown.
export const GET = authed(({ user, params }) => {
  const found = transcript(user.id, params.id);
  if (!found) return fail("Rien à exporter dans cette conversation.", 404);
  return new Response(found.text, {
    headers: {
      "Content-Type": "text/markdown; charset=utf-8",
      "Content-Disposition": `attachment; filename="conversation.md"; filename*=UTF-8''${encodeURIComponent(found.name)}.md`,
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
});
