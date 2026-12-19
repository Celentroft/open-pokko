import type { HttpError } from "@/lib/types";
import { reuse } from "@/lib/reuse";
import { fromServer, t } from "@/lib/i18n";
const UNREACHABLE = t("Serveur injoignable. Vérifie qu’il tourne, puis réessaie.");

async function request(path, options) {
  try {
    return await fetch(path, options);
  } catch (e) {
    if (e.name === "AbortError") throw e;
    const error: HttpError = new Error(UNREACHABLE);
    error.network = true;
    throw error;
  }
}

// closing : la page se ferme, la requête doit lui survivre (64 Ko au plus, c'est la limite des navigateurs).
export async function api(path, method = "GET", body?, { closing = false } = {}) {
  const text = body ? JSON.stringify(body) : undefined;
  const response = await request(`/api/${path}`, {
    method,
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: text,
    keepalive: closing && text?.length < 60_000,
  });
  return answer(response);
}

async function answer(response: Response) {
  const json = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error: HttpError = new Error(fromServer(json.error || "Action impossible. Vérifie que le serveur tourne, puis réessaie."));
    error.status = response.status;
    throw error;
  }
  return json;
}

// L'état du compte, redemandé toutes les 5 secondes : le serveur répond « rien de neuf » (304) tant qu'il n'a pas changé.
// log=0 : sans le journal d'un an, demandé à part (voir lib/use-log.ts).
let known = { tag: "", state: undefined as any };
export async function loadState() {
  // La première demande est partie avant que l'app soit chargée (voir components/i18n-gate.tsx).
  const early = globalThis.__pokkoState;
  globalThis.__pokkoState = undefined;
  const response = (await early?.catch(() => null)) ?? (await request("/api/state?log=0", { headers: known.tag ? { "If-None-Match": known.tag } : undefined }));
  if (response.status !== 304) {
    // Compte fermé, ou un autre : rien de l'ancien ne doit rester.
    if (response.status === 401) known = { tag: "", state: undefined };
    const state = reuse(known.state, await answer(response));
    known = { tag: response.headers.get("etag") ?? "", state };
  }
  return known.state;
}

// Réponse d'un agent : une ligne JSON par événement, au fil de l'eau.
export const streamChat = (agentId, text, onEvent, signal, files = [], replace: number | null = null) => stream("chat", { agentId, text, files, replace }, onEvent, signal);

export async function stream(path: string, body: any, onEvent: (event: any) => void, signal?: AbortSignal) {
  const response = await request(`/api/${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal,
  });
  await read(response, onEvent);
}

// Une réponse déjà en cours côté serveur : on la rejoint là où elle en est.
export async function followChat(agentId: string, onEvent: (event: any) => void, signal?: AbortSignal) {
  await followLive(`chat?agentId=${encodeURIComponent(agentId)}`, onEvent, signal);
}
export async function followLive(path: string, onEvent: (event: any) => void, signal?: AbortSignal) {
  await read(await request(`/api/${path}`, { signal }), onEvent);
}

export const stopChat = (agentId: string) => api("chat", "DELETE", { agentId }).catch(() => {});

const PACE_MS = 50;
async function read(response: Response, onEvent: (event: any) => void) {
  if (!response.ok) {
    const json = await response.json().catch(() => ({}));
    throw new Error(fromServer(json.error || "Action impossible. Vérifie que le serveur tourne, puis réessaie."));
  }
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  // Un modèle envoie des dizaines de petits morceaux de texte par seconde : ils arrivent à l'écran par paquets.
  let written: any = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const flush = () => {
    clearTimeout(timer);
    timer = undefined;
    const event = written;
    written = null;
    if (event) onEvent(event);
  };
  const take = (event: any) => {
    if (event.type === written?.type) written.text += event.text;
    else {
      flush();
      if (event.type !== "text" && event.type !== "reasoning") return onEvent(event);
      written = event;
      timer = setTimeout(flush, PACE_MS);
    }
  };
  let buffer = "";
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) return;
      buffer += value;
      const lines = buffer.split("\n");
      buffer = lines.pop();
      for (const line of lines) if (line) take(JSON.parse(line));
    }
  } finally {
    flush();
  }
}
