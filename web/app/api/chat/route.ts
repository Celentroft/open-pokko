import { MAX_MESSAGE, TOO_LONG } from "@/lib/files";
import { authed, fail } from "@/lib/server/api";
import { startConversation } from "@/lib/server/conversation";
import { saveFiles } from "@/lib/server/files";
import { replaceable } from "@/lib/server/history";
import { detached, liveResponse, liveRun, openLive } from "@/lib/server/live";
import { db } from "@/lib/server/db";
import { accessibleAgent } from "@/lib/server/team";

// Un message à un Pok, et sa réponse au fil de l'eau.
export const POST = authed(async ({ user, body }) => {
  const row = accessibleAgent(user.id, String(body.agentId));
  const uploads = Array.isArray(body.files) ? body.files : [];
  const text = String(body.text ?? "").trim() || (uploads.length ? "Regarde ce que je t’envoie." : "");
  if (!row || !text) return fail("Message invalide.");
  if (text.length > MAX_MESSAGE) return fail(TOO_LONG, 413);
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

  if (liveRun(user.id, row.id)) return fail("Ce Pok est déjà en train de répondre.", 409);
  // Le dernier message vu avant la question : la page masque ce que le serveur a déjà enregistré après lui.
  const after = replace ? replace - 1 : (db().prepare("SELECT MAX(id) AS id FROM activity WHERE user_id = ? AND agent_id = ?").get(user.id, row.id).id ?? 0);

  let run;
  try {
    run = await startConversation({ user, row, text, files, replace, signal, interactive: true });
  } catch (error) {
    return fail(error.message, 502);
  }

  const live = openLive({ userId: user.id, agentId: row.id, question: text, files, after, abort });
  return detached(live, abort, run);
});

// La page revient : elle rejoue la réponse en cours depuis la question, puis la suit en direct.
export const GET = authed(({ request, user }) => {
  const row = accessibleAgent(user.id, new URL(request.url).searchParams.get("agentId") ?? "");
  const last = row && db().prepare("SELECT kind FROM activity WHERE user_id = ? AND agent_id = ? AND kind IN ('message', 'reply') ORDER BY id DESC LIMIT 1").get(user.id, row.id);
  return liveResponse(row ? liveRun(user.id, row.id) : null, last?.kind !== "message");
});

// Le bouton Arrêter.
export const DELETE = authed(async ({ user, body }) => {
  const row = accessibleAgent(user.id, String(body.agentId));
  liveRun(user.id, row?.id ?? "")?.abort.abort();
  return Response.json({ ok: true });
});
