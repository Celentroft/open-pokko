import { pick } from "./computer";
import { db } from "./db";
import { send } from "./devices";

// Les parcours dans le navigateur que le code mène lui-même, sans compter sur le modèle :
// attendre que l'utilisateur se connecte, et aller chercher la clé d'un service.

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const LOGIN_MS = 5 * 60_000;

// Une lecture discrète : sans capture, sans ligne dans le journal de l'ordinateur.
async function glance(computerId: string, by: string, find = "") {
  const page = await send(computerId, { kind: "web_read", args: { quiet: true, find }, by }, 20_000);
  if (page.error) throw new Error(page.error);
  return page;
}

// Pendant qu'un Pok attend l'utilisateur devant une page de connexion : dès qu'elle a disparu,
// on reprend sans qu'il ait à cliquer sur « C'est fait ».
// `accept` valide la demande à la place de l'utilisateur.
export async function resumeAfterLogin(user: any, config: any, approvalId: string, stopped: () => boolean, accept: () => Promise<unknown>) {
  const pending = () => !stopped() && db().prepare("SELECT status FROM approvals WHERE id = ?").get(approvalId)?.status === "pending";
  try {
    const computer = pick(user.id, config, undefined, "web");
    if (!(await glance(computer.id, config.name)).login) return;
    let gone = 0;
    for (const end = Date.now() + LOGIN_MS; Date.now() < end && pending(); ) {
      await sleep(2500);
      // Pendant un changement de page, la lecture peut échouer : on réessaie.
      const page = await glance(computer.id, config.name).catch(() => null);
      gone = page && !page.login && !page.captcha ? gone + 1 : 0;
      // Deux fois de suite : la connexion est bien terminée.
      if (gone >= 2 && pending()) return await accept();
    }
  } catch {
    // Le bouton « C'est fait » reste là.
  }
}

type Service = { url: () => string; host: string; key: RegExp; button?: string; todo: string; rights: string };

// Les services dont on sait aller chercher la clé. `button` : celui qui la crée, quand la page est
// déjà préremplie ; sinon l'utilisateur la crée et on la ramasse dès qu'elle s'affiche.
export const SERVICES: Record<string, Service> = {
  github: {
    url: () => `https://github.com/settings/tokens/new?description=${encodeURIComponent(`Open-Pokko ${new Date().toISOString().slice(0, 16)}`)}&scopes=repo,read:org`,
    host: "github.com",
    key: /\b(ghp_[A-Za-z0-9]{30,}|github_pat_\w{20,})/,
    button: "Generate token",
    todo: "Connecte-toi à GitHub si on te le demande. Je crée la clé et je la branche tout seul.",
    rights: "Tes dépôts (lecture et écriture) et ton organisation (lecture). Révocable sur GitHub.",
  },
  notion: {
    url: () => "https://www.notion.so/profile/integrations",
    host: "notion.so",
    key: /\b(ntn_[A-Za-z0-9]{30,}|secret_[A-Za-z0-9]{40,})/,
    todo: "Connecte-toi, crée une intégration et affiche son secret : je le récupère dès qu’il apparaît.",
    rights: "Ceux que tu donnes à l’intégration.",
  },
  linear: {
    url: () => "https://linear.app/settings/account/security",
    host: "linear.app",
    key: /\blin_api_[A-Za-z0-9]{30,}/,
    todo: "Connecte-toi et crée une clé d’API : je la récupère dès qu’elle apparaît.",
    rights: "Ceux que tu choisis en créant la clé.",
  },
  "brave-search": {
    url: () => "https://api-dashboard.search.brave.com/app/keys",
    host: "api-dashboard.search.brave.com",
    key: /\bBSA[\w-]{25,}/,
    todo: "Connecte-toi et affiche ta clé : je la récupère dès qu’elle apparaît.",
    rights: "Recherche web.",
  },
};

const NAMES: Record<string, string> = {
  // Toute la suite, ou la mise à jour des services déjà branchés.
  google: "(?:tout google|toute la suite google|tous (?:mes|les) services google|(?:mes|les) services google|google workspace|(?:mes |les )?connexions google)",
  github: "git ?hub",
  notion: "notion",
  linear: "linear",
  "brave-search": "brave",
  "google-calendar": "(?:google ?(?:calendar|agenda|calendrier)|(?:calendar|agenda|calendrier) google)",
  gmail: "g ?mail",
  "google-drive": "(?:google ?drive|drive google)",
  "google-docs": "(?:google ?docs?|docs google)",
  "google-sheets": "(?:google ?sheets?|sheets google)",
  "google-slides": "(?:google ?slides?|slides google)",
  "google-tasks": "(?:google ?tasks?|tasks google|google ?t[âa]ches)",
  "google-chat": "(?:google ?chat|chat google)",
  "google-contacts": "(?:google ?contacts?|contacts google)",
  "google-maps": "(?:google ?maps|maps google)",
  "google-classroom": "(?:google ?classroom|classroom)",
  "google-bigquery": "(?:(?:google )?big ?query)",
};

// « Branche-moi GitHub », « fais-toi un MCP pour mes repos GitHub » : le service que l'utilisateur
// demande de brancher, s'il y en a un. Les petits modèles ne comprennent pas toujours, le code si.
export function wantedService(text: string) {
  const said = String(text ?? "").toLowerCase();
  for (const [id, name] of Object.entries(NAMES)) {
    if (!new RegExp(`(?<![\\p{L}])${name}(?![\\p{L}])`, "u").test(said)) continue;
    // « MCP » ou « connecteur » n'importe où, ou « branche… <service> » dans la même phrase.
    const verb = new RegExp(`(?<![\\p{L}])(connect(?:e[rz]?)?|branche[rz]?|relie[rz]?|configure[rz]?|link|plug in|set up|mets? à jour|mettre à jour|update|upgrade)(?![\\p{L}])[^.!?\\n]{0,40}${name}`, "u");
    if (/(?<![\p{L}])(mcps?|connecteurs?)(?![\p{L}])/u.test(said) || verb.test(said)) return id;
  }
  return null;
}

// « Branche jo@gmail.com et pro@gmail.com à Gmail », « ajoute ces comptes en test users » : les adresses Google à
// brancher. Une seule ne suffit pas à le savoir, sauf si on parle d'un compte de plus.
export function wantedGoogleAccounts(text: string): string[] {
  const said = String(text ?? "");
  const emails = [...new Set((said.match(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g) ?? []).map((e) => e.toLowerCase()))];
  const rest = said.replace(/\S+@\S+/g, " ").toLowerCase();
  if (!emails.length || emails.length > 10) return [];
  const word = (list: string) => new RegExp(`(?<![\\p{L}])(?:${list})(?![\\p{L}])`, "u").test(rest);
  const google = word("google|g ?mail|agendas?|drive") || emails.every((e) => /@(gmail|googlemail)\.com$/.test(e));
  const plug = word("connecte[rz]?|connect|branche[rz]?|relie[rz]?|configure[rz]?|link|set up|suis|suivre|track(?:e[rz]?)?|surveille[rz]?");
  const add = word("ajoute[rz]?|add");
  if (word("test ?users?|utilisateurs? (?:de )?tests?|testeurs?")) return google || plug || add ? emails : [];
  const more = emails.length > 1 || word("aussi|autre|deuxième|second|another|also|too");
  // « Ajoute jo@gmail.com à la réunion » : des invités, pas des comptes.
  return google && more && (plug || (add && word("comptes?|accounts?"))) ? emails : [];
}

// Ouvre le service, attend ce qu'il faut, et renvoie la clé. Elle ne passe jamais par le modèle.
export async function fetchKey(userId: number, config: any, service: Service, progress?: (view: any) => void) {
  const computer = pick(userId, config, undefined, "web");
  const job = async (kind: string, args: any = {}) => {
    // `approved` : l'utilisateur vient d'accepter ce parcours.
    const result = await send(computer.id, { kind, args, approved: true, by: config.name }, 60_000);
    if (result.error) throw new Error(result.error);
    return result;
  };
  const start = service.url();
  progress?.({ label: `J'ouvre ${service.host}` });
  await job("web_open", { url: start });
  await job("web_show");
  let created = false;
  let told = false;
  let reopened = 0;
  for (const end = Date.now() + LOGIN_MS; Date.now() < end; ) {
    await sleep(2000);
    let page: any;
    try {
      page = await glance(computer.id, config.name);
    } catch (error) {
      if (/fermé|connecté|désactivé|pause/.test(error.message)) throw error;
      continue;
    }
    const url = new URL(page.url);
    // Une clé n'est prise que sur le site du service.
    if (url.hostname !== service.host && !url.hostname.endsWith(`.${service.host}`)) continue;
    const key = (page.values ?? []).join(" ").match(service.key)?.[0];
    if (key) return key;
    if ((page.login || page.captcha) && !told) {
      told = true;
      progress?.({ label: `À toi : connecte-toi sur ${service.host} dans la fenêtre ouverte sur ${computer.name}. Je reprends tout seul après` });
    }
    if (page.login || page.captcha || !service.button || created) continue;
    // Après la connexion, certains sites renvoient à l'accueil : on retourne à la bonne page.
    if (url.pathname !== new URL(start).pathname) {
      if (reopened++ < 2) await job("web_open", { url: start });
      continue;
    }
    const found = await glance(computer.id, config.name, service.button);
    const ref = found.elements?.find((e: string) => e.includes(`bouton « ${service.button} »`))?.match(/^\[(\d+)\]/)?.[1];
    if (ref) {
      progress?.({ label: `Je crée la clé sur ${service.host}` });
      await job("web_click", { ref: Number(ref) });
      created = true;
    }
  }
  throw new Error("Je n’ai pas vu la clé au bout de 5 minutes. Redemande-moi quand tu es prêt.");
}
