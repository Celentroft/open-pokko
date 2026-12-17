import { authed, fail } from "@/lib/server/api";
import { listComputers, watch } from "@/lib/server/devices";

// Le bureau d'un terrier en direct, pour le navigateur : un flux d'images (Server-Sent Events), et les curseurs des Poks.
export const GET = authed(async ({ user, params, request }) => {
  const computer = listComputers(user.id).find((c) => c.id === params.id);
  if (!computer) return fail("Ordinateur introuvable.", 404);
  if (!computer.burrow) return fail("Le direct est réservé aux terriers.");
  const encoder = new TextEncoder();
  let stop = () => {};
  const body = new ReadableStream({
    start(controller) {
      const send = (text: string) => {
        try {
          controller.enqueue(encoder.encode(text));
        } catch {
          stop();
        }
      };
      // Les images en messages simples, les curseurs des Poks en événements « cursor ».
      const unwatch = watch(
        params.id,
        (image) => send(`data: ${image}\n\n`),
        (cursor) => send(`event: cursor\ndata: ${JSON.stringify(cursor)}\n\n`),
      );
      // Garde la connexion ouverte à travers les proxys.
      const beat = setInterval(() => send(": ok\n\n"), 15_000);
      stop = () => {
        clearInterval(beat);
        unwatch();
      };
      request.signal.addEventListener("abort", () => {
        stop();
        try {
          controller.close();
        } catch {}
      });
      send(": ok\n\n");
    },
    cancel() {
      stop();
    },
  });
  return new Response(body, { headers: { "Content-Type": "text/event-stream", "Cache-Control": "no-cache, no-transform", "X-Accel-Buffering": "no" } });
});
