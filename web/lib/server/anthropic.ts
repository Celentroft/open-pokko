import Anthropic from "@anthropic-ai/sdk";
import type { HttpError } from "@/lib/types";

// Claude par l'API d'Anthropic (clé de la Console). Traduit entre l'API « chat/completions »
// du reste d'Open-Pokko et l'API Messages, comme responses.ts le fait pour ChatGPT.
// Avec un forfait Max, Ultra ou Team, les crédits API inclus servent ici.

export const CLAUDE_URL = "https://api.anthropic.com/v1";

const client = (apiKey) => new Anthropic({ apiKey, maxRetries: 0 }); // ai.ts gère déjà les nouveaux essais

// Erreur du SDK → erreur comprise par ai.ts et relay.ts (statut, délai demandé).
function httpError(error) {
  if (!(error instanceof Anthropic.APIError)) {
    if (error?.name === "AbortError" || error instanceof Anthropic.APIUserAbortError) throw error;
    const failed: HttpError = new Error("Fournisseur injoignable. Vérifie l'URL et qu'il est bien démarré.");
    failed.network = true;
    return failed;
  }
  const status = error.status ?? 0;
  const detail = String((error.error as any)?.error?.message ?? error.message ?? "").slice(0, 200);
  const failed: HttpError = new Error(status === 401 || status === 403 ? "Clé API refusée." : `Le fournisseur a répondu ${status}. ${detail}`.trim());
  failed.status = status;
  const after = Number(error.headers?.get?.("retry-after"));
  if (status === 429 && after > 0) failed.retryAfter = after * 1000;
  return failed;
}

// Modèles de la clé, dans l'ordre d'Anthropic (les plus récents d'abord).
export async function claudeModels(apiKey) {
  try {
    const models = [];
    const contexts: Record<string, number> = {};
    for await (const model of client(apiKey).models.list()) {
      models.push(model.id);
      const size = Number((model as any).max_input_tokens);
      if (size > 0) contexts[model.id] = size;
    }
    if (!models.length) throw new Error("Aucun modèle renvoyé par /models.");
    return { models, contexts };
  } catch (error) {
    throw error instanceof Anthropic.APIError || error?.name === "APIConnectionError" ? httpError(error) : error;
  }
}

const text = (content) =>
  typeof content === "string" ? content : (content ?? []).map((p) => (p?.type === "text" ? p.text : "")).join("");

function image(url) {
  const data = /^data:([^;]+);base64,(.*)$/s.exec(url ?? "");
  return data ? { type: "image", source: { type: "base64", media_type: data[1], data: data[2] } } : { type: "image", source: { type: "url", url } };
}

function input(args) {
  try {
    const value = JSON.parse(args || "{}");
    return value && typeof value === "object" && !Array.isArray(value) ? value : {};
  } catch {
    return {};
  }
}

// Corps chat/completions → corps Messages.
export function toMessages(body) {
  const system = [];
  const messages = [];
  // Messages consécutifs du même rôle : un seul tour (les résultats d'outils d'abord).
  const add = (role, blocks) => {
    const last = messages.at(-1);
    if (last?.role === role) last.content.push(...blocks);
    else messages.push({ role, content: blocks });
  };
  for (const m of body.messages ?? []) {
    if (m.role === "system" || m.role === "developer") system.push(text(m.content));
    else if (m.role === "tool") add("user", [{ type: "tool_result", tool_use_id: m.tool_call_id, content: text(m.content) || "(vide)" }]);
    else if (m.role === "assistant") {
      // La réflexion du tour (avec sa signature) est rangée sur le premier appel d'outil.
      const thinking = m.tool_calls?.[0]?.extra_content?.anthropic ?? [];
      const said = text(m.content);
      const blocks = [...thinking, ...(said ? [{ type: "text", text: said }] : [])];
      for (const c of m.tool_calls ?? []) blocks.push({ type: "tool_use", id: c.id, name: c.function?.name, input: input(c.function?.arguments) });
      if (blocks.length) add("assistant", blocks);
    } else {
      const parts = typeof m.content === "string" ? [{ type: "text", text: m.content }] : (m.content ?? []);
      const blocks = parts.map((p) => (p?.type === "image_url" ? image(p.image_url?.url ?? p.image_url) : { type: "text", text: p?.text || " " }));
      if (blocks.length) add("user", blocks);
    }
  }
  if (messages[0]?.role !== "user") messages.unshift({ role: "user", content: [{ type: "text", text: "…" }] });
  const out: Record<string, any> = {
    model: body.model,
    max_tokens: 64_000,
    messages,
    thinking: { type: "adaptive", display: "summarized" },
    cache_control: { type: "ephemeral" },
    // Un modèle qui décline pour raison de sécurité passe la main à celui prévu par Anthropic.
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
  };
  if (system.length) out.system = system.join("\n\n");
  if (body.tools?.length) {
    out.tools = body.tools.map((t) => ({
      name: t.function?.name ?? t.name,
      description: t.function?.description ?? t.description,
      input_schema: t.function?.parameters ?? t.parameters ?? { type: "object", properties: {} },
      eager_input_streaming: true,
    }));
    // Les outils pèsent plus que tout le reste et ne changent presque jamais : gardés en cache à part des consignes, qui donnent l'heure.
    out.tools.at(-1).cache_control = { type: "ephemeral" };
  }
  return out;
}

// Événements Messages → morceaux chat/completions. `blocks` garde la réflexion signée.
export function chunker() {
  const calls = new Map(); // index du bloc → index de l'appel
  const blocks = new Map(); // index du bloc → réflexion
  let usage = { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 };
  let stop = "";
  const convert = (e) => {
    switch (e?.type) {
      case "message_start": {
        const u = e.message?.usage ?? {};
        usage.prompt_tokens = (u.input_tokens ?? 0) + (u.cache_read_input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0);
        return null;
      }
      case "content_block_start": {
        const block = e.content_block;
        if (block?.type === "thinking") blocks.set(e.index, { type: "thinking", thinking: "", signature: "" });
        if (block?.type === "redacted_thinking") blocks.set(e.index, block);
        if (block?.type !== "tool_use") return null;
        const index = calls.size;
        calls.set(e.index, index);
        return { choices: [{ delta: { tool_calls: [{ index, id: block.id, function: { name: block.name, arguments: "" } }] } }] };
      }
      case "content_block_delta": {
        const d = e.delta;
        if (d?.type === "text_delta") return { choices: [{ delta: { content: d.text } }] };
        if (d?.type === "thinking_delta") {
          blocks.get(e.index) && (blocks.get(e.index).thinking += d.thinking);
          return d.thinking ? { choices: [{ delta: { reasoning_content: d.thinking } }] } : null;
        }
        if (d?.type === "signature_delta") {
          blocks.get(e.index) && (blocks.get(e.index).signature += d.signature);
          return null;
        }
        if (d?.type === "input_json_delta" && calls.has(e.index)) return { choices: [{ delta: { tool_calls: [{ index: calls.get(e.index), function: { arguments: d.partial_json } }] } }] };
        return null;
      }
      case "message_delta":
        stop = e.delta?.stop_reason ?? stop;
        usage.completion_tokens = e.usage?.output_tokens ?? usage.completion_tokens;
        return null;
      default:
        return null;
    }
  };
  // Fin du message : la réflexion signée suit le premier appel d'outil, pour le tour suivant.
  const finish = () => {
    const out = [];
    if (stop === "refusal") out.push({ error: { message: "Claude a refusé de répondre à cette demande." } });
    if (calls.size && blocks.size) out.push({ choices: [{ delta: { tool_calls: [{ index: 0, extra_content: { anthropic: [...blocks.values()] } }] } }] });
    usage.total_tokens = usage.prompt_tokens + usage.completion_tokens;
    out.push({ choices: [], usage });
    return out;
  };
  return { convert, finish };
}

// Envoie la requête ; renvoie une réponse au format chat/completions (flux, ou JSON si stream: false).
export async function claudeChat(apiKey, body, signal) {
  const params = toMessages(body);
  let events;
  try {
    events = await client(apiKey).beta.messages.create({ ...params, stream: true } as any, { signal });
  } catch (error) {
    // Ancien modèle sans réflexion adaptative ni 64 000 tokens de sortie : on réessaie sans.
    if (!(error instanceof Anthropic.BadRequestError) || !/thinking|adaptive|max_tokens/i.test(error.message)) throw httpError(error);
    try {
      events = await client(apiKey).beta.messages.create({ ...params, thinking: undefined, max_tokens: 8192, stream: true } as any, { signal });
    } catch (again) {
      throw httpError(again);
    }
  }
  const { convert, finish } = chunker();
  const encoder = new TextEncoder();
  const send = (chunk) => encoder.encode(`data: ${JSON.stringify(chunk)}\n\n`);
  const iterator = events[Symbol.asyncIterator]();
  const stream = new ReadableStream({
    // Un appel doit fournir au moins un morceau, sinon le flux attend pour toujours.
    async pull(controller) {
      for (;;) {
        let next;
        try {
          next = await iterator.next();
        } catch (error) {
          controller.enqueue(send({ error: { message: httpError(error).message } }));
          return controller.close();
        }
        if (next.done) {
          for (const chunk of finish()) controller.enqueue(send(chunk));
          controller.enqueue(encoder.encode("data: [DONE]\n\n"));
          return controller.close();
        }
        const chunk = convert(next.value);
        if (chunk) return controller.enqueue(send(chunk));
      }
    },
    async cancel() {
      await iterator.return?.();
    },
  });
  return new Response(stream, { headers: { "content-type": "text/event-stream" } });
}
