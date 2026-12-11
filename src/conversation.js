import { complete } from "./provider.js";
import { TOOLS, definitions, runTool } from "./tools.js";

const MAX_ROUNDS = 16;
const HISTORY = 12;

function systemPrompt(db, pok) {
  const memories = db.prepare("SELECT id, text FROM memories WHERE pok = ? ORDER BY id DESC LIMIT 30").all(pok.name);
  return [
    `Your name is ${pok.name}. You are a Pok, an AI agent living in the user's Open-Pokko.`,
    pok.personality,
    "Reply in the user's language. Never claim you did something unless a tool confirmed it.",
    memories.length ? `What you remember:\n${memories.map((m) => `#${m.id} ${m.text}`).join("\n")}` : "",
  ].filter(Boolean).join("\n\n");
}

// One user message → the Pok's full reply, tool calls included.
export async function reply({ db, provider, pok, text, tools = TOOLS, approve, onText, onTool }) {
  const history = db.prepare("SELECT role, content FROM messages WHERE pok = ? ORDER BY id DESC LIMIT ?").all(pok.name, HISTORY).reverse();
  const messages = [{ role: "system", content: systemPrompt(db, pok) }, ...history.map((m) => ({ ...m })), { role: "user", content: text }];
  let answer = "";

  for (let round = 0; round < MAX_ROUNDS; round++) {
    const out = await complete(provider, { messages, tools: definitions(tools), onText });
    answer += out.text;
    if (!out.toolCalls.length) break;
    const calls = out.toolCalls.map((c, i) => ({ ...c, id: c.id || `call_${round}_${i}` }));
    messages.push({
      role: "assistant",
      content: out.text || null,
      tool_calls: calls.map((c) => ({ id: c.id, type: "function", function: { name: c.name, arguments: c.arguments || "{}" } })),
    });
    for (const call of calls) {
      onTool?.(call.name);
      messages.push({ role: "tool", tool_call_id: call.id, content: await runTool(tools, call, { db, pok, approve }) });
    }
  }

  const save = db.prepare("INSERT INTO messages (pok, role, content) VALUES (?, ?, ?)");
  save.run(pok.name, "user", text);
  save.run(pok.name, "assistant", answer || "(action)");
  return answer;
}
