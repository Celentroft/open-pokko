// Les réponses en cours. Quitter la conversation ou recharger la page ne les interrompt pas : le serveur
// garde ce qui s'est passé depuis la question (réflexion, outils, texte, accords demandés), et la page
// qui revient s'y rattache : elle rejoue ce qui est déjà arrivé, puis suit le reste en direct.

export type Live = {
  userId: number;
  agentId: string;
  question: string;
  files: any[];
  after: number;
  startedAt: number;
  events: any[];
  listeners: Set<(event: any) => void>;
  done: boolean;
  abort: AbortController;
};

const runs = (): Map<string, Live> => (globalThis.__pokkoLive ??= new Map());
const key = (userId: number, agentId: string) => `${userId}:${agentId}`;

export const liveRun = (userId: number, agentId: string) => runs().get(key(userId, agentId)) ?? null;

export function openLive(info: Pick<Live, "userId" | "agentId" | "question" | "files" | "after" | "abort">) {
  const live: Live = { ...info, startedAt: Date.now(), events: [], listeners: new Set(), done: false };
  runs().set(key(info.userId, info.agentId), live);
  return live;
}

// On garde l'essentiel : les morceaux de texte se recollent, et ce qu'un outil a montré en cours de route
// disparaît quand il a fini (son résultat suffit).
export function record(live: Live, event: any) {
  if (event.type === "ping") return;
  const last = live.events.at(-1);
  if (last && last.type === event.type && (event.type === "text" || event.type === "reasoning")) last.text += event.text;
  else {
    if (event.type === "tool_end") live.events = live.events.filter((e) => !(e.type === "tool_progress" && e.id === event.id));
    live.events.push({ ...event, ...(event.type === "wait" ? { at: Date.now() } : {}) });
  }
  for (const listener of live.listeners) listener(event);
}

export function closeLive(live: Live) {
  live.done = true;
  for (const listener of live.listeners) listener(null);
  live.listeners.clear();
  if (runs().get(key(live.userId, live.agentId)) === live) runs().delete(key(live.userId, live.agentId));
}

// Une attente de débit annoncée il y a 5 s ne dure plus que le reste.
export const replayed = (event: any) => (event.type === "wait" ? { type: "wait", reason: event.reason, ms: Math.max(0, event.ms - (Date.now() - event.at)) } : event);
