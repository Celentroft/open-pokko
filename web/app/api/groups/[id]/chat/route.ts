import { MAX_MESSAGE, TOO_LONG } from "@/lib/files";
import { authed, fail } from "@/lib/server/api";
import { relay } from "@/lib/server/relay";
import { saveFiles } from "@/lib/server/files";
import { findGroup, startRound, stopGroup } from "@/lib/server/groups";
import { detached, liveResponse, liveRun, openLive } from "@/lib/server/live";

// Un message au groupe, ou `chat: true` pour laisser les Poks continuer entre eux. Les réponses arrivent l'une après l'autre.
export const POST = authed(async ({ user, body, params }) => {
  const group = findGroup(user.id, params.id);
  if (!group) return fail("Groupe introuvable.", 404);
  const chat = body.chat === true;
  const uploads = !chat && Array.isArray(body.files) ? body.files : [];
  const text = String(body.text ?? "").trim() || (uploads.length ? "Regardez ce que je vous envoie." : "");
  if (!text && !chat) return fail("Message invalide.");
  if (text.length > MAX_MESSAGE) return fail(TOO_LONG, 413);
  if (!relay().provider) return fail("Aucun fournisseur IA n'est configuré (Réglages → Fournisseurs IA).", 502);
  const abort = new AbortController();
  try {
    const files = uploads.length ? await saveFiles(user.id, group.id, uploads) : [];
    // Plusieurs Poks, leurs outils et tes accords : il faut du temps.
    const run = startRound({ user, group, text, files, chat, signal: AbortSignal.any([abort.signal, AbortSignal.timeout(30 * 60_000)]) });
    // Fermer la page ne coupe pas la discussion : elle est gardée côté serveur, voir live.ts.
    // La discussion est rangée au nom du propriétaire : chaque personne du groupe la suit en direct.
    return detached(openLive({ userId: group.user_id, agentId: group.id, question: text, files, after: 0, abort }), abort, run);
  } catch (error) {
    return fail(error.message, 409);
  }
});

// La page revient : elle rejoue la discussion en cours, puis la suit en direct.
export const GET = authed(({ user, params }) => {
  const group = findGroup(user.id, params.id);
  return liveResponse(group ? liveRun(group.user_id, group.id) : null);
});

// Arrête la réponse en cours, même si elle a été lancée depuis un autre onglet.
export const DELETE = authed(({ user, params }) => {
  if (findGroup(user.id, params.id)) stopGroup(params.id);
  return Response.json({ ok: true });
});
