import { BUDGET, CHANGE, MEMORY, WRITE } from "./guide";
import { assemble, codeFaults, codeIn, codeOf, isCut, strangers } from "./page";
import { tryApp, type Trial } from "./trial";

// Faire écrire une mini-app par n'importe quel modèle. Il n'écrit que ce que l'app a de particulier ; le kit fait le reste.
// Chaque essai est lu, puis ouvert pour de vrai, et ce qui casse lui est renvoyé mot pour mot.

type Ask = (system: string, text: string) => Promise<string>;
type Step = "write" | "try" | "fix" | "review";
type Runner = (html: string, data?: Record<string, string>) => Promise<Trial | null>;
const TRIES = 4;
// La relecture est un plus : un modèle lent s'en passe, et personne n'attend plus longtemps que ça pour elle.
const REVIEW_MS = 60_000;

const ONLY_CODE = "Réponds SEULEMENT avec tout le code JavaScript, du début à la fin, dans un bloc ```js, sans explication et sans rien raccourcir.";
const CUT = "Ta réponse s'est arrêtée avant la fin. Écris une app plus courte : 100 lignes au plus, les mêmes idées en moins de code.";
const report = (faults: string[]) => faults.slice(0, 8).map((fault) => `- ${fault}`).join("\n");

// Un seul des deux exemples suffit : le plus proche, pour laisser de la place aux petits modèles.
const GAME = /\b(?:jeux?|jouer|games?|play|memory|snake|serpent|morpion|puzzle|quiz|2048|tetris|pong|d[ée]mineur|sudoku|pendu|casse-briques|flappy|arcade)\b/i;
const guideFor = (goal: string) => {
  const spare = GAME.test(goal) ? BUDGET : MEMORY;
  const at = WRITE.indexOf(spare);
  return `${WRITE.slice(0, WRITE.lastIndexOf("# Exemple", at))}${WRITE.slice(at + spare.length).replace(/^\n```\s*/, "")}`.trim();
};

// Les exemples du mode d'emploi sont en français, et un petit modèle les imite jusque dans la langue.
const FRENCH = /(?<!\p{L})(?:le|les|une|des|pour|avec|dans|ton|ta|tes|mon|mes|aujourd|ajouter?|aucune?|jours?|et)(?!\p{L})/giu;
export function wrongLanguage(goal: string, code: string) {
  const texts = [...code.matchAll(/"((?:[^"\\\n]|\\.)*)"|'((?:[^'\\\n]|\\.)*)'|`([^`]*)`/g)].map((m) => m[1] ?? m[2] ?? m[3]).filter((text) => /\s/.test(text)).join(" ");
  const said = goal.match(FRENCH)?.length ?? 0;
  return goal.split(/\s+/).length > 4 && !said && (texts.match(FRENCH)?.length ?? 0) > 5;
}
const LANGUAGE = "The request is not in French, but the texts of your app are. Translate every text shown on screen into the language of the request.";

type Judged = { html: string; faults: string[]; works: boolean; seen?: string };
async function judge(code: string, name: string, run: Runner, data?: Record<string, string>): Promise<Judged> {
  const read = codeFaults(code);
  if (read.length) return { html: "", faults: read, works: false };
  const html = assemble(code, { name });
  const trial = await run(html);
  // Pas de navigateur sur ce serveur : on lit seulement.
  if (!trial) {
    const missing = strangers(code);
    return { html, faults: missing, works: !missing.length };
  }
  if (trial.errors.length) return { html, faults: trial.errors, works: false };
  // Avec les données de la personne : seulement ce qui casse, jamais ce qui est écrit à l'écran.
  const kept = data && Object.keys(data).length ? await run(html, data) : null;
  if (kept?.errors.length) return { html, faults: kept.errors.map((e) => `Avec les données que la personne a déjà : ${e}`), works: false };
  return { html: assemble(code, { name, still: trial.still }), faults: trial.faults, works: true, seen: trial.seen };
}

// Elle ne casse pas, mais fait-elle ce qu'on veut ? Un quiz peut s'ouvrir sur « Score final » sans la moindre erreur. Le modèle
// relit ce que son app affiche, une seule fois ; sa correction n'est prise que si elle marche aussi bien.
async function review(wanted: string, system: string, code: string, done: Judged, name: string, ask: Ask, run: Runner): Promise<string> {
  let timer: NodeJS.Timeout | undefined;
  const enough = new Promise<string>((done) => (timer = setTimeout(done, REVIEW_MS, "OK")));
  const answer = await Promise.race([enough, ask(system, `${wanted}\n\nVoici ton code :\n\`\`\`js\n${code}\n\`\`\`\n\nOn a ouvert l'app et touché à tout (les textes « Essai » et les 12 viennent de nous). Ce qu'on a lu à l'écran :\n${done.seen}\n\nRelis comme une personne exigeante : est-ce que le premier écran est le bon, est-ce que chaque geste a l'effet attendu, est-ce que les chiffres sont justes, est-ce qu'il manque quelque chose de demandé ?\nSi tout va bien, réponds seulement : OK. Sinon, corrige. ${ONLY_CODE}`).catch(() => "OK")]);
  clearTimeout(timer);
  if (!/^\s*```/m.test(answer) || isCut(answer)) return done.html;
  const next = codeIn(answer);
  if (next.length < code.length * 0.6) return done.html;
  const again = await judge(next, name, run);
  return again.works && !again.faults.length ? again.html : done.html;
}

export async function makeApp(name: string, goal: string, ask: Ask, run: Runner = tryApp, onStep: (step: Step) => void = () => {}): Promise<string> {
  const wanted = `L'app à écrire : ${name}\nCe que la personne veut : ${goal}\n\nÉcris tous les textes de l'app dans la langue de cette demande, même si les exemples sont en français. (Write every text of the app in the language of this request.)`;
  const system = guideFor(`${name} ${goal}`);
  let text = `${wanted}\n\n${ONLY_CODE}`;
  let spare = "";
  let faults: string[] = [];
  const began = Date.now();
  for (let n = 1; n <= TRIES; n++) {
    onStep(n === 1 ? "write" : "fix");
    const answer = await ask(system, text);
    const code = codeIn(answer);
    onStep("try");
    const done = await judge(code, name, run);
    if (done.works && wrongLanguage(`${name} ${goal}`, code)) done.faults = [LANGUAGE, ...done.faults];
    if (done.works && !done.faults.length) {
      if (!done.seen || Date.now() - began > 2 * REVIEW_MS) return done.html;
      onStep("review");
      return review(wanted, system, code, done, name, ask, run);
    }
    if (done.works) spare = done.html;
    // Elle marche, il ne reste qu'un détail qu'il n'a pas su corriger : on la donne.
    if (spare && n > 2) return spare;
    faults = !code || (isCut(answer) && !done.html) ? [CUT] : done.faults;
    text = `${wanted}\n\n${code ? `Tu as déjà écrit ce code :\n\`\`\`js\n${code.slice(0, 60_000)}\n\`\`\`\n\nOn l'a essayé pour de vrai. ` : ""} Ce qui ne va pas :\n${report(faults)}\n\nCorrige tout ça, et garde le reste. ${ONLY_CODE}`;
  }
  if (spare) return spare;
  throw new Error(`Je n'ai pas réussi à écrire une app qui marche (${faults[0] ?? "?"}). Essaie une app plus simple, ou un autre modèle.`);
}

// Ce que l'app a déjà enregistré sous un nom que le nouveau code ne connaît plus.
function lostKey(before: string, after: string, data: Record<string, string>) {
  try {
    const word = (key: string) => new RegExp(`(?<![\\w$])${key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\w$])`);
    return Object.keys(JSON.parse(data.app ?? "{}")).find((key) => word(key).test(before) && !word(key).test(after));
  } catch {
    return undefined;
  }
}

const SMALL = 9000;
const BY_BLOCKS = `Réponds SEULEMENT avec un ou plusieurs blocs de cette forme, sans explication. Entre AVANT et =====, recopie exactement des lignes du code ; entre ===== et APRES, ce qui les remplace :
<<<<<<< AVANT
  title: "Séances",
=======
  title: "Mes séances",
>>>>>>> APRES`;

// Changer une app à kit. `blocks` remplace des morceaux du code (applyAnswer, mini-apps.ts).
export async function changeApp(html: string, name: string, change: string, data: Record<string, string>, ask: Ask, blocks: (code: string, answer: string) => string, run: Runner = tryApp, onStep: (step: Step) => void = () => {}): Promise<string> {
  const old = codeOf(html)!;
  let faults: string[] = [];
  let spare = "";
  let tried = "";
  for (let n = 1; n <= TRIES; n++) {
    onStep(n === 1 ? "write" : "fix");
    const whole = old.length <= SMALL === n < TRIES;
    const answer = await ask(CHANGE, `Changement voulu : ${change}\n\nCode actuel :\n\`\`\`js\n${old}\n\`\`\`\n${faults.length ? `\n${tried ? `Ta version précédente :\n\`\`\`js\n${tried}\n\`\`\`\n` : ""}Ce qui n'allait pas dans ta réponse précédente :\n${report(faults)}\nRepars du code actuel.\n` : ""}\n${whole ? ONLY_CODE : BY_BLOCKS}`);
    onStep("try");
    let code: string;
    try {
      code = /^\s*<{5,}/m.test(answer) ? blocks(old, answer) : codeIn(answer);
      if (code.trim() === old.trim()) throw new Error("Rien n'a changé.");
      if (code.length < old.length / 2 && !/simplif|enl[eè]v|retir|supprim|remov|delet|short/i.test(change)) throw new Error("Plus de la moitié du code a disparu : garde tout ce qui existait.");
      const lost = lostKey(old, code, data);
      if (lost) throw new Error(`« ${lost.slice(0, 60)} » a disparu de remember(), et il contient les données de la personne : garde-le.`);
    } catch (error) {
      faults = [error.message];
      tried = "";
      continue;
    }
    const done = await judge(code, name, run, data);
    if (done.works && !done.faults.length) return done.html;
    if (done.works) spare = done.html;
    if (spare && n > 2) return spare;
    faults = done.faults;
    tried = whole ? code : "";
  }
  if (spare) return spare;
  throw new Error(`Je n'ai pas réussi à écrire une nouvelle version qui marche (${faults[0] ?? "?"}). L'app n'a pas changé. Essaie un changement plus petit, ou un autre modèle.`);
}
