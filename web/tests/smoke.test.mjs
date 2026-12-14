// L'app compilée, de l'inscription à la conversation, avec un faux fournisseur d'IA. Lancer `npm run build` avant.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";

const WEB = path.resolve(import.meta.dirname, "..");
const data = mkdtempSync(path.join(os.tmpdir(), "pokko-smoke-"));
let app, ai, origin;
let cookie = "";
let cuts = 0;
let seen = []; // ce que le modèle a reçu en dernier

// « outil nom {…} » fait appeler cet outil ; « coupe » casse les deux premières réponses.
async function answer(request, response) {
  let raw = "";
  for await (const chunk of request) raw += chunk;
  if (request.url.endsWith("/models")) return response.setHeader("content-type", "application/json").end(JSON.stringify({ data: [{ id: "demo" }] }));
  const { messages, stream } = JSON.parse(raw);
  const asked = String(messages.findLast((m) => m.role === "user")?.content ?? "");
  seen = messages;
  if (!stream) return response.setHeader("content-type", "application/json").end(JSON.stringify({ choices: [{ message: { role: "assistant", content: "D’accord." } }] }));
  response.setHeader("content-type", "text/event-stream");
  const send = (delta, finish_reason) => response.write(`data: ${JSON.stringify({ choices: [{ delta, finish_reason }] })}\n\n`);
  const call = asked.match(/outil (\w+) (\{.*\})/);
  if (/coupe/.test(asked) && cuts++ < 2) return response.end('data: {"error":{"message":"Stream ended before producing a non-ping SSE event"}}\n\n');
  if (call && messages.at(-1).role !== "tool") {
    send({ tool_calls: [{ index: 0, id: "c1", function: { name: call[1], arguments: call[2] } }] });
    send({}, "tool_calls");
  } else {
    send({ content: "Bien " });
    send({ content: "reçu." }, "stop");
  }
  response.end("data: [DONE]\n\n");
}

const listen = (server) => new Promise((done) => server.listen(0, "127.0.0.1", () => done(server.address().port)));
async function freePort() {
  const probe = http.createServer();
  const port = await listen(probe);
  await new Promise((done) => probe.close(done));
  return port;
}

async function call(route, method = "GET", body, headers = {}) {
  const response = await fetch(`${origin}/${route}`, { method, headers: { origin, cookie, "content-type": "application/json", ...headers }, body: body && JSON.stringify(body) });
  const set = response.headers.get("set-cookie");
  if (set) cookie = set.split(";")[0];
  return response;
}
const json = async (...args) => {
  const response = await call(...args);
  const result = await response.json();
  assert.ok(response.ok, `${args[0]} : ${result.error}`);
  return result;
};

before(async () => {
  ai = http.createServer(answer);
  const port = await freePort();
  origin = `http://127.0.0.1:${port}`;
  app = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", String(port)], { cwd: WEB, env: { ...process.env, POKKO_DATA_DIR: data }, stdio: ["ignore", "ignore", "inherit"] });
  const aiPort = await listen(ai);
  for (let i = 0; i < 100; i++) {
    if (await fetch(`${origin}/api/setup`).then((r) => r.ok, () => false)) break;
    await new Promise((done) => setTimeout(done, 200));
  }
  await json("api/auth", "POST", { mode: "register", name: "Ana", email: "ana@example.com", password: "motdepasse" });
  await json("api/providers", "POST", { name: "Faux", baseUrl: `http://127.0.0.1:${aiPort}/v1`, apiKey: "clé" });
});

after(() => {
  app?.kill();
  ai?.close();
  ai?.closeAllConnections();
  rmSync(data, { recursive: true, force: true });
});

const hire = async (name) => (await json("api/agents", "POST", { config: { name } })).id;
async function chat(agentId, text) {
  const response = await call("api/chat", "POST", { agentId, text });
  assert.equal(response.status, 200);
  return (await response.text()).trim().split("\n").map((line) => JSON.parse(line));
}

test("la page et le fichier des notifications sont servis", async () => {
  assert.match(await (await call("")).text(), /<html/);
  assert.match((await call("sw.js")).headers.get("content-type"), /javascript/);
});

test("une conversation, retrouvée et exportée", async () => {
  const id = await hire("Pip");
  await chat(id, "Bonjour Pip");
  const { messages } = await json("api/state");
  assert.deepEqual(messages.map((m) => m.text), ["Bonjour Pip", "Bien reçu."]);
  assert.equal((await json("api/search?q=bonjour"))[0].agentId, id);
  assert.match(await (await call(`api/agents/${id}/transcript`)).text(), /Bonjour Pip[\s\S]*Bien reçu\./);
});

test("un Pok se sert d'un outil", async () => {
  await chat(await hire("Mochi"), 'outil todo {"action":"add","items":[{"text":"Acheter du pain"}]}');
  assert.ok((await json("api/state")).agenda.todos.some((x) => x.text === "Acheter du pain"));
});

test("le fournisseur coupe : le Pok réessaie tout seul", async () => {
  const events = await chat(await hire("Nori"), "coupe");
  assert.ok(events.some((e) => e.type === "wait"));
  assert.ok(!events.some((e) => e.type === "error"));
  assert.equal((await json("api/state")).messages.at(-1).text, "Bien reçu.");
});

test("nouveau sujet : le modèle ne reçoit plus l'ancien", async () => {
  const id = await hire("Tora");
  await chat(id, "Mon chat s'appelle Biscuit");
  await chat(id, "Et après ?");
  assert.match(JSON.stringify(seen), /Biscuit/);
  await json(`api/agents/${id}/topic`, "POST");
  await chat(id, "Autre chose");
  assert.doesNotMatch(JSON.stringify(seen), /Biscuit/);
});

test("changer de mot de passe ferme les autres appareils", async () => {
  const here = cookie;
  await json("api/auth", "POST", { mode: "login", email: "ana@example.com", password: "motdepasse" });
  const there = cookie;
  cookie = here;
  assert.equal((await json("api/sessions")).others, 1);
  await json("api/account", "PATCH", { currentPassword: "motdepasse", password: "nouveaumotdepasse" });
  assert.equal((await call("api/state")).status, 200);
  assert.equal((await call("api/state", "GET", undefined, { cookie: there })).status, 401);
});

test("sauvegardes : téléchargées par leur nom, et rien d'autre", async () => {
  const [{ name }] = (await json("api/backups", "POST")).backups;
  assert.match(await (await call(`api/backups/${name}`)).text(), /^SQLite format 3/);
  for (const other of ["..%2Fsecret.key", "..%2Fpokko.db", "nope"]) assert.equal((await call(`api/backups/${other}`)).status, 404);
});

test("sans compte ou depuis un autre site, rien ne passe", async () => {
  assert.equal((await call("api/todos", "POST", { text: "x" }, { origin: "https://evil.example" })).status, 403);
  assert.equal((await fetch(`${origin}/api/messages?agentId=x&before=1`)).status, 401);
  assert.equal((await call("api/auth", "POST", { mode: "register", name: "Léo", email: "leo@example.com", password: "motdepasse" })).status, 403);
});
