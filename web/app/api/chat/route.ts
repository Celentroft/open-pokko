import { authed, fail } from "@/lib/server/api";
import { startConversation } from "@/lib/server/conversation";
import { saveFiles } from "@/lib/server/files";
import { accessibleAgent } from "@/lib/server/team";

// Réponse envoyée au navigateur : une ligne JSON par événement.
export const POST = authed(async ({ user, body }) => {
  const row = accessibleAgent(user.id, String(body.agentId));
  const uploads = Array.isArray(body.files) ? body.files : [];
  const text = String(body.text ?? "").trim().slice(0, 4000) || (uploads.length ? "Regarde ce que je t’envoie." : "");
  if (!row || !text) return fail("Message invalide.");
  const abort = new AbortController();
  const signal = AbortSignal.any([abort.signal, AbortSignal.timeout(15 * 60_000)]); // débats entre agents et attentes de débit compris

  let files = [];
  try {
    if (uploads.length) files = await saveFiles(user.id, row.id, uploads);
  } catch (error) {
    return fail(error.message);
  }

  let run;
  try {
    run = await startConversation({ user, row, text, files, signal, interactive: true });
  } catch (error) {
    return fail(error.message, 502);
  }

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const emit = (event) => {
        try {
          controller.enqueue(encoder.encode(JSON.stringify(event) + "\n"));
        } catch {}
      };
      await run(emit, () => abort.signal.aborted);
      try {
        controller.close();
      } catch {}
    },
    cancel() {
      abort.abort();
    },
  });
  return new Response(stream, { headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store" } });
});
