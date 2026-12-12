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

// En conversation vocale, tout ce qui est dit part au Pok : il faut reconnaître « c'est fini »,
// et écarter ce que Whisper invente parfois sur du bruit.
const words = (s: string) => (plain(s).match(/[\p{L}\p{N}]+/gu) ?? []).join(" ");

const FAREWELLS = new Set([
  "stop", "stop la conversation", "arrete", "arrete toi", "arrete la conversation", "fin de la conversation", "termine", "c est termine",
  "c est bon", "c est tout", "merci c est bon", "merci c est tout", "ok c est bon", "au revoir", "a plus", "a plus tard", "bye", "goodbye",
  "that s all", "stop listening", "thanks that s all",
]);

// Seulement si la phrase entière dit au revoir (avec ou sans le nom du Pok).
export function isFarewell(text: string, name = "") {
  const said = words(text);
  const who = words(name);
  if (FAREWELLS.has(said)) return true;
  if (!who) return false;
  return (said.endsWith(` ${who}`) && FAREWELLS.has(said.slice(0, -who.length - 1))) || (said.startsWith(`${who} `) && FAREWELLS.has(said.slice(who.length + 1)));
}

const NOISE = /^(|merci|merci beaucoup|merci d avoir regarde.*|sous titr.*|abonnez vous.*|you|thank you|thanks for watching|euh+|hum+|mm+)$/;

export const isNoise = (text: string) => NOISE.test(words(text));

// Une phrase laissée en suspens (« je voudrais la… », « et euh ») : on attend la suite avant d'envoyer.
// Les accents comptent ici : « la » attend une suite, « là » termine une phrase.
const DANGLING = new Set(
  ("euh heu hum ben bah alors et ou mais donc car or que qu qui quand si comme genre parce puis de d du des la le les l un une à au aux en dans sur sous pour par avec sans chez vers " +
    "mon ma mes ton ta tes son sa ses notre votre leur ce cet cette ces je j tu il elle on nous vous ils elles très plus the a an and or but of to with um uh").split(" "),
);

export function isUnfinished(text: string) {
  const said = text.trim();
  if (!said || /[?!]$/.test(said)) return false;
  if (/(\.\.\.|…|,|-)$/.test(said)) return true;
  const last = said.toLowerCase().match(/[\p{L}]+(?=[^\p{L}\p{N}]*$)/u)?.[0] ?? "";
  // « Laaa » : une syllabe qu'on fait traîner.
  return DANGLING.has(last) || /(\p{L})\1\1$/u.test(last);
}
