import type { HttpError } from "@/lib/types";
import { randomUUID } from "node:crypto";
import { budgetFor, estimateTokens, fit, isTooLarge, shrinkBudget } from "./budget";
import { db, getSetting } from "./db";
import { backups, setBackup, swapBackup, troubleOf } from "./relay";
import { decrypt, encrypt } from "./secret";
import { callFilter } from "./text-calls";
import { accessToken, chatgptEmail, chatgptModels } from "./chatgpt";
import { fromResponses, toResponses, wholeAnswer } from "./responses";
import { CLAUDE_URL, claudeChat, claudeModels } from "./anthropic";

// Client minimal pour toute API compatible OpenAI (/models et /chat/completions).

export function cleanBaseUrl(input) {
  let url;
  try {
    url = new URL(String(input).trim());
  } catch {
    throw new Error("URL invalide (ex. https://api.openai.com/v1).");
  }
  if (!["http:", "https:"].includes(url.protocol)) throw new Error("L'URL doit commencer par http ou https.");
  return (url.origin + url.pathname).replace(/\/+$/, "").replace(/\/(chat\/completions|models)$/, "");
}

const headers = (apiKey) => ({
  "Content-Type": "application/json",
  ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}),
});

// `limit` : durée maximale en ms, ou un AbortSignal.
async function request(url, options, limit) {
  let response;
  try {
    const signal = typeof limit === "number" ? AbortSignal.timeout(limit) : limit;
    response = await fetch(url, { ...options, cache: "no-store", signal });
  } catch {
    const error: HttpError = new Error("Fournisseur injoignable. Vérifie l'URL et qu'il est bien démarré.");
    error.network = true;
    throw error;
  }
  if (response.ok) return response;
  const body = await response.json().catch(() => null);
  // OpenAI (abonnement ChatGPT) répond { detail: "…" } ou { detail: { code, message } }.
  const detail = body?.error?.message || body?.message || body?.detail?.message || (typeof body?.detail === "string" ? body.detail : "") || body?.detail?.code || "";
  const error: HttpError = new Error(
    /usage_limit|usage_unavailable|user_not_eligible/.test(JSON.stringify(body ?? ""))
      ? `Limite de l'abonnement atteinte, ou abonnement non éligible. ${String(detail).slice(0, 200)}`.trim()
      : response.status === 401 || response.status === 403
      ? "Clé API refusée."
      : `Le fournisseur a répondu ${response.status}. ${String(detail).slice(0, 200)}`.trim(),
  );
  error.status = response.status;
  // Quota de l'abonnement épuisé : inutile d'attendre, on passe au secours.
  if (/usage_limit_exceeded/.test(JSON.stringify(body ?? ""))) error.status = 402;
  if (error.status === 429) error.retryAfter = retryAfter(response.headers, String(detail));
  throw error;
}

// Délai demandé par le fournisseur après un 429, en ms (null s'il n'en donne pas).
// En-têtes : retry-after (s), x-ratelimit-reset-tokens / -requests (« 7.66s », « 1m30s », « 250ms »).
function retryAfter(headers, detail) {
  const seconds = Number(headers.get("retry-after"));
  if (Number.isFinite(seconds) && seconds > 0) return seconds * 1000;
  const parse = (text) => {
    if (!text) return null;
    let ms = 0;
    for (const [, n, unit] of text.matchAll(/(\d+(?:\.\d+)?)(ms|h|m|s)/g)) ms += Number(n) * { ms: 1, s: 1000, m: 60_000, h: 3_600_000 }[unit];
    return ms || null;
  };
  const resets = [headers.get("x-ratelimit-reset-tokens"), headers.get("x-ratelimit-reset-requests")].map(parse).filter(Boolean);
  if (resets.length) return Math.max(...resets);
  // Groq, OpenAI : « Please try again in 7.5s ».
  return parse(detail.match(/try again in ([\d.hms]+)/i)?.[1]);
}

// ── Contrôle du débit, par fournisseur ──────────────────
// gapMs : délai minimum entre deux requêtes ; maxWaitMs : attente totale acceptée sur des 429.
export const DEFAULT_LIMITS = { gapMs: 0, maxWaitMs: 120_000 };
export const providerLimits = (id) => ({ ...DEFAULT_LIMITS, ...getSetting(`limits:${id}`, {}) });

// Silence accepté avant le premier octet, quand un secours est prêt.
const MUTE_MS = 60_000;

const gates = () => (globalThis.__pokkoGates ??= new Map());

function sleep(ms, signal) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(signal.reason ?? new Error("Réponse arrêtée."));
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener?.("abort", () => {
      clearTimeout(timer);
      reject(signal.reason ?? new Error("Réponse arrêtée."));
    }, { once: true });
  });
}

// Réserve un créneau : les requêtes vers un même fournisseur partent l'une après l'autre,
// espacées d'au moins gapMs, et toutes attendent la fin d'une pause imposée par un 429.
async function slot(provider, signal, onWait, patience = Infinity) {
  const gate = gates().get(provider.id) ?? { next: 0 };
  gates().set(provider.id, gate);
  const { gapMs } = providerLimits(provider.id);
  const at = Math.max(Date.now(), gate.next);
  const wait = at - Date.now();
  if (wait > Math.max(patience, gapMs)) {
    const error: HttpError = new Error("Le fournisseur limite le débit (429).");
    error.status = 429;
    error.retryAfter = wait;
    throw error;
  }
  gate.next = at + gapMs;
  if (wait > 0) {
    onWait?.({ ms: wait, reason: gapMs && wait <= gapMs ? "gap" : "limit" });
    await sleep(wait, signal);
  }
}

// Récupère la liste des modèles. Ajoute /v1 si l'utilisateur l'a oublié.
// La fenêtre de contexte d'un modèle, sous le nom que lui donne chaque fournisseur (OpenRouter, Groq, vLLM, LiteLLM…).
export function contextSize(entry: any): number | null {
  const found = [entry?.context_length, entry?.context_window, entry?.max_model_len, entry?.max_context_length, entry?.max_input_tokens, entry?.context_size, entry?.top_provider?.context_length, entry?.inputTokenLimit, entry?.meta?.n_ctx_train]
    .map(Number)
    .find((n) => Number.isFinite(n) && n >= 512);
  return found ? Math.round(found) : null;
}

export async function fetchModels(input, apiKey, kind = "openai"): Promise<{ baseUrl: string; models: string[]; contexts: Record<string, number> }> {
  if (kind === "anthropic") return { baseUrl: CLAUDE_URL, ...(await claudeModels(apiKey)) };
  const base = cleanBaseUrl(input);
  const candidates = /\/v\d/.test(base) ? [base] : [base, `${base}/v1`];
  let failure;
  for (const baseUrl of candidates) {
    try {
      const response = await request(`${baseUrl}/models`, { headers: headers(apiKey) }, 10_000);
      const json = await response.json().catch(() => null);
      const list = Array.isArray(json) ? json : json?.data;
      const entries = (Array.isArray(list) ? list : []).filter((m) => typeof m?.id === "string" && m.id.length <= 200);
      const models = entries.map((m) => m.id).sort().slice(0, 2000);
      if (!models.length) throw new Error("Aucun modèle renvoyé par /models.");
      const contexts = Object.fromEntries(entries.flatMap((m) => { const size = contextSize(m); return size ? [[m.id, size]] : []; }));
      return { baseUrl, models, contexts };
    } catch (error) {
      failure = error;
    }
  }
  throw failure;
}

export const listProviders = () => db().prepare("SELECT * FROM providers ORDER BY created_at, rowid").all();
export const getProvider = (id) => db().prepare("SELECT * FROM providers WHERE id = ?").get(id);
export const activeProvider = () => db().prepare("SELECT * FROM providers WHERE active = 1").get();

// La fenêtre de contexte d'un modèle : celle qu'on a fixée à la main, sinon celle que le fournisseur annonce.
export function contextOf(provider, model): number | null {
  const mine = Number(getSetting(`context:${provider.id}`, {})?.[model]);
  if (mine > 0) return mine;
  try {
    return Number(JSON.parse(provider.contexts ?? "{}")[model]) || null;
  } catch {
    return null;
  }
}

export const publicProvider = (p) => ({
  id: p.id,
  name: p.name,
  kind: p.kind,
  account: p.kind === "chatgpt" ? chatgptEmail(p) : null,
  baseUrl: p.base_url,
  hasKey: !!p.api_key,
  models: JSON.parse(p.models),
  contexts: Object.fromEntries(JSON.parse(p.models).flatMap((m) => { const size = contextOf(p, m); return size ? [[m, size]] : []; })),
  customContexts: Object.keys(getSetting(`context:${p.id}`, {}) ?? {}),
  defaultModel: p.default_model,
  active: !!p.active,
  backup: p.active ? 0 : backups().indexOf(p.id) + 1, // son rang parmi les secours, 0 : aucun
  trouble: troubleOf(p.id),
  limits: providerLimits(p.id),
});

export function activate(id) {
  swapBackup(id, activeProvider()?.id);
  db().prepare("UPDATE providers SET active = (id = ?)").run(id);
}

// kind : « openai » (API compatible OpenAI, clé), « anthropic » (Claude, voir anthropic.ts)
// ou « chatgpt » (abonnement, voir chatgpt.ts).
export function insertProvider({ name, baseUrl, apiKey, models, contexts = {}, defaultModel, backup, kind = "openai" }: { contexts?: Record<string, number>; backup?: boolean; name?: any; baseUrl?: any; apiKey?: any; models?: any; defaultModel?: any; kind?: string }) {
  const id = randomUUID();
  db()
    .prepare("INSERT INTO providers (id, name, base_url, api_key, models, contexts, default_model, active, created_at, kind) VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?)")
    .run(id, name, baseUrl, apiKey ? encrypt(apiKey) : null, JSON.stringify(models), JSON.stringify(contexts), defaultModel, Date.now(), kind);
  if (backup && activeProvider()) setBackup(id, true);
  else activate(id);
  return id;
}

export async function refreshModels(provider) {
  const { baseUrl, models, contexts } =
    provider.kind === "chatgpt"
      ? { baseUrl: provider.base_url, models: await chatgptModels(await accessToken(provider)), contexts: {} }
      : await fetchModels(provider.base_url, decrypt(provider.api_key), provider.kind);
  const keep = models.includes(provider.default_model) ? provider.default_model : models[0];
  db()
    .prepare("UPDATE providers SET base_url = ?, models = ?, contexts = ?, default_model = ? WHERE id = ?")
    .run(baseUrl, JSON.stringify(models), JSON.stringify(contexts), keep, provider.id);
}

// Le modèle lit-il les images ? D'après son nom : les familles connues pour ça. Dans le doute, non :
// on ne lui propose pas d'outils qui demandent de voir l'écran (voir OUTILS.md).
export const seesImages = (model: string) =>
  /gpt-4o|gpt-4\.1|gpt-5|\bo[34]\b|o[34]-|claude|gemini|vision|[-_.]vl\b|\bvl[-_]|-vl-|llava|pixtral|llama-4|llama4|qwen[\d.]*-?vl|gemma-3|gemma3|grok-4|grok-2-vision|mistral-(small|medium)-3|minicpm-v|internvl|kimi-vl|phi-4-multimodal/i.test(model ?? "");

// Modèle de l'agent s'il existe chez le fournisseur actif, sinon modèle par défaut.
export function modelFor(provider, wanted) {
  return JSON.parse(provider.models).includes(wanted) ? wanted : provider.default_model;
}

// Requête au modèle, avec le contrôle du débit : en cas de 429, on attend le délai demandé
// (ou 5 s, 10 s, 20 s…) et on réessaie, tant que l'attente totale reste sous maxWaitMs.
// Une panne passagère (502, 503, 529) est aussi réessayée, trois fois au plus.
// patience : attente maximale quand un autre fournisseur est prêt à répondre (voir relay.ts).
async function post(provider, body, limit, onWait?, patience?: number) {
  const maxWaitMs = patience ?? providerLimits(provider.id).maxWaitMs;
  const signal = typeof limit === "number" ? AbortSignal.timeout(limit) : limit;
  let waited = 0;
  for (let attempt = 0; ; attempt++) {
    await slot(provider, signal, onWait, patience);
    // Un fournisseur muet ne retient pas la réponse si un autre attend.
    const mute = new AbortController();
    const timer = patience === undefined ? undefined : setTimeout(() => mute.abort(), MUTE_MS);
    try {
      const any = signal ? AbortSignal.any([signal, mute.signal]) : mute.signal;
      // Abonnement ChatGPT : même requête, traduite vers l'API responses et retour.
      if (provider.kind === "chatgpt") {
        const options = { method: "POST", headers: headers(await accessToken(provider)), body: JSON.stringify(toResponses(body)) };
        return await fromResponses(await request(`${provider.base_url}/responses`, options, any), body.stream !== false);
      }
      // Claude : l'API Messages d'Anthropic, traduite de la même façon.
      if (provider.kind === "anthropic") {
        const answer = await claudeChat(decrypt(provider.api_key), body, any);
        return body.stream === false ? await wholeAnswer(answer) : answer;
      }
      return await request(`${provider.base_url}/chat/completions`, { method: "POST", headers: headers(decrypt(provider.api_key)), body: JSON.stringify(body) }, any);
    } catch (error) {
      const down = [502, 503, 529].includes(error.status);
      if (error.status !== 429 && !down) throw error;
      // Certains annoncent le délai dans le message : « reset after 11s ».
      const announced = Number(error.message?.match(/reset after (\d+)\s*s/i)?.[1]) * 1000 || undefined;
      const delay = Math.min(Math.max(error.retryAfter ?? announced ?? 5000 * 2 ** attempt, 1000) + 500, 120_000);
      if (down && (attempt >= 3 || waited + delay > maxWaitMs)) throw error;
      if (waited + delay > maxWaitMs) {
        if (patience === undefined) error.message = `Le fournisseur limite le débit (429) et l'attente dépasserait ${Math.round(maxWaitMs / 1000)} s. Augmente l'attente maximale ou le délai entre requêtes (Réglages → Fournisseurs IA). ${error.message}`;
        throw error;
      }
      waited += delay;
      // Tous les agents de ce fournisseur patientent : inutile d'aggraver la limite.
      const gate = gates().get(provider.id);
      gate.next = Math.max(gate.next, Date.now() + delay);
    } finally {
      clearTimeout(timer);
    }
  }
}

// Une vraie question, toute petite : la clé, le modèle et le débit sont vérifiés d'un coup.
export async function testProvider(provider) {
  const started = Date.now();
  const response = await post(provider, { model: provider.default_model, messages: [{ role: "user", content: "Réponds seulement : OK" }], stream: false }, 45_000, undefined, 0);
  const json = await response.json().catch(() => null);
  if (!json?.choices?.length) throw new Error("Le fournisseur a répondu, mais pas comme un modèle de conversation.");
  return Date.now() - started;
}

// Une question au modèle, sans outils ni flux : un résumé, par exemple. N'attend jamais son tour : si le
// fournisseur est saturé, la question est abandonnée plutôt que de retarder les vraies réponses.
export async function askOnce(provider, model, system: string, text: string): Promise<string> {
  const response = await post(provider, { model, messages: [{ role: "system", content: system }, { role: "user", content: text }], stream: false }, 90_000, undefined, 0);
  const json = await response.json().catch(() => null);
  const out = json?.choices?.[0]?.message?.content;
  return typeof out === "string" ? out : "";
}

// Le modèle a appelé un outil qui n'existe pas (ou mal formé) : Groq et d'autres rejettent alors toute la réponse.
export const isBadToolCall = (error) => /tool call validation failed|tool_use_failed|not in request\.tools|failed to call a function/i.test(error?.message ?? "");

// Ce qu'une requête peut peser : la limite apprise des refus, et la fenêtre de contexte connue (moins de quoi répondre).
export function requestBudget(provider, model) {
  const learned = budgetFor(provider, model);
  const window = contextOf(provider, model);
  const fromWindow = window ? Math.max(1000, Math.floor(window * 0.85) - 1500) : undefined;
  return learned && fromWindow ? Math.min(learned, fromWindow) : (learned ?? fromWindow);
}

// Ouvre une réponse en streaming. Si le fournisseur refuse un paramètre, on réessaie sans.
// onWait({ ms, reason }) : prévient quand la requête attend son tour ou la fin d'une limite.
// Une requête trop grosse pour le fournisseur est réduite puis renvoyée.
export async function openStream(provider, options) {
  for (let attempt = 0; ; attempt++) {
    const sized = fit(options.messages, options.tools, requestBudget(provider, options.model));
    const sent = estimateTokens(sized.messages, sized.tools);
    // Un refus de notre part, pas une panne : le fournisseur n'est ni mis au repos, ni jugé plus petit qu'il n'est.
    if (options.whole && sized.messages !== options.messages) throw Object.assign(new Error("C'est trop long pour ce modèle : choisis-en un avec une plus grande fenêtre de contexte."), { status: 400 });
    try {
      const { cut, ...request } = sized;
      return { ...(await openSized(provider, { ...options, ...request })), sent, cut };
    } catch (error) {
      if (!isTooLarge(error) || attempt >= 3 || !shrinkBudget(provider, options.model, error, sent)) throw error;
    }
  }
}

async function openSized(provider, { model, messages, tools, signal, onWait, patience, tuning }: { whole?: boolean; tuning?: Record<string, unknown>; patience?: number; model?: any; messages?: any; tools?: any; signal?: any; onWait?: (...args: any[]) => any }) {
  const base = { model, messages, stream: true };
  const attempts: Record<string, any>[] = [
    // Des réglages que certains modèles refusent : sans eux ensuite.
    ...(tuning ? [{ ...base, tools, stream_options: { include_usage: true }, ...tuning }] : []),
    { ...base, tools, stream_options: { include_usage: true } },
    { ...base, tools },
    { ...base, stream_options: { include_usage: true } },
    base,
  ];
  let failure;
  for (const body of attempts) {
    try {
      return { response: await post(provider, body, signal, onWait, patience), toolsDisabled: !body.tools };
    } catch (error) {
      // Appel d'outil raté : réessayer sans outils n'y changerait rien, la conversation relance.
      if ((error.status !== 400 && error.status !== 422) || isBadToolCall(error) || isTooLarge(error)) throw error;
      failure = error;
    }
  }
  throw failure;
}

// Le fournisseur a accepté la requête puis a coupé sans rien répondre : une panne passagère, ou un refus mal annoncé.
export const isCutOff = (error) => /stream ended|stream closed|premature close|terminated|socket hang up|ECONNRESET|empty (response|stream)|overloaded|temporarily unavailable|try again later/i.test(`${error?.message ?? ""} ${error?.cause?.code ?? ""}`);

// Attente avant de réessayer, annoncée dans le chat.
export async function pause(ms, signal, onWait) {
  onWait?.({ ms, reason: "retry" });
  await sleep(ms, signal);
}

export const readUsage = (usage) =>
  usage?.total_tokens || usage?.prompt_tokens
    ? {
        input: usage.prompt_tokens ?? 0,
        output: usage.completion_tokens ?? 0,
        total: usage.total_tokens ?? (usage.prompt_tokens ?? 0) + (usage.completion_tokens ?? 0),
      }
    : null;

// Certains modèles écrivent leur réflexion entre <think> et </think> dans le texte.
function thinkSplitter() {
  let inside = false;
  let held = "";
  return (chunk, flush = false) => {
    const parts = [];
    held += chunk;
    for (;;) {
      const tag = inside ? "</think>" : "<think>";
      const at = held.indexOf(tag);
      if (at === -1) break;
      if (at) parts.push({ type: inside ? "reasoning" : "text", text: held.slice(0, at) });
      held = held.slice(at + tag.length);
      inside = !inside;
    }
    // Garde la fin si elle ressemble au début d'une balise.
    const tag = inside ? "</think>" : "<think>";
    let keep = 0;
    if (!flush) {
      for (let n = Math.min(tag.length - 1, held.length); n > 0; n--) {
        if (tag.startsWith(held.slice(-n))) {
          keep = n;
          break;
        }
      }
    }
    const ready = held.slice(0, held.length - keep);
    held = held.slice(held.length - keep);
    if (ready) parts.push({ type: inside ? "reasoning" : "text", text: ready });
    return parts;
  };
}

// Transforme la réponse en morceaux { type: "text" | "reasoning", text }.
// Les appels d'outils et la consommation sont rangés dans `out`.
export async function* readStream(response, out) {
  out.toolCalls = [];
  out.usage = null;
  const split = thinkSplitter();
  const filter = callFilter();
  // Sépare la réflexion, et met de côté les appels d'outils écrits en toutes lettres.
  function* visible(chunk, flush?) {
    for (const part of split(chunk, flush)) {
      if (part.type !== "text") yield part;
      else {
        const text = filter.push(part.text);
        if (text) yield { type: "text", text };
      }
    }
  }
  function* finish() {
    yield* visible("", true);
    const rest = filter.end();
    out.toolCalls.push(...rest.calls);
    if (rest.text) yield { type: "text", text: rest.text };
  }

  if (response.headers.get("content-type")?.includes("application/json")) {
    const json = await response.json();
    const message = json.choices?.[0]?.message ?? {};
    out.usage = readUsage(json.usage);
    out.toolCalls = (message.tool_calls ?? []).map((c) => ({
      id: c.id, name: c.function?.name, arguments: c.function?.arguments, extra: c.extra_content,
    }));
    if (message.reasoning_content) yield { type: "reasoning", text: message.reasoning_content };
    yield* visible(message.content ?? "");
    yield* finish();
    return;
  }

  const calls = new Map();
  const decoder = new TextDecoder();
  let buffer = "";
  for await (const chunk of response.body) {
    buffer += decoder.decode(chunk, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop();
    for (const line of lines) {
      if (!line.startsWith("data:")) continue;
      const data = line.slice(5).trim();
      if (!data || data === "[DONE]") continue;
      let json;
      try {
        json = JSON.parse(data);
      } catch {
        continue;
      }
      if (json.error) throw new Error(String(json.error.message ?? json.error).slice(0, 200));
      out.usage = readUsage(json.usage) ?? out.usage;
      const delta = json.choices?.[0]?.delta;
      if (!delta) continue;
      for (const part of delta.tool_calls ?? []) {
        // Certains fournisseurs n'envoient pas d'index : un nouvel id ouvre un nouvel appel.
        const index = part.index ?? (part.id && ![...calls.values()].some((c) => c.id === part.id) ? calls.size : Math.max(0, calls.size - 1));
        const call = calls.get(index) ?? { id: "", name: "", arguments: "" };
        if (part.id) call.id = part.id;
        if (part.function?.name) call.name = part.function.name;
        if (part.function?.arguments) call.arguments += part.function.arguments;
        if (part.extra_content) call.extra = part.extra_content;
        calls.set(index, call);
      }
      const reasoning = delta.reasoning_content ?? delta.reasoning;
      if (typeof reasoning === "string" && reasoning) yield { type: "reasoning", text: reasoning };
      if (delta.content) yield* visible(delta.content);
    }
  }
  out.toolCalls = [...calls.values()].filter((c) => c.name);
  yield* finish();
}
