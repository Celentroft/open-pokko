import { listComputers, send } from "./devices";
import { buildRecipe, cleanSteps, storeRecipe } from "./recipes";

// « Enseigner une tâche » : l'utilisateur fait la manipulation une fois dans la fenêtre du navigateur de Pokko Nest,
// qui note ses clics et sa saisie (jamais un mot de passe). Il nomme ensuite l'outil et dit quelles valeurs changeront
// d'une fois à l'autre : les Poks pourront le rejouer d'un coup, comme un outil qu'ils auraient fabriqué eux-mêmes.

const teaching = () => ((globalThis as any).__pokkoTeaching ??= new Map<number, string>()) as Map<number, string>;

const BY = "Enseigner une tâche";

function computerFor(userId: number, wanted?: string) {
  const web = listComputers(userId).filter((c) => c.web);
  const found = wanted ? web.find((c) => c.id === wanted) : (web.find((c) => c.online) ?? web[0]);
  if (!found) throw new Error("Aucun ordinateur n'a le navigateur : allume « Navigateur » dans Pokko Nest.");
  return found;
}

export async function startTeaching(userId: number, url: unknown, wanted?: string) {
  const address = String(url ?? "").trim();
  const computer = computerFor(userId, wanted);
  if (!computer.online) throw new Error("L’ordinateur n’est pas connecté.");
  const result = await send(computer.id, { kind: "web_record_start", args: { url: /^[a-z]+:\/\//i.test(address) ? address : `https://${address}` }, approved: true, by: BY }, 60_000);
  if (result.error) throw new Error(result.error);
  teaching().set(userId, computer.id);
  return { computer: computer.name };
}

// Les valeurs saisies : ce que l'utilisateur peut dire « ça changera d'une fois à l'autre ».
export const typedValues = (steps: any[]) => steps.flatMap((s, i) => (s.action === "type" && s.text ? [{ step: i, name: s.name, value: s.text }] : []));

export async function stopTeaching(userId: number, keep = true) {
  const computerId = teaching().get(userId);
  if (!computerId) throw new Error("Aucun enregistrement en cours.");
  teaching().delete(userId);
  const result = await send(computerId, { kind: "web_record_stop", args: {}, approved: true, by: BY }, 30_000);
  if (result.error) throw new Error(result.error);
  if (!keep) return null;
  const notes = [...new Set((result.steps ?? []).filter((s: any) => s?.action === "note").map((s: any) => String(s.text).slice(0, 200)))];
  const steps = cleanSteps(result.steps);
  return { steps, values: typedValues(steps), notes };
}

export const teachingNow = (userId: number) => teaching().has(userId);

// L'utilisateur a nommé l'outil : on le crée. Les étapes reviennent du navigateur, donc elles sont revérifiées.
export function finishTeaching(userId: number, input: any) {
  const steps = cleanSteps(input?.steps);
  const message = storeRecipe(userId, buildRecipe(userId, input, steps));
  return message;
}
