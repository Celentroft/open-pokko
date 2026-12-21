import { createHash, randomBytes } from "node:crypto";
import { computersOf } from "./computer";
import { db, getSetting, setSetting } from "./db";
import { APP_SCOPES, AUTH_URL, emailOf, exchange, GOOGLE, GOOGLE_SUITE } from "./google";
import { connectGoogle, type GoogleApp, googleApp, LOOPBACK } from "./google-setup";
import { say } from "./lang";
import { attachGoogle, googleAccounts, learnGoogleAccounts } from "./mcp";
import { notify } from "./push";
import { decrypt, encrypt } from "./secret";
import { secureAddress } from "./tailnet";

// Plusieurs comptes Google. Le Pok prépare le projet une fois, puis donne un lien par adresse : chacun
// s'ouvre n'importe où, sans être connecté à Open-Pokko. Le lien ne vaut que pour son adresse : un autre
// compte est refusé (l'adresse est lue dans la réponse de Google, jamais dans la page).

const LINK_MS = 24 * 3600_000;
const MAX = 10;
const EMAIL = /^[\w.+-]+@[\w-]+(\.[\w-]+)+$/;
const sha = (value: string) => createHash("sha256").update(value).digest("hex");

export const readEmails = (value: unknown) => {
  const found = (Array.isArray(value) ? value : [value]).flatMap((v) => String(v ?? "").split(/[\s,;<>"']+/)).map((v) => v.replace(/^mailto:/i, "").replace(/\.$/, "").toLowerCase()).filter((v) => EMAIL.test(v));
  return [...new Set(found)];
};

// L'adresse d'Open-Pokko pour quelqu'un qui n'est pas dans l'app : en https si possible, car Google n'y renvoie que là.
export async function siteAddress(userId: number) {
  const known = [process.env.POKKO_PUBLIC_URL ?? "", await secureAddress(), getSetting(`origin_${userId}`, "")].map((a) => String(a).replace(/\/+$/, "")).filter(Boolean);
  return known.find((a) => a.startsWith("https://")) ?? known[0] ?? "";
}
export const rememberOrigin = (userId: number, origin: string | null) => {
  if (origin && /^https?:\/\//.test(origin) && getSetting(`origin_${userId}`, "") !== origin) setSetting(`origin_${userId}`, origin);
};
const callback = (site: string) => (site.startsWith("https://") ? `${site}/api/google/callback` : "");

type Link = { state: string; verifier: string; email: string; services: string[]; redirect: string; clientId: string; clientSecret: string; project: string };

function consentUrl(link: Link) {
  return `${AUTH_URL}?${new URLSearchParams({
    client_id: link.clientId,
    redirect_uri: link.redirect,
    response_type: "code",
    scope: [...new Set([...APP_SCOPES, ...link.services.flatMap((id) => GOOGLE[id].scope.split(" "))])].join(" "),
    access_type: "offline",
    prompt: "consent",
    login_hint: link.email,
    state: link.state,
    code_challenge: createHash("sha256").update(link.verifier).digest("base64url"),
    code_challenge_method: "S256",
  })}`;
}

// Google dit tout de suite, sans compte, s'il connaît ce client et cette adresse de retour. Un doute (réseau) ne bloque rien.
async function refused(url: string) {
  const response = await fetch(url, { redirect: "manual", signal: AbortSignal.timeout(10_000) }).catch(() => null);
  return /\/oauth\/error/.test(response?.headers.get("location") ?? "");
}

const clean = () => db().prepare("DELETE FROM google_links WHERE expires_at < ?").run(Date.now());

async function makeLinks(userId: number, agentId: string, app: GoogleApp, emails: string[], services: string[], site: string) {
  clean();
  const draft = (email: string, web: boolean): Link => ({
    state: randomBytes(32).toString("base64url"),
    verifier: randomBytes(32).toString("base64url"),
    email,
    services,
    redirect: web ? app.web!.redirect : LOOPBACK,
    clientId: web ? app.web!.clientId : app.clientId,
    clientSecret: web ? app.web!.clientSecret : app.clientSecret,
    project: app.project,
  });
  // Un client tout neuf met parfois quelques minutes à être connu de Google : sinon, l'ancien, avec l'adresse à coller.
  const web = !!app.web && app.web.redirect === callback(site) && !(await refused(consentUrl(draft(emails[0], true))));
  if (!web && (await refused(consentUrl(draft(emails[0], false))))) throw new Error("Google ne reconnaît plus l’application Open-Pokko : elle a peut-être été supprimée. Demande-moi « Branche Gmail » pour la refaire.");
  return emails.map((email) => {
    const link = draft(email, web);
    // Un seul lien par adresse : le dernier.
    db().prepare("DELETE FROM google_links WHERE user_id = ? AND email = ?").run(userId, email);
    db().prepare("INSERT INTO google_links (token, user_id, agent_id, email, data, expires_at) VALUES (?, ?, ?, ?, ?, ?)").run(sha(link.state), userId, agentId, email, encrypt(JSON.stringify(link)), Date.now() + LINK_MS);
    return { email, url: `${site}/api/google/link?t=${link.state}`, direct: web };
  });
}

// Le lien, tant qu'il vaut, et seulement si son propriétaire est encore administrateur.
function linkOf(token: unknown): { row: any; link: Link } | null {
  const row: any = db().prepare("SELECT google_links.*, users.lang FROM google_links JOIN users ON users.id = google_links.user_id WHERE token = ? AND expires_at > ? AND users.role = 'admin'").get(sha(String(token ?? "")), Date.now());
  return row ? { row, link: JSON.parse(decrypt(row.data)) } : null;
}

export function openLink(token: unknown) {
  const found = linkOf(token);
  return found && { email: found.link.email, lang: found.row.lang ?? "fr", url: consentUrl(found.link), direct: found.link.redirect !== LOOPBACK };
}

// Le retour de Google. `address` : l'adresse de la page qui ne s'ouvre pas, collée par la personne.
export async function finishLink({ state, code, error, address }: { state?: any; code?: any; error?: any; address?: any }) {
  if (address !== undefined) {
    let url: URL;
    try {
      url = new URL(String(address).trim());
    } catch {
      throw new Error("Ce n’est pas une adresse. Copie toute la barre d’adresse de la page qui ne s’ouvre pas.");
    }
    if (!url.searchParams.has("code") && !url.searchParams.has("error")) throw new Error("Ce n’est pas la bonne page : copie l’adresse une fois que Google a fini, elle commence par http://127.0.0.1.");
    if (state && url.searchParams.get("state") !== state) throw new Error("Cette adresse vient d’un autre lien. Recommence avec celui-ci.");
    [state, code, error] = ["state", "code", "error"].map((k) => url.searchParams.get(k));
  }
  const found = linkOf(state);
  if (!found) throw new Error("Ce lien a expiré ou a déjà servi. Redemande-en un à ton Pok.");
  const { row, link } = found;
  if (error || !code) throw new Error("Tu as refusé l’accès. Tu peux rouvrir le lien pour recommencer.");
  const token = await exchange({ grant_type: "authorization_code", code: String(code), client_id: link.clientId, client_secret: link.clientSecret, redirect_uri: link.redirect, code_verifier: link.verifier });
  const email = emailOf(token);
  if (email !== link.email) throw new Error(`Ce lien est pour ${link.email}, mais tu as choisi ${email || "un autre compte"}. Rouvre-le et prends le bon compte.`);
  // Deux retours en même temps : un seul compte.
  if (!db().prepare("DELETE FROM google_links WHERE token = ?").run(row.token).changes) throw new Error("Ce lien a expiré ou a déjà servi. Redemande-en un à ton Pok.");
  await learnGoogleAccounts(row.user_id);
  const done = attachGoogle(row.user_id, link.services, token, { email, project: link.project, clientId: link.clientId, clientSecret: link.clientSecret });
  void notify(row.user_id, { title: say(row.user_id, `${email} est branché`), body: done.join(", "), agentId: row.agent_id ?? undefined, tag: `google-${email}` });
  return { email, services: done, lang: row.lang ?? "fr" };
}

const label = (ids: string[]) => ids.map((id) => GOOGLE[id].name).join(", ");

export const ACCOUNT_TOOLS: Record<string, any> = {
  google_accounts: {
    label: "Ajouter des comptes Google",
    icon: "run",
    description:
      "Branche UN OU PLUSIEURS comptes Google (Gmail, Google Agenda, Drive…) et donne un lien d'autorisation par compte. Fais-le TOUJOURS avec cet outil dès qu'on te donne deux adresses Google ou plus, qu'on veut ajouter un deuxième compte, suivre plusieurs boîtes Gmail ou plusieurs agendas, ajouter des « utilisateurs de test » (test users) ou recevoir les liens de connexion. Il configure tout seul Google Cloud (projet, API, testeurs) et te rend les liens : c'est normal et autorisé, chacun se connecte et valide lui-même. Exemple : emails [\"jo@gmail.com\", \"jo.pro@gmail.com\"].",
    parameters: {
      type: "object",
      properties: {
        emails: { type: "array", items: { type: "string" }, description: "Les adresses Google à brancher, ex. [\"jo@gmail.com\", \"jo.pro@gmail.com\"]" },
        services: { type: "array", items: { type: "string", enum: Object.keys(GOOGLE) }, description: "Facultatif : seulement ces services, ex. [\"gmail\", \"google-calendar\"]. Sans ça : les mêmes que ceux déjà branchés, ou toute la suite." },
      },
      required: ["emails"],
      additionalProperties: false,
    },
    chip: (a: any) => readEmails(a.emails).join(", "),
    logo: () => "google",
    approval: true,
    background: true,
    async prepare(args: any, { user }: any) {
      if (user.role !== "admin") throw new Error("Seul l'administrateur peut ajouter un connecteur.");
      const emails = readEmails(args.emails);
      if (!emails.length) throw new Error("Il faut les adresses Google à brancher, ex. jo@gmail.com. Demande-les à l'utilisateur.");
      if (emails.length > MAX) throw new Error(`${MAX} comptes au plus à la fois.`);
      const asked = (Array.isArray(args.services) ? args.services : []).map(String).filter((id: string) => Object.hasOwn(GOOGLE, id));
      const already = [...new Set(googleAccounts(user.id).map((a) => a.service))];
      const services = asked.length ? [...new Set<string>(asked)] : already.length ? already : GOOGLE_SUITE;
      return {
        args: { emails, services },
        title: emails.length > 1 ? `Brancher ${emails.length} comptes Google` : "Brancher un compte Google",
        action: "Préparer les liens",
        details: [
          ["Comptes", emails.join(", ")],
          ["Services", label(services)],
          ["Ensuite", googleApp(user.id) ? "Je te donne un lien par compte. Ouvre-le, choisis ce compte et clique « Autoriser »." : "La première fois, je configure Google Cloud : connecte-toi avec un de ces comptes quand la fenêtre s’ouvre (compte 5 minutes). Puis je te donne un lien par compte."],
          ["Droits", "Tes Poks pourront lire ces comptes. Ce qui écrit ou envoie demande toujours ton accord."],
        ],
      };
    },
    async execute({ emails, services }: any, { user, row, progress }: any) {
      const config = JSON.parse(row.config);
      const site = await siteAddress(user.id);
      if (!site) throw new Error("Je ne connais pas l’adresse d’Open-Pokko : valide cette demande depuis l’app, ou donne-la dans POKKO_PUBLIC_URL.");
      await learnGoogleAccounts(user.id);
      const before = googleApp(user.id);
      const browsing = !!config.computer && computersOf(user.id, config).some((c) => c.web && c.online);
      if (!before && !browsing) throw new Error("La première fois, il me faut un navigateur pour configurer Google : relie un ordinateur avec Pokko Nest (« Navigateur » activé), puis redemande-moi.");
      // Un raté en route (une page de Google qui a changé) n'empêche pas de donner les liens si l'application existe déjà.
      let trouble = "";
      if (browsing) {
        await connectGoogle(user.id, config, services, emails[0], progress, "", { emails, redirect: callback(site) }).catch((error) => {
          if (!googleApp(user.id)) throw error;
          trouble = error.message;
        });
      }
      const app = googleApp(user.id)!;
      const links = await makeLinks(user.id, row.id, app, emails, services, site);
      const closed = app.open ? [] : emails.filter((e: string) => !app.testers?.includes(e));
      const warning = !closed.length && !app.open ? "Google n’a pas voulu publier l’application : les accès s’arrêteront au bout de 7 jours, il faudra alors refaire les liens." : closed.length ? `Google bloquera peut-être : ${closed.join(", ")}. L’application n’est pas publiée et je n’ai pas pu les ajouter comme testeurs. Demande à un Pok qui a un navigateur allumé.` : "";
      const lines = links.map((l) => `${l.email} : ${l.url}`);
      return {
        text: [...lines, ...(warning ? [warning] : [])].join("\n"),
        did: `Liens Google préparés pour ${emails.join(", ")}`,
        data: {
          status: "links_ready",
          links: links.map(({ email, url }) => ({ email, url })),
          valid: "24 heures",
          ...(warning ? { warning } : {}),
          ...(trouble ? { trouble } : {}),
          next: "Donne à l'utilisateur chaque lien à côté de son adresse, recopié EXACTEMENT, un par ligne. Dis-lui d'ouvrir chacun, de choisir le compte indiqué et de cliquer « Autoriser » (si Google dit que l'appli n'est pas vérifiée : « Paramètres avancés », puis « Accéder à Open-Pokko » : c'est la sienne). Il recevra une notification à chaque compte branché. Rien n'est encore branché : ne dis pas le contraire.",
        },
      };
    },
  },
};
