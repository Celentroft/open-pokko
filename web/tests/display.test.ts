import assert from "node:assert/strict";
import { globSync, readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { streamChat } from "@/lib/client";
import { blocksOf } from "@/lib/markdown";
import { reuse } from "@/lib/reuse";

const ANSWER = `# Titre

Un paragraphe **gras**,
sur deux lignes.

- un
- deux

  suite de « deux »

- trois
    - dedans

1. premier

   \`\`\`js
   const a = 1;

   const b = 2;
   \`\`\`
2. second

**Gras** en tête de ligne.

\`\`\`\`md
Du texte

\`\`\`
pas la fin

# pas un titre
\`\`\`\`

Après le code.

| Nom | Valeur |
|---|---|
| A | 1 |

> une citation

> une autre

    du code décalé

    la suite

Souligné
===

---

~~~
jamais refermé

# toujours du code`;

const html = (source: string) => renderToStaticMarkup(createElement(ReactMarkdown, { remarkPlugins: [remarkGfm] }, source)).replace(/>\s+</g, "><").trim();

test("une réponse coupée en morceaux donne la même page qu'en entier, à chaque instant", () => {
  assert.equal(blocksOf(ANSWER).join(""), ANSWER);
  assert.ok(blocksOf(ANSWER).length > 6);
  for (let end = 1; end <= ANSWER.length; end += 3) {
    const part = ANSWER.slice(0, end);
    assert.equal(blocksOf(part).map(html).join(""), html(part), part.slice(-40));
  }
  // Un lien défini plus loin garde tout ensemble.
  const linked = "Voir [la page][1].\n\nAutre chose.\n\n[1]: https://example.com";
  assert.deepEqual(blocksOf(linked), [linked]);
});

test("l'état relu garde les mêmes objets là où rien n'a changé", () => {
  const before = { agents: [{ id: "a", name: "Pip" }, { id: "b", name: "Nori" }], messages: [{ id: 1, text: "un" }, { id: 2, text: "deux", tools: [{ name: "x" }] }], ai: { ready: true } };
  assert.equal(reuse(before, structuredClone(before)), before);
  // Le plus ancien sort de la liste, un nouveau arrive : les autres ne bougent pas.
  const after = reuse(before, { ...structuredClone(before), messages: [{ id: 2, text: "deux", tools: [{ name: "x" }] }, { id: 3, text: "trois" }] as any[] });
  assert.notEqual(after, before);
  assert.equal(after.agents, before.agents);
  assert.equal(after.messages[0], before.messages[1]);
  assert.deepEqual(after.messages.map((m) => m.id), [2, 3]);
  // Une clé en moins, une liste devenue vide, une valeur devenue nulle : on suit la nouvelle.
  assert.deepEqual(reuse({ a: 1, b: 2 }, { a: 1 } as any), { a: 1 });
  assert.deepEqual(reuse([1, 2], []), []);
  assert.equal(reuse({ a: { b: 1 } }, { a: null } as any).a, null);
  assert.deepEqual(reuse({ a: undefined, b: 1 }, { b: 1, c: undefined } as any), { b: 1, c: undefined });
});

test("réponse : la connexion tombe en route, on la rejoint sans renvoyer le message", async () => {
  const real = globalThis.fetch;
  const line = (event: any) => new TextEncoder().encode(`${JSON.stringify(event)}\n`);
  // Un flux de quelques lignes, qui se termine bien ou se coupe.
  const feed = (events: any[], cut = false) => {
    const left = [...events];
    return new Response(new ReadableStream({ pull: (c) => (left.length ? c.enqueue(line(left.shift())) : cut ? c.error(new TypeError("network error")) : c.close()) }));
  };
  const calls: string[] = [];
  const play = async (...answers: (() => Response)[]) => {
    calls.length = 0;
    globalThis.fetch = (async (_: string, options: any) => {
      calls.push(options?.method ?? "GET");
      return answers.shift()!();
    }) as any;
    let text = "";
    await streamChat("pip", "Bonjour", (e) => (text = e.type === "again" ? "" : e.type === "text" ? text + e.text : text), undefined);
    return text;
  };
  const lost = () => { throw new TypeError("Failed to fetch"); };
  try {
    const half = () => feed([{ type: "text", text: "Bien " }], true);
    // Le serveur n'est pas joignable tout de suite, puis il rejoue tout depuis la question.
    assert.equal(await play(half, lost, () => feed([{ type: "resume" }, { type: "text", text: "Bien reçu." }])), "Bien reçu.");
    assert.deepEqual(calls, ["POST", "GET", "GET"]);
    // Finie pendant la coupure : l'app relira la réponse enregistrée.
    await play(half, () => feed([{ type: "none" }]));
    // Le serveur a redémarré : il n'y a pas de réponse, il faut le dire.
    await assert.rejects(play(half, () => feed([{ type: "none", answered: false }])), /interrompue/);
    // Déconnecté entre-temps : on ne réessaie pas sans fin.
    await assert.rejects(play(half, () => Response.json({ error: "Connecte-toi." }, { status: 401 })), /Connecte-toi/);
    // Le message n'est jamais parti : une erreur tout de suite, comme avant.
    await assert.rejects(play(lost), /injoignable/);
    assert.deepEqual(calls, ["POST"]);
  } finally {
    globalThis.fetch = real;
  }
});

// Sans colonne de départ, la grille prend la largeur du plus long texte : au téléphone, les boutons sortaient de l'écran.
test("téléphone : une grille dit toujours sa largeur sur petit écran", () => {
  const root = path.resolve(import.meta.dirname, "..");
  const loose = globSync("{app,components}/**/*.tsx", { cwd: root }).flatMap((file) =>
    [...readFileSync(path.join(root, file), "utf8").matchAll(/"grid [^"]*"/g)].map(([c]) => c).filter((c) => /\b(sm|md|lg):grid-cols/.test(c) && !/(?<![:\w-])grid-cols-/.test(c)).map((c) => `${file} ${c}`),
  );
  assert.deepEqual(loose, []);
});
