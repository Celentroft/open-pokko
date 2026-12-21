// Plusieurs comptes Google : les liens, le bon compte, les outils à plusieurs, et la console de Google (fausse, locale).
import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";
process.env.POKKO_SETUP_PAUSE_MS = "20";
import { insertAgent, findAgent } from "@/lib/server/agents";
import { sanitizeConfig } from "@/lib/agents";
import { db, getSetting, setSetting } from "@/lib/server/db";
import { createDevice, poll, receive } from "@/lib/server/devices";
import { finishLink, openLink, readEmails, rememberOrigin } from "@/lib/server/google-accounts";
import { googleApp } from "@/lib/server/google-setup";
import { GOOGLE } from "@/lib/server/google";
import { extraTools } from "@/lib/server/extra-tools";
import { attachGoogle, connectorTools, googleAccounts, learnGoogleAccounts, listConnectors, mergeAnswers, updateConnector } from "@/lib/server/mcp";
import { decrypt, encrypt } from "@/lib/server/secret";
import { wantedGoogleAccounts } from "@/lib/server/web-flows";
import * as linkRoute from "@/app/api/google/link/route";
import * as callbackRoute from "@/app/api/google/callback/route";
import { NextRequest } from "next/server";

const SITE = "https://pokko.exemple.fr";
let n = 0;
const someone = (config: any = {}) => {
  const id = Number(db().prepare("INSERT INTO users (email, name, salt, hash, created_at, role) VALUES (?, 'Jo', '', '', 0, 'admin')").run(`g${++n}@example.com`).lastInsertRowid);
  const agent = insertAgent(id, sanitizeConfig({ name: "Pip", ...config }));
  const row: any = findAgent(id, (agent as any).id ?? agent);
  return { id, row, user: { id, role: "admin" } };
};
const idToken = (email: string, more = {}) => `x.${Buffer.from(JSON.stringify({ email, ...more })).toString("base64url")}.y`;
const APP = { clientId: "111-bureau.apps.googleusercontent.com", clientSecret: "GOCSPX-bureau-bureau-bureau-1", project: "p", agent: true, open: true };
const saveApp = (id: number, app: any) => setSetting(`google_app_${id}`, encrypt(JSON.stringify(app)));

// ── Le faux Google ──
const google = { who: "jo@gmail.com", exchanged: [] as URLSearchParams[], refused: new Set<string>(), calls: [] as string[], scope: null as string | null };
const real = globalThis.fetch;
beforeEach(() => {
  Object.assign(google, { who: "jo@gmail.com", exchanged: [], refused: new Set(), calls: [], scope: null });
  globalThis.fetch = (async (input: any, init: any = {}) => {
    const url = new URL(String(input?.url ?? input));
    const bearer = new Headers(init.headers).get("authorization")?.replace("Bearer ", "") ?? "";
    google.calls.push(`${init.method ?? "GET"} ${url.origin}${url.pathname} ${bearer}`);
    if (url.hostname === "accounts.google.com") return new Response(null, { status: 302, headers: { location: google.refused.has(url.searchParams.get("client_id")!) ? "https://accounts.google.com/signin/oauth/error?authError=x" : "https://accounts.google.com/v3/signin" } });
    if (url.href === "https://oauth2.googleapis.com/token") {
      const form = new URLSearchParams(String(init.body));
      google.exchanged.push(form);
      return Response.json({ access_token: `acces-${google.who}`, refresh_token: `retour-${google.who}`, expires_in: 3600, id_token: idToken(google.who), scope: google.scope ?? Object.values(GOOGLE).map((s) => s.scope).join(" ") });
    }
    if (url.pathname.endsWith("/calendarList/primary")) return Response.json({ id: "ancien@gmail.com" });
    if (url.pathname.endsWith("/events")) return bearer.includes("casse") ? Response.json({ error: { message: "panne" } }, { status: 500 }) : Response.json({ items: [{ id: bearer, summary: bearer.replace("acces-", "Chez "), start: { dateTime: "2027-01-02T10:00:00Z" }, end: { dateTime: "2027-01-02T11:00:00Z" } }] });
    return new Response("", { status: 404 });
  }) as any;
});
afterEach(() => void (globalThis.fetch = real));

const prepareAndRun = async (who: any, args: any) => {
  const tool = extraTools(who.id, who.row).google_accounts;
  const card = await tool.prepare(args, { user: who.user, row: who.row });
  return { card, done: await tool.execute(card.args, { user: who.user, row: who.row }) };
};
const tokenIn = (url: string) => new URL(url).searchParams.get("t")!;
const attach = (id: number, email: string, ids = ["google-calendar"]) => {
  attachGoogle(id, ids, { access_token: `acces-${email}`, refresh_token: `retour-${email}`, expires_in: 3600, scope: "" }, { email, project: "p", clientId: "c", clientSecret: "s" });
};

test("comptes Google : un lien par adresse, sans navigateur quand l'application est prête", async () => {
  const jo = someone();
  saveApp(jo.id, { ...APP, web: { clientId: "222-web.apps.googleusercontent.com", clientSecret: "GOCSPX-web", redirect: `${SITE}/api/google/callback` } });
  rememberOrigin(jo.id, SITE);
  const { card, done } = await prepareAndRun(jo, { emails: ["Jo@Gmail.com, pro@boite.fr", "jo@gmail.com"], services: ["gmail", "google-calendar"] });
  assert.equal(card.title, "Brancher 2 comptes Google");
  assert.deepEqual(done.data.links.map((l: any) => l.email), ["jo@gmail.com", "pro@boite.fr"]);
  assert.equal(done.data.warning, undefined);
  const token = tokenIn(done.data.links[0].url);
  const sent = await linkRoute.GET(new NextRequest(done.data.links[0].url));
  assert.equal(sent.status, 302);
  const to = new URL(sent.headers.get("location")!);
  assert.equal(to.searchParams.get("login_hint"), "jo@gmail.com");
  assert.equal(to.searchParams.get("redirect_uri"), `${SITE}/api/google/callback`);
  assert.ok(to.searchParams.get("scope")!.split(" ").includes("openid") && !to.searchParams.get("scope")!.includes("drive"));
  // La base ne garde ni le jeton du lien, ni le secret en clair.
  const kept = JSON.stringify(db().prepare("SELECT * FROM google_links").all());
  assert.ok(!kept.includes(token) && !kept.includes("GOCSPX"));

  // Le mauvais compte est refusé, et le lien sert encore.
  google.who = "autre@gmail.com";
  const wrong = await callbackRoute.GET(new NextRequest(`${SITE}/api/google/callback?state=${token}&code=abc`));
  assert.equal(wrong.status, 400);
  assert.match(await wrong.text(), /Ce lien est pour jo@gmail\.com, mais tu as choisi autre@gmail\.com/);
  assert.equal(listConnectors(jo.id).length, 0);
  // Le bon : branché, puis le lien ne sert plus.
  google.who = "jo@gmail.com";
  const ok = await callbackRoute.GET(new NextRequest(`${SITE}/api/google/callback?state=${token}&code=abc`));
  assert.equal(ok.status, 200);
  assert.match(await ok.text(), /C’est branché/);
  assert.equal(google.exchanged.at(-1)!.get("client_id"), "222-web.apps.googleusercontent.com");
  assert.ok(google.exchanged.at(-1)!.get("code_verifier"));
  assert.equal(openLink(token), null);
  await assert.rejects(finishLink({ state: token, code: "abc" }), /déjà servi/);
  // Le deuxième s'ajoute à côté du premier.
  google.who = "pro@boite.fr";
  await finishLink({ state: tokenIn(done.data.links[1].url), code: "x" });
  assert.deepEqual(googleAccounts(jo.id).map((a) => `${a.service} ${a.email}`).sort(), ["gmail jo@gmail.com", "gmail pro@boite.fr", "google-calendar jo@gmail.com", "google-calendar pro@boite.fr"]);
});

test("comptes Google : sans https, on colle l'adresse de la page qui ne s'ouvre pas", async () => {
  const jo = someone();
  saveApp(jo.id, APP);
  rememberOrigin(jo.id, "http://192.0.2.5:3000");
  const { done } = await prepareAndRun(jo, { emails: ["jo@gmail.com"], services: ["gmail"] });
  const { url } = done.data.links[0];
  const token = tokenIn(url);
  const page = await linkRoute.GET(new NextRequest(url));
  assert.equal(page.status, 200);
  assert.match(await page.text(), /jo@gmail\.com[\s\S]*Ouvrir Google/);
  const paste = (address: string, headers = {}) => linkRoute.POST(new Request("http://192.0.2.5:3000/api/google/link", { method: "POST", headers: { host: "192.0.2.5:3000", "content-type": "application/json", ...headers }, body: JSON.stringify({ state: token, address }) }));
  assert.equal((await paste(`http://127.0.0.1:53682/pokko?state=${token}&code=1`, { origin: "https://ailleurs.fr" })).status, 403);
  for (const [address, said] of [["bonjour", /pas une adresse/], ["https://accounts.google.com/signin", /pas la bonne page/], ["http://127.0.0.1:53682/pokko?state=autre&code=1", /autre lien/], [`http://127.0.0.1:53682/pokko?state=${token}&error=access_denied`, /refusé/]] as const) {
    const response = await paste(address);
    assert.equal(response.status, 400);
    assert.match((await response.json()).error, said);
  }
  const good = await paste(` http://127.0.0.1:53682/pokko?state=${token}&code=4/abc&scope=email `);
  assert.match((await good.json()).html, /C’est branché/);
  assert.equal(google.exchanged.at(-1)!.get("redirect_uri"), "http://127.0.0.1:53682/pokko");
});

test("comptes Google : un lien périmé, d'un ancien administrateur ou refait ne vaut plus rien", async () => {
  const jo = someone();
  saveApp(jo.id, APP);
  rememberOrigin(jo.id, SITE);
  const link = async () => tokenIn((await prepareAndRun(jo, { emails: ["jo@gmail.com"], services: ["gmail"] })).done.data.links[0].url);
  const first = await link();
  const second = await link();
  assert.equal(openLink(first), null);
  assert.ok(openLink(second));
  db().prepare("UPDATE users SET role = 'member' WHERE id = ?").run(jo.id);
  await assert.rejects(finishLink({ state: second, code: "x" }), /expiré/);
  db().prepare("UPDATE users SET role = 'admin' WHERE id = ?").run(jo.id);
  db().prepare("UPDATE google_links SET expires_at = 1").run();
  assert.equal(openLink(second), null);
  assert.equal((await linkRoute.GET(new NextRequest(`${SITE}/api/google/link?t=${second}`))).status, 410);
  assert.equal(google.exchanged.length, 0);
  const member = { ...jo, user: { id: jo.id, role: "member" } };
  await assert.rejects(prepareAndRun(member, { emails: ["jo@gmail.com"] }), /administrateur/);
  await assert.rejects(prepareAndRun(jo, { emails: ["pas une adresse"] }), /adresses Google/);
});

test("comptes Google : si Google ne connaît pas encore le nouveau client, l'ancien prend le relais", async () => {
  const jo = someone();
  saveApp(jo.id, { ...APP, web: { clientId: "222-web.apps.googleusercontent.com", clientSecret: "w", redirect: `${SITE}/api/google/callback` } });
  rememberOrigin(jo.id, SITE);
  google.refused.add("222-web.apps.googleusercontent.com");
  const { done } = await prepareAndRun(jo, { emails: ["jo@gmail.com"], services: ["gmail"] });
  assert.equal(openLink(tokenIn(done.data.links[0].url))!.direct, false);
  google.refused.add(APP.clientId);
  await assert.rejects(prepareAndRun(jo, { emails: ["jo@gmail.com"], services: ["gmail"] }), /ne reconnaît plus/);
});

test("comptes Google : lire lit tout, écrire demande le compte", async () => {
  const jo = someone();
  attach(jo.id, "jo@gmail.com");
  const alone = connectorTools(jo.id, jo.row.id);
  assert.ok(!Object.values(alone).some((t: any) => t.parameters.properties?.google_account));
  attach(jo.id, "pro@boite.fr");
  const tools = connectorTools(jo.id, jo.row.id);
  assert.equal(Object.keys(tools).length, Object.keys(alone).length);
  assert.deepEqual(Object.keys(tools), Object.keys(alone));
  const [list] = Object.entries(tools).filter(([k]) => k.endsWith("__list_events")).map(([, t]) => t);
  const [create] = Object.entries(tools).filter(([k]) => k.endsWith("__create_event")).map(([, t]) => t);
  assert.equal(list.approval, false);
  const all = JSON.parse((await list.run({}, {})).data.result);
  assert.deepEqual(all.map((e: any) => [e.google_account, e.title]), [["jo@gmail.com", "Chez jo@gmail.com"], ["pro@boite.fr", "Chez pro@boite.fr"]]);
  assert.equal((await list.run({}, { via: "web" })).view.agenda.events.length, 2);
  assert.equal(JSON.parse((await list.run({ google_account: "pro" }, {})).data.result).length, 1);
  await assert.rejects(list.run({ google_account: "inconnu@x.fr" }, {}), /Choisis parmi/);
  assert.ok(create.parameters.required.includes("google_account"));
  assert.equal(create.approval, true);
  assert.throws(() => create.prepare({ title: "Dîner" }), /quel compte/);
  const card = create.prepare({ title: "Dîner", google_account: "PRO@boite.fr" });
  assert.deepEqual([card.details[0], card.args.google_account], [["Compte", "pro@boite.fr"], "pro@boite.fr"]);
  // Un compte réservé à un autre Pok, ou un outil éteint sur un compte, n'est pas proposé.
  const pro = listConnectors(jo.id).find((c) => c.account === "pro@boite.fr")!;
  updateConnector(jo.id, pro.id, { modes: { list_events: "off" } });
  const less: any = Object.entries(connectorTools(jo.id, jo.row.id)).find(([k]) => k.endsWith("__list_events"))![1];
  assert.deepEqual(less.parameters.properties.google_account.enum, ["jo@gmail.com"]);
  updateConnector(jo.id, pro.id, { agents: ["un-autre"] });
  assert.ok(!Object.values(connectorTools(jo.id, jo.row.id)).some((t: any) => t.parameters.properties?.google_account));
});

test("comptes Google : un compte en panne n'empêche pas de lire les autres", async () => {
  const jo = someone();
  attach(jo.id, "jo@gmail.com");
  attach(jo.id, "casse@gmail.com");
  const list: any = Object.entries(connectorTools(jo.id, jo.row.id)).find(([k]) => k.endsWith("__list_events"))![1];
  const { data } = await list.run({}, {});
  assert.match(data.result, /jo@gmail\.com[\s\S]*Chez jo[\s\S]*casse@gmail\.com \(échec\)[\s\S]*panne/);
  // Un compte bavard ne cache pas l'autre, et rien n'est coupé au milieu.
  const merged = JSON.parse(mergeAnswers([{ name: "a", ok: true, text: JSON.stringify(Array.from({ length: 500 }, (_, id) => ({ id, t: "x".repeat(50) }))) }, { name: "b", ok: true, text: '[{"id":1}]' }], 1000));
  assert.ok(merged.length < 20 && merged.at(-1).google_account === "b");
});

test("comptes Google : une ancienne connexion retrouve son adresse, et se met à jour sans doublon", async () => {
  const jo = someone();
  attach(jo.id, "");
  assert.deepEqual(googleAccounts(jo.id), [{ service: "google-calendar", email: "" }]);
  await learnGoogleAccounts(jo.id);
  assert.equal(googleAccounts(jo.id)[0].email, "ancien@gmail.com");
  const { id } = listConnectors(jo.id)[0];
  attach(jo.id, "ancien@gmail.com");
  assert.deepEqual(listConnectors(jo.id).map((c) => c.id), [id]);
  attach(jo.id, "neuf@gmail.com");
  assert.equal(listConnectors(jo.id).length, 2);
});

// ── La console de Google, en faux : ce que les scripts y font, geste par geste ──
function fakeConsole(userId: number, { publish }: { publish: boolean }) {
  const { id } = createDevice(userId, "PC", "linux");
  const c = { address: "", testers: [] as string[], typed: [] as string[], panel: false, uris: ["", ""] as (string | null)[], shown: [null, null] as (string | null)[], type: "", menu: false, made: false, opened: [] as string[], publishTried: false };
  let elements: { kind: string; name: string; act?: (text?: string) => void }[] = [];
  const draw = () => {
    const e: typeof elements = [];
    if (c.address.includes("/auth/audience")) {
      if (!c.publishTried) e.push({ kind: "bouton", name: "Publish app", act: () => void (publish ? (c.made = true) : 0, (c.publishTried = true)) });
      if (!publish) e.push({ kind: "bouton", name: "Add users", act: () => void (c.panel = true) });
      if (c.panel) e.push({ kind: "champ", name: "Text field for emails", act: (t) => void c.typed.push(t!) }, { kind: "bouton", name: "Save", act: () => void ((c.testers = [...c.testers, ...c.typed]), (c.panel = false)) });
    }
    if (c.address.includes("/auth/clients/create")) {
      e.push({ kind: "liste", name: "Application type", act: () => void (c.menu = true) });
      if (c.menu) for (const t of ["Web application", "Desktop app"]) e.push({ kind: "choix", name: t, act: () => void ((c.type = t), (c.menu = false)) });
      if (c.type) e.push({ kind: "champ", name: "Name", act: () => {} });
      if (c.type === "Web application")
        for (const i of [0, 1]) {
          if (c.shown[i] !== null) e.push({ kind: "champ", name: "URIs 1", act: (t) => void (c.shown[i] = t!) });
          e.push({ kind: "bouton", name: "Add URI", act: () => void (c.shown[i] ??= "") });
        }
      if (c.type) e.push({ kind: "bouton", name: "Create", act: () => void (c.made = true) });
    }
    elements = e;
  };
  const page = () => {
    draw();
    const url = `https://console.cloud.google.com${c.address}`;
    const audience = c.address.includes("/auth/audience");
    return { url, address: url, text: audience ? `${publish && c.publishTried ? "In production" : "Testing"} Test users ${[...c.testers, ...(c.panel ? c.typed : [])].join(" ")}` : "", elements: elements.map((e, i) => `[${i + 1}] ${e.kind} « ${e.name} »`), values: c.address.includes("clients/create") && c.made ? ["111-bureau.apps.googleusercontent.com", "222-web.apps.googleusercontent.com", "GOCSPX-web-web-web-web-web-1"] : [] };
  };
  const stop = new AbortController();
  void (async () => {
    while (!stop.signal.aborted) {
      const job = await poll(id, { web: true, mode: "bypass" }, stop.signal);
      if (!job?.id && !job?.job) continue;
      const { id: jobId, kind, args = {} } = job.job ?? job;
      if (kind === "web_open") (c.address = args.url.replace("https://console.cloud.google.com", "")), c.opened.push(c.address), (c.made = false);
      if (kind === "web_click" || kind === "web_type") elements[args.ref - 1]?.act?.(args.text);
      receive(id, jobId, kind.startsWith("web_") ? page() : {});
    }
  })();
  return { c, stop: () => stop.abort() };
}

test("comptes Google : le Pok ajoute tous les testeurs et le client des liens, une seule fois", { timeout: 60_000 }, async () => {
  const jo = someone({ computer: true });
  saveApp(jo.id, { ...APP, open: undefined });
  attach(jo.id, "ancien@gmail.com", ["gmail"]);
  rememberOrigin(jo.id, SITE);
  const web = fakeConsole(jo.id, { publish: false });
  try {
    await new Promise((r) => setTimeout(r, 20));
    const { done } = await prepareAndRun(jo, { emails: ["jo@gmail.com", "pro@boite.fr"], services: ["gmail"] });
    assert.deepEqual(web.c.testers, ["jo@gmail.com", "pro@boite.fr"]);
    // L'adresse de retour va dans la deuxième liste, pas dans les origines.
    assert.deepEqual(web.c.shown, [null, `${SITE}/api/google/callback`]);
    const app = googleApp(jo.id)!;
    assert.deepEqual([app.open, app.testers, app.web?.clientId, app.clientId], [undefined, ["jo@gmail.com", "pro@boite.fr"], "222-web.apps.googleusercontent.com", APP.clientId]);
    assert.match(done.data.warning, /7 jours/);
    assert.ok(done.data.links.every((l: any) => openLink(tokenIn(l.url))!.direct));
    const opened = web.c.opened.length;
    await prepareAndRun(jo, { emails: ["pro@boite.fr"], services: ["gmail"] });
    assert.equal(web.c.opened.length, opened);
  } finally {
    web.stop();
  }
});

test("comptes Google : les demandes reconnues, et celles qui y ressemblent", () => {
  for (const text of ["Branche jo@gmail.com et pro@gmail.com, je veux suivre les deux", "ajoute jo@boite.fr en test user sur google", "connecte aussi mon compte google pro@boite.fr", "Connect my Google accounts a@x.com and b@y.com"]) assert.ok(wantedGoogleAccounts(text).length, text);
  for (const text of ["Envoie un mail à jo@gmail.com et pro@gmail.com", "Réponds à jo@gmail.com que c'est bon", "Branche Gmail", "ajoute jo@boite.fr et lea@boite.fr à la réunion", "ajoute jo@gmail.com et lea@gmail.com à l'événement", "connecte jo@boite.fr", "Crée un événement Google Agenda avec jo@gmail.com et lea@gmail.com"]) assert.deepEqual(wantedGoogleAccounts(text), [], text);
  assert.deepEqual(readEmails("a@x.fr; B@x.fr <c@x.fr>"), ["a@x.fr", "b@x.fr", "c@x.fr"]);
});
