import { createHash, randomBytes } from "node:crypto";
import { appendFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { FORBIDDEN, nextGesture } from "./autopilot";
import { googleSignIn, needsGoogleSignIn, pick } from "./computer";
import { getSetting, setSetting } from "./db";
import { send } from "./devices";
import { AUTH_URL, exchange, GOOGLE, GOOGLE_SUITE } from "./google";
import { say } from "./lang";
import { addOAuthConnector, listConnectors } from "./mcp";
import { dataDir, decrypt, encrypt } from "./secret";
import { ELEMENT } from "./web-memory";

// Le Pok configure Google tout seul dans le navigateur : il crée un projet, active l'API, crée
// l'« application » OAuth, puis demande l'autorisation. L'utilisateur ne fait que se connecter et
// cliquer « Autoriser ». À chaque étape le script enchaîne les gestes qu'il connaît ; si la console
// de Google a changé, le modèle du Pok prend le relais ; en dernier recours une bulle dans la page
// dit quoi faire. Tout est noté dans data/google-setup.log.

const CONSOLE = "https://console.cloud.google.com";
// Personne n'écoute là : on lit le code directement dans la barre d'adresse du navigateur.
const REDIRECT = "http://127.0.0.1:53682/pokko";
const TOTAL_MS = 13 * 60_000;
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

// agent : client créé avec la case « Use this client for an AI-powered agent », que les serveurs MCP de
// Google demandent (elle ne se coche plus après coup : les anciens clients sont remplacés).
type App = { clientId: string; clientSecret: string; project: string; agent?: boolean };
// Un geste connu : cliquer ou remplir l'élément d'une sorte donnée, désigné par son nom.
// when : le geste n'est fait que si la page le demande (sinon il est sauté).
type Move = { kind: string; name: RegExp; type?: "app" | "email"; text?: string; enter?: boolean; when?: (page: any) => boolean };
type Step = {
  id: string;
  url: (project: string) => string;
  goal: string;
  moves: Move[];
  done: (page: any, email: string) => boolean;
  // Au bout de ce temps on abandonne l'étape sans tout arrêter : il y a un plan B.
  patience?: number;
  // Faite dès que tous ses gestes connus sont faits (la page ne dit pas clairement « c'est enregistré »).
  settle?: boolean;
  // Étape de l'utilisateur seul : ni gestes, ni modèle, la bulle dit quoi faire.
  user?: boolean;
};

const click = (kind: string, name: RegExp): Move => ({ kind, name });
const write = (name: RegExp, type: "app" | "email" = "app"): Move => ({ kind: "champ", name, type });
const fill = (name: RegExp, text: string): Move => ({ kind: "champ", name, text });
const has = (page: any, label: string) => (page.elements ?? []).some((e: string) => e.toLowerCase().includes(`« ${label.toLowerCase()} »`));

const PROJECT: Step = {
  id: "project",
  url: () => `${CONSOLE}/projectcreate?hl=en`,
  goal: "Créer un projet Google Cloud nommé « Open-Pokko » (accepter les conditions si on les demande).",
  moves: [click("case", /terms of service|i agree/i), click("bouton", /^agree and continue$/i), write(/^project name/i), click("bouton", /^create$/i)],
  done: (page) => /[?&]project=/.test(page.address) && !page.address.includes("/projectcreate"),
};
const enable = (api: string, patience?: number): Step => ({
  id: "api",
  patience,
  url: (project) => `${CONSOLE}/apis/library/${api}?hl=en&project=${project}`,
  goal: "Activer cette API (bouton « Enable »).",
  moves: [click("bouton", /^enable$/i)],
  done: (page) => page.address.includes("/apis/api/") || has(page, "Manage") || /API Enabled/i.test(page.text),
});
const CONSENT: Step = {
  id: "consent",
  url: (project) => `${CONSOLE}/auth/overview?hl=en&project=${project}`,
  goal: "Configurer l'écran de consentement OAuth : Get started, nom de l'application « Open-Pokko », e-mail d'assistance (celui de l'utilisateur), audience « External », e-mail de contact (le même), accepter la politique, Create.",
  moves: [
    click("bouton", /^get started$/i),
    write(/^app name/i),
    click("liste", /user support email/i),
    click("choix", /@/),
    click("bouton", /^next$/i),
    click("choix", /^external/i),
    click("bouton", /^next$/i),
    write(/email address|contact information/i, "email"),
    click("bouton", /^next$/i),
    click("case", /i agree|user data policy/i),
    click("bouton", /^continue$/i),
    click("bouton", /^create$/i),
  ],
  // Ou déjà configuré (un essai précédent) : la page d'accueil montre alors ses graphiques, sans « Get started ».
  done: (page) => /OAuth configuration created|Create OAuth client/i.test(page.text) || (page.address.includes("/auth/overview") && /Metrics|Traffic/i.test(page.text) && !has(page, "Get started")),
};
// La page « Branding » complète : sans elle, Google refuse de publier (« complete your configuration on the
// Branding page »). Utile surtout quand un essai précédent s'est arrêté en route.
const BRANDING: Step = {
  id: "branding",
  url: (project) => `${CONSOLE}/auth/branding?hl=en&project=${project}`,
  goal: "Compléter la page Branding : nom de l'application « Open-Pokko », e-mail d'assistance (celui de l'utilisateur), e-mail de contact du développeur (le même) s'il manque, puis « Save ».",
  moves: [
    write(/^app name/i),
    click("liste", /user support email/i),
    click("choix", /@/),
    { ...write(/text field for emails/i, "email"), enter: true, when: (page) => !has(page, "Click to remove email") },
    click("bouton", /^save$/i),
  ],
  // Rien à enregistrer et l'e-mail de contact déjà là : c'est complet.
  done: (page) => page.address.includes("/auth/branding") && has(page, "Click to remove email") && !has(page, "Save") && has(page, "Add domain"),
  settle: true,
  patience: 90_000,
};
const PUBLISH: Step = {
  id: "publish",
  url: (project) => `${CONSOLE}/auth/audience?hl=en&project=${project}`,
  goal: "Publier l'application (« Publish app » puis « Confirm ») pour qu'elle passe « In production ».",
  moves: [click("bouton", /^publish app$/i), click("bouton", /^confirm$/i)],
  // Seulement sur la page de l'audience : ailleurs, ces mots ne prouvent rien.
  done: (page) => page.address.includes("/auth/audience") && /In production/i.test(page.text) && !has(page, "Publish app"),
  patience: 45_000,
};
// Plan B quand Google ne veut pas publier : l'utilisateur devient testeur de sa propre appli.
const TESTER: Step = {
  id: "tester",
  url: (project) => `${CONSOLE}/auth/audience?hl=en&project=${project}`,
  goal: "Ajouter l'adresse e-mail de l'utilisateur dans « Test users » (bouton « Add users », saisir l'adresse, « Save »).",
  moves: [click("bouton", /^add users$/i), { ...write(/text field for emails|email/i, "email"), enter: true }, click("bouton", /^save$/i)],
  done: (page, email) => page.address.includes("/auth/audience") && !!email && page.text.includes(email) && !has(page, "Save"),
};
const CLIENT: Step = {
  id: "client",
  url: (project) => `${CONSOLE}/auth/clients/create?hl=en&project=${project}`,
  goal: "Créer un client OAuth de type « Desktop app » nommé « Open-Pokko » (cocher « Use this client for an AI-powered agent » si la case existe), et laisser affichés son Client ID et son Client secret.",
  moves: [click("liste", /application type/i), click("choix", /^desktop app$/i), write(/^name/i), click("case", /ai-powered agent/i), click("bouton", /^create$/i)],
  done: () => false,
};

// Google Chat n'accepte d'écrire qu'au nom d'une « Chat app » configurée dans le projet. Sans elle, la
// lecture marche quand même : l'étape a une patience.
const CHAT_APP: Step = {
  id: "chat-app",
  url: (project) => `${CONSOLE}/apis/api/chat.googleapis.com/hangouts-chat?hl=en&project=${project}`,
  goal: "Configurer l'application Google Chat : nom « Open-Pokko », adresse de l'avatar https://developers.google.com/chat/images/quickstart-app-avatar.png, description « Open-Pokko », désactiver « Enable interactive features », puis « Save ».",
  moves: [
    write(/^app name/i),
    fill(/^avatar url/i, "https://developers.google.com/chat/images/quickstart-app-avatar.png"),
    fill(/^description/i, "Open-Pokko"),
    click("case", /interactive features/i),
    click("bouton", /^save$/i),
  ],
  done: () => false,
  settle: true,
  patience: 120_000,
};

// Google Maps : un compte de facturation lié au projet. Le Pok n'y touche jamais (FORBIDDEN) : c'est
// l'utilisateur qui le lie, la bulle le lui dit. Sans lui, Maps ne répondra pas, le reste marche.
const BILLING: Step = {
  id: "billing",
  url: (project) => `${CONSOLE}/billing/linkedaccount?hl=en&project=${project}`,
  goal: "À toi : lie un compte de facturation à ce projet (« Link a billing account », choisis le compte, « Set account »). Google Maps donne 10 000 recherches gratuites par mois, puis il est payant. Je ne touche jamais à la facturation.",
  moves: [],
  done: (page) => page.address.includes("/billing/") && (has(page, "Change billing") || has(page, "Manage billing account") || /is linked to (the )?billing account|Billing account name/i.test(page.text)),
  patience: 5 * 60_000,
  user: true,
};

const CLIENT_ID = /\b\d+-[a-z0-9]+\.apps\.googleusercontent\.com\b/;
const CLIENT_SECRET = /\bGOCSPX-[\w-]{20,}/;

const saved = (userId: number): App | null => {
  const value = getSetting(`google_app_${userId}`, null);
  return value ? JSON.parse(decrypt(value)) : null;
};

// Les services à brancher : un seul, ou « google » pour toute la suite (plus ceux déjà branchés, mis à niveau).
export function googleServices(userId: number, wanted: string) {
  if (wanted !== "google") return [wanted];
  const connected = listConnectors(userId).map((c) => c.catalog).filter((c) => Object.hasOwn(GOOGLE, c));
  return [...new Set([...GOOGLE_SUITE, ...connected])];
}

export async function connectGoogle(userId: number, config: any, wanted: string, address = "", progress?: (view: any) => void, password = "") {
  const ids = googleServices(userId, wanted);
  const services = ids.map((id) => GOOGLE[id]);
  const computer = pick(userId, config, undefined, "web");
  // Une minute et demie de plus par service à activer.
  const end = Date.now() + TOTAL_MS + ids.length * 90_000;
  const job = async (kind: string, args: any = {}, timeout = 60_000) => {
    const result = await send(computer.id, { kind, args, approved: true, by: config.name }, timeout);
    if (result.error) throw new Error(result.error);
    return result;
  };
  // Pendant un changement de page, une lecture peut échouer : on réessaie.
  const read = async (find = "") => {
    try {
      return await job("web_read", { quiet: true, find }, 20_000);
    } catch (error) {
      if (/fermé|connecté|désactivé|pause/.test(error.message)) throw error;
      return null;
    }
  };
  // La bulle affichée dans la page parle la langue de la personne.
  const act = (kind: string, args: any) => {
    // La bulle de la page s'affiche aussi dans la conversation : l'utilisateur sait où on en est.
    if (kind === "web_say") progress?.({ label: `${args.title} — ${args.text}`.slice(0, 240) });
    return job(kind, kind === "web_say" ? { ...args, title: say(userId, args.title), text: say(userId, args.text) } : args).catch(() => null);
  };

  let signIns = 0;
  // La fenêtre de connexion, puis retour là où on en était.
  async function signIn(url: string) {
    if (signIns++ >= 2) throw new Error("La connexion à Google n’a pas été faite. Redemande-moi quand tu es prêt.");
    await googleSignIn(computer.id, config.name, url, address, password, !!computer.burrow);
    await job("web_open", { url });
  }

  // Une fenêtre de connexion restée ouverte d'un essai précédent bloquerait le navigateur des Poks.
  if (computer.burrow) await job("web_signin_wait", { close: true }, 30_000).catch(() => {});

  let app = saved(userId);
  // Le projet d'un essai précédent qui s'est arrêté en route : on reprend dedans au lieu d'en recréer un.
  const started = getSetting(`google_project_${userId}`, "");
  let project = app?.project ?? started;
  const found: { id?: string; secret?: string } = {};

  // Ce qui s'est passé, pour comprendre où ça coince quand Google change ses pages.
  const journal = path.join(dataDir(), "google-setup.log");
  writeFileSync(journal, "", { mode: 0o600 });
  const note = (line: string) => appendFileSync(journal, `${new Date().toLocaleTimeString("fr-FR")} ${line.replace(/GOCSPX-[\w-]+/g, "GOCSPX-…")}\n`);
  let email = "";

  // Fait un geste sur un élément. `from` : le script ou le modèle.
  async function gesture(element: RegExpMatchArray, text: string | undefined, from: string, history: string[], submit = false) {
    const [, ref, kind, name] = element;
    if (FORBIDDEN.test(name)) return false;
    const done = text === undefined ? await act("web_click", { ref: Number(ref) }) : await act("web_type", { ref: Number(ref), text, submit });
    const what = text === undefined ? `clic sur ${kind} « ${name} »` : `écrit « ${text} » dans « ${name} »`;
    note(`  ${from} : ${what}${done ? "" : " (raté)"}`);
    if (done) history.push(what);
    return !!done;
  }

  // Mène une étape jusqu'à ce qu'elle soit faite. Faux si on a renoncé (étape avec un plan B).
  async function walk(step: Step, number: string): Promise<boolean> {
    note(`ÉTAPE ${step.id}`);
    const started = Date.now();
    const finished = (how: string) => (note(`  ${how}`), true);
    await job("web_open", { url: step.url(project) });
    await job("web_show");
    const todo = [...step.moves];
    const history: string[] = [];
    let idle = 0;
    let asked = 0;
    let dumped = "";
    while (Date.now() < end) {
      if (step.patience && Date.now() - started > step.patience) {
        note("  pas réussi, on passe au plan B");
        return false;
      }
      await sleep(2000);
      const page = await read();
      if (!page) continue;
      page.address ||= page.url;
      project = page.address.match(/[?&]project=([a-z0-9-]+)/i)?.[1] ?? project;
      if (step.id === "client") {
        const all = (page.values ?? []).join(" ");
        found.id = all.match(CLIENT_ID)?.[0] ?? found.id;
        found.secret = all.match(CLIENT_SECRET)?.[0] ?? found.secret;
        if (found.id && found.secret) return finished("identifiants récupérés");
      }
      if (needsGoogleSignIn(page)) {
        note("  connexion demandée");
        await signIn(step.url(project));
        continue;
      }
      // Une confirmation en cours de route (mot de passe, code) : on attend l'utilisateur.
      if (page.login) continue;
      // Parti ailleurs (un lien d'aide) : on revient.
      // (Sauf quand c'est à l'utilisateur d'agir : il peut avoir à créer son compte de facturation ailleurs.)
      // Ni chez Google Accounts : une vérification (code, téléphone) peut y être en cours.
      if (!page.address.startsWith(`${CONSOLE}/`) && !page.address.startsWith("https://accounts.google.com/") && !step.user) {
        note(`  hors de la console (${page.address.slice(0, 80)}), retour`);
        await job("web_open", { url: step.url(project) });
        continue;
      }
      if (page.next === step.id || step.done(page, email)) return finished("fait");
      if (step.settle && !todo.length) return finished("gestes faits");

      const elements = (page.elements ?? []).map((e: string) => e.match(ELEMENT)).filter(Boolean);
      for (const move of [...todo]) if (move.when && !move.when(page)) todo.splice(todo.indexOf(move), 1);
      let acted = false;
      // Le premier geste connu dont l'élément est à l'écran.
      for (const [i, move] of todo.entries()) {
        const element = elements.find((m: RegExpMatchArray) => m[2] === move.kind && move.name.test(m[3]));
        const text = move.text ?? (move.type === "app" ? "Open-Pokko" : move.type === "email" ? email : undefined);
        if (!element || text === "") continue;
        email ||= element[3].match(/[\w.+-]+@[\w-]+\.[\w.]+/)?.[0] ?? "";
        if (await gesture(element, text, "script", history, move.enter)) {
          todo.splice(i, 1);
          acted = true;
        }
        break;
      }
      idle = acted ? 0 : idle + 1;
      if (step.user) {
        await act("web_say", { step: step.id, title: `À toi · étape ${number}`, text: step.goal });
        continue;
      }
      // Plus rien de connu à faire : le modèle regarde la page.
      if (idle >= 3 && asked < 15) {
        idle = 0;
        asked++;
        const state = (page.elements ?? []).join("\n");
        if (state !== dumped) note(`  page : ${page.address}\n  texte : ${String(page.text).slice(0, 700).replace(/\n/g, " / ")}\n${(dumped = state)}`);
        const choice = await nextGesture(config, step.goal, page, history);
        note(`  le modèle propose : ${JSON.stringify(choice)}`);
        const element = elements.find((m: RegExpMatchArray) => Number(m[1]) === choice?.ref);
        if (element && choice.action !== "wait") await gesture(element, choice.action === "type" ? String(choice.text ?? "").slice(0, 100) : undefined, "modèle", history);
      }
      await act("web_say", {
        step: step.id,
        title: `Open-Pokko s’en occupe · étape ${number}`,
        text: asked >= 4 ? `Je bute sur cette page. Si tu veux m’aider : ${step.goal}` : "Je clique tout seul, tu n’as rien à faire.",
      });
    }
    note("  abandon : trop long");
    throw new Error("Je n’ai pas réussi à finir la configuration. Le détail est dans data/google-setup.log.");
  }

  // L'appli doit nous laisser entrer : publiée, ou sinon avec l'utilisateur parmi ses testeurs.
  const openAccess = async (number: string) => {
    if (!(await walk(PUBLISH, number))) await walk(TESTER, number);
  };
  // Le serveur MCP officiel de Google est un service à part. S'il refuse de s'activer, tant pis :
  // le Pok passera par l'API.
  const apis = [...new Set(services.map((s) => s.api))];
  const mcps = [...new Set(services.map((s) => s.mcpApi))].filter((api) => !apis.includes(api));
  const enables = [...(services.some((s) => s.billing) ? [BILLING] : []), ...apis.map((api) => enable(api)), ...mcps.map((api) => enable(api, 60_000)), ...(ids.includes("google-chat") ? [CHAT_APP] : [])];
  // Un ancien client, créé avant les serveurs MCP : on en crée un nouveau dans le même projet.
  const steps = !app ? [...(started ? [] : [PROJECT]), ...enables, CONSENT, BRANDING, PUBLISH, CLIENT] : app.agent ? enables : [...enables, CLIENT];
  for (const [i, step] of steps.entries()) {
    const number = `${i + 1} sur ${steps.length + 1}`;
    if (step === PUBLISH) await openAccess(number);
    else await walk(step, number);
    if (step === PROJECT && project) setSetting(`google_project_${userId}`, project);
  }
  if (!app?.agent) {
    app = { clientId: found.id, clientSecret: found.secret, project, agent: true };
    // Gardée pour les prochains services Google : plus qu'à activer l'API et autoriser.
    setSetting(`google_app_${userId}`, encrypt(JSON.stringify(app)));
  }

  // L'autorisation, que seul l'utilisateur peut donner.
  const state = randomBytes(16).toString("hex");
  const verifier = randomBytes(32).toString("base64url");
  const query = new URLSearchParams({
    client_id: app.clientId,
    redirect_uri: REDIRECT,
    response_type: "code",
    scope: [...new Set(services.flatMap((s) => s.scope.split(" ")))].join(" "),
    access_type: "offline",
    prompt: "consent",
    state,
    code_challenge: createHash("sha256").update(verifier).digest("base64url"),
    code_challenge_method: "S256",
  });
  const authorize = `${AUTH_URL}?${query}`;
  await job("web_open", { url: authorize }).catch(() => {});
  await job("web_show").catch(() => {});
  let repaired = false;
  while (Date.now() < end) {
    await sleep(1500);
    const page = await read();
    if (!page) continue;
    const address = new URL(page.address || page.url);
    if (address.href.startsWith(REDIRECT) && address.searchParams.get("state") === state) {
      const code = address.searchParams.get("code");
      if (!code) throw new Error("Autorisation refusée.");
      const token = await exchange({ grant_type: "authorization_code", code, client_id: app.clientId, client_secret: app.clientSecret, redirect_uri: REDIRECT, code_verifier: verifier });
      if (!token.refresh_token) throw new Error("Google n’a pas donné d’accès durable. Recommence.");
      // Google laisse décocher des droits : un service sans aucun de ses droits n'est pas branché, un service
      // à qui il en manque l'est, mais reste « à mettre à jour ».
      const granted = new Set(String(token.scope ?? "").split(" "));
      const done: string[] = [];
      for (const id of ids) {
        const service = GOOGLE[id];
        const asked = service.scope.split(" ");
        const got = asked.filter((s) => granted.has(s));
        if (granted.size && !got.length) continue;
        addOAuthConnector(userId, id, service, {
          transport: "oauth",
          service: id,
          scope: !granted.size || got.length === asked.length ? service.scope : got.join(" "),
          agent: true,
          project: app.project,
          clientId: app.clientId,
          clientSecret: app.clientSecret,
          refreshToken: token.refresh_token,
          accessToken: token.access_token,
          expires: Date.now() + token.expires_in * 1000,
        });
        done.push(service.name);
      }
      if (!done.length) throw new Error("Tu n’as donné aucun droit à Google. Recommence et laisse les cases cochées.");
      return done.length === 1 ? `${done[0]} est branché. Ses outils sont disponibles à partir du prochain message.` : `Branchés : ${done.join(", ")}. Leurs outils sont disponibles à partir du prochain message.`;
    }
    // « Accès bloqué » : l'appli est restée en test sans l'utilisateur. On répare et on revient.
    if (address.pathname.includes("/oauth/error") || /access_denied|Accès bloqué|Access blocked/i.test(page.text)) {
      if (repaired) throw new Error("Google bloque toujours l’accès. Le détail est dans data/google-setup.log.");
      repaired = true;
      email = page.text.match(/[\w.+-]+@[\w-]+\.[\w.]+\w/)?.[0] ?? email;
      note("accès bloqué par Google, je répare");
      await openAccess("presque fini");
      await job("web_open", { url: authorize }).catch(() => {});
      continue;
    }
    if (needsGoogleSignIn(page)) await signIn(authorize);
    else if (!page.login) await act("web_say", { step: "consent-user", title: "Dernière étape : à toi", text: "Choisis ton compte et clique « Autoriser ». Si Google dit que l’appli n’est pas vérifiée, c’est la tienne : « Advanced » puis « Go to Open-Pokko »." });
  }
  throw new Error("Je n’ai pas reçu ton autorisation. Redemande-moi quand tu es prêt.");
}
