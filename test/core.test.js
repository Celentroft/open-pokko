import assert from "node:assert/strict";
import { createServer } from "node:http";
import { test } from "node:test";
import { reply } from "../src/conversation.js";
import { openDb } from "../src/db.js";

// Fake provider: answers each request with the next scripted delta.
async function fakeProvider(t, deltas) {
  const requests = [];
  const server = createServer((req, res) => {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      requests.push(JSON.parse(body));
      res.writeHead(200, { "Content-Type": "text/event-stream" });
      res.end(`data: ${JSON.stringify({ choices: [{ delta: deltas.shift() }] })}\n\ndata: [DONE]\n\n`);
    });
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => server.close());
  return { provider: { baseUrl: `http://127.0.0.1:${server.address().port}`, model: "fake" }, requests };
}

const call = (name, args) => ({ tool_calls: [{ index: 0, id: "c1", function: { name, arguments: JSON.stringify(args) } }] });
const pok = { name: "Pip", personality: "" };
const count = (db) => db.prepare("SELECT COUNT(*) AS n FROM memories").get().n;

test("runs a tool and sends its result back to the model", async (t) => {
  const db = openDb(":memory:");
  const { provider, requests } = await fakeProvider(t, [call("remember", { text: "likes tea" }), { content: "Noted!" }]);
  assert.equal(await reply({ db, provider, pok, text: "I like tea" }), "Noted!");
  assert.equal(count(db), 1);
  assert.match(requests[1].messages.at(-1).content, /Saved as memory/);
});

for (const [label, approve, left] of [["no approver", undefined, 1], ["refused", () => false, 1], ["approved", () => true, 0]]) {
  test(`sensitive tool, ${label}`, async (t) => {
    const db = openDb(":memory:");
    db.prepare("INSERT INTO memories (pok, text) VALUES ('Pip', 'x')").run();
    const { provider } = await fakeProvider(t, [call("forget", { id: 1 }), { content: "ok" }]);
    await reply({ db, provider, pok, text: "forget it", approve });
    assert.equal(count(db), left);
  });
}

test("runs a tool call written as plain text, without showing it", async (t) => {
  const db = openDb(":memory:");
  const written = '<tool_call>{"name": "remember", "arguments": {"text": "a"}}</tool_call>';
  const { provider } = await fakeProvider(t, [{ content: written }, { content: "done" }]);
  assert.equal(await reply({ db, provider, pok, text: "hi" }), "done");
  assert.equal(count(db), 1);
});
