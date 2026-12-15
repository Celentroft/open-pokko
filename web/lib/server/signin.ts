import { googleSignIn, needsGoogleSignIn, perform, pick, settings } from "./computer";
import { send } from "./devices";
import { givenAccount } from "./handoff";
import { waitForCode } from "./mailbox";
import { ELEMENT } from "./web-memory";

// Se connecter à un site (Outlook, Microsoft 365, une école, Google…) avec l'adresse de l'utilisateur.
// Le serveur mène toute la connexion lui-même, pas à pas : un petit modèle n'a qu'un outil à appeler.
// Il tape l'adresse, clique « Suivant », montre le code à valider sur le téléphone, répond « Oui » à
// « Rester connecté ? », et attend. Le mot de passe, c'est l'utilisateur qui le tape, jamais le Pok.

const TOTAL_MS = 4 * 60_000;
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

// Les pages de connexion connues : y être, c'est ne pas être encore connecté.
// Les seules pages où l'on tape un mot de passe donné par l'utilisateur : celles des fournisseurs,
// ou celles du domaine de son adresse (le SSO de son école). Jamais une page quelconque.
const OFFICIAL_LOGIN = /^(login\.(microsoftonline|live|microsoft)\.com|account\.live\.com|accounts\.google\.com|[\w-]+\.okta\.com|[\w.-]*\.auth0\.com)$/i;
export const trustedLogin = (hostname: string, email: string) => {
  const domain = email.split("@")[1]?.toLowerCase() ?? "";
  const h = hostname.toLowerCase();
  return OFFICIAL_LOGIN.test(h) || (!!domain && (h === domain || h.endsWith(`.${domain}`)));
};
const LOGIN_HOST = /^(login\.(microsoftonline|live|microsoft)\.com|account\.live\.com|accounts\.google\.com|[\w-]+\.okta\.com|[\w.-]*\.auth0\.com)$|^(adfs|sso|cas|idp|auth|login|signin|connexion)[.-]/i;
const EMAIL_FIELD = /e-?mail|courriel|adresse|identifiant|user ?name|utilisateur|login|t[ée]l[ée]phone|phone|skype|compte|account/i;
const PASSWORD_FIELD = /password|mot de passe|passwd|passe|kennwort|contrase/i;
const NOT_LOGIN_FIELD = /search|recherche|newsletter/i;
// Un code reçu par mail : un champ « code », et une page qui parle de mail.
const CODE_FIELD = /code|otp|v[ée]rification|verification|pin|token|chiffres|digits/i;
const MAILED = /e-?mail|courriel|bo[iî]te|inbox|envoy|sent (to|you)|we sent|nous avons envoy|check your/i;
const NEXT = /^(next|suivant|continuer|continue|se connecter|sign in|log in|connexion|valider|submit|ok)$/i;
const STAY = /stay signed in|rester connecté|garder la session|ne plus afficher/i;
const YES = /^(yes|oui)$/i;
// Le nombre ou le code que l'utilisateur doit confirmer sur son téléphone.
const CODE_CONTEXT = /number|nombre|chiffre|code|approve|approuv|authenticator|téléphone|phone|valid|confirm/i;

type Page = { url: string; text: string; elements: string[]; login?: boolean; captcha?: boolean };

const host = (url: string) => {
  try {
    return new URL(url).hostname;
  } catch {
    return "";
  }
};
const place = (url: string) => {
  try {
    return `${new URL(url).hostname}${new URL(url).pathname}`;
  } catch {
    return url;
  }
};
const fields = (page: Page) => (page.elements ?? []).map((e) => e.match(ELEMENT)).filter(Boolean) as RegExpMatchArray[];

// Le code affiché : « Entrez le nombre affiché pour vous connecter. 42 », « Appuyez sur 42 », etc.
export function shownCode(text: string) {
  // Une page de validation est courte. Une boîte mail est longue, et pleine de chiffres et du mot « code ».
  if (text.length > 1500) return "";
  const tap = text.match(/\b(?:tap|appuyez sur|touchez|sélectionnez|select|choose|choisissez)\s+(\d{2,3})\b/i);
  if (tap) return tap[1];
  // Un nombre seul sur sa ligne, juste à côté d'une phrase qui parle de le valider.
  const lines = text.split("\n").map((l) => l.trim());
  const at = lines.findIndex((l, i) => /^\d{2,3}$/.test(l) && lines.slice(Math.max(0, i - 2), i + 3).some((near) => CODE_CONTEXT.test(near)));
  return at >= 0 ? lines[at] : "";
}

export const signedIn = (page: Page, start: string) =>
  !page.login && !page.captcha && !shownCode(page.text) && !LOGIN_HOST.test(host(page.url)) && !STAY.test(page.text) && !fields(page).some((m) => m[2] === "champ" && (PASSWORD_FIELD.test(m[3]) || (CODE_FIELD.test(m[3]) && !/search|recherch/i.test(m[3])))) && host(page.url) !== "" && (host(page.url) !== host(start) || !/login|signin|connexion|auth/i.test(page.url));

async function run(args: any, context: any) {
  const config = settings(context);
  const computer = pick(context.user.id, config, args.computer, "web");
  const given = givenAccount(context.user.id, context.row?.id);
  const email = String(args.email || given?.email || "").trim();
  // Le mot de passe donné en confiant la tâche, seulement pour cette adresse.
  const password = given && given.email.toLowerCase() === email.toLowerCase() ? given.password : "";
  let url = String(args.url ?? "").trim();
  if (!/^https?:\/\//.test(url)) url = `https://${url}`;
  const where = computer.burrow ? `sur le bureau de ${computer.name} (page Ordinateurs, « Ouvrir le bureau »)` : `dans la fenêtre ouverte sur ${computer.name}`;
  const tell = (label: string) => context.progress?.({ label, chip: host(url) });
  const job = async (kind: string, jobArgs: any, timeout = 60_000) => {
    const result = await send(computer.id, { kind, args: jobArgs, approved: true, by: config.name }, timeout);
    if (result.error) throw new Error(result.error);
    return result;
  };
  const read = () => job("web_read", { quiet: true }, 20_000).catch((error) => (/fermé|connecté|pause/.test(error.message) ? Promise.reject(error) : null));
  const finish = async (status: string, next: string) => {
    // La page telle qu'elle est, pour que le Pok enchaîne (et que l'utilisateur la voie).
    const { data, view } = await perform("web_read", { computer: computer.id }, { ...context, config }, true, "web").catch(() => ({ data: {}, view: undefined }));
    return { data: { status, next, ...data }, view, lines: [next] };
  };

  // Google refuse les navigateurs pilotés : une fenêtre ordinaire, où l'on tape l'adresse pour lui.
  async function google(target: string) {
    if (!computer.burrow) {
      tell(`Connecte-toi à Google dans la fenêtre ouverte sur ${computer.name}, puis ferme-la`);
      await googleSignIn(computer.id, config.name, target);
    } else {
      const login = `https://accounts.google.com/ServiceLogin?continue=${encodeURIComponent(target)}`;
      await job("web_signin", { url: login, email: /@/.test(email) ? email : "", ...(password && /@/.test(email) ? { password } : {}), wait: false }, 60_000);
      tell(`À toi : termine la connexion Google ${where} (mot de passe, validation sur ton téléphone), puis ferme la fenêtre`);
      const end = Date.now() + TOTAL_MS;
      let closed = false;
      while (!closed && Date.now() < end) closed = !!(await job("web_signin_wait", {}, 120_000)).closed;
      if (!closed) {
        await job("web_signin_wait", { close: true }, 30_000);
        return finish("waiting", `La connexion Google n'est pas finie. Dis à l'utilisateur de se connecter ${where}, de fermer la fenêtre, puis rappelle computer_web_signin.`);
      }
    }
    await job("web_open", { url: target });
    const page = await read();
    if (page && needsGoogleSignIn(page)) return finish("failed", "Google n'est toujours pas connecté. Dis-le à l'utilisateur et propose de réessayer.");
    return finish("connected", "Connecté. Continue la tâche demandée avec computer_web_read, computer_web_click…");
  }

  tell(`Ouverture de ${host(url)}`);
  let page = await job("web_open", { url });
  const typed = new Set<string>();
  const clicked = new Set<string>();
  let code = "";
  let asked = "";
  const started = Math.floor(Date.now() / 1000);
  // Une page de connexion vue en chemin. Sinon (déjà connecté), on attend que la page ne bouge plus.
  let sawLogin = false;
  let calm = 0;
  const end = Date.now() + TOTAL_MS;
  while (Date.now() < end) {
    if (page) {
      const here = place(page.url);
      if (needsGoogleSignIn(page) || (host(page.url) === "accounts.google.com" && page.login)) return google(url.includes("accounts.google.com") ? "https://myaccount.google.com/" : url);
      sawLogin ||= !!page.login || LOGIN_HOST.test(host(page.url)) || fields(page).some((m) => m[2] === "champ" && (PASSWORD_FIELD.test(m[3]) || EMAIL_FIELD.test(m[3])));
      calm = signedIn(page, url) ? calm + 1 : 0;
      if (calm >= (sawLogin ? 1 : 3)) return finish("connected", `Connecté à ${host(page.url)}. Continue la tâche demandée.`);
      if (page.captcha) {
        tell(`Prouve que tu es humain ${where}`);
        asked = "captcha";
      }
      const elements = fields(page);
      const shown = shownCode(page.text);
      const passwordField = elements.find((m) => m[2] === "champ" && PASSWORD_FIELD.test(m[3]));
      const address = elements.find((m) => m[2] === "champ" && EMAIL_FIELD.test(m[3]) && !NOT_LOGIN_FIELD.test(m[3]) && !PASSWORD_FIELD.test(m[3]) && !CODE_FIELD.test(m[3]));
      const account = email && elements.find((m) => m[2] !== "champ" && m[3].toLowerCase().includes(email.toLowerCase()));
      const next = elements.find((m) => m[2] === "bouton" && NEXT.test(m[3]));
      // « Entrez le code envoyé à votre e-mail » est un champ de code, pas d'adresse.
      const mailed = elements.find((m) => m[2] === "champ" && CODE_FIELD.test(m[3]) && !PASSWORD_FIELD.test(m[3]));
      if (shown && shown !== code) {
        code = shown;
        tell(`Valide la connexion sur ton téléphone : choisis ${code}`);
      } else if (STAY.test(page.text) && elements.some((m) => m[2] === "bouton" && YES.test(m[3]))) {
        // « Rester connecté ? » : oui, pour ne pas recommencer demain.
        const yes = elements.find((m) => m[2] === "bouton" && YES.test(m[3]));
        await job("web_click", { ref: Number(yes[1]) }).catch(() => null);
      } else if (address && email && !typed.has(here)) {
        // L'adresse d'abord : certaines pages (Microsoft) ont déjà un champ mot de passe caché.
        typed.add(here);
        tell(`J'écris ${email}`);
        await job("web_type", { ref: Number(address[1]), text: email, submit: true }).catch(() => null);
      } else if (mailed && MAILED.test(page.text) && !typed.has(`${here}#code`)) {
        // Le site a envoyé un code par mail : on va le chercher dans la boîte (Thunderbird), l'utilisateur n'a rien à faire.
        typed.add(`${here}#code`);
        const found = await waitForCode({ ...context, config }, { since: started - 120, seconds: 150, tell }).catch(() => null);
        if (found?.code) {
          tell(`Code trouvé dans ta boîte mail, je le tape`);
          await job("web_type", { ref: Number(mailed[1]), text: found.code, submit: true }).catch(() => null);
        } else if (found?.link) {
          await job("web_open", { url: found.link }).catch(() => null);
        } else {
          tell(`À toi : tape le code reçu par mail ${where}`);
          asked = here;
        }
      } else if (passwordField && !shown && password && trustedLogin(host(page.url), email) && !typed.has(`${here}#password`)) {
        // Le mot de passe que l'utilisateur a donné : tapé dans la page officielle, jamais montré au modèle.
        typed.add(`${here}#password`);
        tell(`Je tape ton mot de passe sur ${host(page.url)}`);
        await job("web_type", { ref: Number(passwordField[1]), text: password, submit: true }).catch(() => null);
      } else if (passwordField && !shown) {
        if (asked !== here) tell(`À toi : tape ton mot de passe ${where}. Je continue tout seul après`);
        asked = here;
        await job("web_show", {}).catch(() => null);
      } else if (account && !clicked.has(`${here}#account`)) {
        // « Choisir un compte » : le sien.
        clicked.add(`${here}#account`);
        await job("web_click", { ref: Number(account[1]) }).catch(() => null);
      } else if (next && typed.has(here) && !clicked.has(here)) {
        // L'adresse est tapée mais la page n'a pas bougé : « Suivant ».
        clicked.add(here);
        await job("web_click", { ref: Number(next[1]) }).catch(() => null);
      } else if (!email && address && asked !== here) {
        tell(`À toi : écris ton adresse ${where}`);
        asked = here;
      }
    }
    await sleep(2000);
    page = await read();
  }
  return finish(
    "waiting",
    code
      ? `L'utilisateur n'a pas encore validé le code ${code} sur son téléphone. Rappelle-le-lui, puis rappelle computer_web_signin quand il te dit que c'est fait.`
      : `La connexion n'est pas finie. Regarde la page, dis à l'utilisateur ce qu'il doit faire ${where}, puis rappelle computer_web_signin.`,
  );
}

export const SIGNIN_TOOLS: Record<string, any> = {
  computer_web_signin: {
    label: "Se connecter",
    icon: "run",
    description:
      "Connecte-toi à un site ou à une boîte mail (Outlook, Microsoft 365, compte d'école ou d'entreprise en SSO, Google…) dans ton navigateur, avec l'adresse e-mail de l'utilisateur. " +
      "Fais-le TOUJOURS avec cet outil, jamais à la main : il tape l'adresse, montre à l'utilisateur le code à valider sur son téléphone, attend qu'il ait fini (mot de passe compris, qu'il tape lui-même) et te rend la page une fois connecté. " +
      "Pour les mails Microsoft / Outlook / école : url https://outlook.office.com/mail/.",
    parameters: {
      type: "object",
      properties: {
        url: { type: "string", description: "Le site, ex. https://outlook.office.com/mail/ ou https://mail.google.com/" },
        email: { type: "string", description: "L'adresse e-mail de l'utilisateur pour ce compte" },
        computer: { type: "string", description: "Nom de l'ordinateur, s'il y en a plusieurs" },
      },
      required: ["url", "email"],
      additionalProperties: false,
    },
    chip: (a: any) => `${String(a.url ?? "").replace(/^https?:\/\//, "").split("/")[0]} · ${String(a.email ?? "")}`,
    // Sur un terrier (son bureau à lui), rien à valider. Sur le PC de l'utilisateur, il valide d'abord.
    approval: (args: any, context: any) => !pick(context.user.id, settings(context), args.computer, "web").burrow,
    prepare(args: any, context: any) {
      const computer = pick(context.user.id, settings(context), args.computer, "web");
      return { args: { ...args, computer: computer.id }, title: "Se connecter à ce site", action: "Autoriser", details: [["Ordinateur", computer.name], ["Site", String(args.url ?? "")], ["Adresse", String(args.email ?? "")]] };
    },
    run,
    async execute(args: any, context: any) {
      const { lines, data } = await run(args, context);
      return { text: lines[0], data };
    },
  },
};
