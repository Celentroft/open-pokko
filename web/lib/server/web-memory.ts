// Ce qu'on retient des passages d'un Pok dans le navigateur : le chemin suivi (pour en faire un
// outil) et les clés d'accès aperçues, que le modèle ne doit jamais lire.

export type Step =
  | { action: "open"; url: string }
  | { action: "click"; kind: string; name: string; nth: number }
  | { action: "type"; kind: string; name: string; nth: number; text: string; submit: boolean }
  | { action: "back" };

type Trace = { steps: Step[]; elements: string[]; stale: boolean };
type Memory = { traces: Map<string, Trace>; keys: Map<number, Map<string, string>> };
const memory = (): Memory => ((globalThis as any).__pokkoWebMemory ??= { traces: new Map(), keys: new Map() });

const MAX_STEPS = 25;

function traceOf(agentId: string) {
  const { traces } = memory();
  let trace = traces.get(agentId);
  if (!trace) traces.set(agentId, (trace = { steps: [], elements: [], stale: false }));
  return trace;
}

// Nouveau message : la prochaine page ouverte commence un nouveau chemin. D'ici là, l'ancien reste,
// pour pouvoir dire « enregistre ce que tu viens de faire ».
export const newTask = (agentId: string) => {
  traceOf(agentId).stale = true;
};

export const ELEMENT = /^\[(\d+)\] (\S+) « (.*) »$/;

// Note une action réussie. Les éléments sont retenus par leur nom : les numéros changent d'une fois à l'autre.
export function record(agentId: string, kind: string, args: any) {
  const trace = traceOf(agentId);
  if (kind === "web_open") {
    if (trace.stale) trace.steps = [];
    trace.stale = false;
    trace.steps.push({ action: "open", url: String(args.url) });
  } else if (kind === "web_back") {
    trace.steps.push({ action: "back" });
  } else if (kind === "web_click" || kind === "web_type") {
    const seen = trace.elements.map((e) => e.match(ELEMENT)).filter(Boolean);
    const index = seen.findIndex((m) => Number(m[1]) === Number(args.ref));
    if (index < 0) return;
    const [, , type, name] = seen[index];
    const nth = seen.slice(0, index).filter((m) => m[2] === type && m[3] === name).length;
    trace.steps.push(
      kind === "web_click"
        ? { action: "click", kind: type, name, nth }
        : { action: "type", kind: type, name, nth, text: String(args.text ?? ""), submit: args.submit === true },
    );
  }
  trace.steps = trace.steps.slice(-MAX_STEPS);
}

export const remember = (agentId: string, elements: string[]) => {
  traceOf(agentId).elements = elements;
};

// Le chemin depuis la première page ouverte.
export function path(agentId: string): Step[] {
  const { steps } = traceOf(agentId);
  const start = steps.findIndex((s) => s.action === "open");
  return start < 0 ? [] : steps.slice(start);
}

// Les formes de clés des services courants.
const KEY = /\b(github_pat_\w{20,}|gh[pousr]_[A-Za-z0-9]{30,}|ntn_[A-Za-z0-9]{30,}|secret_[A-Za-z0-9]{40,}|lin_api_[A-Za-z0-9]{30,}|BSA[\w-]{25,}|sk-[\w-]{20,}|hf_[A-Za-z0-9]{30,}|xox[abprs]-[A-Za-z0-9-]{20,}|GOCSPX-[\w-]{20,})/g;

// Remplace chaque clé par un repère (CLÉ_1) que le Pok peut désigner sans la connaître.
export function hideKeys(userId: number, text: string) {
  return String(text ?? "").replace(KEY, (key) => {
    const { keys } = memory();
    let mine = keys.get(userId);
    if (!mine) keys.set(userId, (mine = new Map()));
    let label = [...mine].find(([, value]) => value === key)?.[0];
    if (!label) mine.set((label = `CLÉ_${mine.size + 1}`), key);
    return label;
  });
}

export const keyNamed = (userId: number, label: string) => memory().keys.get(userId)?.get(label.trim().toUpperCase());
