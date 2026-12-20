import assert from "node:assert/strict";
import http from "node:http";
import { after, test } from "node:test";
import { sanitizeConfig } from "@/lib/agents";
import { insertProvider } from "@/lib/server/ai";
import { insertAgent } from "@/lib/server/agents";
import { db, logActivity } from "@/lib/server/db";
import { addHook, listHooks, receive } from "@/lib/server/hooks";
import { recentMessages } from "@/lib/server/history";
import { receiveMail } from "@/lib/server/mailbox";
import { addMission, listMissions, runNow } from "@/lib/server/missions";
import { createWorkflow, listWorkflows, startRun } from "@/lib/server/workflows";
import { createGroup, editGroup, findGroup, gate, listGroups, olderGroupMessages, removeGroup, readableFile, setPeople, startRound, stopGroup, viewOf } from "@/lib/server/groups";
import { FILE_TOOLS, saveFiles } from "@/lib/server/files";
import { HANDY_TOOLS } from "@/lib/server/handy-tools";
import { removeMember } from "@/lib/server/team";
import { clearMessages, removeAgent } from "@/lib/server/agent-ops";
import { startConversation } from "@/lib/server/conversation";

const account = (name: string): any => db().prepare("SELECT * FROM users WHERE id = ?").get(db().prepare("INSERT INTO users (email, name, salt, hash, created_at, role) VALUES (?, ?, '', '', 0, 'admin')").run(`${name}@example.com`, name).lastInsertRowid);
const hire = (user: any, name: string, more = {}) => insertAgent(user.id, { ...sanitizeConfig({ name }), ...more });

// Faux fournisseur : `lines` dit ce que répond chaque Pok, reconnu à son nom.
let lines: Record<string, string[]> = {};
const asked: { name: string; messages: any[]; tools: string[] }[] = [];
const ai = http.createServer(async (request, response) => {
  let raw = "";
  for await (const chunk of request) raw += chunk;
  const { messages, tools } = JSON.parse(raw);
  const name = messages[0].content.match(/Tu t'appelles (\S+)\./)[1];
  asked.push({ name, messages, tools: (tools ?? []).map((t) => t.function.name) });
  const text = lines[name]?.shift() ?? "PASSE";
  response.setHeader("content-type", "text/event-stream");
  if (text === "ATTENDS") return; // ne répond jamais
  for (const piece of text.match(/[\s\S]{1,4}/g)) response.write(`data: ${JSON.stringify({ choices: [{ delta: { content: piece } }] })}\n\n`);
  response.end(`data: ${JSON.stringify({ choices: [{ delta: {}, finish_reason: "stop" }] })}\n\ndata: [DONE]\n\n`);
});
await new Promise<void>((done) => ai.listen(0, "127.0.0.1", done));
insertProvider({ name: "Faux", baseUrl: `http://127.0.0.1:${(ai.address() as any).port}/v1`, apiKey: "x", models: ["demo"], defaultModel: "demo" } as any);
after(() => (ai.close(), ai.closeAllConnections()));

const never = new AbortController().signal;
async function round(user: any, group: any, input: any) {
  const events: any[] = [];
  await startRound({ user, group, signal: never, ...input })((e) => events.push(e));
  return events;
}
const spoken = (events: any[]) => events.filter((e) => e.type === "end" && e.message).map((e) => e.message.name);

test("groupes : qui peut y entrer", () => {
  const ana = account("ana");
  const [pip, nori] = [hire(ana, "Pip"), hire(ana, "Nori")];
  const other = hire(account("autre"), "Espion");
  assert.throws(() => createGroup(ana.id, { agents: [pip] }), /deux Poks/);
  assert.throws(() => createGroup(ana.id, { agents: [pip, pip] }), /deux Poks/);
  assert.throws(() => createGroup(ana.id, { agents: [pip, other] }), /introuvable/);
  assert.throws(() => createGroup(ana.id, { agents: [pip, hire(ana, "Inconnu", { untrusted: true })] }), /mode prudent/);
  const id = createGroup(ana.id, { agents: [pip, nori] });
  assert.equal(listGroups(ana.id)[0].name, "Pip, Nori");
  assert.equal(findGroup(account("curieux").id, id), undefined);
  editGroup(findGroup(ana.id, id), { name: "Projet", agents: [nori, pip] });
  assert.deepEqual(listGroups(ana.id).map((g) => [g.name, g.agents]), [["Projet", [nori, pip]]]);
  // Un Pok supprimé quitte le groupe, et un groupe supprimé ne laisse rien.
  db().prepare("DELETE FROM agents WHERE id = ?").run(pip);
  assert.deepEqual(listGroups(ana.id)[0].agents, [nori]);
  removeGroup(findGroup(ana.id, id));
  assert.deepEqual(listGroups(ana.id), []);
});

test("groupes : chacun répond à son tour, lit les autres, et peut passer", async () => {
  const user = account("bea");
  const ids = ["Pip", "Nori", "Zed"].map((name) => hire(user, name));
  const group = findGroup(user.id, createGroup(user.id, { name: "Bande", agents: ids }));
  asked.length = 0;
  lines = { Pip: ["**Pip** : Bonjour à toutes et à tous."], Nori: ["PASSE"], Zed: ["Moi aussi, salut."] };
  const events = await round(user, group, { text: "Salut !" });
  assert.deepEqual(spoken(events), ["Pip", "Zed"]);
  // Ni le nom en tête, ni « PASSE » n'arrivent à l'écran.
  assert.equal(events.filter((e) => e.type === "text").map((e) => e.text).join(""), "Bonjour à toutes et à tous.Moi aussi, salut.");
  assert.match(asked[2].messages.at(-1).content, /bea : Salut !\n\nPip : Bonjour/);
  assert.ok(!asked[0].tools.includes("ask_agent") && asked[0].tools.includes("remember"));
  assert.deepEqual(listGroups(user.id)[0].messages.map((m) => m.text), ["Salut !", "Bonjour à toutes et à tous.", "Moi aussi, salut."]);
  // La conversation privée de chaque Pok reste à part.
  assert.equal((db().prepare("SELECT COUNT(*) AS n FROM activity WHERE user_id = ? AND kind IN ('message', 'reply')").get(user.id) as any).n, 0);

  // Avec @, seul le Pok cité répond, puis ceux qu'il appelle.
  lines = { Nori: ["Je ne sais pas, @Pip ?"], Pip: ["C'est mardi."] };
  assert.deepEqual(spoken(await round(user, group, { text: "@Nori quel jour ?" })), ["Nori", "Pip"]);
  lines = { Pip: ["un"], Nori: ["deux"], Zed: ["trois"] };
  assert.deepEqual(spoken(await round(user, group, { text: "@tous comptez" })), ["Pip", "Nori", "Zed"]);
  const [oldest] = listGroups(user.id)[0].messages;
  assert.equal(olderGroupMessages(group, oldest.id + 2).length, 2);
});

test("groupes : les Poks qui s'appellent sans fin s'arrêtent", async () => {
  const user = account("eva");
  const group = findGroup(user.id, createGroup(user.id, { agents: [hire(user, "Pip"), hire(user, "Nori")] }));
  lines = { Pip: Array(30).fill("Et toi @Nori ?"), Nori: Array(30).fill("Et toi @Pip ?") };
  assert.equal(spoken(await round(user, group, { text: "@Pip vas-y" })).length, 5);
  // Entre eux : jamais deux fois de suite le même, et un nombre de messages fixé.
  const names = spoken(await round(user, group, { chat: true }));
  assert.equal(names.length, 4);
  assert.ok(names.every((n, i) => n !== names[i - 1]));
  // Plus rien à dire : on en reste là.
  lines = {};
  assert.equal(spoken(await round(user, group, { chat: true })).length, 0);
});

test("groupes : une seule réponse à la fois, et on peut l'arrêter", async () => {
  const user = account("flo");
  const paused = hire(user, "Dodo", { paused: true });
  const group = findGroup(user.id, createGroup(user.id, { agents: [hire(user, "Pip"), paused] }));
  lines = { Pip: ["ATTENDS"] };
  const going = round(user, group, { text: "Hé" });
  await new Promise((r) => setTimeout(r, 100));
  assert.equal(listGroups(user.id)[0].busy, true);
  assert.throws(() => startRound({ user, group, text: "Encore", signal: never }), /déjà en train/);
  stopGroup(group.id);
  await going;
  assert.equal(listGroups(user.id)[0].busy, false);
  assert.deepEqual(listGroups(user.id)[0].messages.map((m) => m.text), ["Hé"]);
  assert.throws(() => startRound({ user, group, chat: true, signal: never }), /deux Poks disponibles/);
});

test("groupes : la conversation vue par un Pok", () => {
  const messages = [{ from: "user", text: "Salut" }, { agentId: "a", name: "Pip", text: "Yo" }, { agentId: "b", name: "Nori", text: "Hey" }, { from: "user", text: "Alors ?" }];
  assert.deepEqual(viewOf(messages, "a", "Ana"), [{ role: "user", content: "Ana : Salut" }, { role: "assistant", content: "Yo" }, { role: "user", content: "Nori : Hey\n\nAna : Alors ?" }]);
  const out: any[] = [];
  const door = gate("Pip", (e) => out.push(e));
  door.emit({ type: "text", text: "Oui." });
  door.end();
  assert.deepEqual(out, [{ type: "text", text: "Oui." }]);
});

test("travail seul : sans rien à dire, rien ne s'affiche ; sinon tout arrive", async () => {
  const user = account("flo-seul");
  const pip = hire(user, "Flop", { computerId: "terrier-flo" });
  const chat = () => recentMessages(user.id).map((m) => [m.from, m.text]);
  const kept = () => (db().prepare("SELECT COUNT(*) AS n FROM activity WHERE agent_id = ? AND kind IN ('message', 'reply')").get(pip) as any).n;
  const until = async (ready: () => unknown) => { for (let i = 0; i < 200 && !ready(); i++) await new Promise((r) => setTimeout(r, 20)); assert.ok(ready()); };
  const calls = () => asked.filter((a) => a.name === "Flop").length;
  const idle = () => !(globalThis as any).__pokkoBusy?.has(pip);

  // Un déclencheur.
  addHook(user.id, { agentId: pip, name: "Alerte", task: "Dis-moi si c'est grave." });
  const [{ token }] = listHooks(user.id);
  lines = { Flop: ["(action)", "RIEN", "Grave : le serveur est tombé."] };
  assert.equal(await receive(token, "text/plain", "ping"), "");
  assert.equal(await receive(token, "text/plain", "ping"), "");
  assert.equal(kept(), 0);
  assert.match(await receive(token, "text/plain", "boum"), /Grave/);
  assert.equal(kept(), 2);
  assert.deepEqual(chat().at(-1), ["agent", "Grave : le serveur est tombé."]);

  // Une mission.
  addMission(user.id, pip, { title: "Veille", task: "Surveille.", schedule: { every: 1 } });
  const [mission] = listMissions(user.id);
  lines = { Flop: ["Je regarde.\n\nRIEN"] };
  let before = calls();
  runNow(user.id, mission.id);
  await until(() => calls() > before && idle());
  assert.equal(kept(), 2);
  lines = { Flop: ["Le prix a baissé."] };
  runNow(user.id, mission.id);
  await until(() => kept() === 4);

  // Un mail : ce que l'utilisateur écrit pendant ce temps reste.
  lines = { Flop: ["."] };
  before = calls();
  receiveMail({ id: "terrier-flo", user_id: user.id }, { from: "pub@example.com", subject: "Soldes", date: 0, text: "-50 %" });
  db().prepare("INSERT INTO activity (user_id, agent_id, kind, data, created_at) VALUES (?, ?, 'message', ?, 0)").run(user.id, pip, JSON.stringify({ from: "user", text: "Coucou" }));
  await until(() => calls() > before && idle());
  assert.deepEqual([kept(), chat().at(-1)], [5, ["user", "Coucou"]]);
  lines = { Flop: ["Ton code est 482913."] };
  receiveMail({ id: "terrier-flo", user_id: user.id }, { from: "banque@example.com", subject: "Code", date: 0, text: "482913" });
  await until(() => kept() === 6);

  // Un workflow : le message qui ne ferait que transmettre le vide est sauté.
  const id = createWorkflow(user.id, { name: "Veille", trigger: { kind: "manual" }, options: { enabled: true }, steps: [
    { id: "a", kind: "pok", agentId: pip, task: "Cherche.", after: [] },
    { id: "b", kind: "notify", message: "Trouvé : {{précédent}}", after: ["a"] },
  ] }) as any;
  const wid = typeof id === "string" ? id : listWorkflows(user.id)[0].id;
  const last = () => { const r: any = db().prepare("SELECT status, state FROM workflow_runs WHERE workflow_id = ? ORDER BY started_at DESC, rowid DESC LIMIT 1").get(wid); return r?.status === "done" ? JSON.parse(r.state) : null; };
  lines = { Flop: ["RIEN"] };
  startRun(user.id, wid);
  await until(last);
  assert.deepEqual([last().a.output, last().b.status, kept()], ["", "skipped", 6]);

  // Plus jamais de « (action) » à recopier, et les anciennes lignes vides ne s'affichent plus.
  assert.ok(!JSON.stringify(asked.filter((a) => a.name === "Flop").map((a) => a.messages)).includes("(action)"));
  const old = (kind: string, data: any) => db().prepare("INSERT INTO activity (user_id, agent_id, kind, data, created_at) VALUES (?, ?, ?, ?, 0)").run(user.id, pip, kind, JSON.stringify(data));
  const shown = chat().length;
  old("message", { from: "user", text: "Surveille.", via: "mission" });
  old("reply", { from: "agent", text: "(action)", via: "mission", tools: [], approvals: [] });
  assert.equal(chat().length, shown);
});

test("groupes : qui n'est plus dans l'équipe n'est plus dans ses groupes", () => {
  const [lou, max] = [account("lou"), account("max")];
  const id = createGroup(lou.id, { agents: [hire(lou, "Pip"), hire(lou, "Nori")] });
  db().prepare("INSERT INTO team_members VALUES (?, ?, 0)").run(lou.id, max.id);
  setPeople(findGroup(lou.id, id), [max.id]);
  assert.deepEqual([findGroup(max.id, id)?.id, listGroups(max.id).length], [id, 1]);
  removeMember(lou.id, max.id);
  assert.deepEqual([findGroup(max.id, id), listGroups(max.id).length, listGroups(lou.id).length], [undefined, 0, 1]);
});

test("groupes : un message long arrive entier aux Poks", () => {
  const long = `${"a".repeat(20_000)} fin`;
  const view = viewOf([{ agentId: null, from: "user", name: "Lou", text: long }, { agentId: "p", name: "Pip", text: "Vu." }], "n", "Lou");
  assert.ok(view[0].content.includes(" fin"));
});

test("groupes : les fichiers sont à tous ceux du groupe, et partent avec lui", async () => {
  const [eva, tom, zoe] = [account("eva-f"), account("tom-f"), account("zoe-f")];
  const id = createGroup(eva.id, { agents: [hire(eva, "Pip"), hire(eva, "Nori")] });
  db().prepare("INSERT INTO team_members VALUES (?, ?, 0)").run(eva.id, tom.id);
  setPeople(findGroup(eva.id, id), [tom.id]);
  const [file] = await saveFiles(tom.id, id, [{ name: "plan.txt", type: "text/plain", data: Buffer.from("Le plan").toString("base64") }]);
  assert.deepEqual([tom, eva, zoe].map((u) => readableFile(u.id, file.id)?.name), ["plan.txt", "plan.txt", undefined]);
  // Ce qu'un Pok écrit dans le groupe aussi.
  const row: any = db().prepare("SELECT * FROM agents WHERE user_id = ?").get(eva.id);
  const made = await HANDY_TOOLS.create_file.run({ name: "liste.md", content: "- pain" }, { user: eva, row, group: id });
  assert.equal(readableFile(tom.id, made.view.file.id)?.name, "liste.md");
  const read = await FILE_TOOLS.read_file.run({ name: "plan.txt" }, { user: eva, row, group: id, outsider: false });
  assert.equal(read.data.text, "Le plan");
  removeGroup(findGroup(eva.id, id));
  assert.equal((db().prepare("SELECT COUNT(*) AS n FROM files WHERE id = ?").get(file.id) as any).n, 0);
});

test("workflows : un Pok supprimé fait échouer son étape, une seule fois", async () => {
  const user = account("wendy");
  const pok = hire(user, "Parti");
  const make = (onFail?: string) => createWorkflow(user.id, { name: `W${onFail ?? ""}`, trigger: { kind: "manual" }, options: { notify: "never" }, steps: [
    { id: "a", kind: "pok", agentId: pok, task: "Cherche.", after: [], onFail },
    { id: "b", kind: "notify", message: "Fini", after: ["a"] },
  ] }) as string;
  const [stop, go] = [make(), make("continue")];
  db().prepare("DELETE FROM agents WHERE id = ?").run(pok);
  const run = (wid: string) => listWorkflows(user.id).find((w) => w.id === wid).runs[0];
  startRun(user.id, stop);
  startRun(user.id, go);
  await new Promise((done) => setTimeout(done, 50));
  assert.deepEqual([run(stop).status, run(stop).state.a.status, run(stop).state.b.status], ["failed", "failed", "skipped"]);
  assert.deepEqual([run(go).status, run(go).state.a.status, run(go).state.b.status], ["done", "failed", "done"]);
});

test("effacer une conversation ou supprimer un Pok pendant sa réponse : rien ne réapparaît", async () => {
  const user = account("rose");
  const talk = async (name: string, act: (row: any) => any) => {
    const row: any = db().prepare("SELECT * FROM agents WHERE id = ?").get(hire(user, name));
    lines = { [name]: ["Voilà ma réponse."] };
    const run = await startConversation({ user, row, text: "Bonjour", signal: never });
    db().prepare("INSERT INTO approvals VALUES (?, ?, ?, 'todo', '{}', 'pending', NULL, 0)").run(`accord-${name}`, user.id, row.id);
    await act(row);
    // Une autre conversation reprend le numéro de la question effacée.
    logActivity(user.id, "ailleurs", "message", { from: "user", text: "Autre chose" });
    await run();
    const spoken: any = db().prepare("SELECT COUNT(*) AS n FROM activity WHERE agent_id = ? AND kind IN ('message', 'reply')").get(row.id);
    return [spoken.n, (db().prepare("SELECT status FROM approvals WHERE id = ?").get(`accord-${name}`) as any).status];
  };
  assert.deepEqual(await talk("Gomme", (row) => clearMessages(user.id, row.id)), [0, "rejected"]);
  assert.deepEqual(await talk("Adieu", removeAgent), [0, "rejected"]);
});
