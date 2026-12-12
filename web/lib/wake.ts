// « Hey Akali, quel temps fait-il ? » : reconnaître la phrase de réveil au début de ce qui a été transcrit.
// La transcription n'est jamais exacte (« Et Akali », « Hey, Akalie »), donc on compare avec tolérance.

export type Wakeable = { id: string; wake?: string };
export type Woken = { id: string; rest: string };

const GREETINGS = new Set(["hey", "he", "hei", "ey", "eh", "et", "ok", "okay", "salut", "hello", "hi", "dis"]);

const plain = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

function distance(a: string, b: string) {
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let previous = row[0];
    row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const above = row[j];
      row[j] = Math.min(above + 1, row[j - 1] + 1, previous + (a[i - 1] === b[j - 1] ? 0 : 1));
      previous = above;
    }
  }
  return row[b.length];
}

const tolerance = (s: string) => (s.length >= 8 ? 2 : s.length >= 3 ? 1 : 0);

export function matchWake(text: string, poks: Wakeable[]): Woken | null {
  const words = [...text.matchAll(/[\p{L}\p{N}]+/gu)].map((m) => ({ word: plain(m[0]), end: m.index + m[0].length }));
  let best: { id: string; used: number; score: number } | null = null;
  for (const pok of poks) {
    const phrase = plain(pok.wake ?? "").match(/[\p{L}\p{N}]+/gu) ?? [];
    if (!phrase.length) continue;
    const greeted = phrase.length > 1 && GREETINGS.has(phrase[0]);
    // Avec une salutation, elle peut varier (« hé », « et »…) mais il en faut une.
    if (greeted && !GREETINGS.has(words[0]?.word)) continue;
    const skip = greeted ? 1 : 0;
    const wanted = phrase.slice(skip).join("");
    for (let used = 1; used <= phrase.length - skip + 1 && skip + used <= words.length; used++) {
      const heard = words.slice(skip, skip + used).map((w) => w.word).join("");
      const score = distance(heard, wanted);
      if (score <= tolerance(wanted) && (!best || score < best.score)) best = { id: pok.id, used: skip + used, score };
    }
  }
  if (!best) return null;
  return { id: best.id, rest: text.slice(words[best.used - 1].end).replace(/^[\s,.!?…:;-]+/, "").trim() };
}
