import { getProvider, listProviders, openStream, readStream } from "@/lib/server/ai";
import { getSetting, setSetting } from "@/lib/server/db";

// L'arène : deux modèles répondent à la même question, côte à côte, souvent sans que l'on sache lequel est lequel.
// On vote pour le meilleur, et un classement Elo se construit : de quoi choisir le modèle de chaque Pok
// sur ses propres questions plutôt que sur un benchmark. Tout tient dans un réglage (settings.arena).

export type Contender = { provider: string; model: string };
export type Winner = "a" | "b" | "tie";
export type Rating = { provider: string; model: string; elo: number; wins: number; losses: number; ties: number; runs: number; speed: number; first: number };

const START = 1000;
const K = 32;
const MAX_PROMPT = 8000;
const SYSTEM = "Réponds directement à la question, dans la langue où elle est posée.";

export const keyOf = (c: Contender) => `${c.provider}::${c.model}`;
const ratings = (): Record<string, Rating> => getSetting("arena", {});
const blank = (c: Contender): Rating => ({ provider: c.provider, model: c.model, elo: START, wins: 0, losses: 0, ties: 0, runs: 0, speed: 0, first: 0 });

// Tous les modèles de tous les fournisseurs branchés : chacun peut entrer dans l'arène.
export function contenders() {
  return listProviders().flatMap((p) => (JSON.parse(p.models) as string[]).map((model) => ({ provider: p.id, name: p.name, kind: p.kind, model })));
}

// Le classement, du meilleur au moins bon. Un modèle retiré de son fournisseur n'y figure plus.
export function standings() {
  const known = new Set(contenders().map(keyOf));
  const names = Object.fromEntries(listProviders().map((p) => [p.id, p.name]));
  return Object.entries(ratings())
    .filter(([key]) => known.has(key))
    .map(([, r]) => ({ ...r, name: names[r.provider] ?? "" }))
    .sort((x, y) => y.elo - x.elo || y.wins - x.wins);
}

export const isContender = (c: any): c is Contender =>
  typeof c?.provider === "string" && typeof c?.model === "string" && contenders().some((o) => o.provider === c.provider && o.model === c.model);

// Elo classique : le score attendu de A face à B, puis chacun gagne ce que l'autre perd.
export function eloAfter(a: number, b: number, winner: Winner, k = K): [number, number] {
  const expected = 1 / (1 + 10 ** ((b - a) / 400));
  const score = winner === "a" ? 1 : winner === "b" ? 0 : 0.5;
  const delta = Math.round(k * (score - expected));
  return [a + delta, b - delta];
}

export function vote(a: Contender, b: Contender, winner: Winner) {
  if (keyOf(a) === keyOf(b)) throw new Error("Choisis deux modèles différents.");
  const all = ratings();
  const ra = (all[keyOf(a)] ??= blank(a));
  const rb = (all[keyOf(b)] ??= blank(b));
  const [ea, eb] = eloAfter(ra.elo, rb.elo, winner);
  const deltas = { a: ea - ra.elo, b: eb - rb.elo };
  ra.elo = ea;
  rb.elo = eb;
  if (winner === "tie") {
    ra.ties++;
    rb.ties++;
  } else {
    (winner === "a" ? ra : rb).wins++;
    (winner === "a" ? rb : ra).losses++;
  }
  setSetting("arena", all);
  return deltas;
}

// Vitesse (tokens par seconde) et délai avant le premier mot : des moyennes, mises à jour à chaque réponse.
function recordRun(c: Contender, speed: number, first: number) {
  const all = ratings();
  const r = (all[keyOf(c)] ??= blank(c));
  r.speed = (r.speed * r.runs + speed) / (r.runs + 1);
  r.first = (r.first * r.runs + first) / (r.runs + 1);
  r.runs++;
  setSetting("arena", all);
}

export const forget = () => setSetting("arena", {});

export function checkPrompt(prompt: unknown): string {
  const text = typeof prompt === "string" ? prompt.trim() : "";
  if (!text) throw new Error("Écris une question.");
  if (text.length > MAX_PROMPT) throw new Error(`La question est trop longue (${MAX_PROMPT} caractères au plus).`);
  return text;
}

// Une réponse, envoyée morceau par morceau : { side, type: "text" | "reasoning", text }, puis « done » ou « error ».
export async function answer(side: "a" | "b", c: Contender, prompt: string, signal: AbortSignal, emit: (event: any) => void) {
  const provider = getProvider(c.provider);
  if (!provider) return emit({ side, type: "error", message: "Ce fournisseur n'existe plus." });
  const started = Date.now();
  let first = 0;
  let chars = 0;
  try {
    const { response } = await openStream(provider, {
      model: c.model,
      messages: [{ role: "system", content: SYSTEM }, { role: "user", content: prompt }],
      signal,
    });
    const out: any = {};
    for await (const part of readStream(response, out)) {
      if (signal.aborted) return;
      if (!first) first = Date.now() - started;
      chars += part.text.length;
      emit({ side, type: part.type, text: part.text });
    }
    const ms = Date.now() - started;
    // Sans compteur du fournisseur, à peu près 4 caractères par token.
    const tokens = out.usage?.output || Math.round(chars / 4);
    const speed = first && ms > first ? tokens / ((ms - first) / 1000) : 0;
    if (tokens) recordRun(c, speed, first);
    emit({ side, type: "done", ms, first, tokens, speed });
  } catch (error) {
    if (signal.aborted) return;
    emit({ side, type: "error", message: String(error?.message ?? error).slice(0, 300) });
  }
}
