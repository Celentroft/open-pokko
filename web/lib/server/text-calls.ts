// Certains modèles (Qwen, entre autres) écrivent leurs appels d'outils dans le texte au lieu d'utiliser
// l'API. On les retire de la réponse affichée et on les exécute comme de vrais appels.

// Les formes avec des « | » viennent des jetons spéciaux de certains modèles (Gemma, Kimi).
const OPEN = ["<tool_call>", "<function_calls>", "<|tool_call", "<tool_call|"];

// Valeur d'un paramètre : liste, objet, nombre ou booléen s'il en a la forme, sinon le texte.
function value(raw) {
  const text = raw.trim();
  if (/^([[{]|-?\d+(\.\d+)?$|true$|false$)/.test(text)) {
    try {
      return JSON.parse(text);
    } catch {}
  }
  return text;
}

// <|tool_call>call:nom{…}<tool_call|>, où le nom peut être répété (call:nom:nom_0{…}).
// Les arguments sont du JSON, ou des clés sans guillemets avec des chaînes entre <|"|>.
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
  // <tool_call>{"name": "…", "arguments": {…}}</tool_call>
  for (const [, body] of raw.matchAll(/<tool_call>\s*(\{[\s\S]*?\})\s*(?:<\/tool_call>|$)/g)) {
    try {
      const { name, arguments: args, parameters } = JSON.parse(body);
      if (name) calls.push({ name, args: typeof args === "string" ? JSON.parse(args) : (args ?? parameters ?? {}) });
    } catch {}
  }
  // <tool name="…"> ou <invoke name="…"> ou <function=…>, suivi de ses <parameter>.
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

// Filtre un texte reçu par morceaux : `push` renvoie ce qu'on peut afficher, `end` le reste
// et les appels trouvés.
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
      // Garde la fin si elle ressemble au début d'une balise.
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
      // Illisible : on garde ce qu'il disait, sans les balises. Après un jeton spécial, il n'y a
      // que le code de l'appel : rien à montrer.
      const unreadable = /^<(\||tool_call\|)/.test(call) ? "" : call.replace(/<[^>]*>/g, "").trim();
      return { text: calls.length ? "" : unreadable, calls };
    },
  };
}
