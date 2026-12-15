import { saveShot } from "./browser";
import { computersOf, perform, pick, settings } from "./computer";
import { send } from "./devices";
import { findFile, saveFiles } from "./files";
import { ELEMENT } from "./web-memory";
import { searchUrls } from "./web";

// Des outils qui font en un appel ce qu'un petit modèle raterait en dix (voir OUTILS.md) :
// lire l'écran en texte, cliquer sur un mot, ouvrir une application, remplir un formulaire,
// trouver une page sur un site, échanger des fichiers avec l'ordinateur.

const string = (description: string) => ({ type: "string", description });
const COMPUTER = { computer: string("Nom de l'ordinateur, s'il y en a plusieurs") };

// Seulement un terrier : sur le PC de l'utilisateur, l'écran est à lui.
function burrowOf(context: any, wanted?: string) {
  const config = settings(context);
  const burrows = computersOf(context.user.id, config).filter((c) => c.burrow);
  if (!burrows.length) throw new Error("Il faut un terrier : crée-lui un bureau (« Lui créer un bureau » dans son carnet).");
  return { config, computer: pick(context.user.id, { ...config, computerId: undefined }, wanted ?? burrows.find((c) => c.online)?.id ?? burrows[0].id) };
}

async function job(context: any, kind: string, args: any, wanted?: string, timeout = 60_000) {
  const { computer, config } = burrowOf(context, wanted);
  if (!computer.burrow) throw new Error("Cet outil marche sur un terrier, pas sur le PC de l'utilisateur.");
  const result = await send(computer.id, { kind, args, approved: true, by: config.name }, timeout);
  if (result.error) throw new Error(result.error);
  return { result, computer };
}

// La capture, pour que l'utilisateur voie ; le modèle, lui, reçoit le texte.
async function shot(context: any, result: any, name: string) {
  if (!result.image) return undefined;
  const saved = await saveShot(context.row.id, Buffer.from(result.image, "base64"));
  return { browser: { shot: saved, url: "", title: `Écran de ${name}` } };
}

const tool = (definition: any) => ({ icon: "run", ...definition, parameters: { type: "object", additionalProperties: false, ...definition.parameters, properties: { ...definition.parameters.properties, ...COMPUTER } } });

export const SCREEN_TOOLS: Record<string, any> = {
  computer_screen_read: tool({
    label: "Lire l'écran",
    icon: "read",
    description:
      "Lit l'écran de ton terrier EN TEXTE : chaque ligne écrite avec sa position, et les fenêtres ouvertes (celle de devant d'abord). " +
      "C'est ta façon de « voir » une application (Thunderbird, une fenêtre de connexion, un programme) sans lire d'image. Ensuite, clique avec computer_click_text.",
    parameters: { properties: {} },
    chip: () => "",
    async run(args: any, context: any) {
      const { result, computer } = await job(context, "screen_read", {}, args.computer);
      const next = result.lines.length ? "Pour cliquer sur un de ces textes : computer_click_text avec le texte exact." : "L'écran est vide ou illisible. Ouvre une application avec computer_app.";
      return { data: { windows: result.windows, lines: result.lines, next }, lines: [`${result.lines.length} lignes · ${result.windows.map((w: any) => w.title).join(", ") || "aucune fenêtre"}`], view: await shot(context, (await send(computer.id, { kind: "screen", args: {}, by: settings(context).name }, 20_000).catch(() => ({}))) as any, computer.name) };
    },
  }),
  computer_click_text: tool({
    label: "Cliquer sur un texte",
    description:
      "Clique sur un texte visible sur l'écran de ton terrier, ex. « Suivant », « Accepter », « Envoyer », le nom d'un dossier. Pas besoin de voir l'écran ni de coordonnées. " +
      "Renvoie le texte de l'écran après le clic. Si le texte apparaît plusieurs fois, nth choisit lequel (1 = le plus haut).",
    parameters: { properties: { text: string("Le texte à cliquer, tel qu'il est écrit à l'écran"), nth: { type: "integer", minimum: 1, description: "Lequel, s'il y en a plusieurs (1 par défaut)" }, double: { type: "boolean", description: "Double clic (ouvrir un fichier)" } }, required: ["text"] },
    chip: (a: any) => String(a.text ?? ""),
    async run(args: any, context: any) {
      const { result, computer } = await job(context, "click_text", { text: String(args.text ?? ""), nth: args.nth ?? 1, double: args.double === true }, args.computer);
      return { data: { output: result.output, windows: result.windows, lines: result.lines, next: "Vérifie dans les lignes ci-dessus que l'écran a changé comme prévu." }, lines: [result.output], view: await shot(context, result, computer.name) };
    },
  }),
  computer_app: tool({
    label: "Application",
    description:
      "Ouvre, met devant ou ferme une application de ton terrier par son nom : thunderbird (mail), chromium (navigateur), terminal, ou un programme installé. action list : les fenêtres ouvertes. " +
      "Après open ou focus, le clavier (computer_type, computer_key) écrit dans cette application.",
    parameters: { properties: { action: { type: "string", enum: ["open", "focus", "close", "list"] }, name: string("Nom de l'application, ex. thunderbird") }, required: ["action"] },
    chip: (a: any) => `${a.action ?? ""} ${a.name ?? ""}`.trim(),
    async run(args: any, context: any) {
      const { result, computer } = await job(context, "app", { action: String(args.action ?? ""), name: String(args.name ?? "") }, args.computer);
      return { data: { output: result.output, windows: result.windows, next: "Lis l'écran avec computer_screen_read pour voir l'application." }, lines: [result.output ?? `${result.windows?.length ?? 0} fenêtres`], view: await shot(context, result, computer.name) };
    },
  }),
  computer_file_get: tool({
    label: "Récupérer un fichier",
    icon: "read",
    description:
      "Récupère un fichier de ton terrier (un téléchargement, un document créé) et le donne à l'utilisateur dans la conversation. Sans chemin : le dernier fichier téléchargé par le navigateur. " +
      "Le fichier est aussi lisible ensuite avec read_file.",
    parameters: { properties: { path: string("Chemin du fichier, ex. ~/Downloads/facture.pdf. Vide : le dernier téléchargement") } },
    chip: (a: any) => String(a.path ?? "dernier téléchargement"),
    async run(args: any, context: any) {
      let path = String(args.path ?? "").trim();
      if (!path) {
        const { result } = await job(context, "run", { command: "ls -t ~/Downloads 2>/dev/null | grep -v '\\.crdownload$' | head -1" }, args.computer);
        const name = String(result.output ?? "").trim();
        if (!name) throw new Error("Aucun fichier téléchargé dans ~/Downloads. Clique d'abord sur le lien de téléchargement de la page.");
        path = `~/Downloads/${name}`;
      }
      const { result } = await job(context, "file_get", { path }, args.computer, 120_000);
      const [saved] = await saveFiles(context.user.id, context.row.id, [{ name: result.name, data: result.base64 } as any]);
      return { data: { file: result.name, bytes: result.size, next: "L'utilisateur voit le fichier sous ta réponse. Tu peux le lire avec read_file." }, view: { file: { id: saved.id, name: result.name, size: result.size } }, lines: [result.name] };
    },
  }),
  computer_file_send: tool({
    label: "Envoyer un fichier",
    description: "Copie un fichier de la conversation (envoyé par l'utilisateur ou écrit par toi) sur ton terrier, pour l'ouvrir ou l'envoyer dans un site (computer_web_upload). Renvoie son chemin.",
    parameters: { properties: { name: string("Nom du fichier dans la conversation, ex. cv.pdf") }, required: ["name"] },
    chip: (a: any) => String(a.name ?? ""),
    async run(args: any, context: any) {
      const { db } = await import("./db");
      const row: any = db().prepare("SELECT id FROM files WHERE user_id = ? AND agent_id = ? AND name = ? ORDER BY created_at DESC LIMIT 1").get(context.user.id, context.row.id, String(args.name ?? ""));
      if (!row) throw new Error(`Aucun fichier « ${args.name} » dans cette conversation. Regarde list_files.`);
      const file = findFile(context.user.id, row.id);
      const bytes = file.data ? Buffer.from(file.data) : Buffer.from(String(file.text ?? ""), "utf8");
      const safe = String(file.name).replace(/[^\w.-]+/g, "_");
      const { result } = await job(context, "file_put", { path: `~/Documents/${safe}`, base64: bytes.toString("base64") }, args.computer, 120_000);
      return { data: { path: result.path, next: `Le fichier est sur le terrier : ${result.path}` }, lines: [String(result.path)] };
    },
  }),
};

// Un formulaire, une page à trouver, un fichier à joindre : sur le navigateur piloté (terrier ou PC).
export const WEB_PLUS_TOOLS: Record<string, any> = {
  computer_web_fill: {
    label: "Remplir un formulaire",
    icon: "run",
    description:
      "Remplit un formulaire de la page ouverte en un seul appel : donne les champs par leur nom tel qu'il est affiché (« Nom », « Ville », « E-mail »…) et leur valeur. Les listes prennent le choix écrit. " +
      "Ne clique pas sur Envoyer : tu le fais ensuite avec computer_web_click, après avoir vérifié. Renvoie ce qui a été rempli et ce qui n'a pas été trouvé.",
    parameters: {
      type: "object",
      properties: { fields: { type: "object", description: "Les champs : { \"Nom\": \"Dupont\", \"Ville\": \"Lyon\" }", additionalProperties: { type: "string" } }, ...COMPUTER },
      required: ["fields"],
      additionalProperties: false,
    },
    chip: (a: any) => Object.keys(a.fields ?? {}).join(", ").slice(0, 70),
    async run(args: any, context: any) {
      const fields = Object.entries(args.fields ?? {}).map(([k, v]) => [String(k), String(v)]);
      if (!fields.length) throw new Error("Donne au moins un champ : { \"Nom\": \"Dupont\" }.");
      const page: any = (await perform("web_read", { computer: args.computer }, context, true, "web")).data;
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
        const done = await perform("web_type", { ref: Number(element[1]), text: value, computer: args.computer }, context, true, "web").then(() => true, (e) => (missing.push(`${label} (${e.message})`), false));
        if (done) filled.push(`${label} → « ${element[3]} »`);
      }
      const { data, view } = await perform("web_read", { computer: args.computer }, context, true, "web");
      const next = missing.length
        ? `Pas trouvé : ${missing.join(", ")}. Regarde les champs de la page (elements) et remplis-les avec computer_web_type, puis vérifie avant d'envoyer.`
        : "Tout est rempli. Vérifie la page, puis clique sur le bouton d'envoi avec computer_web_click.";
      return { data: { filled, missing, next, ...data }, view, lines: [...filled, ...missing.map((m) => `Pas trouvé : ${m}`)] };
    },
  },
  computer_web_find: {
    label: "Trouver une page",
    icon: "read",
    description:
      "Trouve sur un site la page qui parle de quelque chose, et l'ouvre : « la page où on change son mot de passe sur github.com », « les tarifs sur free.fr ». " +
      "Plus sûr que de cliquer de lien en lien. Renvoie la page ouverte et les autres pages trouvées.",
    parameters: { type: "object", properties: { site: string("Le site, ex. github.com"), what: string("Ce que tu cherches, ex. changer le mot de passe"), ...COMPUTER }, required: ["site", "what"], additionalProperties: false },
    chip: (a: any) => `${a.site ?? ""} · ${a.what ?? ""}`,
    async run(args: any, context: any) {
      const site = String(args.site ?? "").replace(/^https?:\/\//, "").split("/")[0].replace(/^www\./, "").trim().toLowerCase();
      if (!/^[\w.-]+\.[a-z]{2,}$/i.test(site)) throw new Error("Donne le site sous la forme exemple.com.");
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
      const opened = await perform("web_open", { url: pages[0].url, computer: args.computer }, context, true, "web");
      return {
        data: { status: "opened", others: pages.slice(1), next: "Voici la page. Si ce n'est pas la bonne, ouvre une des autres (others) avec computer_web_open.", ...opened.data },
        view: opened.view,
        lines: [pages[0].title || pages[0].url],
      };
    },
  },
  computer_web_upload: {
    label: "Joindre un fichier",
    icon: "run",
    description:
      "Met un fichier dans un champ « Choisir un fichier » / « Joindre » / « Parcourir » de la page. Le fichier doit être sur le terrier : envoie d'abord celui de la conversation avec computer_file_send, qui donne son chemin.",
    parameters: { type: "object", properties: { ref: { type: "integer", description: "Numéro du champ de fichier, vu sur la dernière lecture" }, path: string("Chemin du fichier sur le terrier, ex. /home/pok/Documents/cv.pdf"), ...COMPUTER }, required: ["ref", "path"], additionalProperties: false },
    chip: (a: any) => String(a.path ?? "").split("/").pop(),
    async run(args: any, context: any) {
      const path = String(args.path ?? "").replace(/^~\//, "/home/pok/");
      const { data, view } = await perform("web_upload", { ref: Number(args.ref), path, computer: args.computer }, context, true, "web");
      return { data: { ...data, next: "Le fichier est joint. Vérifie la page, puis envoie le formulaire." }, view, lines: [path.split("/").pop()] };
    },
  },
};
