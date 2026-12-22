import { admin, authed, eventStream, fail } from "@/lib/server/api";
import { answer, checkPrompt, contenders, forget, isContender, keyOf, standings, vote } from "@/lib/server/arena";

// Les modèles qui peuvent s'affronter, et le classement.
export const GET = authed(() => Response.json({ contenders: contenders(), standings: standings() }));

// Un duel : les deux réponses arrivent en même temps, une ligne JSON par morceau.
export const POST = authed(({ body }) => {
  const { a, b } = body;
  if (!isContender(a) || !isContender(b)) return fail("Ce modèle n'est plus disponible.");
  if (keyOf(a) === keyOf(b)) return fail("Choisis deux modèles différents.");
  let prompt: string;
  try {
    prompt = checkPrompt(body.prompt);
  } catch (error) {
    return fail(error.message);
  }
  const abort = new AbortController();
  return eventStream(abort, (emit) => Promise.all([answer("a", a, prompt, abort.signal, emit), answer("b", b, prompt, abort.signal, emit)]));
});

// Le vote : qui a gagné, et de combien chaque classement bouge.
export const PUT = authed(({ body }) => {
  const { a, b, winner } = body;
  if (!isContender(a) || !isContender(b)) return fail("Ce modèle n'est plus disponible.");
  if (!["a", "b", "tie"].includes(winner)) return fail("Vote inconnu.");
  try {
    return Response.json({ deltas: vote(a, b, winner), standings: standings() });
  } catch (error) {
    return fail(error.message);
  }
});

// Repartir de zéro : réservé à l'administrateur, le classement est celui de toute l'instance.
export const DELETE = admin(() => {
  forget();
  return Response.json({ standings: [] });
});
