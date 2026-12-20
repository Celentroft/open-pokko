import assert from "node:assert/strict";
import { test } from "node:test";
import { sanitizeConfig } from "@/lib/agents";
import { insertAgent } from "@/lib/server/agents";
import { decideApproval } from "@/lib/server/approvals";
import { db } from "@/lib/server/db";
import { asksUndo, canUndo, deedsPrompt, forgetDeeds, listDeeds, pruneDeeds, undoDeed } from "@/lib/server/deeds";
import { listTodos } from "@/lib/server/handy-tools";
import { listMissions } from "@/lib/server/missions";
import { reminderTime } from "@/lib/server/pok-tools";
import { runTool, toolDefinitions } from "@/lib/server/tools";

let n = 0;
function home() {
  const id = Number(db().prepare("INSERT INTO users (email, name, salt, hash, created_at, role) VALUES (?, 'Léa', '', '', 0, 'user')").run(`deeds${++n}@example.com`).lastInsertRowid);
  const agent = insertAgent(id, sanitizeConfig({ name: "Pip" }));
  const user = { id, name: "Léa", role: "user" };
  const row: any = db().prepare("SELECT * FROM agents WHERE id = ?").get(agent);
  const use = (name: string, args: any = {}) => runTool({ name, arguments: JSON.stringify(args) }, { user, row, config: JSON.parse(row.config), via: "web" });
  // Un outil à valider, avec le « oui » de l'utilisateur.
  const accept = async (name: string, args: any) => decideApproval(user, (await use(name, args) as any).approval.id, true);
  return { id, user, agent, use, accept, memories: () => db().prepare("SELECT text FROM memories WHERE user_id = ?").all(id).map((m: any) => m.text) };
}

test("journal : créer puis défaire, retirer puis remettre", async () => {
  const h = home();
  await h.use("remember", { text: "Aime le thé" });
  await h.use("set_reminder", { message: "Garage", in_minutes: 60 });
  await h.use("todo", { action: "add", items: [{ text: "Pain" }, { text: "Lait" }] });
  const [todo, reminder, memory] = listDeeds(h.id);
  assert.equal(todo.text, "Ajouté : Pain (+1)");
  for (const d of [todo, reminder, memory]) await undoDeed(h.id, d.id);
  assert.deepEqual([h.memories(), listTodos(h.id), db().prepare("SELECT * FROM reminders WHERE user_id = ?").all(h.id)], [[], [], []]);
  assert.ok(listDeeds(h.id).every((d) => d.undone && !d.undoable));
  await assert.rejects(undoDeed(h.id, memory.id), /déjà défait/);
  // Ce qui a été oublié revient, avec le même numéro.
  await h.use("remember", { text: "Vit à Lyon" });
  const { id }: any = db().prepare("SELECT id FROM memories WHERE user_id = ?").get(h.id);
  await h.use("forget", { id });
  assert.deepEqual(h.memories(), []);
  await undoDeed(h.id, listDeeds(h.id)[0].id);
  assert.deepEqual(db().prepare("SELECT id, text FROM memories WHERE user_id = ?").all(h.id).map((r) => ({ ...r })), [{ id, text: "Vit à Lyon" }]);
});

test("journal : une case cochée se décoche, lire ou échouer ne s'écrit pas", async () => {
  const h = home();
  await h.use("todo", { action: "add", items: [{ text: "Pain" }] });
  const [{ id }] = listTodos(h.id);
  await h.use("todo", { action: "done", ids: [id] });
  await undoDeed(h.id, listDeeds(h.id)[0].id);
  assert.equal(listTodos(h.id)[0].doneAt, null);
  const before = listDeeds(h.id).length;
  await h.use("todo", { action: "list" });
  await h.use("calculate", { expression: "2+2" });
  await h.use("forget", { id: 999999 });
  assert.equal(listDeeds(h.id).length, before);
});

test("journal : ce que l'utilisateur a changé depuis n'est jamais écrasé", async () => {
  const h = home();
  await h.use("todo", { action: "add", items: [{ text: "Pain" }, { text: "Lait" }] });
  const deed = listDeeds(h.id)[0];
  const lait = listTodos(h.id).find((x) => x.text === "Lait");
  db().prepare("UPDATE todos SET text = 'Lait d''avoine' WHERE id = ?").run(lait.id);
  await assert.rejects(undoDeed(h.id, deed.id), /a changé/);
  // Tout ou rien : le pain n'est pas parti tout seul.
  assert.deepEqual(listTodos(h.id).map((x) => x.text).sort(), ["Lait d'avoine", "Pain"]);
  assert.ok(listDeeds(h.id)[0].undoable);
});

test("journal : missions et réglages validés", async () => {
  const h = home();
  await h.accept("create_mission", { title: "Presse", task: "Résume", time: "08:00" });
  assert.equal(listDeeds(h.id)[0].text, "Mission : Presse");
  assert.ok(listDeeds(h.id)[0].approvalId);
  await h.accept("stop_mission", { title: "Presse" });
  assert.equal(listMissions(h.id).length, 0);
  // Remise après son heure : elle attend la prochaine fois au lieu de partir aussitôt.
  const stopped = listDeeds(h.id)[0];
  const undo = JSON.parse((db().prepare("SELECT undo FROM deeds WHERE id = ?").get(stopped.id) as any).undo);
  undo[0].row.next_at = Date.now() - 1000;
  db().prepare("UPDATE deeds SET undo = ? WHERE id = ?").run(JSON.stringify(undo), stopped.id);
  await undoDeed(h.id, stopped.id);
  assert.ok(listMissions(h.id)[0].nextAt > Date.now());
  await h.accept("update_pok", { pok: "Pip", name: "Zed", paused: true });
  const config = () => JSON.parse((db().prepare("SELECT config FROM agents WHERE id = ?").get(h.agent) as any).config);
  assert.equal(config().name, "Zed");
  await undoDeed(h.id, listDeeds(h.id)[0].id);
  assert.deepEqual([config().name, !!config().paused], ["Pip", false]);
});

test("journal : une réunion déplacée revient à son ancienne heure", async () => {
  const h = home();
  await h.accept("set_daily_meeting", { time: "09:00" });
  await h.accept("set_daily_meeting", { time: "11:00" });
  await undoDeed(h.id, listDeeds(h.id)[0].id);
  assert.equal((db().prepare("SELECT time FROM meetings WHERE agent_id = ?").get(h.agent) as any).time, "09:00");
});

test("journal : « annule » passe par un outil sans argument, seulement quand il sert", async () => {
  const h = home();
  assert.equal(canUndo(h.id, h.agent), false);
  await h.use("remember", { text: "Aime le thé" });
  await h.use("remember", { text: "Aime le café" });
  assert.equal(canUndo(h.id, h.agent), true);
  assert.equal(JSON.parse((await h.use("undo_last") as any).result).status, "undone");
  assert.deepEqual(h.memories(), ["Aime le thé"]);
  await h.use("undo_last");
  assert.deepEqual(h.memories(), []);
  assert.equal((await h.use("undo_last") as any).view.ok, false);
  // Un invité n'y a pas droit.
  assert.ok(!toolDefinitions("web", true).some((x) => x.function.name === "undo_last"));
});

test("journal : « annule ça » n'attend pas le modèle", async () => {
  const h = home();
  const says = (text: string) => db().prepare("INSERT INTO activity (user_id, agent_id, kind, data, created_at) VALUES (?, ?, 'message', ?, ?)").run(h.id, h.agent, JSON.stringify({ text }), Date.now());
  assert.equal(asksUndo(h.id, h.agent, "annule ça"), false);
  says("Deux rappels");
  await h.use("set_reminder", { message: "Garage", in_minutes: 60 });
  await h.use("set_reminder", { message: "Dentiste", in_minutes: 90 });
  for (const yes of ["annule ça", "Annule", "non, enlève ça stp", "Oups, annule tout", "annule-le", "undo that please", "Cancel it.", "annule ce que tu viens de faire"]) assert.ok(asksUndo(h.id, h.agent, yes), yes);
  for (const no of ["annule mon abonnement Netflix", "enlève les fautes de ce texte", "n'annule pas", "comment annuler ?", "cancel my flight", "annule ça et mets 10 h", "remove that stain from my shirt"]) assert.ok(!asksUndo(h.id, h.agent, no), no);
  assert.match(deedsPrompt(h.id, h.agent), /Dentiste.*Garage/);
  assert.match((await h.use("undo_last") as any).result, /Il reste aussi.*Garage/);
  assert.doesNotMatch((await h.use("undo_last") as any).result, /Il reste aussi/);
  // Plus tard, « ça » parle d'autre chose.
  await h.use("remember", { text: "Aime le thé" });
  await new Promise((r) => setTimeout(r, 5));
  says("Et la météo ?");
  assert.ok(!asksUndo(h.id, h.agent, "annule ça") && !deedsPrompt(h.id, h.agent));
});

test("rappels : une heure précise, et un doublon signalé", async () => {
  const now = new Date(2026, 11, 19, 23, 34, 40).getTime();
  assert.equal(reminderTime({ at: "2026-12-20 10:00" }, now), new Date(2026, 11, 20, 10, 0).getTime());
  assert.equal(reminderTime({ at: "2026-12-20T09:05:00" }, now), new Date(2026, 11, 20, 9, 5).getTime());
  assert.equal(reminderTime({ in_minutes: 60 }, now), now + 3_600_000);
  for (const bad of [{ at: "2026-12-19 10:00" }, { at: "demain" }, { at: "2026-02-31 10:00" }, { at: "2027-12-20 10:00" }, {}]) assert.throws(() => reminderTime(bad, now));
  const h = home();
  const set = async (message: string, in_minutes: number) => JSON.parse((await h.use("set_reminder", { message, in_minutes }) as any).result);
  const first = await set("Appelle Inès lundi à 10h", 600);
  assert.equal(first.next, undefined);
  assert.match((await set("Appelle Inès 📞", 900)).next, new RegExp(`cancel_reminder avec id ${first.id}`));
  assert.equal((await set("Appelle Inès et Léo", 900)).next, undefined);
});

test("journal : chacun le sien, et rien n'y reste plus de 7 jours", async () => {
  const [a, b] = [home(), home()];
  await a.use("remember", { text: "Secret" });
  const { id } = listDeeds(a.id)[0];
  assert.deepEqual(listDeeds(b.id), []);
  await assert.rejects(undoDeed(b.id, id), /plus dans le journal/);
  db().prepare("UPDATE deeds SET created_at = ? WHERE id = ?").run(Date.now() - 8 * 86_400_000, id);
  assert.deepEqual(listDeeds(a.id), []);
  pruneDeeds();
  assert.equal(db().prepare("SELECT 1 FROM deeds WHERE id = ?").get(id), undefined);
  await b.use("remember", { text: "Autre" });
  forgetDeeds(b.id, b.agent);
  assert.deepEqual(listDeeds(b.id), []);
});
