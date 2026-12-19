import { strToU8, zipSync } from "fflate";
import { glyphOf, isData, lint, MAX_HTML, type PokApp } from "@/lib/pokapp";
import { pack, Refused, unpack } from "@/lib/pokapp-node";
import type { Values } from "@/lib/mini-apps";
import { db } from "./db";
import { langOf } from "./lang";
import { addApp, listMiniApps, mine, MiniAppError, oneLine, type Origin, upgradeApp, version } from "./mini-apps";

// Un fichier .pokapp : une mini-app dans un seul fichier, pour la donner ou la garder. Sans les données de la personne, sauf si
// elle les demande. Le format, partagé avec le dépôt du catalogue, est dans lib/pokapp.ts ; docs/pokapp.md l'explique.

// Pourquoi un fichier est refusé, en une phrase.
const FAULTS = new Map(Object.entries({
  damaged: "Ce fichier est abîmé, ou n’est pas un .pokapp.",
  format: "Ce fichier est abîmé, ou n’est pas un .pokapp.",
  heavy: "Ce .pokapp est trop gros : je ne l’ouvre pas.",
  version: "Ce .pokapp vient d’une version plus récente : mets Open-Pokko à jour.",
}));
export function openPokApp(bytes: Buffer): PokApp {
  try {
    return unpack(bytes);
  } catch (error) {
    if (!(error instanceof Refused)) throw error;
    throw new MiniAppError(FAULTS.get(error.code) ?? `Ce .pokapp est mal fait (champ « ${error.code} ») : je ne l’ouvre pas.`);
  }
}

// Le nom et la description dans la langue de la personne, si l'auteur les a traduits.
export const wordsOf = (app: Pick<PokApp, "name" | "description" | "lang" | "translations">, lang: string) => (lang !== app.lang && app.translations?.[lang]) || { name: app.name, description: app.description };
export const originOf = (app: PokApp, from: Pick<Origin, "from" | "shop">): Origin => ({ ...from, id: app.id, release: app.release, name: app.name, description: app.description, author: app.author, lang: app.lang, ...(app.translations && { translations: app.translations }) });

const slug = (name: string) => name.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40).replace(/-+$/, "") || "mini-app";

// ── Emporter une app ──

// Installée et jamais changée ici : elle garde son numéro et son auteur. Changée, ou faite ici : c'est une autre app, la tienne.
export function exportMiniApp(userId: number, id: string, { data = false, author, description }: { data?: boolean; author?: string | null; description?: string | null } = {}) {
  const row = mine(userId, id);
  if (!row) return null;
  const last = version(id);
  const origin: Origin | null = last.release ? JSON.parse(row.origin) : null;
  if (last.html.length > MAX_HTML) throw new MiniAppError("Page trop longue (200 000 caractères au plus).");
  const values: Values = JSON.parse(row.data);
  if (data && !isData(values)) throw new MiniAppError("Les données de cette app sont trop lourdes pour un fichier.");
  const app: PokApp = {
    format: "pokapp",
    version: 1,
    ...(origin
      ? { id: origin.id, release: last.release, name: origin.name, description: origin.description, author: origin.author, lang: origin.lang, ...(origin.translations && { translations: origin.translations }) }
      : { id: row.id, release: last.n, name: oneLine(row.name, 40) || "Mini-app", description: oneLine(description, 400), author: oneLine(author, 40), lang: langOf(userId) }),
    icon: row.icon,
    html: last.html,
    ...(data && { data: values }),
  };
  return { name: `${slug(app.name)}.pokapp`, bytes: pack(app) };
}

// Les sources, rangées comme dans le dépôt du catalogue : un dossier à compléter puis à proposer. Jamais les données.
export function sourcesOf(userId: number, id: string) {
  const row = mine(userId, id);
  if (!row) return null;
  const origin: Origin | null = JSON.parse(row.origin);
  const name = oneLine(row.name, 40);
  // Une app du catalogue changée ici : son dossier existe déjà, c'est sa version suivante.
  const known = origin?.from === "shop" ? origin : null;
  const app = known?.id ?? slug(name);
  const folder = `apps/${app}`;
  const glyph = glyphOf(row.icon);
  const blank = { name: "", description: "" };
  const words = { ...origin?.translations, [origin?.lang ?? langOf(userId)]: { name, description: origin?.description ?? "" } };
  const card = { id: app, version: (known?.release ?? 0) + 1, author: known?.author ?? "", category: "", fr: words.fr ?? blank, en: words.en ?? blank };
  const files = {
    [`${folder}/app.json`]: `${JSON.stringify(card, null, 2)}\n`,
    [`${folder}/app.html`]: version(id).html,
    // Une émoji ne va pas au catalogue : sans dessin, l'auteur fait le sien.
    ...(glyph && { [`${folder}/icon.svg`]: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><rect width="24" height="24" rx="6" fill="${glyph.color}"/><path fill="#0B0B0D" d="${glyph.path}"/></svg>\n` }),
  };
  return { name: `${app}-sources.zip`, bytes: Buffer.from(zipSync(Object.fromEntries(Object.entries(files).map(([path, text]) => [path, strToU8(text)])))) };
}

// ── Recevoir un fichier ──

// Les apps qu'un fichier plus récent peut mettre à jour : venues elles aussi d'un fichier, et jamais changées ici. Une app du
// catalogue n'en fait pas partie : un fichier reçu à la main ne peut pas se faire passer pour sa mise à jour.
const older = (userId: number, app: PokApp) => listMiniApps(userId).filter((a) => a.origin?.from === "file" && a.origin.id === app.id && a.release && a.release < app.release);

// Ce que contient le fichier, sans rien garder. Il vient de quelqu'un, pas du catalogue : personne ne l'a vérifié.
export function previewPokApp(userId: number, bytes: Buffer) {
  const app = openPokApp(bytes);
  return { ...wordsOf(app, langOf(userId)), icon: app.icon, author: app.author, release: app.release, bytes: bytes.length, html: app.html, notes: Object.keys(app.data ?? {}).length, findings: lint(app.html), older: older(userId, app).map((a) => ({ id: a.id, name: a.name })) };
}

// `data` : reprendre aussi les données du fichier. `into` : une app de `older`, à mettre à jour ; sinon elle arrive à part.
export function importPokApp(userId: number, bytes: Buffer, { data = false, into }: { data?: boolean; into?: string } = {}) {
  const app = openPokApp(bytes);
  const origin = originOf(app, { from: "file" });
  const values = data ? app.data : undefined;
  if (!into) return { id: installApp(userId, app, origin, values) };
  if (!older(userId, app).some((a) => a.id === into)) throw new MiniAppError("Cette app a changé ici, ou est déjà plus récente : ajoute le fichier à part.", 409);
  return { id: into, version: upgradeApp(mine(userId, into), app.html, origin, values) };
}

export function installApp(userId: number, app: PokApp, origin: Origin, data?: Values) {
  const name = oneLine(wordsOf(app, langOf(userId)).name, 40) || "Mini-app";
  const taken = new Set((db().prepare("SELECT name FROM mini_apps WHERE user_id = ?").all(userId) as any[]).map((a) => a.name.toLowerCase()));
  let free = name;
  for (let n = 2; taken.has(free.toLowerCase()); n++) free = `${name.slice(0, 36)} ${n}`;
  return addApp(userId, { maker: { name: app.author }, name: free, icon: app.icon, fileName: `${app.id}.pokapp`, origin, data }, app.html, { release: app.release });
}
