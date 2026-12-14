import { authed, eventStream, fail } from "@/lib/server/api";
import { startConversation } from "@/lib/server/conversation";
import { saveFiles } from "@/lib/server/files";
import { replaceable } from "@/lib/server/history";
import { accessibleAgent } from "@/lib/server/team";

// Un message à un Pok, et sa réponse au fil de l'eau.
export const POST = authed(async ({ user, body }) => {
  const row = accessibleAgent(user.id, String(body.agentId));
  const uploads = Array.isArray(body.files) ? body.files : [];
  const text = String(body.text ?? "").trim().slice(0, 4000) || (uploads.length ? "Regarde ce que je t’envoie." : "");
  if (!row || !text) return fail("Message invalide.");
  const replace = Number(body.replace) || null;
  const replaced = replace ? replaceable(user.id, row.id, replace) : null;
  if (replace && !replaced) return fail("Seul ton dernier message peut être modifié.", 409);
  const abort = new AbortController();
  const signal = AbortSignal.any([abort.signal, AbortSignal.timeout(15 * 60_000)]); // débats entre agents et attentes de débit compris

  // Un message réécrit garde ses pièces jointes.
  let files = replaced?.files ?? [];
  try {
    if (uploads.length) files = await saveFiles(user.id, row.id, uploads);
  } catch (error) {
    return fail(error.message);
  }

  let run;
  try {
    run = await startConversation({ user, row, text, files, replace, signal, interactive: true });
  } catch (error) {
    return fail(error.message, 502);
  }

  return eventStream(abort, run);
});
