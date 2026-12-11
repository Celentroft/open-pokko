import { callFilter } from "./text-calls.js";

// Minimal client for any OpenAI-compatible API (/chat/completions, streaming).

export function providerFromEnv(env = process.env) {
  if (!env.POKKO_MODEL) throw new Error("Set POKKO_MODEL (and POKKO_BASE_URL if you don't use a local Ollama).");
  return {
    baseUrl: (env.POKKO_BASE_URL || "http://localhost:11434/v1").replace(/\/+$/, ""),
    apiKey: env.POKKO_API_KEY,
    model: env.POKKO_MODEL,
  };
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function post(provider, body) {
  for (let attempt = 0; ; attempt++) {
    const response = await fetch(`${provider.baseUrl}/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(provider.apiKey ? { Authorization: `Bearer ${provider.apiKey}` } : {}) },
      body: JSON.stringify(body),
    });
    if (response.ok) return response;
    // Rate limited: wait as long as the provider asks, a few times.
    if (response.status === 429 && attempt < 3) {
      await response.body?.cancel();
      const seconds = Number(response.headers.get("retry-after")) || 5 * 2 ** attempt;
      await sleep(Math.min(seconds, 120) * 1000);
      continue;
    }
    throw new Error(`Provider answered ${response.status}: ${(await response.text()).slice(0, 300)}`);
  }
}

// Sends one request. Calls onText for each visible chunk, returns { text, toolCalls }.
export async function complete(provider, { messages, tools, onText = () => {} }) {
  const response = await post(provider, { model: provider.model, messages, tools, stream: true });
  const filter = callFilter();
  const calls = new Map();
  const decoder = new TextDecoder();
  let buffer = "";
  let text = "";
  const show = (chunk) => {
    if (!chunk) return;
    text += chunk;
    onText(chunk);
  };

  for await (const chunk of response.body) {
    buffer += decoder.decode(chunk, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop();
    for (const line of lines) {
      if (!line.startsWith("data:")) continue;
      let json;
      try {
        json = JSON.parse(line.slice(5));
      } catch {
        continue; // "[DONE]" and keep-alives
      }
      if (json.error) throw new Error(String(json.error.message ?? "Provider error"));
      const delta = json.choices?.[0]?.delta;
      if (!delta) continue;
      for (const part of delta.tool_calls ?? []) {
        const index = part.index ?? (part.id ? calls.size : Math.max(0, calls.size - 1));
        const call = calls.get(index) ?? { id: "", name: "", arguments: "" };
        if (part.id) call.id = part.id;
        if (part.function?.name) call.name = part.function.name;
        if (part.function?.arguments) call.arguments += part.function.arguments;
        calls.set(index, call);
      }
      if (delta.content) show(filter.push(delta.content));
    }
  }
  const rest = filter.end();
  show(rest.text);
  return { text, toolCalls: [...[...calls.values()].filter((c) => c.name), ...rest.calls] };
}
