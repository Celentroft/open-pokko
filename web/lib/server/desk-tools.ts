import { saveShot } from "./browser";
import { computersOf, cursorAfter, perform, pick, settings, showCursor, supports } from "./computer";
import { keptFiles } from "./deeds";
import { send } from "./devices";
import { findFile, saveFiles } from "./files";
import { ELEMENT } from "./web-memory";
import { searchUrls } from "./web";

// Des outils qui font en un appel ce qu'un petit modèle raterait en dix (voir OUTILS.md) :
// lire l'écran en texte, cliquer sur un mot, ouvrir une application, remplir un formulaire,
// trouver une page sur un site, échanger des fichiers avec l'ordinateur.

const string = (description: string) => ({ type: "string", description });
const COMPUTER = { computer: string("Nom de l'ordinateur, s'il y en a plusieurs") };

// Lire l'écran du PC : seulement avec « Souris et clavier » (voir `supports` dans computer.ts).
const SCREEN = new Set(["screen_read", "click_text"]);

// Pourquoi cet ordinateur ne peut pas, et quoi faire.
function why(computer: any, feature: string) {
  if (!computer.features?.length) return `Pokko Nest sur ${computer.name} est trop ancien pour ça : dis à l'utilisateur de le mettre à jour (https://github.com/open-pokko/nest/releases/latest).`;
  if (!computer.features.includes(feature)) return `${computer.name} (${computer.platform}) ne sait pas encore faire ça. Fais-le autrement (computer_run, computer_open) ou sur un terrier.`;
  if (SCREEN.has(feature)) return `« Souris et clavier » est éteint dans Pokko Nest sur ${computer.name} : c'est l'écran de l'utilisateur. S'il est d'accord, dis-lui de l'allumer, puis réessaie.`;
  return `« Navigateur » est éteint dans Pokko Nest sur ${computer.name} : dis à l'utilisateur de l'allumer.`;
}

// L'ordinateur qui fera ce travail : celui demandé, sinon un qui sait le faire (en ligne d'abord).
function computerFor(context: any, feature: string, wanted?: string, needs?: "web") {
  const config = settings(context);
  if (wanted) {
    const computer = pick(context.user.id, config, wanted, needs);
    if (!supports(computer, feature)) throw new Error(why(computer, feature));
    return { config, computer };
  }
  const all = computersOf(context.user.id, config).filter((c) => !needs || c[needs]);
  const able = all.filter((c) => supports(c, feature));
  if (!able.length) throw new Error(all.length ? why(all.find((c) => c.online) ?? all[0], feature) : "Il faut un terrier : crée-lui un bureau (« Lui créer un bureau » dans son carnet).");
  return { config, computer: able.find((c) => c.online) ?? able[0] };
}

// Un terrier est au Pok : il agit sans demander. Sur un PC, c'est Pokko Nest qui décide, selon son mode :
// `approved` seulement quand l'utilisateur a validé la carte.
async function job(context: any, kind: string, args: any, wanted?: string, timeout = 60_000, approved = false) {
  const { computer, config } = computerFor(context, kind, wanted);
  // Son curseur bouge pour qui regarde le bureau en direct.
  showCursor(computer.id, config, kind, args);
  const result = await send(computer.id, { kind, args, approved: computer.burrow || approved, by: config.name }, timeout);
  if (result.error) throw new Error(result.error);
  cursorAfter(computer.id, config, kind, result);
  return { result, computer };
}

// Faut-il la validation de l'utilisateur ? Jamais sur un terrier ; sur un PC, Pokko Nest le dit.
// `answer.page` / `answer.element` : ce que l'utilisateur accepte, vérifié par le PC au moment d'agir.
async function asks(context: any, kind: string, args: any, computer: any, into?: any) {
  if (computer.burrow) return false;
  const answer = await send(computer.id, { kind, args, check: true, by: settings(context).name }, 15_000);
  if (answer.error) throw new Error(answer.error);
  if (into && answer.element) Object.assign(into, { page: answer.page, element: answer.element });
  return answer.verdict !== "allow";
}

// La capture, pour que l'utilisateur voie ; le modèle, lui, reçoit le texte.
async function shot(context: any, result: any, name: string) {
  if (!result.image) return undefined;
  const saved = await saveShot(context.row.id, Buffer.from(result.image, "base64"));
  return { browser: { shot: saved, url: "", title: `Écran de ${name}` } };
}

// La carte de validation : sur quel ordinateur, et quoi.
function card(context: any, args: any, computer: any, title: string, details: [string, string][]) {
  return { args: { ...args, computer: computer.id }, title, action: "Autoriser", details: [["Ordinateur", computer.name], ...details] };
}

// `go(args, context, approved)` fait le travail ; `ask(args, context)` dit à l'ordinateur ce qui va être fait,
// pour savoir s'il faut la validation de l'utilisateur, et donne la carte à lui montrer.
const tool = ({ go, ask, ...definition }: any) => ({
  icon: "run",
  ...definition,
  parameters: { type: "object", additionalProperties: false, ...definition.parameters, properties: { ...definition.parameters.properties, ...COMPUTER } },
  run: (args: any, context: any) => go(args, context, false),
  ...(ask
    ? {
        async approval(args: any, context: any) {
          // Rempli par l'ordinateur seulement, jamais par le modèle.
          delete args.page;
          delete args.element;
          const { kind, args: sent, computer } = await ask(args, context);
          return asks(context, kind, sent, computer, args);
        },
        async prepare(args: any, context: any) {
          const { computer, title, details } = await ask(args, context);
          return card(context, args, computer, title, [...details, ...(args.page ? [["Page", String(args.page).slice(0, 200)]] : []), ...(args.element ? [["Élément", String(args.element).slice(0, 200)]] : [])] as [string, string][]);
        },
        async execute(args: any, context: any) {
          const { lines, data, undo, did } = await go(args, context, true);
          return { text: lines[0], data, undo, did };
        },
      }
    : {}),
});

const clickArgs = (args: any) => ({ text: String(args.text ?? ""), nth: args.nth ?? 1, double: args.double === true });
const appArgs = (args: any) => ({ action: String(args.action ?? ""), name: String(args.name ?? "") });

// Le fichier à envoyer : sur un terrier, le dernier téléchargement se trouve avec une commande ; un PC
// le trouve lui-même (sans chemin), sans lancer de commande.
async function fileGetPath(args: any, context: any) {
  const path = String(args.path ?? "").trim();
  if (path) return path;
  const { computer } = computerFor(context, "file_get", args.computer);
  if (!computer.burrow) return "";
  const { result } = await job(context, "run", { command: "ls -t ~/Downloads 2>/dev/null | grep -v '\\.crdownload$' | head -1" }, computer.id);
  const name = String(result.output ?? "").trim();
  if (!name) throw new Error("Aucun fichier téléchargé dans ~/Downloads. Clique d'abord sur le lien de téléchargement de la page.");
  return `~/Downloads/${name}`;
}

// Un fichier de la conversation, et où il ira sur l'ordinateur.
async function conversationFile(args: any, context: any) {
  const { db } = await import("./db");
  const row: any = db().prepare("SELECT id FROM files WHERE user_id = ? AND agent_id = ? AND name = ? ORDER BY created_at DESC LIMIT 1").get(context.user.id, context.row.id, String(args.name ?? ""));
  if (!row) throw new Error(`Aucun fichier « ${args.name} » dans cette conversation. Regarde list_files.`);
  const file = findFile(context.user.id, row.id);
  const safe = String(file.name).replace(/[^\w.-]+/g, "_");
  return { file, path: `~/Documents/${safe}` };
}

export const SCREEN_TOOLS: Record<string, any> = {
  computer_screen_read: tool({
    feature: "screen_read",
    label: "Lire l'écran",
    icon: "read",
    description:
      "Lit l'écran de l'ordinateur EN TEXTE (ton terrier, ou le PC de l'utilisateur s'il a allumé « Souris et clavier ») : chaque ligne écrite avec sa position, et les fenêtres ouvertes (celle de devant d'abord). " +
      "C'est ta façon de « voir » une application (Thunderbird, une fenêtre de connexion, un programme) sans lire d'image. Ensuite, clique avec computer_click_text.",
    parameters: { properties: {} },
    chip: () => "",
    // Lire, c'est regarder : aucun mode ne le refuse. Sur un PC, il faut seulement « Souris et clavier ».
    async go(args: any, context: any, approved: boolean) {
      const { result, computer } = await job(context, "screen_read", {}, args.computer, 60_000, approved);
      const next = result.lines.length ? "Pour cliquer sur un de ces textes : computer_click_text avec le texte exact." : "L'écran est vide ou illisible. Ouvre une application avec computer_app.";
      // Pokko Nest joint sa capture ; un terrier en prend une autre, pour l'utilisateur.
      const picture = result.image || !computer.burrow ? result : await send(computer.id, { kind: "screen", args: {}, approved: true, by: settings(context).name }, 20_000).catch(() => ({}));
      const windows = result.windows ?? [];
      return { data: { status: "read", windows, lines: result.lines, next }, lines: [`${result.lines.length} lignes · ${windows.map((w: any) => w.title).join(", ") || "aucune fenêtre"}`], view: await shot(context, picture, computer.name) };
    },
  }),
  computer_click_text: tool({
    feature: "click_text",
    label: "Cliquer sur un texte",
    description:
      "Clique sur un texte visible sur l'écran (ton terrier, ou le PC de l'utilisateur s'il a allumé « Souris et clavier »), ex. « Suivant », « Accepter », « Envoyer », le nom d'un dossier. Pas besoin de voir l'écran ni de coordonnées. " +
      "Renvoie le texte de l'écran après le clic. Si le texte apparaît plusieurs fois, nth choisit lequel (1 = le plus haut).",
    parameters: { properties: { text: string("Le texte à cliquer, tel qu'il est écrit à l'écran"), nth: { type: "integer", minimum: 1, description: "Lequel, s'il y en a plusieurs (1 par défaut)" }, double: { type: "boolean", description: "Double clic (ouvrir un fichier)" } }, required: ["text"] },
    chip: (a: any) => String(a.text ?? ""),
    async go(args: any, context: any, approved: boolean) {
      const { result, computer } = await job(context, "click_text", clickArgs(args), args.computer, 60_000, approved);
      return { data: { status: "clicked", output: result.output, windows: result.windows ?? [], lines: result.lines, next: "Vérifie dans les lignes ci-dessus que l'écran a changé comme prévu." }, lines: [result.output], view: await shot(context, result, computer.name) };
    },
    ask: (args: any, context: any) => ({ kind: "click_text", args: clickArgs(args), computer: computerFor(context, "click_text", args.computer).computer, title: "Cliquer sur l'écran", details: [["Texte", String(args.text ?? "").slice(0, 100)]] }),
  }),
  computer_app: tool({
    feature: "app",
    label: "Application",
    description:
      "Ouvre, met devant ou ferme une application de l'ordinateur par son nom : sur ton terrier thunderbird (mail), chromium (navigateur), terminal ; sur le PC de l'utilisateur, le nom de son menu (firefox, libreoffice, fichiers…). action list : les fenêtres ouvertes (et sur un PC, les applications installées). " +
      "Après open ou focus, le clavier (computer_type, computer_key) écrit dans cette application.",
    parameters: { properties: { action: { type: "string", enum: ["open", "focus", "close", "list"] }, name: string("Nom de l'application, ex. thunderbird") }, required: ["action"] },
    chip: (a: any) => `${a.action ?? ""} ${a.name ?? ""}`.trim(),
    async go(args: any, context: any, approved: boolean) {
      const { result, computer } = await job(context, "app", appArgs(args), args.computer, 60_000, approved);
      const next = args.action === "list" ? "Pour ouvrir ou mettre devant une application : computer_app avec action open ou focus et son nom." : "Lis l'écran avec computer_screen_read pour voir l'application.";
      return { data: { status: "done", output: result.output, windows: result.windows ?? [], ...(result.apps ? { apps: result.apps } : {}), next }, lines: [result.output ?? `${result.windows?.length ?? 0} fenêtres`], view: await shot(context, result, computer.name) };
    },
    ask: (args: any, context: any) => ({ kind: "app", args: appArgs(args), computer: computerFor(context, "app", args.computer).computer, title: "Application", details: [["Action", String(args.action ?? "")], ["Application", String(args.name ?? "")]] }),
  }),
  computer_file_get: tool({
    feature: "file_get",
    label: "Récupérer un fichier",
    icon: "read",
    description:
      "Récupère un fichier de l'ordinateur (ton terrier ou le PC de l'utilisateur : un téléchargement, un document) et le donne à l'utilisateur dans la conversation. Sans chemin : le dernier fichier téléchargé. " +
      "Le fichier est aussi lisible ensuite avec read_file.",
    parameters: { properties: { path: string("Chemin du fichier, ex. ~/Downloads/facture.pdf. Vide : le dernier téléchargement") } },
    chip: (a: any) => String(a.path ?? "dernier téléchargement"),
    async go(args: any, context: any, approved: boolean) {
      const path = await fileGetPath(args, context);
      const { result } = await job(context, "file_get", path ? { path } : {}, args.computer, 120_000, approved);
      const [saved] = await saveFiles(context.user.id, context.row.id, [{ name: result.name, data: result.base64 } as any]);
      return { data: { status: "received", file: result.name, bytes: result.size, next: "L'utilisateur voit le fichier sous ta réponse. Tu peux le lire avec read_file." }, view: { file: { id: saved.id, name: result.name, size: result.size } }, lines: [result.name] };
    },
    async ask(args: any, context: any) {
      const path = await fileGetPath(args, context);
      return { kind: "file_get", args: path ? { path } : {}, computer: computerFor(context, "file_get", args.computer).computer, title: "Envoyer ce fichier dans la conversation", details: [["Fichier", path || "le dernier téléchargement"]] };
    },
  }),
  computer_file_send: tool({
    feature: "file_put",
    label: "Envoyer un fichier",
    description: "Copie un fichier de la conversation (envoyé par l'utilisateur ou écrit par toi) sur l'ordinateur (ton terrier ou le PC de l'utilisateur), dans Documents, pour l'ouvrir ou l'envoyer dans un site (computer_web_upload). Renvoie son chemin.",
    parameters: { properties: { name: string("Nom du fichier dans la conversation, ex. cv.pdf") }, required: ["name"] },
    chip: (a: any) => String(a.name ?? ""),
    async go(args: any, context: any, approved: boolean) {
      const { file, path } = await conversationFile(args, context);
      const bytes = file.data ? Buffer.from(file.data) : Buffer.from(String(file.text ?? ""), "utf8");
      const { result, computer } = await job(context, "file_put", { path, base64: bytes.toString("base64") }, args.computer, 120_000, approved);
      return { data: { status: "sent", path: result.path, next: `Le fichier est sur ${computer.name} : ${result.path}. Pour le joindre dans un site : computer_web_upload avec ce chemin.` }, lines: [String(result.path)], ...(computer.burrow ? {} : keptFiles(computer.id, result.undo)), did: String(result.path) };
    },
    async ask(args: any, context: any) {
      const { path } = await conversationFile(args, context);
      return { kind: "file_put", args: { path, base64: "" }, computer: computerFor(context, "file_put", args.computer).computer, title: "Poser ce fichier sur l'ordinateur", details: [["Fichier", path]] };
    },
  }),
};

// Un formulaire, une page à trouver, un fichier à joindre : sur le navigateur piloté (terrier ou PC).
const fieldsOf = (args: any) => Object.entries(args.fields && typeof args.fields === "object" ? args.fields : {}).map(([k, v]) => [String(k).trim(), String(v ?? "")]).filter(([k]) => k) as [string, string][];

// Le navigateur de l'ordinateur, celui demandé ou le premier qui en a un.
const browserOf = (context: any, wanted?: string) => pick(context.user.id, settings(context), wanted, "web");

// Un formulaire, une page à trouver, un fichier à joindre : sur le navigateur piloté (terrier ou PC).
// Sur un PC, chaque action passe par les règles de Pokko Nest, comme les autres.
export const WEB_PLUS_TOOLS: Record<string, any> = {
  computer_web_fill: tool({
    feature: "web_fill",
    label: "Remplir un formulaire",
    description:
      "Remplit un formulaire de la page ouverte en un seul appel : donne les champs par leur nom tel qu'il est affiché (« Nom », « Ville », « E-mail »…) et leur valeur. Les listes prennent le choix écrit. " +
      "Ne clique pas sur Envoyer : tu le fais ensuite avec computer_web_click, après avoir vérifié. Renvoie ce qui a été rempli et ce qui n'a pas été trouvé.",
    parameters: { properties: { fields: { type: "object", description: "Les champs : { \"Nom\": \"Dupont\", \"Ville\": \"Lyon\" }", additionalProperties: { type: "string" } } }, required: ["fields"] },
    chip: (a: any) => Object.keys(a.fields ?? {}).join(", ").slice(0, 70),
    async go(args: any, context: any, approved: boolean) {
      const fields = fieldsOf(args);
      if (!fields.length) throw new Error("Donne au moins un champ : { \"Nom\": \"Dupont\" }.");
      const computer = browserOf(context, args.computer);
      let filled: string[] = [];
      let missing: string[] = [];
      let page: { data: any; view?: any };
      if (computer.burrow) {
        ({ filled, missing } = await fillByHand(fields, computer.id, context));
        page = await perform("web_read", { computer: computer.id }, context, true, "web");
      } else {
        // Pokko Nest remplit tout lui-même, après avoir vérifié que la page est celle que l'utilisateur a acceptée.
        if (!supports(computer, "web_fill")) throw new Error(why(computer, "web_fill"));
        page = await perform("web_fill", { fields: Object.fromEntries(fields), computer: computer.id, page: args.page, element: args.element }, context, approved, "web");
        ({ filled = [], missing = [] } = page.data);
      }
      const next = missing.length
        ? `Pas trouvé : ${missing.join(", ")}. Regarde les champs de la page (elements) et remplis-les avec computer_web_type, puis vérifie avant d'envoyer.`
        : "Tout est rempli. Vérifie la page, puis clique sur le bouton d'envoi avec computer_web_click.";
      return { data: { status: missing.length ? "partly_filled" : "filled", filled, missing, next, ...page.data }, view: page.view, lines: [...filled, ...missing.map((m) => `Pas trouvé : ${m}`)] };
    },
    ask(args: any, context: any) {
      const computer = browserOf(context, args.computer);
      if (!computer.burrow && !supports(computer, "web_fill")) throw new Error(why(computer, "web_fill"));
      const fields = fieldsOf(args);
      return { kind: "web_fill", args: { fields: Object.fromEntries(fields) }, computer, title: "Remplir ce formulaire", details: fields.slice(0, 12).map(([k, v]) => [k, v.slice(0, 200)]) };
    },
  }),
  computer_web_find: tool({
    label: "Trouver une page",
    icon: "read",
    description:
      "Trouve sur un site la page qui parle de quelque chose, et l'ouvre : « la page où on change son mot de passe sur github.com », « les tarifs sur free.fr ». " +
      "Plus sûr que de cliquer de lien en lien. Renvoie la page ouverte et les autres pages trouvées.",
    parameters: { properties: { site: string("Le site, ex. github.com"), what: string("Ce que tu cherches, ex. changer le mot de passe") }, required: ["site", "what"] },
    chip: (a: any) => `${a.site ?? ""} · ${a.what ?? ""}`,
    async go(args: any, context: any, approved: boolean) {
      const site = siteOf(args);
      const computer = browserOf(context, args.computer);
      context.progress?.({ label: `Je cherche sur ${site}` });
      const onSite = (url: string) => {
        try {
          const host = new URL(url).hostname.replace(/^www\./, "");
          return host === site || host.endsWith(`.${site}`);
        } catch {
          return false;
        }
      };
      const pages = (await searchUrls(`site:${site} ${String(args.what ?? "")}`)).filter((r) => onSite(r.url)).slice(0, 6);
      if (!pages.length) return { data: { status: "not_found", next: `Rien trouvé sur ${site}. Essaie d'autres mots, ou ouvre https://${site} avec computer_web_open.` }, lines: ["Rien trouvé"] };
      const opened = await perform("web_open", { url: pages[0].url, computer: computer.id }, context, computer.burrow || approved, "web");
      return {
        data: { status: "opened", others: pages.slice(1), next: "Voici la page. Si ce n'est pas la bonne, ouvre une des autres (others) avec computer_web_open.", ...opened.data },
        view: opened.view,
        lines: [pages[0].title || pages[0].url],
      };
    },
    // Ouvrir une page se décide pareil quelle que soit la page : on demande pour le site.
    ask: (args: any, context: any) => ({ kind: "web_open", args: { url: `https://${siteOf(args)}/` }, computer: browserOf(context, args.computer), title: "Ouvrir une page de ce site", details: [["Site", siteOf(args)], ["Cherche", String(args.what ?? "").slice(0, 200)]] }),
  }),
  computer_web_upload: tool({
    feature: "web_upload",
    label: "Joindre un fichier",
    description:
      "Met un fichier dans un champ « Choisir un fichier » / « Joindre » / « Parcourir » de la page. Le fichier doit être sur l'ordinateur : envoie d'abord celui de la conversation avec computer_file_send, qui donne son chemin.",
    parameters: { properties: { ref: { type: "integer", description: "Numéro du champ de fichier, vu sur la dernière lecture" }, path: string("Chemin du fichier sur l'ordinateur, celui donné par computer_file_send, ex. ~/Documents/cv.pdf") }, required: ["ref", "path"] },
    chip: (a: any) => String(a.path ?? "").split("/").pop(),
    async go(args: any, context: any, approved: boolean) {
      const { computer, path } = uploadOf(args, context);
      const { data, view } = await perform("web_upload", { ref: Number(args.ref), path, computer: computer.id, page: args.page, element: args.element }, context, computer.burrow || approved, "web");
      return { data: { status: "attached", ...data, next: "Le fichier est joint. Vérifie la page, puis envoie le formulaire." }, view, lines: [path.split(/[\\/]/).pop()] };
    },
    ask(args: any, context: any) {
      const { computer, path } = uploadOf(args, context);
      return { kind: "web_upload", args: { ref: Number(args.ref), path }, computer, title: "Joindre ce fichier à la page", details: [["Fichier", path]] };
    },
  }),
};

function siteOf(args: any) {
  const site = String(args.site ?? "").replace(/^https?:\/\//, "").split("/")[0].replace(/^www\./, "").trim().toLowerCase();
  if (!/^[\w.-]+\.[a-z]{2,}$/i.test(site)) throw new Error("Donne le site sous la forme exemple.com.");
  return site;
}

// Le fichier à joindre : sur un terrier, le chemin complet ; un PC comprend lui-même « ~ ».
function uploadOf(args: any, context: any) {
  const computer = browserOf(context, args.computer);
  if (!computer.burrow && !supports(computer, "web_upload")) throw new Error(why(computer, "web_upload"));
  const given = String(args.path ?? "").trim();
  if (!given) throw new Error("Donne le chemin du fichier, celui que computer_file_send a renvoyé.");
  return { computer, path: computer.burrow ? given.replace(/^~\//, "/home/pok/") : given };
}

// Sur un terrier : on lit la page, on trouve chaque champ par son nom, on l'écrit.
async function fillByHand(fields: [string, string][], computer: string, context: any) {
  const page: any = (await perform("web_read", { computer }, context, true, "web")).data;
  const elements = (page.elements ?? []).map((e: string) => e.match(ELEMENT)).filter(Boolean) as RegExpMatchArray[];
  const simple = (t: string) => t.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9@ ]/g, " ").replace(/\s+/g, " ").trim();
  const filled: string[] = [];
  const missing: string[] = [];
  const used = new Set<string>();
  for (const [label, value] of fields) {
    const want = simple(label);
    const candidates = elements.filter((m) => ["champ", "liste"].includes(m[2]) && !used.has(m[1]));
    const element = candidates.find((m) => simple(m[3]) === want) ?? candidates.find((m) => simple(m[3]).startsWith(want)) ?? candidates.find((m) => simple(m[3]).includes(want));
    if (!element) {
      missing.push(label);
      continue;
    }
    used.add(element[1]);
    const done = await perform("web_type", { ref: Number(element[1]), text: value, computer }, context, true, "web").then(() => true, (e) => (missing.push(`${label} (${e.message})`), false));
    if (done) filled.push(`${label} → « ${element[3]} »`);
  }
  return { filled, missing };
}
