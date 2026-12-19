import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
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
