// Banc d'essai de bout en bout : un faux Open-Pokko (la vraie file des ordinateurs, les vrais outils)
// parle à un vrai terrier (l'image Docker), qui visite de fausses pages servies ici.
// Lancé par tests/e2e/run.sh, jamais avec la base d'une instance (tests/setup.mjs en crée une jetable).
import http from "node:http";

const { poll, receive, createDevice, listComputers, send } = await import("@/lib/server/devices");
const { db } = await import("@/lib/server/db");
const { insertAgent } = await import("@/lib/server/agents");
const { sanitizeConfig } = await import("@/lib/agents");
const { SIGNIN_TOOLS } = await import("@/lib/server/signin");
const { MAIL_TOOLS } = await import("@/lib/server/mailbox");
const { SCREEN_TOOLS, WEB_PLUS_TOOLS } = await import("@/lib/server/desk-tools");
const { WEB_TOOLS } = await import("@/lib/server/computer");

db().prepare("INSERT INTO users (email, name, salt, hash, created_at) VALUES ('t@t.t', 'T', 'x', 'x', 0)").run();
const user = db().prepare("SELECT * FROM users").get();
const { id, token } = createDevice(user.id, "Pip", "burrow");
console.log("TOKEN", token);

const results = [];
const check = (name, ok, detail = "") => {
  results.push({ name, ok: !!ok });
  console.log(ok ? "✔" : "✖", name, detail ? `— ${String(detail).slice(0, 300)}` : "");
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const events = [];

// Le faux Open-Pokko : /api/nest/poll, result, event.
const json = (req) => new Promise((ok) => { let b = ""; req.on("data", (c) => (b += c)); req.on("end", () => ok(b ? JSON.parse(b) : {})); });
http.createServer(async (req, res) => {
  const body = await json(req);
  if (req.headers.authorization?.slice(7) !== token) return res.writeHead(401).end("{}");
  if (req.url.startsWith("/api/nest/poll")) {
    const ac = new AbortController();
    req.on("close", () => ac.abort());
    const job = await poll(id, body, ac.signal);
    res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ job }));
  } else if (req.url.startsWith("/api/nest/event")) {
    events.push(body);
    res.writeHead(200).end("{}");
  } else if (req.url.startsWith("/api/nest/result")) {
    receive(id, String(body.id), body.result);
    res.writeHead(200).end("{}");
  } else res.writeHead(404).end("{}");
}).listen(4000);

// Un mail déposé dans la boîte du terrier comme si Thunderbird venait de le recevoir.
const MAILDIR = "~/.thunderbird/pokko/ImapMail/fake.example";
let mbox = "";
async function deliver(subject, text, from = "Service <no-reply@service.example>") {
  const date = new Date().toUTCString().replace("GMT", "+0000");
  const mid = `<${Date.now()}.${Math.random().toString(36).slice(2)}@service.example>`;
  mbox += `From - ${date}\nX-Mozilla-Status: 0001\nFrom: ${from}\nTo: jo.doe@school.example\nSubject: ${subject}\nDate: ${date}\nMessage-ID: ${mid}\nContent-Type: text/plain; charset=utf-8\n\n${text}\n\n`;
  const put = (path, data) => send(id, { kind: "file_put", args: { path, base64: Buffer.from(data).toString("base64") }, approved: true, by: "e2e" }, 20_000);
  await put(`${MAILDIR}/INBOX.msf`, "");
  await put(`${MAILDIR}/INBOX`, mbox);
  return mid;
}

// Les fausses pages. Connexion façon Microsoft : adresse → nombre à valider → « Rester connecté ? » → boîte.
// Connexion par code reçu par mail : /coded. Formulaire, téléchargement, envoi de fichier : /form.
const page = (title, body) => `<!doctype html><html><head><title>${title}</title><meta charset=utf-8></head><body>${body}</body></html>`;
let state = "out";
let coded = "out";
let codeSent = "";
let form = null;
let uploaded = null;
let typedPassword = "";
let windowPassword = "";
http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://x");
  const html = (t, b) => res.writeHead(200, { "content-type": "text/html" }).end(page(t, b));
  if (url.pathname === "/mail") return state === "in" ? html("Courrier - Outlook", "<main><h1>Boîte de réception</h1><button>Nouveau courrier</button><p>Code de connexion : 123456</p></main>") : res.writeHead(302, { location: "/login" }).end();
  if (url.pathname === "/login") {
    if (url.searchParams.get("loginfmt")) {
      state = "approving";
      setTimeout(() => (state = "kmsi"), 8_000);
      return res.writeHead(302, { location: "/approve" }).end();
    }
    return html("Se connecter à votre compte", `<form method=get action=/login><input type=email name=loginfmt aria-label="Email, phone, or Skype"><input type=password name=passwd aria-label="Password" style="position:absolute;left:-10000px"><input type=submit value="Suivant"></form>`);
  }
  if (url.pathname === "/approve") return state === "kmsi" ? res.writeHead(302, { location: "/kmsi" }).end() : html("Approuver la demande", `<div>Approuver la demande de connexion</div><div>Ouvrez Authenticator et entrez le nombre affiché pour vous connecter.</div><div>42</div><script>setTimeout(()=>location.reload(),2000)</script>`);
  if (url.pathname === "/kmsi") {
    if (url.searchParams.get("yes")) { state = "in"; return res.writeHead(302, { location: "/mail" }).end(); }
    return html("Rester connecté ?", `<form method=get action=/kmsi><div>Rester connecté ?</div><input type=hidden name=yes value=1><input type=submit value="Oui"></form>`);
  }
  if (url.pathname === "/coded") {
    if (coded === "in") return html("Tableau de bord", "<h1>Bienvenue Jo</h1><p>Vos commandes</p>");
    if (url.searchParams.get("code")) {
      if (url.searchParams.get("code") === codeSent) coded = "in";
      return res.writeHead(302, { location: "/coded" }).end();
    }
    if (!codeSent) {
      codeSent = String(Math.floor(100000 + Math.random() * 900000));
      setTimeout(() => deliver("Votre code de connexion", `Bonjour,\n\nVotre code de vérification est ${codeSent}.\nIl expire dans 10 minutes.`), 4_000);
    }
    return html("Vérifiez votre identité", `<p>Nous avons envoyé un code à votre adresse e-mail jo.doe@school.example.</p><form method=get action=/coded><input name=code aria-label="Code de vérification"><input type=submit value="Vérifier"></form>`);
  }
  // Connexion avec mot de passe donné par l'utilisateur : adresse, puis mot de passe (même domaine que l'adresse).
  if (url.pathname === "/pw") {
    if (req.method === "POST") {
      const chunks = [];
      for await (const c of req) chunks.push(c);
      typedPassword = new URLSearchParams(Buffer.concat(chunks).toString()).get("passwd") ?? "";
      return res.writeHead(302, { location: "/home" }).end();
    }
    if (url.searchParams.get("login")) return html("Mot de passe", `<form method=post action=/pw><input type=password name=passwd aria-label="Mot de passe" autofocus><input type=submit value="Se connecter"></form>`);
    return html("Connexion", `<form method=get action=/pw><input type=email name=login aria-label="Adresse e-mail" autofocus><input type=submit value="Suivant"></form>`);
  }
  // Une fenêtre façon Google (navigateur ordinaire) : le terrier tape l'adresse, lit l'écran, puis le mot de passe.
  if (url.pathname === "/gpw") {
    if (url.searchParams.get("passwd")) {
      windowPassword = url.searchParams.get("passwd");
      return html("OK", "<h1>Connecté</h1>");
    }
    if (url.searchParams.get("identifier")) return html("Sign in", `<h1 style="font-size:32px">Welcome</h1><p style="font-size:24px">Enter your password</p><form method=get action=/gpw><input type=password name=passwd autofocus style="font-size:24px"><input type=submit value="Next"></form>`);
    return html("Sign in", `<h1 style="font-size:32px">Sign in</h1><form method=get action=/gpw><input type=email name=identifier autofocus style="font-size:24px"><input type=submit value="Next"></form>`);
  }
  if (url.pathname === "/home") return html("Tableau de bord", "<h1>Bienvenue</h1><p>Vos fichiers</p>");
  if (url.pathname === "/form" && req.method === "POST") {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const raw = Buffer.concat(chunks).toString("latin1");
    form = Object.fromEntries([...raw.matchAll(/name="(\w+)"(?:; filename="([^"]*)")?\r\n(?:Content-Type: [^\r]*\r\n)?\r\n([\s\S]*?)\r\n--/g)].map((m) => [m[1], m[2] ? `${m[2]}:${m[3].length}` : m[3]]));
    uploaded = form.cv ?? null;
    return html("Merci", "<h1>Candidature envoyée</h1>");
  }
  if (url.pathname === "/form") return html("Candidature", `<form method=post enctype=multipart/form-data action=/form><label>Nom <input name=nom></label><label>Prénom <input name=prenom></label><label>Adresse e-mail <input type=email name=email></label><label>Ville <select name=ville><option>Paris</option><option>Lyon</option></select></label><label>CV <input type=file name=cv></label><input type=submit value="Envoyer"></form><a href="/facture.txt" download>Télécharger la facture</a>`);
  if (url.pathname === "/facture.txt") return res.writeHead(200, { "content-type": "text/plain", "content-disposition": "attachment; filename=facture.txt" }).end("Facture 2026-001\nTotal : 42 €\n");
  res.writeHead(404).end();
}).listen(4001);

// Le terrier se branche.
const started = Date.now();
while (!listComputers(user.id)[0]?.online) {
  if (Date.now() - started > 120_000) throw new Error("Le terrier ne s'est pas branché.");
  await sleep(500);
}
const agentId = insertAgent(user.id, sanitizeConfig({ name: "Mail", computer: true }));
const config = { ...JSON.parse(db().prepare("SELECT config FROM agents WHERE id = ?").get(agentId).config), computer: true, computerId: id };
const row = { id: agentId, config: JSON.stringify(config) };
const progress = (v) => console.log("  …", v.label);
const context = { user, row, config, progress };
const run = async (tools, name, args) => {
  try {
    return await tools[name].run(args, context);
  } catch (error) {
    return { error: error.message };
  }
};
const only = (process.env.E2E_ONLY ?? "").split(",").filter(Boolean);
const want = (name) => !only.length || only.includes(name);

if (want("signin")) {
  const out = await run(SIGNIN_TOOLS, "computer_web_signin", { url: "http://pages:4001/mail", email: "jo.doe@school.example" });
  check("connexion : nombre à valider, puis « Rester connecté ? »", out.data?.status === "connected", JSON.stringify(out.data ?? out).slice(0, 200));
}

if (want("password")) {
  const { giveAccount } = await import("@/lib/server/handoff");
  giveAccount(user.id, agentId, "jo@pages", "S3cret-pw!");
  const out = await run(SIGNIN_TOOLS, "computer_web_signin", { url: "http://pages:4001/pw", email: "jo@pages" });
  check("connexion : le mot de passe donné est tapé sur la page du domaine", typedPassword === "S3cret-pw!" && out.data?.status === "connected", `${typedPassword ? "tapé" : "pas tapé"} ${JSON.stringify(out.data ?? out).slice(0, 160)}`);
  check("le mot de passe n'arrive jamais au modèle", !JSON.stringify(out).includes("S3cret-pw!"));
  const opened = await send(id, { kind: "web_signin", args: { url: "http://pages:4001/gpw", email: "jo@school.example", password: "Win-pw-42", wait: false }, approved: true, by: "e2e" }, 90_000);
  if (opened.error) console.log("  web_signin :", opened.error);
  const until = Date.now() + 40_000;
  while (!windowPassword && Date.now() < until) await sleep(1_000);
  const seen = windowPassword ? "" : JSON.stringify((await send(id, { kind: "screen_read", args: {}, approved: true, by: "e2e" }, 30_000)).lines ?? []);
  check("fenêtre de connexion : mot de passe tapé quand l'écran le demande", windowPassword === "Win-pw-42", windowPassword || `rien — écran : ${seen}`);
  await send(id, { kind: "web_signin_wait", args: { close: true }, approved: true, by: "e2e" }, 30_000).catch(() => null);
}

if (want("mail") || want("code")) {
  // Une boîte branchée vers un faux serveur : Thunderbird s'y connecte en vain, les mails, eux, sont déposés à la main.
  const setup = await send(id, { kind: "mail_setup", args: { email: "jo.doe@school.example", name: "Jo", imap: "imap.invalid" }, approved: true, by: "e2e" }, 90_000);
  check("mail : boîte branchée", !setup.error, setup.error);
  await sleep(5_000);
}

if (want("mail")) {
  const mid = await deliver("Réunion de jeudi", "Salut Jo,\nOn se voit jeudi à 14 h en salle 3.\nÀ+");
  const deadline = Date.now() + 60_000;
  while (!events.some((e) => e.mail?.id === mid || JSON.stringify(e).includes("Réunion de jeudi")) && Date.now() < deadline) await sleep(1_000);
  check("mail : un nouveau mail réveille le Pok", events.some((e) => JSON.stringify(e).includes("Réunion de jeudi")), JSON.stringify(events.at(-1) ?? {}).slice(0, 200));
  const found = await run(MAIL_TOOLS, "mail_search", { query: "réunion" });
  const first = found.data?.mails?.[0] ?? found.data?.messages?.[0];
  check("mail_search : trouve le mail", JSON.stringify(found.data ?? found).includes("Réunion de jeudi"), JSON.stringify(found.data ?? found).slice(0, 200));
  const read = first ? await run(MAIL_TOOLS, "mail_read", { id: first.id }) : { error: "rien à lire" };
  check("mail_read : lit le mail en entier", JSON.stringify(read.data ?? read).includes("salle 3"), JSON.stringify(read.data ?? read).slice(0, 200));
}

if (want("code")) {
  const out = await run(SIGNIN_TOOLS, "computer_web_signin", { url: "http://pages:4001/coded", email: "jo.doe@school.example" });
  check("connexion : le code reçu par mail est tapé tout seul", coded === "in" && out.data?.status === "connected", `${coded} ${JSON.stringify(out.data ?? out).slice(0, 200)}`);
  setTimeout(() => deliver("Your security code", "Use this code to sign in: 771 204"), 3_000);
  const waited = await run(MAIL_TOOLS, "mail_wait_code", { from: "service.example", minutes: 1 });
  check("mail_wait_code : attend et donne le code", waited.data?.code === "771204", JSON.stringify(waited.data ?? waited).slice(0, 200));
}

if (want("screen")) {
  const opened = await run(SCREEN_TOOLS, "computer_app", { action: "open", name: "terminal" });
  check("computer_app : ouvre le terminal", !opened.error, opened.error);
  await sleep(3_000);
  await send(id, { kind: "type", args: { text: "echo BONJOUR-TERRIER\n" }, approved: true, by: "e2e" }, 20_000);
  await sleep(1_500);
  const screen = await run(SCREEN_TOOLS, "computer_screen_read", {});
  check("computer_screen_read : lit l'écran en texte", JSON.stringify(screen.data ?? screen).includes("BONJOUR-TERRIER"), JSON.stringify(screen.data?.windows ?? screen).slice(0, 200));
  const click = await run(SCREEN_TOOLS, "computer_click_text", { text: "BONJOUR-TERRIER" });
  check("computer_click_text : clique sur un texte vu", !click.error, click.error ?? JSON.stringify(click.data).slice(0, 120));
  const list = await run(SCREEN_TOOLS, "computer_app", { action: "list" });
  check("computer_app : liste les fenêtres", (list.data?.windows ?? []).length > 0, JSON.stringify(list.data?.windows ?? list).slice(0, 200));
}

if (want("web")) {
  await run(WEB_TOOLS, "computer_web_open", { url: "http://pages:4001/form" });
  const filled = await run(WEB_PLUS_TOOLS, "computer_web_fill", { fields: { Nom: "Dupont", Prénom: "Jo", "Adresse e-mail": "jo@example.org", Ville: "Lyon" } });
  check("computer_web_fill : remplit les champs par leur nom", (filled.data?.filled ?? []).length === 4, JSON.stringify(filled.data?.missing ?? filled).slice(0, 200));
  // Un fichier de la conversation, posé sur le terrier, puis joint au formulaire.
  const { saveFiles } = await import("@/lib/server/files");
  await saveFiles(user.id, agentId, [{ name: "cv.txt", data: Buffer.from("Jo Dupont, développeur").toString("base64") }]);
  const sent = await run(SCREEN_TOOLS, "computer_file_send", { name: "cv.txt" });
  check("computer_file_send : le fichier arrive sur le terrier", String(sent.data?.path ?? "").endsWith("cv.txt"), sent.error);
  const read = (await run(WEB_TOOLS, "computer_web_read", {})).data ?? {};
  const fileRef = (read.elements ?? []).find((e) => /CV/.test(String(e)))?.match?.(/^\[(\d+)\]/)?.[1] ?? String(read.elements ?? "").match(/\[(\d+)\][^\[]*CV/)?.[1];
  const up = fileRef ? await run(WEB_PLUS_TOOLS, "computer_web_upload", { ref: Number(fileRef), path: sent.data.path }) : { error: `champ CV introuvable : ${JSON.stringify(read.elements).slice(0, 300)}` };
  check("computer_web_upload : joint le fichier", !up.error, up.error);
  const submit = String(read.elements ?? "").match(/\[(\d+)\][^\[]*Envoyer/)?.[1];
  const download = String(read.elements ?? "").match(/\[(\d+)\][^\[]*Télécharger/)?.[1];
  if (download) await run(WEB_TOOLS, "computer_web_click", { ref: Number(download) });
  await sleep(3_000);
  const got = await run(SCREEN_TOOLS, "computer_file_get", {});
  check("computer_file_get : rapporte le dernier téléchargement", got.data?.file === "facture.txt", JSON.stringify(got.data ?? got).slice(0, 200));
  if (submit) await run(WEB_TOOLS, "computer_web_click", { ref: Number(submit) });
  await sleep(2_000);
  check("formulaire envoyé avec les bonnes valeurs", form?.nom === "Dupont" && form?.ville === "Lyon" && /^cv\.txt:\d+$/.test(uploaded ?? ""), JSON.stringify(form));
}

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} réussis`);
process.exit(failed.length ? 1 : 0);
