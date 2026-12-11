// Some models write tool calls as plain text instead of using the API.
// We strip them from the visible reply and run them like real calls.


const OPEN = ["<tool_call>", "<function_calls>", "<|tool_call", "<tool_call|"];

function value(raw) {
  const text = raw.trim();
  if (/^([[{]|-?\d+(\.\d+)?$|true$|false$)/.test(text)) {
    try {
      return JSON.parse(text);
    } catch {}
  }
  return text;
}

function tokenCalls(raw) {
  const calls = [];
  const heads = [...raw.matchAll(/call:\s*(?:functions\.)?([\w-]+)(?::[\w.-]+)?\s*(?=\{)/g)];
  heads.forEach((head, i) => {
    const body = raw.slice(head.index + head[0].length, heads[i + 1]?.index);
    const json = body.slice(0, body.lastIndexOf("}") + 1);
    const quoted = json.replace(/<\|"\|>([\s\S]*?)<\|"\|>/g, (_, text) => JSON.stringify(text));
    for (const attempt of [json, quoted, quoted.replace(/("(?:[^"\\]|\\.)*")|([{,]\s*)([A-Za-z_]\w*)\s*:/g, (all, text, before, key) => text ?? `${before}"${key}":`)]) {
      try {
        calls.push({ name: head[1], args: JSON.parse(attempt) });
        break;
      } catch {}
    }
  });
  return calls;
}

export function parseCalls(raw) {
  const calls = /<\|tool_call|<tool_call\|/.test(raw) ? tokenCalls(raw) : [];
  for (const [, body] of raw.matchAll(/<tool_call>\s*(\{[\s\S]*?\})\s*(?:<\/tool_call>|$)/g)) {
    try {
      const { name, arguments: args, parameters } = JSON.parse(body);
      if (name) calls.push({ name, args: typeof args === "string" ? JSON.parse(args) : (args ?? parameters ?? {}) });
    } catch {}
  }
  const heads = [...raw.matchAll(/<(?:tool|invoke|function) name="([\w.-]+)"\s*>|<function=([\w.-]+)>/g)];
  heads.forEach((head, i) => {
    const body = raw.slice(head.index + head[0].length, heads[i + 1]?.index);
    const args = {};
    for (const [, quoted, bare, content] of body.matchAll(/<parameter(?: name="([\w-]+)"|=([\w-]+))\s*>([\s\S]*?)<\/parameter>/g)) {
      args[quoted ?? bare] = value(content);
    }
    calls.push({ name: head[1] ?? head[2], args });
  });
  return calls.map((c, i) => ({ id: `text_${Date.now()}_${i}`, name: c.name, arguments: JSON.stringify(c.args) }));
}

export function callFilter() {
  let held = "";
  let call = null;
  return {
    push(text) {
      if (call !== null) {
        call += text;
        return "";
      }
      held += text;
      const at = Math.min(...OPEN.map((tag) => held.indexOf(tag)).filter((i) => i >= 0));
      if (at !== Infinity) {
        const visible = held.slice(0, at);
        call = held.slice(at);
        held = "";
        return visible;
      }
      let keep = 0;
      for (const tag of OPEN) {
        for (let n = Math.min(tag.length - 1, held.length); n > keep; n--) {
          if (tag.startsWith(held.slice(-n))) keep = n;
        }
      }
      const visible = held.slice(0, held.length - keep);
      held = held.slice(held.length - keep);
      return visible;
    },
    end() {
      if (call === null) return { text: held, calls: [] };
      const calls = parseCalls(call);
      const unreadable = /^<(\||tool_call\|)/.test(call) ? "" : call.replace(/<[^>]*>/g, "").trim();
      return { text: calls.length ? "" : unreadable, calls };
    },
  };
}
