import vm from "node:vm";
import { ICONS } from "./icons";
import { KIT, WORDS } from "./kit";
import { STYLE } from "./style";

// Une mini-app « à kit » : la page porte le kit (allure et morceaux) et, à part, le court code écrit par le modèle.
// Pour la changer, on ne lui montre que ce code ; la page est ensuite remontée avec le kit d'aujourd'hui.

const OPEN = '<script id="app">\n{\n';
// Son nom dans les erreurs du navigateur : « app.js:5 » est la ligne 3 du modèle (deux lignes d'ouverture avant).
const CLOSE = "\n}\n//# sourceURL=app.js\n</script>";
export const FIRST = 2;
const MARK = '<meta name="pokko-kit" content="1">';
// Ce que le kit dessine lui-même.
const OWN = ["plus", "minus", "check", "x", "trash-2", "star", "sparkles", "pencil", "play", "pause", "rotate-ccw", "chevron-left", "chevron-right", "arrow-up", "arrow-down", "arrow-left", "arrow-right", "trophy"];

const escape = (text: string) => text.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
// Le premier texte donné à une option de app({ … }), qui est toujours à la fin du code.
const option = (code: string, name: string) => {
  const call = code.slice(Math.max(0, code.lastIndexOf("app({")));
  const found = new RegExp(`\\b${name}\\s*:\\s*(?:"([^"\\\\\\n]{1,120})"|'([^'\\\\\\n]{1,120})'|\`([^\`\\\\$\\n]{1,120})\`)`).exec(call);
  return (found?.[1] ?? found?.[2] ?? found?.[3] ?? "").trim();
};

// `still` : l'app dessinée une première fois (trial.ts), pour la miniature du chat, qui n'exécute rien. Le kit la remplace au départ.
export function assemble(code: string, { name = "", still = "" } = {}) {
  const title = option(code, "title") || name || "Mini-app";
  const emoji = option(code, "emoji");
  const used = Object.keys(ICONS).filter((icon) => OWN.includes(icon) || new RegExp(`["'\`]${icon}["'\`]`).test(code));
  const icons = used.map((icon) => `  ${JSON.stringify(icon)}: ${JSON.stringify(ICONS[icon])},`).join("\n");
  return `<!doctype html>
<html>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light dark">
${MARK}
<title>${escape(`${emoji} ${title}`.trim())}</title>
<style>
${STYLE}
</style>
</head>
<body>
<main id="root">${still || `<header class="top"><h1>${escape(title)}</h1></header>`}</main>
<script>
// Icons: Lucide (lucide.dev), ISC License, Copyright (c) Lucide Contributors.
const ICONS = {
${icons}
};
${KIT}
</script>
${OPEN}${code.trim()}${CLOSE}
</body>
</html>
`;
}

// Le code du modèle dans une page à kit, ou null : une page d'un autre genre.
export function codeOf(html: string): string | null {
  if (!html.includes(MARK)) return null;
  const start = html.lastIndexOf(OPEN);
  const end = html.lastIndexOf(CLOSE);
  return start < 0 || end < start ? null : html.slice(start + OPEN.length, end);
}

// Le code dans la réponse du modèle, avec ou sans bloc autour.
export function codeIn(answer: string): string {
  const text = answer.replace(/<think>[\s\S]*?(?:<\/think>|$)/gi, "").replace(/\r\n/g, "\n");
  const lines = text.split("\n");
  const fences = lines.flatMap((line, i) => (/^\s*```/.test(line) ? [i] : []));
  if (!fences.length) return text.trim();
  // Le bloc le plus long : certains modèles commencent par un petit exemple.
  let best = "";
  for (let i = 0; i < fences.length; i += 2) {
    const block = lines.slice(fences[i] + 1, fences[i + 1] ?? lines.length).join("\n");
    if (block.length > best.length) best = block;
  }
  return best.trim();
}

// Une réponse qui s'arrête au milieu : le bloc n'est pas refermé.
export const isCut = (answer: string) => (answer.replace(/<think>[\s\S]*?(?:<\/think>|$)/gi, "").match(/^\s*```/gm)?.length ?? 0) % 2 === 1;

const MAX_CODE = 60_000;
const KEYWORDS = new Set("if for while switch catch return typeof function await async new delete void do else in of throw case yield super import".split(" "));
// Les textes et les commentaires enlevés, pour ne lire que le code. Une seule passe.
const bare = (code: string) => code.replace(/\/\/[^\n]*|\/\*(?:[^*]|\*(?!\/))*\*\/|"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'/g, '""');

// Ce qui cloche dans le code, lu sans jamais l'exécuter. Renvoie des phrases pour le modèle.
export function codeFaults(code: string): string[] {
  if (!code.trim()) return ["Ta réponse ne contient pas de code."];
  if (code.length > MAX_CODE) return ["Le code est trop long : 60 000 caractères au plus."];
  if (/<\/?script|<!--/i.test(code)) return ["Écris seulement du JavaScript : pas de balise <script> ni de commentaire HTML."];
  if (/^\s*<(?:!doctype|html|div|style)/i.test(code)) return ["N'écris pas de HTML : seulement le JavaScript qui se sert du kit."];
  try {
    new vm.Script(`{\n${code}\n}`, { filename: "app" });
  } catch (error) {
    const line = Number(/^app:(\d+)/.exec(error.stack ?? "")?.[1]) - 1;
    const there = code.split("\n")[line - 1]?.trim().slice(0, 120);
    return [`Le JavaScript ne se lit pas, ligne ${line || "?"}${there ? ` (${there})` : ""} : ${error.message}`];
  }
  const faults: string[] = [];
  const text = bare(code);
  if (!/\bapp\s*\(/.test(text)) faults.push("Il manque app({ … }) à la fin : sans lui, rien ne s'affiche.");
  if (/\blocalStorage\b/.test(text)) faults.push("N'utilise pas localStorage : mets les données dans remember({ … }), elles s'enregistrent toutes seules.");
  if (/\bfetch\s*\(|\bXMLHttpRequest\b|\bimport\s*\(/.test(text)) faults.push("L'app n'a pas Internet : enlève ce qui charge quelque chose.");
  if (/\bset(?:Interval|Timeout)\s*\(/.test(text)) faults.push("Remplace setInterval par every(secondes, fn) et setTimeout par after(secondes, fn) : l'écran se redessine tout seul.");
  if (/(?:\/\/|\/\*)[^\n]{0,40}(?:reste du code|code (?:existant|inchang)|rest of the code|existing code)/i.test(code)) faults.push("Du code a été remplacé par un commentaire : écris-le en entier.");
  return faults;
}

// Sans navigateur pour l'essayer : les fonctions appelées qui n'existent nulle part.
export function strangers(code: string): string[] {
  const text = bare(code);
  const known = new Set([...WORDS, ...KEYWORDS]);
  const found = new Set<string>();
  for (const { 1: name, index } of text.matchAll(/(?<![\w$.])([A-Za-z_$][\w$]*)\s*\(/g)) {
    if (known.has(name) || name in globalThis || found.has(name)) continue;
    // Une méthode écrite { onSave(v) { … } }, ou un nom déclaré ailleurs (const, paramètre…).
    const after = text.slice(index, index + 300);
    if (/^[\w$]+\s*\([^()]*\)\s*\{/.test(after) || new RegExp(`(?<![\\w$.])${name.replace(/\$/g, "\\$")}(?![\\w$]|\\s*\\()`).test(text)) continue;
    if (new RegExp(`\\bfunction\\*?\\s+${name.replace(/\$/g, "\\$")}\\b`).test(text) || /^(?:confirm|prompt|alert|requestAnimationFrame|getComputedStyle|matchMedia|addEventListener)$/.test(name)) continue;
    found.add(name);
  }
  return [...found].map((name) => `La fonction ${name}() n'existe pas : ni dans le kit, ni dans ton code.`);
}
