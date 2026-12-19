import { lint, type Catalog, type Entry, MAX_CATALOG, MAX_SHOT, type PokApp } from "@/lib/pokapp";
import { catalogOf, digest, readSealed, signerOf } from "@/lib/pokapp-node";
import keys from "./catalog-keys.json";
import { getSetting, setSetting } from "./db";
import { type listMiniApps, mine, MiniAppError, type Origin, upgradeApp, version } from "./mini-apps";
import { installApp, openPokApp, originOf, wordsOf } from "./pokapp-file";

// Le catalogue des mini-apps : des apps faites par d'autres, publiées par le dépôt open-pokko/mini-apps. Contrairement aux Poks du
// Shop, ce sont des programmes. On ne croit que ce que notre clé a signé : la signature du catalogue, puis l'empreinte de
// chaque fichier, puis son contenu. Au moindre doute, rien ne s'installe. Et une fois installée, une app reste dans la cage.

const HOME = "https://open-pokko.github.io/mini-apps/catalog.json";
export const APPS_URL = () => process.env.POKKO_APPS_URL || HOME;
// La clé d'un autre catalogue, choisi par l'admin. Sans elle, ce catalogue s'ouvre quand même, et l'écran dit qu'il n'est pas signé.
const adminKey = () => process.env.POKKO_APPS_KEY || "";
// Nos clés publiques (npm run keygen, dans le dépôt du catalogue). Plusieurs : le temps d'en changer.
const ours: string[] = keys;

const TTL = 10 * 60_000;
const DAY = 864e5;
const MAX_HELD = 24 * 1024 * 1024;

type Signer = "official" | "admin" | null;
type Shelf = { url: string; at: number; signer: Signer; catalog: Catalog };
type Kept = { url: string; at: number; signer: Signer; text: string; seen: Record<string, number> };
type Memory = { url: string; shelf: Shelf | null; asked: number; tried: number; files: Map<string, Buffer> };
const memory = (): Memory => ((globalThis as any).__pokkoAppShop ??= { url: "", shelf: null, asked: 0, tried: 0, files: new Map() });

// ── Télécharger ──

class Unreachable extends MiniAppError {}

// Au plus `limit` octets, depuis cette adresse et aucune autre : une redirection est refusée.
async function download(url: URL, limit: number): Promise<Buffer> {
  const gone = () => new Unreachable("Le catalogue des mini-apps est injoignable. Réessaie dans un moment : tes apps marchent toujours.", 502);
  let response: Response;
  try {
    response = await fetch(url, { redirect: "manual", cache: "no-store", signal: AbortSignal.timeout(15_000) });
  } catch {
    throw gone();
  }
  if (response.status >= 300 && response.status < 400) throw new MiniAppError("Le catalogue renvoie vers une autre adresse : refusé.", 502);
  if (!response.ok || !response.body) throw gone();
  const parts: Uint8Array[] = [];
  let size = 0;
  try {
    for await (const part of response.body as any) {
      size += part.length;
      if (size > limit) break;
      parts.push(part);
    }
  } catch {
    throw gone();
  }
  if (size > limit) throw new MiniAppError("Un fichier du catalogue est plus gros que prévu : refusé.", 502);
  return Buffer.concat(parts);
}

// Un fichier du catalogue : à côté de lui, et tel que le catalogue l'annonce. Gardé en mémoire par son empreinte.
async function fetchFile(shelf: Shelf, file: string, sha256: string, limit: number): Promise<Buffer> {
  const { files } = memory();
  const known = files.get(sha256);
  if (known) return known;
  const url = new URL(file, shelf.url);
  const root = new URL(".", shelf.url);
  if (url.origin !== root.origin || !url.pathname.startsWith(root.pathname)) throw new MiniAppError("Le catalogue pointe vers un autre site : refusé.", 502);
  const bytes = await download(url, limit);
  if (digest(bytes) !== sha256) throw new MiniAppError("Ce fichier n’est pas celui que le catalogue annonce (empreinte différente) : refusé.", 502);
  files.set(sha256, bytes);
  let held = 0;
  for (const file of files.values()) held += file.length;
  for (const [key, file] of files) if (held > MAX_HELD) held -= files.delete(key) ? file.length : 0;
  return bytes;
}

// ── Le catalogue ──

// Qui a signé ce texte, et ce qu'il contient. Rien n'est lu avant d'avoir vérifié la signature.
function check(text: string, url: string): { signer: Signer; seen: string | null; catalog: Catalog } {
  const sealed = readSealed(text);
  if (!sealed) throw new MiniAppError("Le catalogue est illisible : refusé.", 502);
  const key = adminKey();
  const signer: Signer = signerOf(sealed, ours) ? "official" : key && signerOf(sealed, [key]) ? "admin" : null;
  if (!signer && (key || url === HOME)) throw new MiniAppError("La signature du catalogue n’est pas la bonne : refusé.", 502);
  const catalog = catalogOf(sealed);
  if (!catalog) throw new MiniAppError("Le catalogue est illisible : refusé.", 502);
  return { signer, seen: signer === "admin" ? key : signer, catalog };
}

// Le dernier catalogue vérifié, gardé pour les jours sans réseau.
function known(): Shelf | null {
  const m = memory();
  const url = APPS_URL();
  if (m.url === url) return m.shelf;
  Object.assign(m, { url, shelf: null, asked: 0 });
  const kept: Kept | null = getSetting("miniAppShop", null);
  if (kept?.url !== url) return null;
  try {
    const { signer, catalog } = check(kept.text, url);
    m.shelf = { url, at: kept.at, signer, catalog };
  } catch {} // sa clé n'est plus des nôtres
  return m.shelf;
}

async function refresh(): Promise<Shelf> {
  const m = memory();
  const url = APPS_URL();
  m.tried = Date.now();
  const text = (await download(new URL(url), MAX_CATALOG)).toString("utf8");
  const { signer, seen: who, catalog } = check(text, url);
  const now = Date.now();
  const kept: Kept | null = getSetting("miniAppShop", null);
  // Une copie du nôtre, à l'adresse choisie par l'admin, a pu être changée : sans signature, rien d'autre ne le dirait.
  if (!signer && kept?.url === url && kept.signer === "official") throw new MiniAppError("Ce catalogue était signé par Open-Pokko, il ne l’est plus : refusé.", 502);
  // Une vieille version garde une signature valable : seule sa date la trahit.
  const seen = kept?.seen ?? {};
  if (who && catalog.issued < (seen[who] ?? 0)) throw new MiniAppError("Ce catalogue est plus ancien que celui déjà reçu : refusé.", 502);
  if (catalog.expires < now) throw new MiniAppError("Ce catalogue est périmé : refusé. Si ça dure, vérifie la date du serveur.", 502);
  // Daté du futur, il ferait refuser tous les suivants.
  if (catalog.issued > now + DAY) throw new MiniAppError("Ce catalogue vient du futur : refusé. Vérifie la date du serveur.", 502);
  setSetting("miniAppShop", { url, at: now, signer, text, seen: who ? { ...seen, [who]: catalog.issued } : seen } satisfies Kept);
  Object.assign(m, { url, asked: now, shelf: { url, at: now, signer, catalog } });
  return m.shelf!;
}

// Le catalogue d'aujourd'hui. Pas de réseau : le dernier vérifié (`offline`). Un catalogue douteux, lui, n'est jamais remplacé en silence.
export async function openShelf(): Promise<Shelf & { offline: boolean }> {
  const before = known();
  if (before && Date.now() - memory().asked < TTL) return { ...before, offline: false };
  if (!ours.length && APPS_URL() === HOME) throw new MiniAppError("Le catalogue des mini-apps n’est pas encore ouvert.", 503);
  try {
    return { ...(await refresh()), offline: false };
  } catch (error) {
    if (error instanceof Unreachable && before) return { ...before, offline: true };
    throw error;
  }
}

// ── Les apps du catalogue ──

const shopOf = (shelf: Shelf) => (shelf.signer === "official" ? "official" : shelf.url);
const withdrawn = (catalog: Catalog, id: string, release: number) => catalog.withdrawn.find((w) => w.id === id && release <= w.release);

// Une fiche dans la langue de la personne. « Relue » ne vaut que chez nous : un autre catalogue peut écrire ce qu'il veut.
const cardOf = (entry: Entry, lang: string, signer: Signer) => {
  const { translations, lang: own, sha256, file, shots, ...card } = entry;
  const said = lang !== own ? translations?.[lang] : undefined;
  // Les numéros des deux captures à montrer : dans sa langue, sinon dans celle de l'app.
  const shown = [lang, own, undefined].map((l) => shots.flatMap((s, n) => (s.lang === l ? [n] : []))).find((found) => found.length) ?? [];
  return { ...card, ...wordsOf(entry, lang), changes: said ? said.changes : entry.changes, reviewed: signer === "official" && entry.reviewed, shots: shown.slice(0, 2) };
};

const onShelf = ({ catalog }: Shelf) => catalog.apps.filter((a) => !withdrawn(catalog, a.id, a.release));

export async function listShop(lang: string) {
  const shelf = await openShelf();
  return { signer: shelf.signer, shop: shopOf(shelf), host: new URL(shelf.url).host, offline: shelf.offline, at: shelf.at, apps: onShelf(shelf).map((a) => cardOf(a, lang, shelf.signer)) };
}

async function pick(id: string) {
  const shelf = await openShelf();
  const entry = onShelf(shelf).find((a) => a.id === id);
  if (!entry) throw new MiniAppError("Cette app n’est pas (ou plus) au catalogue.", 404);
  return { shelf, entry };
}

// Télécharge l'app, et vérifie son empreinte, son contenu, puis son code.
async function fetchApp(id: string) {
  const { shelf, entry } = await pick(id);
  const app = openPokApp(await fetchFile(shelf, entry.file, entry.sha256, entry.bytes));
  if (app.id !== entry.id || app.release !== entry.release || app.data) throw new MiniAppError("Cette app n’est pas celle que le catalogue annonce : refusée.", 502);
  const findings = lint(app.html);
  return { shelf, entry, app, findings, blocked: findings.some((f) => f.level === "block") };
}

export async function inspectShop(id: string, lang: string) {
  const { shelf, entry, app, findings, blocked } = await fetchApp(id);
  return { ...cardOf(entry, lang, shelf.signer), html: app.html, findings, blocked };
}

export async function shopShot(id: string, n: number) {
  const { shelf, entry } = await pick(id);
  const shot = entry.shots[n];
  if (!shot) throw new MiniAppError("Cette image n’existe pas.", 404);
  const bytes = await fetchFile(shelf, shot.file, shot.sha256, MAX_SHOT);
  if (bytes.readUInt32BE(0) !== 0x89504e47) throw new MiniAppError("Cette image n’en est pas une.", 502);
  return bytes;
}

// Peut-on mettre cette app à jour depuis ce catalogue ? Oui si elle en vient, et que son code n'a pas été changé ici.
const follows = (origin: Origin | null, shelf: Shelf) => origin?.from === "shop" && origin.shop === shopOf(shelf);

// `into` : une app à mettre à jour. Sinon elle arrive à part, à côté de celles qu'on a déjà.
export async function installFromShop(userId: number, id: string, into?: string) {
  const { shelf, entry, app, blocked } = await fetchApp(id);
  if (blocked) throw new MiniAppError("Le code de cette app ne passe pas le contrôle : je ne l’installe pas.");
  const origin = originOf(app as PokApp, { from: "shop", shop: shopOf(shelf) });
  if (!into) return { id: installApp(userId, app, origin) };
  const row = mine(userId, into);
  const from: Origin | null = row && JSON.parse(row.origin);
  if (!row || from?.id !== id || !follows(from, shelf)) throw new MiniAppError("Cette mini-app n’existe plus.", 404);
  const { release } = version(into);
  if (!release) throw new MiniAppError("Tu as changé cette app : je ne l’écrase pas. Installe la nouvelle version à côté.", 409);
  if (release >= entry.release) throw new MiniAppError("Cette app est déjà à jour.", 409);
  return { id: into, version: upgradeApp(row, app.html, origin) };
}

// Ce que le catalogue dit des apps installées, sans réseau : une mise à jour, ou un retrait pour danger.
export function withNews(apps: ReturnType<typeof listMiniApps>, lang: string) {
  if (!apps.some((a) => a.origin)) return apps;
  const shelf = known();
  // De temps en temps, on regarde s'il y a du neuf. Seulement pour qui s'est servi du catalogue.
  if (Date.now() - Math.max(shelf?.at ?? 0, memory().tried) > DAY / 2 && apps.some((a) => a.origin?.from === "shop")) void openShelf().catch(() => {});
  if (!shelf) return apps;
  return apps.map((app) => {
    const { origin, release } = app;
    const followed = follows(origin, shelf);
    if (!origin || (!followed && !(origin.from === "file" && shelf.signer === "official"))) return app;
    const danger = withdrawn(shelf.catalog, origin.id, release ?? origin.release);
    const entry = followed ? onShelf(shelf).find((a) => a.id === origin.id) : undefined;
    const update = entry && entry.release > (release ?? origin.release) ? { release: entry.release, changes: cardOf(entry, lang, shelf.signer).changes ?? "" } : undefined;
    return { ...app, ...(danger && { withdrawn: danger.translations?.[lang] ?? danger.reason }), ...(update && { update }) };
  });
}
