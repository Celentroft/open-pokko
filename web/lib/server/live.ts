import { eventStream } from "./api";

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

// La page qui revient : la question, ce qui est déjà arrivé, puis la suite en direct jusqu'à la fin.
// `answered` : sans réponse en cours, faux si la dernière question est restée sans réponse (serveur redémarré).
export function liveResponse(live: Live | null, answered = true) {
  const encoder = new TextEncoder();
  let listener: ((event: any) => void) | null = null;
  const stream = new ReadableStream({
    start(controller) {
      const send = (event: any) => {
        try {
          controller.enqueue(encoder.encode(JSON.stringify(event) + "\n"));
        } catch {}
      };
      if (!live || live.done) {
        send({ type: "none", ...(answered ? {} : { answered }) });
        return controller.close();
      }
      send({ type: "resume", question: live.question, files: live.files, after: live.after, startedAt: live.startedAt });
      for (const event of live.events) send(replayed(event));
      listener = (event) => {
        if (event) return send(event);
        try {
          controller.close();
        } catch {}
      };
      live.listeners.add(listener);
    },
    cancel() {
      if (live && listener) live.listeners.delete(listener);
    },
  });
  return new Response(stream, { headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store" } });
}

// Lance la réponse sans la lier à la page : fermer l'onglet ne la coupe pas, seul « Arrêter » le fait.
export function detached(live: Live, abort: AbortController, run: (emit: (event: any) => void, aborted: () => boolean) => Promise<unknown>) {
  return eventStream(
    abort,
    async (emit: (event: any) => void, aborted: () => boolean) => {
      try {
        return await run((event) => {
          record(live, event);
          emit(event);
        }, aborted);
      } finally {
        closeLive(live);
      }
    },
    { detached: true },
  );
}
