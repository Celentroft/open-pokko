import { CATALOG } from "@/lib/connectors";
import { forgetAccount, givenAccount } from "./handoff";
import { computersOf } from "./computer";
import { GOOGLE } from "./google";
import { connectGoogle, googleServices } from "./google-setup";
import { addApi, addConnector, listConnectors } from "./mcp";
import { compile, fetchSpec } from "./openapi";
import { fetchKey, SERVICES } from "./web-flows";
import { keyNamed } from "./web-memory";

// Un Pok qui branche lui-même un connecteur : il va chercher la clé avec le navigateur, sans jamais
// la lire (il ne voit que « CLÉ_1 »), et l'utilisateur valide.

// Réservé à l'administrateur, comme depuis l'écran Connecteurs.
const admin = (user: any) => {
  if (user.role !== "admin") throw new Error("Seul l'administrateur peut ajouter un connecteur.");
};

// Ouvrent un dossier ou une machine : l'utilisateur les branche à la main.
const BY_HAND = new Set(["files", "servers"]);

const string = (description: string) => ({ type: "string", description });

// Une API web : on lit sa description avant de demander l'accord, pour montrer ce qu'elle permettra.
async function prepareApi(args: any, user: any) {
  const name = String(args.name ?? "").trim().slice(0, 40);
  if (!name) throw new Error("Donne un nom au connecteur.");
  const header = String(args.key_header ?? "").trim();
  if (header && !/^[A-Za-z0-9-]{1,40}$/.test(header)) throw new Error("Nom d'en-tête invalide.");
  const label = String(args.key ?? "").trim();
  const key = label ? keyNamed(user.id, label) : undefined;
  if (label && !key) throw new Error("Ce repère ne correspond à aucune clé vue : ouvre la page où la clé s'affiche, avec computer_web_open ou computer_web_read.");
  const loaded = await fetchSpec(String(args.spec).trim());
  const api = compile(loaded.spec, loaded.from, args.base_url);
  const writes = api.tools.filter((t) => !t.readOnly).length;
  return {
    args: { name, spec: String(args.spec).trim(), base_url: args.base_url ?? "", key: label, key_header: header },
    title: `Brancher l'API ${name}`,
    action: "Brancher",
    details: [
      ["Adresse de l'API", api.base],
      ["Outils", `${api.tools.length} : ${api.tools.length - writes} lectures libres, ${writes} qui demanderont ton accord`],
      ...(key ? [["Clé", `${key.slice(0, 4)}…${key.slice(-4)}`], ["Attention", "La clé sera envoyée à cette adresse."]] : []),
    ],
  };
}

export const CONNECTOR_TOOLS: Record<string, any> = {
  connector_list: {
    label: "Voir les connecteurs",
    icon: "read",
    description: "Liste les services qu'on peut brancher (MCP), ceux déjà branchés, et où créer leur clé.",
    parameters: { type: "object", properties: {}, additionalProperties: false },
    chip: () => "",
    run(_: any, { user }: any) {
      admin(user);
      const connected = listConnectors(user.id);
      return {
        data: {
          connected: connected.map((c) => (c.account ? `${c.name} (${c.account})` : c.name)),
          available: CATALOG.filter((c) => !connected.some((x) => x.catalog === c.id) && !BY_HAND.has(c.id)).map((c) => ({
            id: c.id,
            name: c.name,
            for: c.tagline,
            ...(c.transport === "oauth" || (c.login && Object.hasOwn(SERVICES, c.id)) ? { how: "connector_connect" } : c.login || (c.fields?.length ?? 0) > 1 ? { how: "L'utilisateur le branche lui-même : écran Connecteurs, en deux clics." } : { needsKey: !!c.fields }),
            ...(c.help ? { createKeyAt: c.help.url } : {}),
          })),
        },
        lines: [`${connected.length} connecteur(s) branché(s)`],
      };
    },
  },
  connector_connect: {
    label: "Connecter un service",
    icon: "run",
    description:
      "Branche GitHub, Notion, Linear, Brave Search, Google Agenda, Gmail, Google Drive, Docs, Sheets, Slides, Tasks, Contacts, Chat, Classroom, Maps ou BigQuery de bout en bout : ouvre les pages dans le navigateur, fait la configuration (y compris OAuth chez Google), attend que l'utilisateur se connecte et autorise. C'est l'outil à utiliser dès qu'on te demande de connecter un de ces services. connector « google » : toute la suite Google en une seule autorisation, et la mise à jour des services Google déjà branchés. Pour PLUSIEURS comptes Google ou un compte de plus : google_accounts, pas cet outil.",
    parameters: { type: "object", properties: { connector: { type: "string", enum: [...Object.keys(SERVICES), "google", ...Object.keys(GOOGLE)] }, email: { type: "string", description: "Pour Google : l'adresse Gmail de l'utilisateur, si tu la connais (elle est tapée pour lui à la connexion)" } }, required: ["connector"], additionalProperties: false },
    chip: (a: any) => CATALOG.find((c) => c.id === a.connector)?.name ?? String(a.connector ?? ""),
    logo: (a: any) => a.connector,
    approval: true,
    // Dure le temps que l'utilisateur se connecte : le bouton n'attend pas la fin.
    background: true,
    prepare(args: any, { user, row }: any) {
      admin(user);
      const google = Object.hasOwn(GOOGLE, args.connector) || args.connector === "google";
      const names = google ? googleServices(user.id, args.connector).map((id) => GOOGLE[id].name) : [];
      // Sur un terrier, la fenêtre s'ouvre dans son bureau : on la voit depuis la page Ordinateurs.
      const burrow = computersOf(user.id, JSON.parse(row.config)).some((c) => c.web && c.burrow);
      const service = google
        ? { todo: "Google demande que tu te connectes dans une fenêtre à part : connecte-toi, puis ferme-la. Ensuite clique « Autoriser » à la fin. Je fais la configuration (compte 5 minutes la première fois) ; si un bouton me résiste, je te l’indique dans la page.", rights: { "google-calendar": "Lire et modifier tes événements.", gmail: "Lire tes mails, écrire des brouillons et en envoyer (toujours après ton accord).", "google-drive": "Lire tes fichiers et créer de nouveaux documents (jamais modifier les autres).", "google-docs": "Lire tes documents, en créer et les modifier (toujours après ton accord).", "google-sheets": "Lire tes tableurs, en créer et les remplir (toujours après ton accord).", "google-slides": "Lire tes présentations, en créer et les modifier (toujours après ton accord).", "google-tasks": "Lire, ajouter, cocher et supprimer tes tâches.", "google-chat": "Lire tes conversations Google Chat et envoyer des messages (toujours après ton accord). Il faut un compte Google Workspace.", "google-contacts": "Lire tes contacts et en ajouter.", "google-classroom": "Lire tes cours, devoirs et annonces ; pour un professeur, préparer des annonces et des devoirs (toujours après ton accord).", "google-bigquery": "Explorer tes jeux de données BigQuery et lancer des requêtes SQL. Une requête qui modifie ou supprime des données demande toujours ton accord.", "google-maps": "Chercher des lieux, la météo et des itinéraires. Il faut lier un compte de facturation à ton projet Google Cloud : 10 000 recherches gratuites par mois, puis payant.", google: `Une seule autorisation pour : ${names.join(", ")}. Ce qui écrit ou envoie demande toujours ton accord.` }[args.connector as string] }
        : Object.hasOwn(SERVICES, args.connector)
          ? SERVICES[args.connector]
          : null;
      const entry = CATALOG.find((c) => c.id === args.connector);
      if (!service || !entry) throw new Error("Je ne sais pas encore brancher ce service tout seul.");
      if (entry.id !== "google" && listConnectors(user.id).some((c) => c.catalog === entry.id && !c.outdated)) throw new Error(`${entry.name} est déjà branché.${Object.hasOwn(GOOGLE, entry.id) ? " Pour ajouter un autre compte Google, utilise google_accounts avec son adresse." : ""}`);
      return {
        args: { connector: entry.id },
        title: `Connecter ${entry.name}`,
        action: "C’est parti",
        details: [["Ensuite", service.todo], ["Droits", service.rights], ...(google && burrow ? [["Où", "Sur le bureau du terrier : page Ordinateurs, « Ouvrir le bureau »"]] : [])],
      };
    },
    async execute({ connector, email }: any, { user, row, progress }: any) {
      admin(user);
      const entry = CATALOG.find((c) => c.id === connector);
      // Le compte donné en confiant la tâche (« Confier à… ») : l'adresse par défaut, et le mot de passe, jamais vu par le modèle.
      const given = givenAccount(user.id, row.id);
      if (Object.hasOwn(GOOGLE, connector) || connector === "google") {
        const done = await connectGoogle(user.id, JSON.parse(row.config), connector, String(email || given?.email || ""), progress, given?.password ?? "");
        forgetAccount(user.id, row.id);
        return done;
      }
      const key = await fetchKey(user.id, JSON.parse(row.config), SERVICES[connector], progress);
      await addConnector(user.id, { catalog: connector, values: { [(entry.key ?? entry).fields[0].key]: key } });
      return `${entry.name} est branché. Ses outils sont disponibles à partir du prochain message.`;
    },
  },
  connector_add: {
    label: "Brancher un connecteur",
    icon: "run",
    description:
      "Branche un service. Donne connector (un id de connector_list), ou name et url pour un autre serveur MCP, ou name et spec pour n'importe quelle API web : spec est l'adresse https de sa description OpenAPI au format JSON, chaque opération devient un outil. key : le repère CLÉ_1 vu sur la page où la clé s'affiche (jamais la clé elle-même) ; key_header : le nom de l'en-tête si l'API n'utilise pas « Authorization: Bearer » (ex. X-API-Key). Demande une validation.",
    parameters: {
      type: "object",
      properties: { connector: string("id du catalogue, ex. github"), name: string("Nom, pour un serveur hors catalogue"), url: string("Adresse https du serveur MCP, hors catalogue"), spec: string("Adresse https de la description OpenAPI (JSON) d'une API web"), base_url: string("Adresse de l'API, si elle n'est pas dans la description"), key_header: string("Nom de l'en-tête de la clé, ex. X-API-Key"), key: string("Repère de la clé, ex. CLÉ_1") },
      additionalProperties: false,
    },
    chip: (a: any) => CATALOG.find((c) => c.id === a.connector)?.name ?? String(a.connector ?? a.name ?? ""),
    logo: (a: any) => a.connector,
    approval: true,
    async prepare(args: any, { user }: any) {
      admin(user);
      if (args.spec) return prepareApi(args, user);
      const entry = args.connector ? CATALOG.find((c) => c.id === args.connector) : null;
      // « Fichiers » ouvre un dossier du serveur : à brancher à la main.
      if (entry?.transport === "oauth") throw new Error("Pour ce service, utilise connector_connect.");
      if (entry && ((entry.login && !entry.key) || entry.transport === "ssh" || (entry.fields?.length ?? 0) > 1)) throw new Error(`L'utilisateur branche ${entry.name} lui-même : écran Connecteurs.`);
      if (args.connector && (!entry || BY_HAND.has(entry.id))) throw new Error("Connecteur inconnu : regarde connector_list.");
      const label = String(args.key ?? "").trim();
      const key = label ? keyNamed(user.id, label) : undefined;
      if (label && !key) throw new Error("Ce repère ne correspond à aucune clé vue : ouvre la page où la clé s'affiche, avec computer_web_open ou computer_web_read.");
      const way = entry?.key ?? entry;
      if (way?.fields && !key) throw new Error(`Il faut une clé. Crée-la sur ${way.help?.url ?? "le site du service"} et donne son repère.`);
      let url = "";
      if (!entry) {
        // Seulement un serveur distant : jamais un programme à lancer sur le serveur.
        url = String(args.url ?? "").trim();
        if (!url.startsWith("https://")) throw new Error("L'adresse du serveur MCP doit commencer par https://.");
      }
      const name = entry?.name ?? String(args.name ?? "").trim().slice(0, 40);
      if (!name) throw new Error("Donne un nom au connecteur.");
      return {
        args: { connector: entry?.id ?? null, name, url, key: label },
        title: `Brancher ${name}`,
        action: "Brancher",
        details: [
          ["Service", name],
          ["Adresse", way ? (way.url ?? (way.command ? `${way.command} ${way.args.join(" ")}` : entry.name)) : url],
          ...(key ? [["Clé", `${key.slice(0, 7)}…${key.slice(-4)}`]] : []),
          // La clé ne doit partir que chez le service qui l'a donnée.
          ...(key && !entry ? [["Attention", "La clé sera envoyée à cette adresse."]] : []),
        ],
      };
    },
    async execute({ connector, name, url, key, spec, base_url, key_header }: any, { user }: any) {
      admin(user);
      const value = key ? keyNamed(user.id, key) : "";
      if (key && !value) throw new Error("La clé n'est plus en mémoire : retourne la chercher.");
      if (spec) {
        await addApi(user.id, { name, spec, base: base_url, headers: value ? { [key_header || "Authorization"]: key_header ? value : `Bearer ${value}` } : {} });
        return `${name} est branché. Ses outils sont disponibles à partir du prochain message.`;
      }
      if (connector) {
        const entry = CATALOG.find((c) => c.id === connector);
        const field = (entry?.key ?? entry)?.fields?.[0];
        await addConnector(user.id, { catalog: connector, values: field ? { [field.key]: value } : {} });
      } else {
        await addConnector(user.id, { name, transport: "http", url, headers: value ? `Authorization: Bearer ${value}` : "" });
      }
      return `${name} est branché. Ses outils sont disponibles à partir du prochain message.`;
    },
  },
};
