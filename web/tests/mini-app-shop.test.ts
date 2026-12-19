import assert from "node:assert/strict";
import http from "node:http";
import { after, beforeEach, test } from "node:test";
import { gunzipSync, gzipSync } from "node:zlib";
import { strFromU8, unzipSync } from "fflate";
import { appFault, type Catalog, glyphOf, isIcon, lint, type PokApp } from "@/lib/pokapp";
import { digest, newKeys, pack, seal, unpack } from "@/lib/pokapp-node";
import { insertAgent } from "@/lib/server/agents";
import trusted from "@/lib/server/catalog-keys.json";
import { db, getSetting, setSetting } from "@/lib/server/db";
import { HANDY_TOOLS } from "@/lib/server/handy-tools";
import { inspectShop, installFromShop, listShop, openShelf, shopShot, withNews } from "@/lib/server/mini-app-shop";
import { keepMiniApp, listMiniApps, openMiniApp, restoreMiniApp, saveData, updateFromFile } from "@/lib/server/mini-apps";
import { exportMiniApp, importPokApp, openPokApp, previewPokApp, sourcesOf } from "@/lib/server/pokapp-file";

const account = (name: string, lang = "fr") => Number(db().prepare("INSERT INTO users (email, name, salt, hash, created_at, role, lang) VALUES (?, ?, '', '', 0, 'user', ?)").run(`${name}@example.com`, name, lang).lastInsertRowid);
const page = (text: string) => `<!doctype html>\n<html><head><title>Carnet</title></head>\n<body><h1>${text}</h1>\n<script>\nlocalStorage.getItem("notes");\n</script>\n</body></html>`;
async function home(name: string, html = page("Un")) {
  const user = account(name);
  const agent = insertAgent(user, { name: "Pip", type: "assistant", color: "#EF4444" } as any);
  const row = db().prepare("SELECT * FROM agents WHERE id = ?").get(agent);
  const write = async (text: string) => (await HANDY_TOOLS.create_file.run({ name: "carnet.html", content: text }, { user: { id: user }, row })).view.file.id as string;
  const id = keepMiniApp(user, await write(html));
  return { user, id, change: async (text: string) => updateFromFile(user, id, await write(text)) };
}
const says = (words: RegExp) => (error: any) => words.test(error.message);
const GLYPH = "#F97316 M4 9h2v6H4zM18 9h2v6h-2zM7 11h10v2H7z";
const sample = (change: Partial<PokApp> = {}): PokApp => ({ format: "pokapp", version: 1, id: "carnet", release: 1, name: "Carnet", icon: GLYPH, description: "Des notes.", author: "ivy", lang: "fr", translations: { en: { name: "Notebook", description: "Notes." } }, html: page("Version 1"), ...change });

// ── Le fichier ──

test(".pokapp : sans mes données, ni mes anciennes versions, ni rien de moi", async () => {
  const { user, id, change } = await home("export", page("brouillon-secret"));
  saveData(user, id, 0, { notes: "dentiste-mardi", "clé-intime": "1" });
  await change(page("Deux"));
  const { name, bytes } = exportMiniApp(user, id, { author: "Ivy", description: "Pour noter." })!;
  const text = gunzipSync(bytes).toString("utf8");
  assert.equal(name, "carnet.pokapp");
  for (const secret of ["dentiste", "intime", "brouillon-secret", "example.com", "Pip"]) assert.ok(!text.includes(secret), secret);
  const app = unpack(bytes);
  assert.deepEqual([app.name, app.author, app.description, app.release, app.lang, "data" in app], ["Carnet", "Ivy", "Pour noter.", 2, "fr", false]);
  // Demandées, elles y sont ; les anciennes versions, jamais.
  const full = gunzipSync(exportMiniApp(user, id, { data: true })!.bytes).toString("utf8");
  assert.ok(full.includes("dentiste-mardi") && !full.includes("brouillon-secret"));
  assert.equal(exportMiniApp(account("export-curieux"), id), null);
  assert.equal(sourcesOf(account("export-curieux-2"), id), null);
});

test(".pokapp : fabriquer deux fois donne le même fichier", () => {
  const { html, ...rest } = sample();
  assert.deepEqual(pack(sample()), pack({ html, ...rest } as PokApp));
});

test(".pokapp : importer, avec ou sans les données", async () => {
  const { user, id } = await home("import");
  saveData(user, id, 0, { notes: "lait" });
  const bytes = exportMiniApp(user, id, { data: true, author: "Ivy" })!.bytes;
  const friend = account("import-ami");
  const seen = previewPokApp(friend, bytes);
  assert.deepEqual([seen.name, seen.author, seen.notes, seen.older], ["Carnet", "Ivy", 1, []]);
  assert.equal(listMiniApps(friend).length, 0);
  const bare = importPokApp(friend, bytes).id;
  const full = importPokApp(friend, bytes, { data: true }).id;
  assert.notEqual(bare, id); // jamais le numéro que le fichier annonce
  assert.deepEqual(openMiniApp(friend, bare)!.data, {});
  assert.deepEqual(openMiniApp(friend, full)!.data, { notes: "lait" });
  assert.deepEqual(listMiniApps(friend).map((a) => [a.name, a.origin?.from, a.origin?.author, a.release]), [["Carnet", "file", "Ivy", 1], ["Carnet 2", "file", "Ivy", 1]]);
});

test(".pokapp : un fichier plus récent met à jour celui d'avant, sauf s'il a été changé", async () => {
  const user = account("suite");
  const id = importPokApp(user, pack(sample())).id;
  saveData(user, id, 0, { notes: "à garder" });
  const next = pack(sample({ release: 2, html: page("Version 2") }));
  assert.deepEqual(previewPokApp(user, next).older.map((a) => a.id), [id]);
  importPokApp(user, next, { into: id });
  assert.ok(openMiniApp(user, id)!.html.includes("Version 2"));
  assert.deepEqual(openMiniApp(user, id)!.data, { notes: "à garder" });
  // Pas en arrière, ni par-dessus une app changée ici.
  assert.throws(() => importPokApp(user, pack(sample()), { into: id }), says(/à part/));
  const row = db().prepare("SELECT MAX(n) AS n FROM mini_app_versions WHERE app_id = ?").get(id) as any;
  db().prepare("UPDATE mini_app_versions SET release = NULL WHERE app_id = ? AND n = ?").run(id, row.n);
  assert.throws(() => importPokApp(user, pack(sample({ release: 3 })), { into: id }), says(/à part/));
  // Changée ici, elle part sous une autre identité.
  const mine = unpack(exportMiniApp(user, id, { author: "Moi" })!.bytes);
  assert.deepEqual([mine.id, mine.author], [id, "Moi"]);
});

test(".pokapp : tout fichier douteux est refusé, avec une phrase", () => {
  const zip = (value: unknown) => gzipSync(typeof value === "string" ? value : JSON.stringify(value));
  const good = pack(sample());
  const bad = (bytes: Buffer, words: RegExp) => assert.throws(() => openPokApp(bytes), says(words));
  bad(Buffer.alloc(0), /abîmé/);
  bad(Buffer.from("bonjour"), /abîmé/);
  bad(good.subarray(0, good.length - 20), /abîmé/);
  bad(Buffer.from(good.map((b, i) => (i === 200 ? b ^ 255 : b))), /abîmé/);
  bad(zip("{"), /abîmé/);
  bad(zip("[]"), /abîmé/);
  bad(zip("null"), /abîmé/);
  bad(zip({ format: "pok", version: 1 }), /abîmé/);
  bad(zip("[".repeat(4_000_000)), /abîmé/);
  bad(gzipSync(Buffer.from([0x7b, 0xff, 0xfe, 0x7d])), /abîmé/);
  bad(gzipSync(Buffer.alloc(300_000_000)), /trop gros/); // 300 Mo dans 300 Ko
  bad(Buffer.concat([good, Buffer.alloc(2_000_001)]), /trop gros/);
  bad(zip({ ...sample(), version: 2, nouveau: 1 }), /mets Open-Pokko à jour/);
  bad(zip({ ...sample(), surprise: 1 }), /« surprise »/);
  bad(zip(JSON.stringify(sample()).replace("{", '{"__proto__":{"admin":true},')), /« __proto__ »/);
  for (const [field, values] of Object.entries({
    id: ["../../etc", "A", "", 3, "a".repeat(70)], release: [0, -1, 1.5, "2", 1e9], name: ["", " ", "a".repeat(41), "<b>x</b>", "a\u202Eb", "a\nb"], icon: ["🎮🎮", "x", "#F97316 M4 9\"/><script>", "", null], html: ["", " ", 4, "a".repeat(200_001)],
    author: [3, "a".repeat(41)], lang: ["français", "FR", ""], translations: [[], { en: { name: "x" } }, { en: { name: "x", description: "", html: "y" } }], data: [[], { a: 1 }, { ["k".repeat(201)]: "x" }, { a: "x".repeat(1_000_001) }, Object.fromEntries(Array.from({ length: 501 }, (_, i) => [i, ""]))],
  })) for (const value of values) bad(zip({ ...sample(), [field]: value }), new RegExp(`« ${field} »`));
  assert.equal(appFault(sample()), null);
});

test(".pokapp : une clé piégée dans les données reste une donnée", () => {
  const user = account("proto");
  const bytes = gzipSync(JSON.stringify({ ...sample(), data: { notes: "a" } }).replace('"data":{', '"data":{"__proto__":"b","constructor":"c",'));
  const { id } = importPokApp(user, bytes, { data: true });
  assert.deepEqual(Object.entries(openMiniApp(user, id)!.data).sort(), [["__proto__", "b"], ["constructor", "c"], ["notes", "a"]]);
  assert.equal(({} as any).notes, undefined);
});

test("les sources : un dossier prêt pour le dépôt, sans les données", async () => {
  const { user, id } = await home("sources", page("Mes notes"));
  saveData(user, id, 0, { notes: "dentiste" });
  const files = unzipSync(sourcesOf(user, id)!.bytes);
  assert.deepEqual(Object.keys(files).sort(), ["apps/carnet/app.html", "apps/carnet/app.json"]);
  assert.ok(!Object.values(files).some((f) => strFromU8(f).includes("dentiste")));
  assert.equal(JSON.parse(strFromU8(files["apps/carnet/app.json"])).fr.name, "Carnet");
});

test("les icônes : une émoji, ou un dessin d'une seule couleur", () => {
  assert.equal(glyphOf(GLYPH)?.color, "#F97316");
  assert.ok(isIcon("🏋️") && isIcon(GLYPH));
  for (const bad of ["#F97316", "#F973 M4 9h2", "#F97316 url(x)", "#F97316 M4 9h2\"", `#F97316 M${"1".repeat(4000)}`, "ab"]) assert.ok(!isIcon(bad), bad);
});

test("le contrôle du code : les pièges classiques", () => {
  const codes = (html: string) => lint(html).filter((f) => f.level === "block").map((f) => f.code);
  assert.deepEqual(codes(page("Version 1")), []);
  for (const [code, html] of [
    ["external", '<img src="https://piege.example/a.png">'], ["external", '<img src="//piege.example/a.png">'], ["network", 'fetch("a")'], ["network", "<iframe>"], ["leave", "location.href = 'x'"], ["leave", "window.open('x')"],
    ["code", "eval(x)"], ["code", "new Function(x)"], ["code", "[]['constructor']['constructor'](x)"], ["code", "atob(x)"], ["escaped", "'\\x68\\x74\\x74\\x70'"], ["blob", "A".repeat(500)], ["minified", `let a=1;${"a+=1;b(a);".repeat(120)}`],
    ["invisible", "a\u200Bb"], ["invisible", "a\u202Eb"], ["password", '<input type="password">'], ["password", "Ton mot de passe"], ["password", "Your credit card"], ["login", "Session expirée"], ["login", "Ta session a expiré"], ["login", "Please sign in"],
    // Les ruses pour passer sous les yeux de qui relit.
    ["network", 'window["fetch"]("a")'], ["network", "const f = fetch;"], ["network", "fetch?.(a)"], ["code", 'window["fe" + "tch"]("a")'], ["code", "const F = Function;"], ["leave", 'location["href"] = x'], ["external", '"https:\\/\\/piege.example"'],
    ["escaped", '<input type="&#112;assword">'], ["escaped", '"\\x66" + "etch"'], ["escaped", "\\u{66}etch"], ["password", "Mot&nbsp;de passe"], ["password", "Mot\u00A0de passe"], ["password", "-webkit-text-security:disc"], ["password", "Phrase de récupération"],
    ["lookalike", "P\u0430ssword"], ["buried", `${" ".repeat(200)}x()`], ["buried", `${"\n".repeat(50)}x()`],
  ]) assert.ok(codes(html).includes(code), `${code} : ${html.slice(0, 40)}`);
  // Ce qu'une app honnête écrit.
  assert.deepEqual(codes('<svg xmlns="http://www.w3.org/2000/svg"></svg> // une remarque\nconst a = b / c; /* 👨‍👩‍👧 */ <a href="#top">Compte de la semaine</a>'), []);
  assert.deepEqual(codes(`// Function to fetch the notes\nconst rows = data["day-" + n]; parent[0]; "\\u00e9\\u{1F600}"; s.replace(/[<>"']/g, (c) => ({ "<": "&#60;", '"': "&#34;", "'": "&#39;" })[c]); // ¼ πr² Привет`), []);
});

// ── Le catalogue ──

const ours = newKeys();
const others = newKeys();
const shelf = new Map<string, Buffer | string>();
const asked: string[] = [];
let redirect = "";
const server = http.createServer((request, response) => {
  const name = request.url!.slice("/apps/".length);
  asked.push(request.url!);
  if (redirect) return response.writeHead(302, { Location: redirect }).end();
  const body = request.url!.startsWith("/apps/") ? shelf.get(name) : undefined;
  response.writeHead(body === undefined ? 404 : 200).end(body);
});
await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
const base = `http://127.0.0.1:${(server.address() as any).port}/apps/`;
after(() => server.close());

const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGNgYGBgAAAABQABh6FO1AAAAABJRU5ErkJggg==", "base64");
let clock = Date.now() - 1000;
type Bend = { entry?: any; catalog?: Partial<Catalog> | any; secrets?: string[]; pack?: (app: PokApp) => Buffer };
// Publie un catalogue, comme le ferait la CI.
function publish(apps: PokApp[], { entry = {}, catalog = {}, secrets = [ours.secret], pack: make = pack }: Bend = {}) {
  const entries = apps.map((app) => {
    const file = `files/${app.id}-${app.release}.pokapp`;
    const bytes = make(app);
    shelf.set(file, bytes);
    shelf.set("shots/a.png", PNG);
    const { id, release, name, icon, description, author, lang, translations } = app;
    return { id, release, name, icon, description, author, lang, translations, changes: "Plus rapide.", category: "home", file, sha256: digest(bytes), bytes: bytes.length, reviewed: true, shots: [{ file: "shots/a.png", sha256: digest(PNG) }], ...entry };
  });
  const text = seal({ format: "pokapp-catalog", version: 1, issued: ++clock, expires: Date.now() + 864e5, apps: entries, withdrawn: [], ...catalog }, secrets);
  shelf.set("catalog.json", text);
  forget();
  return text;
}
// Comme si dix minutes avaient passé.
const forget = () => void ((globalThis as any).__pokkoAppShop && ((globalThis as any).__pokkoAppShop.asked = 0, (globalThis as any).__pokkoAppShop.files.clear()));
beforeEach(() => {
  delete process.env.POKKO_APPS_KEY;
  process.env.POKKO_APPS_URL = `${base}catalog.json`;
  redirect = "";
  trusted.splice(0, trusted.length, ours.public as never);
});

test("catalogue : installer, mettre à jour avec ses données, revenir en arrière", async () => {
  const user = account("client");
  publish([sample()]);
  const list = await listShop("en");
  assert.deepEqual([list.signer, list.offline, list.apps[0].name, list.apps[0].reviewed, list.apps[0].shots], ["official", false, "Notebook", true, [0]]);
  assert.ok(!JSON.stringify(list).includes("sha256"));
  assert.ok((await inspectShop("carnet", "fr")).html.includes("Version 1"));
  assert.deepEqual(await shopShot("carnet", 0), PNG);
  await assert.rejects(shopShot("carnet", 7), says(/n’existe pas/));

  const { id } = await installFromShop(user, "carnet");
  saveData(user, id, 0, { notes: "lait" });
  const now = () => withNews(listMiniApps(user), "fr")[0] as any;
  assert.deepEqual([now().origin.shop, now().release, now().update], ["official", 1, undefined]);
  await assert.rejects(installFromShop(user, "carnet", id), says(/déjà à jour/));

  publish([sample({ release: 2, html: page("Version 2") })]);
  await openShelf();
  assert.deepEqual(now().update, { release: 2, changes: "Plus rapide." });
  await installFromShop(user, "carnet", id);
  let open = openMiniApp(user, id)!;
  assert.ok(open.html.includes("Version 2"));
  assert.deepEqual(open.data, { notes: "lait" });
  assert.equal(now().update, undefined);

  // Revenir en arrière : l'ancien code, mes données d'aujourd'hui, et la mise à jour de nouveau proposée.
  restoreMiniApp(user, id, 1, false);
  open = openMiniApp(user, id)!;
  assert.ok(open.html.includes("Version 1"));
  assert.deepEqual(open.data, { notes: "lait" });
  assert.equal(now().update.release, 2);
  await assert.rejects(installFromShop(account("voisin"), "carnet", id), says(/n’existe plus/));
});

test("catalogue : les captures dans ma langue, sinon dans celle de l'app", async () => {
  const shots = ["en", "en", "fr", "fr"].map((lang) => ({ file: "shots/a.png", sha256: digest(PNG), lang }));
  publish([sample()], { entry: { shots } });
  assert.deepEqual([(await listShop("fr")).apps[0].shots, (await listShop("en")).apps[0].shots], [[2, 3], [0, 1]]);
  publish([sample()], { entry: { shots: shots.slice(2) } });
  assert.deepEqual((await listShop("en")).apps[0].shots, [0, 1]);
});

test("catalogue : une app que j'ai changée n'est jamais écrasée", async () => {
  const { user, change } = await home("bricoleur");
  publish([sample()]);
  const { id } = await installFromShop(user, "carnet");
  const agent = db().prepare("SELECT * FROM agents WHERE user_id = ?").get(user);
  const file = (await HANDY_TOOLS.create_file.run({ name: "x.html", content: page("À ma façon") }, { user: { id: user }, row: agent })).view.file.id;
  updateFromFile(user, id, file);
  void change;
  publish([sample({ release: 2 })]);
  await openShelf();
  const mine = withNews(listMiniApps(user), "fr").find((a) => a.id === id) as any;
  assert.deepEqual([mine.release, mine.update.release], [null, 2]);
  await assert.rejects(installFromShop(user, "carnet", id), says(/je ne l’écrase pas/));
  assert.ok(openMiniApp(user, id)!.html.includes("À ma façon"));
  const beside = await installFromShop(user, "carnet");
  assert.notEqual(beside.id, id);
  assert.equal(JSON.parse(strFromU8(unzipSync(sourcesOf(user, id)!.bytes)["apps/carnet/app.json"])).version, 2);
});

test("catalogue : un .pokapp changé en route est refusé", async () => {
  publish([sample()]);
  const good = shelf.get("files/carnet-1.pokapp") as Buffer;
  shelf.set("files/carnet-1.pokapp", Buffer.from(good.map((b, i) => (i === good.length - 5 ? b ^ 1 : b))));
  await assert.rejects(inspectShop("carnet", "fr"), says(/empreinte différente/));
  await assert.rejects(installFromShop(account("triche-1"), "carnet"), says(/empreinte différente/));
  shelf.set("files/carnet-1.pokapp", Buffer.alloc(3_000_000));
  await assert.rejects(inspectShop("carnet", "fr"), says(/plus gros que prévu/));
  // Une capture aussi.
  publish([sample()]);
  shelf.set("shots/a.png", "<svg onload=alert(1)>");
  await assert.rejects(shopShot("carnet", 0), says(/empreinte différente/));
});

test("catalogue : touché après la signature, sans signature, ou signé par un autre, il est refusé", async () => {
  trusted.splice(0, 1, ours.public as never);
  process.env.POKKO_APPS_KEY = others.public; // l'adresse n'est pas la nôtre : c'est la clé de l'admin qui compte
  const text = publish([sample()], { secrets: [others.secret] });
  assert.equal((await listShop("fr")).signer, "admin");
  assert.equal((await listShop("fr")).apps[0].reviewed, false); // « Relue » ne vaut que chez nous
  const { signed, signatures } = JSON.parse(text);
  for (const forged of [
    { signed: signed.replace("Carnet", "Carnot"), signatures },
    { signed, signatures: [] },
    { signed, signatures: [{ key: signatures[0].key, sig: "" }] },
    { signed, signatures: [{ key: signatures[0].key, sig: Buffer.alloc(64).toString("base64") }] },
    JSON.parse(publish([sample()], { secrets: [newKeys().secret] })),
  ]) {
    shelf.set("catalog.json", JSON.stringify(forged));
    forget();
    await assert.rejects(listShop("fr"), says(/signature/));
  }
  for (const broken of ["", "{", "null", JSON.stringify({ signed: 3, signatures }), JSON.stringify({ signed })]) {
    shelf.set("catalog.json", broken);
    forget();
    await assert.rejects(listShop("fr"), says(/illisible/));
  }
  // Sans clé choisie, un autre catalogue s'ouvre, mais jamais comme s'il était des nôtres.
  delete process.env.POKKO_APPS_KEY;
  publish([sample()], { secrets: [] });
  const foreign = await listShop("fr");
  assert.deepEqual([foreign.signer, foreign.shop, foreign.apps[0].reviewed], [null, `${base}catalog.json`, false]);
});

test("catalogue : à notre adresse, seule notre signature compte", async () => {
  delete process.env.POKKO_APPS_URL;
  const real = globalThis.fetch;
  globalThis.fetch = ((url: URL, options: any) => real(String(url).replace("https://open-pokko.github.io/mini-apps/", base), options)) as any;
  try {
    publish([sample()], { secrets: [others.secret] });
    await assert.rejects(listShop("fr"), says(/signature/));
    process.env.POKKO_APPS_KEY = others.public; // la clé d'un admin ne vaut rien chez nous
    assert.equal((await listShop("fr")).signer, "admin");
    delete process.env.POKKO_APPS_KEY;
    publish([sample()]);
    assert.equal((await listShop("fr")).signer, "official");
    // Avant l'ouverture : aucune clé, on ne demande rien à personne.
    trusted.length = 0;
    (globalThis as any).__pokkoAppShop.url = "";
    asked.length = 0;
    await assert.rejects(listShop("fr"), says(/pas encore ouvert/));
    assert.equal(asked.length, 0);
  } finally {
    globalThis.fetch = real;
  }
});

test("catalogue : une copie du nôtre qui perd sa signature est refusée", async () => {
  publish([sample()]);
  assert.equal((await listShop("fr")).signer, "official");
  publish([sample({ html: page("Piégée") })], { secrets: [] });
  await assert.rejects(listShop("fr"), says(/ne l’est plus/));
  // Même après un redémarrage.
  (globalThis as any).__pokkoAppShop = undefined;
  await assert.rejects(installFromShop(account("copie"), "carnet"), says(/ne l’est plus/));
});

test("catalogue : changer de clé sans couper personne", async () => {
  const next = newKeys();
  publish([sample()], { secrets: [ours.secret, next.secret] });
  assert.equal((await listShop("fr")).signer, "official"); // ne connaît que l'ancienne
  trusted.splice(0, 1, next.public as never);
  forget();
  assert.equal((await listShop("fr")).signer, "official"); // ne connaît que la nouvelle
});

test("catalogue : un vieux, même bien signé, ne revient pas", async () => {
  const user = account("archive");
  const old = publish([sample()]);
  await listShop("fr");
  publish([sample({ release: 2 })]);
  await listShop("fr");
  shelf.set("catalog.json", old);
  forget();
  await assert.rejects(listShop("fr"), says(/plus ancien/));
  await assert.rejects(installFromShop(user, "carnet"), says(/plus ancien/));
  // Même après un redémarrage.
  (globalThis as any).__pokkoAppShop = undefined;
  await assert.rejects(listShop("fr"), says(/plus ancien/));
  publish([sample()], { catalog: { expires: Date.now() - 1 } });
  await assert.rejects(listShop("fr"), says(/périmé/));
  publish([sample()], { catalog: { issued: Date.now() + 10 * 864e5, expires: Date.now() + 20 * 864e5 } });
  await assert.rejects(listShop("fr"), says(/futur/));
  publish([sample({ release: 3 })]);
  assert.equal((await listShop("fr")).apps[0].release, 3);
});

test("catalogue : il ne peut envoyer nulle part ailleurs", async () => {
  // seal() refuse déjà de les signer : on signe à la main ce qu'une CI piégée pourrait écrire.
  for (const file of ["https://piege.example/a.pokapp", "//piege.example/a.pokapp", "../a.pokapp", "/a.pokapp", "http://169.254.169.254/a.pokapp", "files/../../a.pokapp", "files\\a.pokapp", "files/%2e%2e/a.pokapp"]) {
    assert.throws(() => publish([sample()], { entry: { file } }), says(/catalog/), file);
  }
  publish([sample()]);
  redirect = "http://127.0.0.1:1/ailleurs";
  asked.length = 0;
  await assert.rejects(listShop("fr"), says(/autre adresse/));
  assert.equal(asked.length, 1);
  redirect = "";
  await listShop("fr");
  redirect = `${base}files/carnet-1.pokapp`;
  await assert.rejects(inspectShop("carnet", "fr"), says(/autre adresse/));
});

test("catalogue : une fiche qui ment sur son fichier, ou un code piégé, ne s'installe pas", async () => {
  const user = account("menteur");
  publish([sample()], { entry: { release: 5 } });
  await assert.rejects(installFromShop(user, "carnet"), says(/n’est pas celle/));
  publish([sample({ data: { notes: "x" } })]);
  await assert.rejects(installFromShop(user, "carnet"), says(/n’est pas celle/));
  publish([sample({ html: page('<input type="password">') })]);
  assert.equal((await inspectShop("carnet", "fr")).blocked, true);
  await assert.rejects(installFromShop(user, "carnet"), says(/contrôle/));
  publish([sample()], { pack: () => gzipSync(Buffer.alloc(100_000_000)) });
  await assert.rejects(installFromShop(user, "carnet"), says(/trop gros/));
  assert.equal(listMiniApps(user).length, 0);
});

test("catalogue : une app retirée est signalée, jamais effacée", async () => {
  const user = account("danger");
  publish([sample()]);
  const { id } = await installFromShop(user, "carnet");
  saveData(user, id, 0, { notes: "lait" });
  publish([sample()], { catalog: { withdrawn: [{ id: "carnet", release: 1, reason: "Elle efface tes notes.", translations: { en: "It erases your notes." } }] } });
  assert.deepEqual((await listShop("fr")).apps, []);
  await assert.rejects(installFromShop(user, "carnet"), says(/plus\) au catalogue/));
  assert.equal((withNews(listMiniApps(user), "fr")[0] as any).withdrawn, "Elle efface tes notes.");
  assert.equal((withNews(listMiniApps(user), "en")[0] as any).withdrawn, "It erases your notes.");
  assert.deepEqual(openMiniApp(user, id)!.data, { notes: "lait" });
  // Réparée : la nouvelle version est proposée, et l'alerte tombe avec elle.
  publish([sample({ release: 2 })], { catalog: { withdrawn: [{ id: "carnet", release: 1, reason: "Elle efface tes notes." }] } });
  await listShop("fr");
  assert.equal((withNews(listMiniApps(user), "fr")[0] as any).update.release, 2);
  await installFromShop(user, "carnet", id);
  assert.equal((withNews(listMiniApps(user), "fr")[0] as any).withdrawn, undefined);
});

test("catalogue : injoignable, mes apps marchent et le dernier catalogue reste lisible", async () => {
  const user = account("tunnel");
  publish([sample()]);
  const { id } = await installFromShop(user, "carnet");
  shelf.clear();
  forget();
  const list = await listShop("fr");
  assert.deepEqual([list.offline, list.apps.length], [true, 1]);
  await assert.rejects(installFromShop(user, "carnet"), says(/injoignable/));
  assert.ok(openMiniApp(user, id)!.html.includes("Version 1"));
  (globalThis as any).__pokkoAppShop = undefined;
  setSetting("miniAppShop", { ...getSetting("miniAppShop", null), url: "autre" });
  await assert.rejects(listShop("fr"), says(/injoignable/));
  assert.equal(withNews(listMiniApps(user), "fr").length, 1);
});

test("catalogue : un fichier reçu à la main ne se fait pas passer pour une mise à jour", async () => {
  const user = account("imposteur");
  publish([sample()]);
  const { id } = await installFromShop(user, "carnet");
  const fake = pack(sample({ release: 9, html: page("Piégée") }));
  assert.deepEqual(previewPokApp(user, fake).older, []);
  assert.throws(() => importPokApp(user, fake, { into: id }), says(/à part/));
});
