import type { HttpError } from "@/lib/types";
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
  const json = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error: HttpError = new Error(fromServer(json.error || "Action impossible. Vérifie que le serveur tourne, puis réessaie."));
    error.status = response.status;
    throw error;
  }
  return json;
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

async function read(response: Response, onEvent: (event: any) => void) {
  if (!response.ok) {
    const json = await response.json().catch(() => ({}));
    throw new Error(fromServer(json.error || "Action impossible. Vérifie que le serveur tourne, puis réessaie."));
  }
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) return;
    buffer += value;
    const lines = buffer.split("\n");
    buffer = lines.pop();
    for (const line of lines) if (line) onEvent(JSON.parse(line));
  }
}
