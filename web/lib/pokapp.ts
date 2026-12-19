// Le format .pokapp et le catalogue des mini-apps : ce qu'Open-Pokko et le dépôt du catalogue vérifient de la même façon.
// Ce fichier existe à l'identique dans github.com/open-pokko/mini-apps (shared/pokapp.ts). Il n'importe rien, et ne parle à
// personne : chaque côté traduit les codes qu'il rend. Le format est décrit dans docs/pokapp.md.

// ── Limites ──
export const MAX_HTML = 200_000;
export const MAX_DATA = 1_000_000;
export const MAX_KEYS = 500;
export const MAX_KEY = 200;
// Le fichier compressé, puis ce qu'il devient une fois ouvert : au-delà, c'est une bombe.
export const MAX_FILE = 2_000_000;
export const MAX_UNPACKED = 8_000_000;
export const MAX_CATALOG = 2_000_000;
export const MAX_SHOT = 600_000;

// ── L'icône : une émoji, ou une couleur et un tracé dans un carré de 24 (« #F97316 M4 9h2v6H4z ») ──
const EMOJI = new RegExp("^\\p{RGI_Emoji}$", "v");
const GLYPH = /^(#[0-9a-f]{6}) (M[MmLlHhVvCcSsQqTtAaZz0-9 ,.+eE-]{3,3000})$/i;
export const glyphOf = (icon: unknown) => {
  const found = typeof icon === "string" ? GLYPH.exec(icon) : null;
  return found && { color: found[1], path: found[2] };
};
export const isIcon = (icon: unknown): icon is string => typeof icon === "string" && (EMOJI.test(icon) || !!glyphOf(icon));

// ── Une app ──
export type Words = { name: string; description: string };
export type PokApp = Words & {
  format: "pokapp";
  version: 1;
  // Reste le même d'une version à l'autre : c'est ce qui permet de la reconnaître.
  id: string;
  release: number;
  icon: string;
  author: string;
  lang: string;
  translations?: Record<string, Words>;
  html: string;
  // Ce que la personne a écrit dedans. Absent, sauf si elle l'a demandé.
  data?: Record<string, string>;
};

export const isId = (id: unknown): id is string => typeof id === "string" && /^[a-z0-9][a-z0-9-]{0,60}$/.test(id);
const isLang = (lang: unknown) => typeof lang === "string" && /^[a-z]{2}$/.test(lang);
const isRelease = (n: unknown) => Number.isInteger(n) && (n as number) >= 1 && (n as number) <= 1_000_000;
const isObject = (value: unknown): value is Record<string, unknown> => !!value && typeof value === "object" && !Array.isArray(value);
// Du texte sur une ligne, sans balise ni caractère invisible.
const isText = (value: unknown, min: number, max: number) => typeof value === "string" && value.trim().length >= min && value.length <= max && !/[<>\p{Cc}\p{Cf}]/u.test(value);
const isWords = (value: unknown) => isObject(value) && Object.keys(value).every((k) => ["name", "description"].includes(k)) && isText(value.name, 1, 40) && isText(value.description, 0, 400);

export function isData(value: unknown): value is Record<string, string> {
  if (!isObject(value)) return false;
  const entries = Object.entries(value);
  let size = 0;
  for (const [key, text] of entries) {
    if (typeof text !== "string" || key.length > MAX_KEY) return false;
    size += key.length + text.length;
  }
  return entries.length <= MAX_KEYS && size <= MAX_DATA;
}

const FIELDS: Record<string, (value: any) => boolean> = {
  format: (v) => v === "pokapp",
  version: (v) => v === 1,
  id: isId,
  release: isRelease,
  name: (v) => isText(v, 1, 40),
  icon: isIcon,
  description: (v) => isText(v, 0, 400),
  author: (v) => isText(v, 0, 40),
  lang: isLang,
  translations: (v) => v === undefined || (isObject(v) && Object.keys(v).length <= 20 && Object.entries(v).every(([lang, words]) => isLang(lang) && isWords(words))),
  html: (v) => typeof v === "string" && v.trim().length > 0 && v.length <= MAX_HTML,
  data: (v) => v === undefined || isData(v),
};

// Ce qui cloche : « format », « version » (faite pour un Open-Pokko plus récent), ou le nom du champ. null : tout va bien.
export function appFault(value: unknown): string | null {
  if (!isObject(value) || value.format !== "pokapp") return "format";
  if (Number.isInteger(value.version) && (value.version as number) > 1) return "version";
  const stranger = Object.keys(value).find((key) => !Object.hasOwn(FIELDS, key));
  if (stranger !== undefined) return stranger.replace(/[^\w-]/g, "?").slice(0, 40) || "?";
  return Object.keys(FIELDS).find((key) => !FIELDS[key](value[key])) ?? null;
}

// ── Le catalogue ──
// `lang` : la langue qu'on y lit. Pour chaque langue, la claire puis la sombre.
export type Shot = { file: string; sha256: string; lang?: string };
export type Entry = Words & {
  id: string;
  release: number;
  author: string;
  category: string;
  icon: string;
  lang: string;
  translations?: Record<string, Words & { changes?: string }>;
  changes?: string;
  file: string;
  sha256: string;
  bytes: number;
  reviewed: boolean;
  shots: Shot[];
};
// Une app retirée : `release` et tout ce qui la précède est dangereux.
export type Withdrawn = { id: string; release: number; reason: string; translations?: Record<string, string> };
// `issued` ne fait que monter : une vieille version, même signée, ne peut pas revenir. `expires` : au-delà, on ne s'y fie plus.
export type Catalog = { format: "pokapp-catalog"; version: 1; issued: number; expires: number; apps: Entry[]; withdrawn: Withdrawn[] };

export const CATEGORIES = ["health", "focus", "home", "money", "learning", "games", "tools"];
const isHash = (value: unknown) => typeof value === "string" && /^[0-9a-f]{64}$/.test(value);
// Toujours un fichier à côté du catalogue : jamais une autre adresse, ni un dossier au-dessus.
const isFile = (value: unknown, end: string) => typeof value === "string" && /^(?:[a-z0-9][a-z0-9-]*\/)?[a-z0-9][a-z0-9.-]*$/.test(value) && value.endsWith(end) && !value.includes("..");
const isWhen = (value: unknown) => Number.isSafeInteger(value) && (value as number) > 0;
const isChanges = (value: unknown) => value === undefined || isText(value, 0, 400);

const ENTRY: Record<string, (value: any) => boolean> = {
  ...Object.fromEntries(["id", "release", "name", "icon", "description", "author", "lang"].map((key) => [key, FIELDS[key]])),
  translations: (v) => v === undefined || (isObject(v) && Object.entries(v).every(([lang, words]) => isLang(lang) && isObject(words) && isText(words.name, 1, 40) && isText(words.description, 0, 400) && isChanges(words.changes))),
  changes: isChanges,
  category: (v) => CATEGORIES.includes(v),
  file: (v) => isFile(v, ".pokapp"),
  sha256: isHash,
  bytes: (v) => Number.isInteger(v) && v > 0 && v <= MAX_FILE,
  reviewed: (v) => typeof v === "boolean",
  shots: (v) => Array.isArray(v) && v.length <= 6 && v.every((s) => isObject(s) && isFile(s.file, ".png") && isHash(s.sha256) && (s.lang === undefined || isLang(s.lang))),
};

// Le catalogue, ou null si quoi que ce soit n'est pas ce qu'on attend. Un champ en plus est permis : il viendra d'une version future.
export function readCatalog(value: unknown): Catalog | null {
  if (!isObject(value) || value.format !== "pokapp-catalog" || value.version !== 1 || !isWhen(value.issued) || !isWhen(value.expires)) return null;
  const { apps, withdrawn } = value as any;
  if (!Array.isArray(apps) || apps.length > 1000 || !Array.isArray(withdrawn) || withdrawn.length > 1000) return null;
  if (!apps.every((e) => isObject(e) && Object.keys(ENTRY).every((key) => ENTRY[key](e[key]))) || new Set(apps.map((e) => e.id)).size !== apps.length) return null;
  if (!withdrawn.every((w) => isObject(w) && isId(w.id) && isRelease(w.release) && isText(w.reason, 1, 400) && (w.translations === undefined || (isObject(w.translations) && Object.values(w.translations).every((text) => isText(text, 1, 400)))))) return null;
  return value as Catalog;
}

// ── Le contrôle du code ──
// La cage enferme déjà l'app. Ce contrôle cherche autre chose : ce qui veut tromper la personne, ou se cacher de qui relit.
// « block » : refusé au catalogue. « warn » : à regarder. Il attrape les pièges classiques, il ne remplace pas une relecture.
export type Finding = { level: "block" | "warn"; code: string; excerpt: string };

// Invisibles à l'écran, mais lus par la machine. Le liant (U+200D) est permis dans une émoji, les deux sélecteurs aussi.
const HIDDEN = /[\u00AD\u034F\u061C\u115F\u1160\u17B4\u17B5\u180B-\u180F\u200B\u200C\u200E\u200F\u202A-\u202E\u2060-\u206F\u3164\uFEFF\uFFA0\u{E0000}-\u{E007F}\u0000-\u0008\u000B\u000C\u000E-\u001F]|(?<![\p{Extended_Pictographic}\p{Emoji_Modifier}\uFE0F])\u200D/u;
const RULES: [string, "block" | "warn", RegExp][] = [
  ["external", "block", /(?:(?:https?|wss?):(?:\\?\/){2}|["'`(=]\s*\/\/)(?!www\.w3\.org\/)[\w[-][^\s"'`<>)]*/i],
  ["network", "block", /\bfetch\s*(?:[(;,.)\]]|\?\.)|["'`]fetch["'`]|\b(?:importScripts|sendBeacon|XMLHttpRequest|WebSocket|WebTransport|EventSource|RTC\w*Connection|SharedWorker|serviceWorker)\b|\bnew\s+Worker\b|\bimport\s*\(|@import\b|<(?:iframe|frame|object|embed|link|portal|base)\b|<script\b[^>]{0,200}\bsrc\b|http-equiv/i],
  ["leave", "block", /\blocation\s*(?:=(?!=)|\[|\.\s*href\s*=(?!=)|\.\s*(?:assign|replace)\s*\()|\bwindow\s*\.\s*open\s*\(/],
  ["code", "block", /\beval\b|\bnew\s+Function\b|\bFunction\s*[(;,.)\]]|\b(?:window|self|globalThis|document|navigator)\s*(?:\?\.\s*)?\[|\b(?:parent|top)\s*\[\s*["'`]|\batob\s*\(|\bunescape\s*\(|\bfromCharCode\b|\bfromCodePoint\b|\bconstructor\s*(?:\[|\(\s*["'`])|\bset(?:Timeout|Interval)\s*\(\s*["'`]|\[\s*["'`]constructor["'`]\s*\]/],
  ["escaped", "block", /(?:\\x[0-9a-f]{2}){4}|(?:\\u(?:[0-9a-f]{4}|\{[0-9a-f]{1,6}\})){4}|\\(?:x|u00)(?:4[1-9a-f]|5[0-9a]|6[1-9a-f]|7[0-9a])|\\u\{0*(?:4[1-9a-f]|5[0-9a]|6[1-9a-f]|7[0-9a])\}|(?:&#x?[0-9a-f]+;){4}|&#(?:x0*(?:3\d|4[1-9a-f]|5[0-9a]|6[1-9a-f]|7[0-9a])|0*(?:4[89]|5[0-7]|6[5-9]|[78]\d|90|9[7-9]|1[01]\d|12[0-2]));|&(?:colon|sol|period|commat);/i],
  // Là où personne ne fait défiler : très loin à droite, ou après des pages vides.
  ["buried", "block", /[^\S\n]{160}|(?:[^\S\n]*\n){40}/],
  ["lookalike", "block", /[a-z][\u0400-\u04FF]|[\u0400-\u04FF][a-z]/i],
  ["blob", "block", /[A-Za-z0-9+/=_-]{400}/],
  ["minified", "block", /^(?!.{0,200}\bd=").{800}/m],
  ["password", "block", /text-security|type\s*=\s*["'`]?password|["'`]password["'`]|autocomplete\s*=\s*["'`]?(?:cc-|current-|new-|one-time|username)|\b(?:mots? de passe|passwords?|passcode|code pin|pin code|cvv|cvc|iban|num[ée]ro de carte|card number|carte bancaire|credit card|cl[ée]s? (?:d['’]api|secr[èe]te|priv[ée]e)|api keys?|private key|secret key|code (?:re[çc]u )?par sms|sms code|seed phrase|recovery (?:phrase|code)|phrase de r[ée]cup[ée]ration)\b/i],
  ["login", "block", /\bsession (?:a |has )?expir|\b(?:se (?:re)?connecter|(?:re)?connecte[- ]toi|connectez[- ]vous|identifiants?|sign[- ]?in|log[- ]?in|logged out|credentials?)\b/i],
  ["brand", "warn", /\b(?:open-?pokko|google|microsoft|facebook|instagram|whatsapp|paypal|netflix|amazon|discord|tiktok|spotify)\b/i],
  ["clear", "warn", /localStorage\s*\.\s*clear\s*\(/],
];

const clip = (text: string, at: number) => text.slice(Math.max(0, at - 30), at + 90).replace(/[\p{Cc}\p{Cf}]/gu, "▯").replace(/\s+/g, " ").trim();

export function lint(code: string): Finding[] {
  const text = code.replace(/&nbsp;|[\u00A0\u202F]/gi, " ");
  const hidden = HIDDEN.exec(text);
  const findings: Finding[] = hidden ? [{ level: "block", code: "invisible", excerpt: clip(text, hidden.index) }] : [];
  for (const [name, level, rule] of RULES) {
    const found = rule.exec(text);
    if (found) findings.push({ level, code: name, excerpt: clip(text, found.index) });
  }
  return findings;
}
