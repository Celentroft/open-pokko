import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { t } from "@/lib/i18n";
import { sanitizeConfig } from "@/lib/agents";
import { insertAgent } from "@/lib/server/agents";
import { isCutOff } from "@/lib/server/ai";
import { budgetFor, estimateTokens, fit, lighten, unburden } from "@/lib/server/budget";
import { dates, evaluate } from "@/lib/server/calc";
import { db } from "@/lib/server/db";
import { firstMessages, forgetFrom, olderMessages, recentMessages, replaceable, searchMessages, startTopic, topicStart, transcript, undoTopic } from "@/lib/server/history";
import { addMission, describe, editMission, listMissions, parseSchedule } from "@/lib/server/missions";
import { addDevice, hasDevice, removeDevice } from "@/lib/server/push";
import { decrypt, encrypt } from "@/lib/server/secret";
import { backup, listBackups } from "@/lib/server/backup";
import { addReminder, editReminder } from "@/lib/server/pok-tools";
import { catalog, forgetCatalog, inspect } from "@/lib/server/shop";
import snapshot from "@/lib/server/shop-snapshot.json";
import { callFilter } from "@/lib/server/text-calls";

const account = (name: string) => Number(db().prepare("INSERT INTO users (email, name, salt, hash, created_at, role) VALUES (?, ?, '', '', 0, 'user')").run(`${name}@example.com`, name).lastInsertRowid);
const say = (user: number, agent: string, kind: string, data: any) => Number(db().prepare("INSERT INTO activity (user_id, agent_id, kind, data, created_at) VALUES (?, ?, ?, ?, ?)").run(user, agent, kind, JSON.stringify(data), Date.now()).lastInsertRowid);

test("calcul : priorités, puissances, fonctions", () => {
  assert.equal(evaluate("2 + 3 * 4"), 14);
  assert.equal(evaluate("-2 ^ 2"), -4);
  assert.equal(evaluate("2 ^ 3 ^ 2"), 512);
  assert.equal(evaluate("round(sqrt(2), 3)"), 1.414);
  assert.equal(evaluate("6 × 7 ÷ 2"), 21);
});

test("calcul : rien d'autre qu'un calcul", () => {
  for (const bad of ["", "2 +", "process.exit()", "constructor", "1; 2", "(".repeat(200)]) assert.throws(() => evaluate(bad), undefined, bad);
});

test("dates : fins de mois et dates impossibles", () => {
  assert.equal(dates({ from: "2027-01-31", add_months: 1 }).result.date, "2027-02-28");
  assert.equal(dates({ from: "2028-02-28", to: "2028-03-01" }).days_between, 2);
  assert.throws(() => dates({ from: "2027-02-31" }));
});

test("horaires des missions", () => {
  assert.deepEqual(parseSchedule({ time: "8h", days: "lundi et jeudi" }), { time: "08:00", days: [1, 4] });
  assert.deepEqual(parseSchedule({ every_hours: 6 }), { every: 6 });
  for (const bad of [{ time: "25:00" }, { every_hours: 0 }, {}]) assert.throws(() => parseSchedule(bad));
});

test("budget : la demande tient, la question reste entière", () => {
  const messages = [{ role: "system", content: "Tu es Pip." }, ...Array.from({ length: 20 }, (_, i) => ({ role: i % 2 ? "assistant" : "user", content: "blabla ".repeat(60) })), { role: "user", content: "Et demain ?" }];
  const small = fit(messages, undefined, 1200);
  assert.ok(estimateTokens(small.messages, small.tools) <= 1200);
  assert.equal(small.messages.at(-1).content, "Et demain ?");
  assert.equal(messages.length, 22);
});

test("coupure du fournisseur : reconnue, et l'allègement se défait", () => {
  assert.ok(isCutOff(new Error("Stream ended before producing a non-ping SSE event")));
  assert.ok(!isCutOff(new Error("Clé API invalide")));
  lighten({ id: "p" }, "m", 8000);
  assert.equal(budgetFor({ id: "p" }, "m"), 5600);
  unburden({ id: "p" }, "m");
  assert.equal(budgetFor({ id: "p" }, "m"), undefined);
});

test("appels d'outils écrits dans le texte : cachés, et lus", () => {
  const filter = callFilter();
  const seen = ["Je regarde. <tool_", 'call>{"name": "weather", "arguments": {"city": "Lyon"}}', "</tool_call>"].map((x) => filter.push(x)).join("");
  const { calls } = filter.end();
  assert.equal(seen.trim(), "Je regarde.");
  assert.deepEqual([calls[0].name, JSON.parse(calls[0].arguments)], ["weather", { city: "Lyon" }]);
});

test("secrets : chiffrés, et relus", () => {
  const sealed = encrypt("sk-secret");
  assert.ok(!sealed.includes("sk-secret"));
  assert.equal(decrypt(sealed), "sk-secret");
});

test("conversations : pages, recherche, export, et chacun chez soi", () => {
  const [ana, leo] = [account("ana"), account("leo")];
  const pip = insertAgent(ana, sanitizeConfig({ name: "Pip" }));
  for (let i = 0; i < 130; i++) {
    say(ana, pip, "message", { text: `question ${i}` });
    say(ana, pip, "reply", { text: i === 3 ? "Le **café** est prêt" : `réponse ${i}` });
  }
  const recent = recentMessages(ana);
  assert.equal(recent.length, 200);
  const older = olderMessages(ana, pip, recent[0].id);
  assert.equal(older.length, 50);
  assert.ok(older.at(-1).id < recent[0].id);
  assert.equal(searchMessages(ana, "cafe pret")[0].text, "Le **café** est prêt");
  assert.deepEqual(searchMessages(leo, "cafe"), []);
  assert.match(transcript(ana, pip).text, /^# Pip\n[\s\S]*\*\*ana\*\*[\s\S]*question 0[\s\S]*réponse 129/);
  assert.equal(transcript(leo, pip), null);

  const last = recent.findLast((m) => m.text === "question 129").id;
  assert.ok(replaceable(ana, pip, last));
  assert.equal(replaceable(ana, pip, recent[0].id), null);
  assert.equal(replaceable(leo, pip, last), null);
  forgetFrom(ana, pip, last);
  assert.equal(recentMessages(ana).at(-1).text, "réponse 128");
  assert.ok(firstMessages(ana)[pip] < last);
});

test("nouveau sujet : une coupure, qu'on peut défaire tant que rien n'est dit", () => {
  const zoe = account("zoe");
  const pip = insertAgent(zoe, sanitizeConfig({ name: "Pip" }));
  startTopic(zoe, pip);
  assert.equal(topicStart(zoe, pip), 0); // rien à oublier
  const asked = say(zoe, pip, "message", { text: "avant" });
  startTopic(zoe, pip);
  const start = topicStart(zoe, pip);
  assert.ok(start > asked);
  startTopic(zoe, pip);
  assert.equal(topicStart(zoe, pip), start);
  assert.equal(replaceable(zoe, pip, asked), null);
  assert.ok(undoTopic(zoe, pip) && replaceable(zoe, pip, asked));
  startTopic(zoe, pip);
  say(zoe, pip, "message", { text: "après" });
  assert.equal(undoTopic(zoe, pip), false);
  assert.equal(recentMessages(zoe).length, 2); // la coupure n'est pas un message
});

test("missions et rappels : modifiés par leur propriétaire seulement", () => {
  const [noa, eva] = [account("noa"), account("eva")];
  const pip = insertAgent(noa, sanitizeConfig({ name: "Pip" }));
  addMission(noa, pip, { title: "Veille", task: "Cherche", schedule: parseSchedule({ time: "08:00", days: [1, 3] }) });
  const [mission] = listMissions(noa);
  const next = { agentId: pip, title: "Veille du soir", task: "Cherche", schedule: parseSchedule({ time: "20:00", days: [5, 2] }) };
  assert.equal(editMission(eva, mission.id, next), false);
  assert.ok(editMission(noa, mission.id, next));
  assert.equal(describe(listMissions(noa)[0].schedule), "Chaque mardi, vendredi à 20:00");
  assert.throws(() => parseSchedule({ time: "08:00", days: [] }));

  const soon = Date.now() + 3_600_000;
  const { id } = addReminder(noa, pip, "Appeler Léa", soon);
  assert.equal(editReminder(eva, id, pip, "x", soon), false);
  assert.ok(editReminder(noa, id, pip, "Appeler Léo", soon));
  for (const at of [Date.now() - 1, NaN, Date.now() + 365 * 864e5]) assert.throws(() => addReminder(noa, pip, "x", at));
});

test("sauvegarde : une copie lisible, une seule par jour", () => {
  const file = backup();
  backup();
  assert.equal(listBackups().length, 1);
  const copy = new DatabaseSync(file, { readOnly: true });
  assert.ok((copy.prepare("SELECT COUNT(*) AS n FROM users").get() as any).n > 0);
  copy.close();
});

test("notifications : seulement vers les services des navigateurs", () => {
  const [mia, tom] = [account("mia"), account("tom")];
  const keys = { p256dh: "x", auth: "y" };
  for (const endpoint of ["http://fcm.googleapis.com/a", "https://127.0.0.1/a", "https://fcm.googleapis.com:8443/a", "https://evil-googleapis.com/a", "https://fcm.googleapis.com.evil.tld/a", "nope"]) assert.throws(() => addDevice(mia, { endpoint, keys }), undefined, endpoint);
  const endpoint = "https://fcm.googleapis.com/fcm/send/abc";
  assert.throws(() => addDevice(mia, { endpoint }));
  addDevice(mia, { endpoint, keys });
  removeDevice(tom, endpoint);
  assert.ok(hasDevice(mia, endpoint));
  // Le même navigateur, avec un autre compte : il change de mains.
  addDevice(tom, { endpoint, keys });
  assert.ok(!hasDevice(mia, endpoint) && hasDevice(tom, endpoint));
  for (let i = 0; i < 15; i++) addDevice(tom, { endpoint: `${endpoint}${i}`, keys });
  assert.equal((db().prepare("SELECT COUNT(*) AS n FROM push_devices WHERE user_id = ?").get(tom) as any).n, 10);
});

test("Shop : l'exemplaire livré est intact et sert de secours", async (context) => {
  for (const e of (snapshot.index as any).poks) assert.equal(createHash("sha256").update(Buffer.from((snapshot.files as any)[e.file], "base64")).digest("hex"), e.sha256, e.id);
  context.mock.method(globalThis, "fetch", async () => new Response("", { status: 404 }));
  forgetCatalog();
  const poks = await catalog();
  assert.ok(poks.length >= 6 && poks.every((p) => p.look?.name));
  assert.ok(await inspect(poks[0].id));
});

test("traductions : mêmes trous dans les deux langues, espaces insécables en français", async () => {
  const { default: en } = await import("@/lib/i18n/en");
  const holes = (s: string) => [...new Set(s.match(/\{\d+\}/g))].sort().join();
  for (const [fr, text] of Object.entries(en)) assert.ok([...holes(text as string)].every((c) => holes(fr).includes(c)), fr);
  assert.equal(t("Ça va ?"), "Ça va ?");
});
