import { createHash } from "node:crypto";
import { gunzipSync } from "node:zlib";
import { AGENT_TYPES, sanitizeConfig } from "@/lib/agents";
import { insertAgent } from "./agents";
import { db, logActivity } from "./db";
import { langOf } from "./lang";
import { addMission, describe, parseSchedule } from "./missions";
import snapshot from "./shop-snapshot.json";
import { type Finding, lintTexts } from "./shop-lint";

// Le Shop : un catalogue de Poks faits par la communauté. Un Pok du Shop n'est que du texte (qui il
// est, ce qu'il sait faire, des missions proposées). Il arrive en « mode prudent » : ni connecteurs,
// ni Internet, ni accès à tes autres Poks, jusqu'à ce que tu lui fasses confiance.

export const SHOP_URL = () => process.env.POKKO_SHOP_URL || "https://raw.githubusercontent.com/open-pokko/shop/main/index.json";
const MAX_INDEX = 512 * 1024;
const MAX_POK = 256 * 1024;
const TTL = 10 * 60_000;

export type Entry = { id: string; name: string; author: string; description: string; tags: string[]; needs: string[]; file: string; sha256: string; reviewed: boolean; updated?: string; look?: any; en?: Translation };
// La version anglaise d'une fiche : ses textes et son propre fichier .pok.
type Translation = { name: string; description: string; tags: string[]; needs: string[]; file: string; sha256: string };

const text = (value: unknown, max: number) => String(value ?? "").slice(0, max);
const strings = (value: unknown, count: number, max: number) => (Array.isArray(value) ? value.slice(0, count).map((v) => text(v, max)).filter(Boolean) : []);

async function download(url: string, limit: number, kind: string) {
  const response = await fetch(url, { redirect: "follow", signal: AbortSignal.timeout(15_000) }).catch(() => {
    throw new Error(`Le Shop est injoignable (${kind}).`);
  });
  if (!response.ok) throw new Error(`Le Shop répond ${response.status} (${kind}).`);
  const bytes = Buffer.from(await response.arrayBuffer());
  if (bytes.length > limit) throw new Error(`Fichier du Shop trop gros (${kind}).`);
  return bytes;
}

let cache: { at: number; url: string; entries: Entry[]; local: boolean } | null = null;

// L'exemplaire livré avec l'app (scripts/shop-snapshot.mjs), quand le catalogue en ligne ne répond pas.
const packed = (file: string) => Buffer.from((snapshot.files as Record<string, string>)[file] ?? "", "base64");
const LOOK = ["name", "color", "shape", "eyes", "mouth", "pattern", "accessory", "banner"];
export const lookOf = (config: any) => Object.fromEntries(LOOK.map((key) => [key, config[key]]));
const digest = (bytes: Buffer) => createHash("sha256").update(bytes).digest("hex");
// Le visage d'un Pok du catalogue : depuis l'exemplaire livré avec l'app, sinon depuis son fichier en
// ligne (le catalogue a changé depuis). Gardé par empreinte : un fichier ne se télécharge qu'une fois.
const faces = new Map<string, any>();
function faceOf(e: { file: string; sha256: string }) {
  const bytes = packed(e.file);
  return bytes.length && digest(bytes) === e.sha256 ? lookOf(open(bytes).config) : (faces.get(e.sha256) ?? null);
}
async function fetchFaces(entries: Entry[], base: string) {
  const missing = entries.filter((e) => !e.look && !faces.has(e.sha256)).slice(0, 40);
  await Promise.all(
    missing.map(async (e) => {
      try {
        const url = new URL(e.file, base);
        if (url.origin !== new URL(base).origin) return;
        const bytes = await download(url.href, MAX_POK, "Pok");
        if (digest(bytes) === e.sha256) faces.set(e.sha256, lookOf(open(bytes).config));
      } catch {
        // Sans visage, la fiche garde l'icône par défaut.
      }
    }),
  );
  for (const e of entries) e.look ??= faces.get(e.sha256) ?? null;
}

// Le catalogue. Chaque fiche est revérifiée : on ne garde que ce qu'on attend.
export async function catalog(): Promise<Entry[]> {
  const url = SHOP_URL();
  if (cache && cache.url === url && Date.now() - cache.at < TTL) return cache.entries;
  let index: any;
  let local = false;
  try {
    index = JSON.parse((await download(url, MAX_INDEX, "catalogue")).toString("utf8"));
  } catch (error) {
    if (error instanceof SyntaxError) throw new Error("Le catalogue du Shop est illisible.");
    // Une autre adresse, choisie par l'admin : son erreur doit se voir.
    if (process.env.POKKO_SHOP_URL) throw error;
    index = snapshot.index;
    local = true;
  }
  const entries: Entry[] = (Array.isArray(index?.poks) ? index.poks : [])
    .slice(0, 500)
    .filter((e: any) => /^[a-z0-9][a-z0-9-]{0,60}$/.test(e?.id ?? "") && /^[0-9a-f]{64}$/.test(e?.sha256 ?? "") && typeof e?.file === "string")
    .map((e: any) => ({
      id: e.id,
      name: text(e.name, 40),
      author: text(e.author, 40),
      description: text(e.description, 400),
      tags: strings(e.tags, 6, 24),
      needs: strings(e.needs, 6, 40),
      file: e.file,
      sha256: e.sha256,
      reviewed: e.reviewed === true,
      updated: text(e.updated, 20),
      look: faceOf(e),
      ...(typeof e.en?.file === "string" && /^[0-9a-f]{64}$/.test(e.en.sha256 ?? "") ? { en: { name: text(e.en.name, 40), description: text(e.en.description, 400), tags: strings(e.en.tags, 6, 24), needs: strings(e.en.needs, 6, 40), file: e.en.file, sha256: e.en.sha256 } } : {}),
    }));
  if (!local) await fetchFaces(entries, url);
  cache = { at: Date.now(), url, entries, local };
  return entries;
}

// Les fiches dans la langue de la personne, quand leur auteur les a traduites.
export const inLanguage = (entries: Entry[], lang?: string | null): Entry[] => entries.map(({ en, ...entry }) => (lang === "en" && en ? { ...entry, ...en } : entry));

// Le fichier d'un Pok du Shop, ouvert : seulement qui il est et ses missions, quoi que le fichier contienne.
function open(bytes: Buffer) {
  let pok: any;
  try {
    pok = JSON.parse(gunzipSync(bytes, { maxOutputLength: MAX_POK * 4 }).toString("utf8"));
  } catch {
    throw new Error("Ce Pok du Shop est illisible.");
  }
  if (pok?.format !== "pok" || !pok.config || pok.version !== 1) throw new Error("Ce Pok du Shop n'a pas le bon format.");
  const config = sanitizeConfig({ ...pok.config, paused: false, browser: false, computer: false, computerId: "", wake: "", model: "", voice: "", untrusted: true });
  if (!config.name || !Object.hasOwn(AGENT_TYPES, pok.config.type)) throw new Error("Ce Pok du Shop est incomplet.");
  const missions = (Array.isArray(pok.missions) ? pok.missions : []).slice(0, 5).map((m: any) => {
    const schedule = parseSchedule(m);
    return { title: text(m.title, 80), task: text(m.task, 2000), schedule, when: describe(schedule) };
  });
  if (missions.some((m: any) => !m.title || !m.task)) throw new Error("Une mission de ce Pok est incomplète.");
  return { config, missions };
}

// Télécharge, vérifie l'empreinte du fichier (celle du catalogue), l'ouvre et le passe au contrôle.
export async function inspect(id: string, lang?: string | null) {
  const entry = inLanguage(await catalog(), lang).find((e) => e.id === id);
  if (!entry) throw new Error("Ce Pok n'est pas (ou plus) dans le Shop.");
  const url = new URL(entry.file, SHOP_URL());
  if (url.origin !== new URL(SHOP_URL()).origin) throw new Error("Le catalogue pointe vers un autre site : refusé.");
  const bytes = cache?.local ? packed(entry.file) : await download(url.href, MAX_POK, "Pok");
  if (digest(bytes) !== entry.sha256) throw new Error("Le fichier ne correspond pas au catalogue (empreinte différente) : installation refusée.");
  const pok = open(bytes);
  const findings: Finding[] = lintTexts({
    "Instructions": pok.config.prompt,
    ...Object.fromEntries(pok.missions.flatMap((m: any, i: number) => [[`Mission ${i + 1} (${m.title})`, m.task]])),
    "Description": entry.description,
  });
  return { entry, ...pok, findings, blocked: findings.some((f) => f.level === "block") };
}

// Installe le Pok : en mode prudent, sans accès à tes connecteurs, avec les missions que tu as cochées.
export async function install(userId: number, id: string, chosen: number[]) {
  const found = await inspect(id, langOf(userId));
  if (found.blocked) throw new Error("Ce Pok contient des instructions dangereuses : je ne l'installe pas.");
  const taken = new Set((db().prepare("SELECT config FROM agents WHERE user_id = ?").all(userId) as any[]).map((r) => JSON.parse(r.config).name.toLowerCase()));
  const wanted = found.config.name;
  const config = { ...found.config };
  for (let n = 2; taken.has(config.name.toLowerCase()); n++) config.name = `${wanted.slice(0, 28)} ${n}`;

  const before = (db().prepare("SELECT id FROM agents WHERE user_id = ?").all(userId) as any[]).map((a) => a.id);
  db().exec("BEGIN");
  try {
    const agentId = insertAgent(userId, config);
    // Les connecteurs ouverts à « tous les Poks » ne le sont plus pour celui-ci : à toi de les lui donner.
    for (const row of db().prepare("SELECT id, agents FROM connectors WHERE user_id = ? AND agents IS NULL").all(userId) as any[]) {
      db().prepare("UPDATE connectors SET agents = ? WHERE id = ?").run(JSON.stringify(before), row.id);
    }
    const picked = found.missions.filter((_: any, i: number) => chosen.includes(i));
    for (const m of picked) addMission(userId, agentId, m);
    logActivity(userId, agentId, "agent");
    db().exec("COMMIT");
    return { id: agentId, name: config.name, missions: picked.length };
  } catch (error) {
    db().exec("ROLLBACK");
    throw error;
  }
}

export const forgetCatalog = () => (cache = null);
