import { createHash, randomBytes, randomUUID } from "node:crypto";
import { fail } from "./api";
import { db, getSetting } from "./db";

// Les ordinateurs reliés : ton PC avec Pokko Nest, ou un bureau virtuel avec Pokko Burrow. C'est l'ordinateur qui appelle le serveur : il demande
// « du travail ? », reçoit une tâche, la fait et renvoie le résultat. Rien à ouvrir sur la box.
// Ce qu'un Pok a le droit d'y faire est décidé par l'ordinateur lui-même, jamais ici.

const WAIT_MS = 25_000;
const ONLINE_MS = 40_000;
const CODE_MS = 60_000;

// features : ce que cette version de Pokko Nest sait faire en plus des commandes et des fichiers (screen_read, app, web_fill…).
type Live = { mode: string; remote: boolean; paused: boolean; control: boolean; web: boolean; features: string[]; seen: number };
type Hub = {
  live: Map<string, Live>;
  queues: Map<string, any[]>;
  waiting: Map<string, (job: any) => void>;
  pending: Map<string, { device: string; done: (result: any) => void }>;
  codes: Map<string, { userId: number; expires: number }>;
};
const hub = (): Hub => ((globalThis as any).__pokkoHub ??= { live: new Map(), queues: new Map(), waiting: new Map(), pending: new Map(), codes: new Map() });

// Le bureau en direct d'un terrier : tant qu'un onglet le regarde, le terrier pousse ses images
// (seulement quand l'écran change) et on les relaie aussitôt. Personne ne regarde : il s'arrête.
// Les Poks au travail y laissent aussi leur curseur : où ils viennent d'agir, avec leur nom et leur couleur.
export type Cursor = { name: string; color: string; x?: number; y?: number; x2?: number; y2?: number; kind: string; at: number };
type Stream = { watchers: Set<(image: string) => void>; pointers: Set<(cursor: Cursor) => void>; cursors: Map<string, Cursor>; frame: string; at: number };
const streams = (): Map<string, Stream> => ((globalThis as any).__pokkoStreams ??= new Map());
const FRESH_MS = 3000;

export const watching = (id: string) => (streams().get(id)?.watchers.size ?? 0) > 0;

const CURSOR_MS = 8000;
const streamOf = (id: string) => {
  const all = streams();
  const stream = all.get(id) ?? { watchers: new Set(), pointers: new Set(), cursors: new Map(), frame: "", at: 0 };
  all.set(id, stream);
  return stream;
};

export function watch(id: string, push: (image: string) => void, point?: (cursor: Cursor) => void) {
  const stream = streamOf(id);
  const first = stream.watchers.size === 0;
  stream.watchers.add(push);
  if (point) {
    stream.pointers.add(point);
    for (const cursor of stream.cursors.values()) if (Date.now() - cursor.at < CURSOR_MS) point(cursor);
  }
  if (stream.frame && Date.now() - stream.at < FRESH_MS) push(stream.frame);
  // Le terrier attend peut-être du travail : on lui répond tout de suite pour qu'il commence à filmer.
  if (first) hub().waiting.get(id)?.(null);
  return () => {
    stream.watchers.delete(push);
    if (point) stream.pointers.delete(point);
  };
}

// Un Pok agit sur l'ordinateur : ceux qui regardent voient son curseur bouger.
export function pointer(id: string, cursor: Omit<Cursor, "at">) {
  const stream = streamOf(id);
  const full = { ...cursor, at: Date.now() };
  // Sans position (frappe, raccourci) : il reste là où il était.
  const last = stream.cursors.get(cursor.name);
  if (full.x === undefined && last) Object.assign(full, { x: last.x2 ?? last.x, y: last.y2 ?? last.y });
  stream.cursors.set(cursor.name, full);
  for (const point of stream.pointers) point(full);
}

export function frame(id: string, image: string) {
  const stream = streams().get(id);
  if (!stream) return false;
  stream.frame = image;
  stream.at = Date.now();
  for (const push of stream.watchers) push(image);
  return stream.watchers.size > 0;
}
const sha = (value: string) => createHash("sha256").update(value).digest("hex");

export function createDevice(userId: number, name: string, platform: string) {
  const id = randomUUID();
  const token = randomBytes(32).toString("hex");
  db().prepare("INSERT INTO devices (id, user_id, name, platform, token_hash, created_at) VALUES (?, ?, ?, ?, ?, ?)").run(id, userId, name, platform, sha(token), Date.now());
  return { id, token };
}

// Code à usage unique qui ouvre l'interface web dans l'appli, sans retaper le mot de passe.
export function sessionCode(userId: number) {
  const code = randomBytes(32).toString("hex");
  const { codes } = hub();
  for (const [key, value] of codes) if (value.expires < Date.now()) codes.delete(key);
  codes.set(code, { userId, expires: Date.now() + CODE_MS });
  return code;
}

export function useCode(code: string) {
  const found = hub().codes.get(code);
  hub().codes.delete(code);
  return found && found.expires > Date.now() ? found.userId : null;
}

// Routes appelées par l'appli : authentifiées par le jeton de l'ordinateur.
export function fromNest(handler: (context: { device: any; body: any; request: Request }) => Response | Promise<Response>) {
  return async (request: Request) => {
    const token = request.headers.get("authorization")?.match(/^Bearer ([0-9a-f]{64})$/)?.[1];
    const device = token ? db().prepare("SELECT * FROM devices WHERE token_hash = ?").get(sha(token)) : null;
    if (!device) return fail("Ordinateur inconnu.", 401);
    return handler({ device, body: await request.json().catch(() => ({})), request });
  };
}

const online = (id: string) => hub().waiting.has(id) || Date.now() - (hub().live.get(id)?.seen ?? 0) < ONLINE_MS;

export function listComputers(userId: number) {
  return db()
    .prepare("SELECT id, name, platform FROM devices WHERE user_id = ? ORDER BY created_at")
    .all(userId)
    .map((d: any) => {
      const live = hub().live.get(d.id);
      // desktop : le Pok voit l'écran et contrôle la souris et le clavier. Toujours le cas d'un
      // terrier ; sur un PC, seulement si son propriétaire l'a activé dans Pokko Nest.
      const burrow = d.platform === "burrow";
      // made : terrier créé par Open-Pokko lui-même (supprimé avec ses fichiers quand on le retire).
      return { id: d.id, name: d.name, platform: d.platform, burrow, made: burrow && !!getSetting(`burrow_container_${d.id}`, null), desktop: burrow || !!live?.control, web: !!live?.web, features: live?.features ?? [], online: online(d.id), mode: live?.mode ?? "ask", remote: !!live?.remote, paused: !!live?.paused };
    });
}

export function removeComputer(userId: number, id: string) {
  const { changes } = db().prepare("DELETE FROM devices WHERE id = ? AND user_id = ?").run(id, userId);
  if (!changes) return false;
  hub().live.delete(id);
  hub().queues.delete(id);
  hub().waiting.get(id)?.(null);
  return true;
}

// L'ordinateur attend du travail : on répond dès qu'il y en a, sinon après un moment.
export function poll(id: string, state: any, signal: AbortSignal): Promise<any> {
  const h = hub();
  const features = Array.isArray(state.features) ? state.features.filter((f: unknown) => typeof f === "string" && /^[a-z_]{1,30}$/.test(f)).slice(0, 40) : [];
  h.live.set(id, { mode: String(state.mode ?? "ask").slice(0, 10), remote: !!state.remote, paused: !!state.paused, control: !!state.control, web: !!state.web, features, seen: Date.now() });
  // « hello » annonce un nouvel état (connexion, réglage changé) : on répond tout de suite, sans donner de travail.
  if (state.hello) return Promise.resolve(null);
  const queued = h.queues.get(id)?.shift();
  if (queued) return Promise.resolve(queued);
  h.waiting.get(id)?.(null);
  return new Promise((resolve) => {
    const finish = (job: any) => {
      clearTimeout(timer);
      signal.removeEventListener("abort", stop);
      if (h.waiting.get(id) === finish) h.waiting.delete(id);
      const live = h.live.get(id);
      if (live) live.seen = signal.aborted ? 0 : Date.now();
      resolve(job);
    };
    const stop = () => finish(null);
    const timer = setTimeout(stop, WAIT_MS);
    signal.addEventListener("abort", stop);
    h.waiting.set(id, finish);
  });
}

// Envoie une tâche à un ordinateur et attend sa réponse.
export function send(id: string, job: Record<string, unknown>, timeout = 150_000): Promise<any> {
  const h = hub();
  if (!online(id)) return Promise.reject(new Error("L’ordinateur n’est pas connecté."));
  const full = { ...job, id: randomUUID() };
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      h.pending.delete(full.id);
      h.queues.set(id, (h.queues.get(id) ?? []).filter((j) => j.id !== full.id));
      reject(new Error("L’ordinateur ne répond pas."));
    }, timeout);
    h.pending.set(full.id, {
      device: id,
      done: (result) => {
        clearTimeout(timer);
        resolve(result);
      },
    });
    const waiter = h.waiting.get(id);
    if (waiter) waiter(full);
    else h.queues.set(id, [...(h.queues.get(id) ?? []), full]);
  });
}

export function receive(id: string, jobId: string, result: any) {
  const found = hub().pending.get(jobId);
  if (found?.device !== id) return;
  hub().pending.delete(jobId);
  found.done(result ?? {});
}
