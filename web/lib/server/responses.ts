// Traduit entre l'API « chat/completions » (celle du reste d'Open-Pokko) et l'API « responses »
// d'OpenAI, la seule ouverte avec un abonnement ChatGPT. Le reste du code ne voit pas la différence.

const text = (content) =>
  typeof content === "string" ? content : (content ?? []).map((p) => (p?.type === "text" ? p.text : "")).join("");

// Corps chat/completions → corps responses.
export function toResponses(body) {
  const instructions = [];
  const input = [];
  for (const m of body.messages ?? []) {
    if (m.role === "system" || m.role === "developer") instructions.push(text(m.content));
    else if (m.role === "tool") input.push({ type: "function_call_output", call_id: m.tool_call_id, output: text(m.content) });
    else if (m.role === "assistant") {
      const said = text(m.content);
      if (said) input.push({ role: "assistant", content: [{ type: "output_text", text: said }] });
      for (const c of m.tool_calls ?? []) {
        input.push({ type: "function_call", call_id: c.id, name: c.function?.name, arguments: c.function?.arguments || "{}" });
      }
    } else {
      const parts = typeof m.content === "string" ? [{ type: "text", text: m.content }] : (m.content ?? []);
      input.push({
        role: "user",
        content: parts.map((p) =>
          p?.type === "image_url" ? { type: "input_image", image_url: p.image_url?.url ?? p.image_url } : { type: "input_text", text: p?.text ?? "" },
        ),
      });
    }
  }
  const out: Record<string, any> = { model: body.model, input, stream: true, store: false };
  if (instructions.length) out.instructions = instructions.join("\n\n");
  if (body.tools?.length) {
    out.tools = body.tools.map((t) => ({
      type: "function",
      name: t.function?.name ?? t.name,
      description: t.function?.description ?? t.description,
      parameters: t.function?.parameters ?? t.parameters ?? { type: "object", properties: {} },
      strict: false,
    }));
  }
  return out;
}

const usageOf = (u) =>
  u ? { prompt_tokens: u.input_tokens ?? 0, completion_tokens: u.output_tokens ?? 0, total_tokens: u.total_tokens ?? (u.input_tokens ?? 0) + (u.output_tokens ?? 0) } : undefined;

// Événements responses → morceaux chat/completions, un à un.
export function chunker() {
  const calls = new Map(); // id de l'élément → index de l'appel
  const indexOf = (e) => calls.get(e.item_id) ?? calls.get(`#${e.output_index}`);
  return (e) => {
    switch (e?.type) {
      case "response.output_text.delta":
        return { choices: [{ delta: { content: e.delta } }] };
      case "response.reasoning_summary_text.delta":
      case "response.reasoning_text.delta":
        return { choices: [{ delta: { reasoning_content: e.delta } }] };
      case "response.reasoning_summary_part.done":
        return { choices: [{ delta: { reasoning_content: "\n\n" } }] };
      case "response.output_item.added": {
        if (e.item?.type !== "function_call") return null;
        const index = calls.size;
        calls.set(e.item.id, index);
        calls.set(`#${e.output_index}`, index);
        return { choices: [{ delta: { tool_calls: [{ index, id: e.item.call_id, function: { name: e.item.name, arguments: e.item.arguments ?? "" } }] } }] };
      }
      case "response.function_call_arguments.delta": {
        const index = indexOf(e);
        return index === undefined ? null : { choices: [{ delta: { tool_calls: [{ index, function: { arguments: e.delta } }] } }] };
      }
      case "response.completed":
      case "response.incomplete":
        return { choices: [], usage: usageOf(e.response?.usage) };
      case "response.failed":
        return { error: { message: e.response?.error?.message ?? "La réponse a échoué." } };
      case "error":
        return { error: { message: e.message ?? e.error?.message ?? "La réponse a échoué." } };
      default:
        return null;
    }
  };
}

async function* events(response) {
  const decoder = new TextDecoder();
  let buffer = "";
  for await (const chunk of response.body) {
    buffer += decoder.decode(chunk, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop();
    for (const line of lines) {
      if (!line.startsWith("data:")) continue;
      try {
        yield JSON.parse(line.slice(5).trim());
      } catch {}
    }
  }
}

// Réponse responses → réponse chat/completions : un flux, ou un JSON si on n'avait pas demandé de flux.
export async function fromResponses(response, stream = true) {
  const convert = chunker();
  const encoder = new TextEncoder();
  const source = events(response);
  const body = new ReadableStream({
    // Un appel doit fournir au moins un morceau, sinon le flux attend pour toujours.
    async pull(controller) {
      for (;;) {
        const { value, done } = await source.next();
        if (done) {
          controller.enqueue(encoder.encode("data: [DONE]\n\n"));
          return controller.close();
        }
        const chunk = convert(value);
        if (chunk) return controller.enqueue(encoder.encode(`data: ${JSON.stringify(chunk)}\n\n`));
      }
    },
    async cancel() {
      await source.return(undefined);
    },
  });
  const chat = new Response(body, { headers: { "content-type": "text/event-stream" } });
  return stream ? chat : wholeAnswer(chat);
}

// Flux chat/completions → réponse entière, pour qui n'a pas demandé de flux.
export async function wholeAnswer(response) {
  const message = { role: "assistant", content: "", tool_calls: [] };
  let usage;
  for await (const chunk of events(response)) {
    if (chunk?.error) throw new Error(String(chunk.error.message).slice(0, 200));
    usage = chunk?.usage ?? usage;
    const delta = chunk?.choices?.[0]?.delta;
    if (delta?.content) message.content += delta.content;
    for (const part of delta?.tool_calls ?? []) {
      const call = (message.tool_calls[part.index] ??= { id: part.id, type: "function", function: { name: part.function?.name, arguments: "" } });
      call.function.arguments += part.function?.arguments ?? "";
    }
  }
  if (!message.tool_calls.length) delete message.tool_calls;
  return Response.json({ choices: [{ message }], usage });
}
