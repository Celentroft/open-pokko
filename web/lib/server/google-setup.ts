import { createHash, randomBytes } from "node:crypto";
import { appendFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { FORBIDDEN, nextGesture } from "./autopilot";
import { googleSignIn, needsGoogleSignIn, pick } from "./computer";
import { getSetting, setSetting } from "./db";
import { send } from "./devices";
import { APP_SCOPES, AUTH_URL, emailOf, exchange, GOOGLE, GOOGLE_SUITE } from "./google";
import { say } from "./lang";
import { attachGoogle, googleAccounts, learnGoogleAccounts, listConnectors } from "./mcp";
import { dataDir, decrypt, encrypt } from "./secret";
import { ELEMENT } from "./web-memory";

// Le Pok configure Google tout seul dans le navigateur : il crée un projet, active l'API, crée
// l'« application » OAuth, puis demande l'autorisation. L'utilisateur ne fait que se connecter et
// cliquer « Autoriser ». À chaque étape le script enchaîne les gestes qu'il connaît ; si la console
// de Google a changé, le modèle du Pok prend le relais ; en dernier recours une bulle dans la page
// dit quoi faire. Tout est noté dans data/google-setup.log.

const CONSOLE = "https://console.cloud.google.com";
// Personne n'écoute là : on lit le code directement dans la barre d'adresse du navigateur.
export const LOOPBACK = "http://127.0.0.1:53682/pokko";
const TOTAL_MS = 13 * 60_000;
// Entre deux lectures d’une page. Les tests l’accélèrent, et la patience de chaque étape avec.
const lookMs = () => Number(process.env.POKKO_SETUP_PAUSE_MS ?? 2000);
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

// agent : client créé avec la case « Use this client for an AI-powered agent », que les serveurs MCP de
// Google demandent (elle ne se coche plus après coup : les anciens clients sont remplacés).
// open : publiée, donc ouverte à tout compte Google. testers : sinon, les seules adresses qui peuvent entrer.
// web : un second client, dont Google renvoie les gens vers Open-Pokko (les liens de google-accounts.ts).
export type GoogleApp = { clientId: string; clientSecret: string; project: string; agent?: boolean; open?: boolean; testers?: string[]; web?: { clientId: string; clientSecret: string; redirect: string } };
// Un geste connu : cliquer ou remplir l'élément d'une sorte donnée, désigné par son nom.
// when : le geste n'est fait que si la page le demande (sinon il est sauté).
type Move = { kind: string; name: RegExp; type?: "app" | "email"; text?: string; enter?: boolean; last?: boolean; when?: (page: any) => boolean };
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
const tester = (emails: string[]): Step => ({
  id: "tester",
  url: (project) => `${CONSOLE}/auth/audience?hl=en&project=${project}`,
  goal: `Ajouter ${emails.length ? emails.join(", ") : "l'adresse e-mail de l'utilisateur"} dans « Test users » (bouton « Add users », saisir chaque adresse, « Save »).`,
  moves: [
    click("bouton", /^add users$/i),
    ...(emails.length ? emails.map((e) => ({ ...fill(/text field for emails|email/i, e), enter: true })) : [{ ...write(/text field for emails|email/i, "email"), enter: true }]),
    click("bouton", /^save$/i),
  ],
  // Seulement une fois enregistré : dans le panneau ouvert, les adresses sont déjà à l'écran.
  done: (page, email) => {
    const wanted = emails.length ? emails : email ? [email] : [];
    return page.address.includes("/auth/audience") && wanted.length > 0 && wanted.every((e) => page.text.toLowerCase().includes(e.toLowerCase())) && !has(page, "Save");
  },
  patience: 90_000 + emails.length * 15_000,
});
const CLIENT: Step = {
  id: "client",
  url: (project) => `${CONSOLE}/auth/clients/create?hl=en&project=${project}`,
  goal: "Créer un client OAuth de type « Desktop app » nommé « Open-Pokko » (cocher « Use this client for an AI-powered agent » si la case existe), et laisser affichés son Client ID et son Client secret.",
  moves: [click("liste", /application type/i), click("choix", /^desktop app$/i), write(/^name/i), click("case", /ai-powered agent/i), click("bouton", /^create$/i)],
  done: () => false,
};

// Le client des liens : Google renvoie la personne sur Open-Pokko, d'où qu'elle ouvre son lien. Sans lui, elle
// recopie une adresse : l'étape a une patience.
const webClient = (redirect: string): Step => ({
  id: "web-client",
  url: (project) => `${CONSOLE}/auth/clients/create?hl=en&project=${project}`,
  goal: `Créer un client OAuth de type « Web application » nommé « Open-Pokko liens ». Dans « Authorized redirect URIs » (pas « JavaScript origins »), « Add URI », écrire ${redirect}, puis « Create ». Laisser affichés son Client ID et son Client secret.`,
  moves: [
    click("liste", /application type/i),
    click("choix", /^web application$/i),
    fill(/^name/i, "Open-Pokko liens"),
    // Deux boutons « Add URI » : les origines d'abord, les adresses de retour ensuite.
    { ...click("bouton", /add uri/i), last: true },
    { ...fill(/^uris?\b/i, redirect), last: true },
    click("bouton", /^create$/i),
  ],
  done: () => false,
  patience: 2 * 60_000,
});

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

export const googleApp = (userId: number): GoogleApp | null => {
  const value = getSetting(`google_app_${userId}`, null);
  return value ? JSON.parse(decrypt(value)) : null;
};

const saveApp = (userId: number, app: GoogleApp) => setSetting(`google_app_${userId}`, encrypt(JSON.stringify(app)));

// Les services à brancher : un seul, ou « google » pour toute la suite (plus ceux déjà branchés, mis à niveau).
export function googleServices(userId: number, wanted: string) {
  if (wanted !== "google") return [wanted];
  const connected = listConnectors(userId).map((c) => c.catalog).filter((c) => Object.hasOwn(GOOGLE, c));
  return [...new Set([...GOOGLE_SUITE, ...connected])];
}

// `links` : préparer seulement l'application pour ces adresses. L'autorisation se fera par un lien, ailleurs (google-accounts.ts).
export async function connectGoogle(userId: number, config: any, wanted: string | string[], address = "", progress?: (view: any) => void, password = "", links?: { emails: string[]; redirect: string }) {
  let app = googleApp(userId);
  // Pour des liens, une API déjà utilisée par un autre compte est déjà activée.
  const used = new Set(links && app ? googleAccounts(userId).map((a) => a.service) : []);
  const ids = (Array.isArray(wanted) ? wanted : googleServices(userId, wanted)).filter((id) => !used.has(id));
  const services = ids.map((id) => GOOGLE[id]);
  const enter = !links || !app || (!app.open && links.emails.some((e) => !app!.testers?.includes(e)));
  const web = !!links?.redirect && app?.web?.redirect !== links.redirect;
  // Tout est prêt depuis la dernière fois : aucun navigateur à ouvrir.
  if (links && app && !ids.length && !enter && !web) return "";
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
      if (step.patience && Date.now() - started > (step.patience * lookMs()) / 2000) {
        note("  pas réussi, on passe au plan B");
        return false;
      }
      await sleep(lookMs());
      const page = await read();
      if (!page) continue;
      page.address ||= page.url;
      project = page.address.match(/[?&]project=([a-z0-9-]+)/i)?.[1] ?? project;
      if (step.id === "client" || step.id === "web-client") {
        // Pas ceux du client précédent, dont la fenêtre peut être encore ouverte.
        const fresh = (pattern: RegExp, old: (string | undefined)[]) => (page.values ?? []).map((v: string) => String(v).match(pattern)?.[0]).find((v: string | undefined) => v && !old.includes(v));
        found.id = fresh(CLIENT_ID, [app?.clientId, app?.web?.clientId]) ?? found.id;
        found.secret = fresh(CLIENT_SECRET, [app?.clientSecret, app?.web?.clientSecret]) ?? found.secret;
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
        const matching = (m: RegExpMatchArray) => m[2] === move.kind && move.name.test(m[3]);
        const element = move.last ? elements.findLast(matching) : elements.find(matching);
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
  const access: Pick<GoogleApp, "open" | "testers"> = { open: app?.open, testers: app?.testers };
  const openAccess = async (number: string) => {
    if (await walk(PUBLISH, number)) return void (access.open = true);
    const emails = (links?.emails ?? []).filter((e) => !access.testers?.includes(e));
    if (await walk(tester(emails), number)) access.testers = [...new Set([...(access.testers ?? []), ...emails])];
  };
  // Le serveur MCP officiel de Google est un service à part. S'il refuse de s'activer, tant pis :
  // le Pok passera par l'API.
  const apis = [...new Set(services.map((s) => s.api))];
  const mcps = [...new Set(services.map((s) => s.mcpApi))].filter((api) => !apis.includes(api));
  const enables = [...(services.some((s) => s.billing) ? [BILLING] : []), ...apis.map((api) => enable(api)), ...mcps.map((api) => enable(api, 60_000)), ...(ids.includes("google-chat") ? [CHAT_APP] : [])];
  // Un ancien client, créé avant les serveurs MCP : on en crée un nouveau dans le même projet.
  const steps = !app ? [...(started ? [] : [PROJECT]), ...enables, CONSENT, BRANDING, PUBLISH, CLIENT] : [...enables, ...(links && enter ? [PUBLISH] : []), ...(app.agent ? [] : [CLIENT])];
  const WEB = web ? webClient(links!.redirect) : null;
  for (const [i, step] of steps.entries()) {
    const number = `${i + 1} sur ${steps.length + (links ? (WEB ? 1 : 0) : 1)}`;
    if (step === PUBLISH) await openAccess(number);
    else await walk(step, number);
    if (step === PROJECT && project) setSetting(`google_project_${userId}`, project);
  }
  if (!app?.agent) {
    app = { ...app, clientId: found.id!, clientSecret: found.secret!, project, agent: true };
  }
  // Gardée pour les prochains services et les prochains comptes : plus qu'à activer l'API et autoriser.
  app = { ...app, ...access };
  saveApp(userId, app);
  if (links) {
    if (WEB) {
      found.id = found.secret = undefined;
      if (await walk(WEB, `${steps.length + 1} sur ${steps.length + 1}`)) saveApp(userId, { ...app, web: { clientId: found.id!, clientSecret: found.secret!, redirect: links.redirect } });
    }
    return "";
  }

  // L'autorisation, que seul l'utilisateur peut donner.
  const state = randomBytes(16).toString("hex");
  const verifier = randomBytes(32).toString("base64url");
  const query = new URLSearchParams({
    client_id: app.clientId,
    redirect_uri: LOOPBACK,
    response_type: "code",
    scope: [...new Set([...APP_SCOPES, ...services.flatMap((s) => s.scope.split(" "))])].join(" "),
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
    if (address.href.startsWith(LOOPBACK) && address.searchParams.get("state") === state) {
      const code = address.searchParams.get("code");
      if (!code) throw new Error("Autorisation refusée.");
      const token = await exchange({ grant_type: "authorization_code", code, client_id: app.clientId, client_secret: app.clientSecret, redirect_uri: LOOPBACK, code_verifier: verifier });
      await learnGoogleAccounts(userId);
      const done = attachGoogle(userId, ids, token, { email: emailOf(token), project: app.project, clientId: app.clientId, clientSecret: app.clientSecret });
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
