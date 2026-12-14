import { randomUUID } from "node:crypto";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { CATALOG } from "@/lib/connectors";
import { db } from "./db";
import { callGoogle, GOOGLE } from "./google";
import { callApi, compile, fetchSpec } from "./openapi";
import { decrypt, encrypt } from "./secret";

// Connecteurs MCP : des services extérieurs dont les outils sont proposés aux Poks.
// Chaque outil a un mode : « auto » (utilisé directement), « ask » (validation) ou « off ».

const CONNECT_MS = 90_000; // « npx » télécharge le serveur la première fois.
const MAX_TOOLS = 100;
const MAX_RESULT = 12_000;
export const MODES = ["auto", "ask", "off"];

const clients = (): Map<string, Promise<Client>> => ((globalThis as any).__pokkoMcp ??= new Map());

async function open(config: any): Promise<Client> {
  const client = new Client({ name: "open-pokko", version: "0.1.0" });
  let errors = "";
  let transport;
  if (config.transport === "stdio") {
    // Le programme ne reçoit que l'environnement minimal du SDK et ses propres variables :
    // jamais les secrets d'Open-Pokko.
    transport = new StdioClientTransport({ command: config.command, args: config.args, env: config.env, stderr: "pipe" });
    transport.stderr?.on("data", (chunk) => (errors = (errors + chunk).slice(-600)));
  } else {
    transport = new StreamableHTTPClientTransport(new URL(config.url), { requestInit: { headers: config.headers } });
  }
  try {
    await client.connect(transport, { timeout: CONNECT_MS });
  } catch (error) {
    await client.close().catch(() => {});
    const message = String(error.message ?? error);
    if (/401|403|unauthorized|forbidden|invalid_token|authorization header/i.test(message)) throw new Error("Le service refuse la connexion : vérifie la clé.");
    if (/ENOENT/.test(message)) throw new Error(`Commande « ${config.command} » introuvable sur le serveur.`);
    throw new Error(`Connexion impossible : ${(errors.trim().split("\n").at(-1) || message).slice(0, 300)}`);
  }
  return client;
}

// Une connexion par connecteur, gardée ouverte entre deux appels.
function connected(row: any): Promise<Client> {
  let client = clients().get(row.id);
  if (!client) {
    client = open(JSON.parse(decrypt(row.config))).then((c) => {
      c.onclose = () => clients().delete(row.id);
      return c;
    });
    clients().set(row.id, client);
    client.catch(() => clients().delete(row.id));
  }
  return client;
}

async function disconnect(id: string) {
  const client = clients().get(id);
  clients().delete(id);
  await client?.then((c) => c.close()).catch(() => {});
}

async function listTools(client: Client) {
  const tools = [];
  let cursor: string | undefined;
  do {
    const page = await client.listTools(cursor ? { cursor } : {});
    tools.push(...page.tools);
    cursor = page.nextCursor;
  } while (cursor && tools.length < MAX_TOOLS);
  return tools.slice(0, MAX_TOOLS).map((t) => {
    const { $schema, ...schema } = (t.inputSchema ?? { type: "object", properties: {} }) as any;
    return {
      name: t.name,
      title: String(t.title ?? t.annotations?.title ?? t.name.replace(/[_-]+/g, " ")).slice(0, 80),
      description: String(t.description ?? "").slice(0, 600),
      schema,
      readOnly: t.annotations?.readOnlyHint === true,
    };
  });
}

async function call(row: any, name: string, args: any) {
  const config = JSON.parse(decrypt(row.config));
  // Un service branché en OAuth2 : pas de serveur MCP, on appelle son API.
  if (config.transport === "oauth") return callGoogle(row, name, args);
  if (config.transport === "openapi") return callApi(config, name, args);
  const client = await connected(row);
  let result: any;
  try {
    result = await client.callTool({ name, arguments: args });
  } catch (error) {
    // Pas de nouvel essai : l'action a peut-être déjà eu lieu.
    await disconnect(row.id);
    throw new Error(`${row.name} : ${String(error.message).slice(0, 300)}`);
  }
  const text = (result.content ?? [])
    .map((part) => (part.type === "text" ? part.text : part.type === "resource" ? (part.resource?.text ?? part.resource?.uri) : `[${part.type}]`))
    .join("\n")
    .trim() || (result.structuredContent ? JSON.stringify(result.structuredContent) : "(réponse vide)");
  if (result.isError) throw new Error(`${row.name} : ${text.slice(0, 300)}`);
  return text.slice(0, MAX_RESULT);
}

// Appel direct d'un outil, pour le code d'Open-Pokko (la mémoire, par exemple).
export const callTool = call;

const rowsOf = (userId: number): any[] => db().prepare("SELECT * FROM connectors WHERE user_id = ? ORDER BY created_at").all(userId);

// Nom d'outil accepté par les fournisseurs IA : lettres, chiffres, _ et -, 64 caractères au plus.
const clean = (text: string) => text.normalize("NFD").replace(/\p{Diacritic}/gu, "").replace(/[^a-zA-Z0-9_-]+/g, "_");
export const toolId = (row: any, name: string) => `${clean(row.name).slice(0, 14).toLowerCase()}_${row.id.slice(0, 4)}__${clean(name)}`.slice(0, 64);

// Les outils des connecteurs d'un Pok, sous la même forme que les outils intégrés (voir tools.ts).
export function connectorTools(userId: number, agentId: string): Record<string, any> {
  const tools: Record<string, any> = {};
  for (const row of rowsOf(userId)) {
    const agents = row.agents ? JSON.parse(row.agents) : null; // null : tous les Poks
    if (agents && !agents.includes(agentId)) continue;
    const modes = JSON.parse(row.modes);
    for (const t of JSON.parse(row.tools)) {
      const mode = modes[t.name] ?? "ask";
      if (mode === "off") continue;
      tools[toolId(row, t.name)] = {
        label: `${row.name} · ${t.title}`,
        icon: mode === "auto" ? "read" : "run",
        approval: mode === "ask",
        description: `[${row.name}] ${t.description}`,
        parameters: t.schema,
        chip: (args) => String(Object.values(args ?? {}).find((v) => typeof v === "string") ?? "").slice(0, 60),
        async run(args) {
          const text = await call(row, t.name, args);
          const excerpt = text.replace(/\s+/g, " ");
          return { data: { result: text }, lines: [excerpt.length > 220 ? `${excerpt.slice(0, 220)}…` : excerpt] };
        },
        prepare: (args) => ({
          args,
          title: `${row.name} : ${t.title}`,
          action: "Autoriser",
          details: Object.entries(args ?? {}).slice(0, 8).map(([k, v]) => [k, (typeof v === "string" ? v : JSON.stringify(v)).slice(0, 600)]),
        }),
        execute: async (args) => (await call(row, t.name, args)).slice(0, 1500),
      };
    }
  }
  return tools;
}

// Ce que le navigateur voit d'un connecteur : jamais ses clés.
function publicConnector(row: any) {
  const config = JSON.parse(decrypt(row.config));
  const modes = JSON.parse(row.modes);
  return {
    id: row.id,
    catalog: row.catalog,
    name: row.name,
    // L'adresse sans ses paramètres (ils peuvent contenir une clé), ou le seul nom du programme.
    source: config.transport === "oauth" ? "Connecté avec ton compte Google" : config.transport === "stdio" ? config.command : new URL(config.url ?? config.base).origin,
    // Droits Google élargis depuis : il faut rebrancher pour les obtenir.
    outdated: config.transport === "oauth" && config.scope !== GOOGLE[config.service]?.scope,
    agents: row.agents ? JSON.parse(row.agents) : null,
    tools: JSON.parse(row.tools).map((t) => ({ name: t.name, title: t.title, description: t.description, mode: modes[t.name] ?? "ask" })),
  };
}

export const listConnectors = (userId: number) => rowsOf(userId).map(publicConnector);

// Le connecteur du catalogue, s'il est branché et que ce Pok peut s'en servir.
export function connectorFor(userId: number, catalog: string, agentId: string) {
  return rowsOf(userId).find((r) => r.catalog === catalog && (!r.agents || JSON.parse(r.agents).includes(agentId)));
}

// Google Agenda, pour l'afficher à son propriétaire (quels que soient les Poks autorisés).
export const googleCalendar = (userId: number) => rowsOf(userId).find((r) => r.catalog === "google-calendar");

const fill = (text: string, values: Record<string, string>) => text.replace(/\{(\w+)\}/g, (_, key) => values[key] ?? "");
const fillAll = (object: Record<string, string> = {}, values: Record<string, string>) =>
  Object.fromEntries(Object.entries(object).map(([k, v]) => [k, fill(v, values)]));

// Découpe « npx -y paquet "un dossier" » en arguments, sans passer par un shell.
const words = (line: string) => (line.match(/"[^"]*"|'[^']*'|\S+/g) ?? []).map((w) => w.replace(/^(["'])(.*)\1$/, "$2"));
// Lignes « Nom=valeur » ou « Nom: valeur ».
function pairs(text: string, separator: RegExp) {
  const result: Record<string, string> = {};
  for (const line of String(text ?? "").split("\n").map((l) => l.trim()).filter(Boolean)) {
    const match = line.match(separator);
    if (!match) throw new Error(`Ligne illisible : « ${line.slice(0, 40)} ».`);
    result[match[1].trim()] = match[2].trim();
  }
  return result;
}

// La configuration demandée : une fiche de la marketplace, ou un connecteur personnalisé.
function configFrom(input: any) {
  if (input.catalog) {
    const entry = CATALOG.find((c) => c.id === input.catalog);
    if (!entry) throw new Error("Connecteur inconnu.");
    if (entry.transport === "oauth") throw new Error(`Demande à un Pok qui a un ordinateur : « Branche ${entry.name} ».`);
    const values: Record<string, string> = {};
    for (const field of entry.fields ?? []) {
      values[field.key] = String(input.values?.[field.key] ?? "").trim();
      if (!values[field.key]) throw new Error(`Il manque : ${field.label}.`);
    }
    const config =
      entry.transport === "http"
        ? { transport: "http", url: fill(entry.url, values).replace(/\/+mcp$/, "/mcp"), headers: fillAll(entry.headers, values) }
        : { transport: "stdio", command: entry.command, args: entry.args.map((a) => fill(a, values)), env: fillAll(entry.env, values) };
    return { name: entry.name, catalog: entry.id, readOnly: !!entry.readOnly, auto: entry.autoTools ?? [], config };
  }
  const name = String(input.name ?? "").trim().slice(0, 40);
  if (!name) throw new Error("Donne un nom au connecteur.");
  if (input.transport === "stdio") {
    const [command, ...args] = words(String(input.command ?? ""));
    if (!command) throw new Error("Indique la commande à lancer.");
    return { name, catalog: null, readOnly: false, auto: [], config: { transport: "stdio", command, args, env: pairs(input.env, /^([^=]+)=(.*)$/) } };
  }
  let url: URL;
  try {
    url = new URL(String(input.url ?? "").trim());
  } catch {
    throw new Error("Adresse invalide (ex. https://exemple.com/mcp).");
  }
  if (!["http:", "https:"].includes(url.protocol)) throw new Error("L’adresse doit commencer par http:// ou https://.");
  return { name, catalog: null, readOnly: false, auto: [], config: { transport: "http", url: url.href, headers: pairs(input.headers, /^([^:]+):(.*)$/) } };
}

// Se connecte, lit la liste des outils, et n'enregistre que si tout marche.
export async function addConnector(userId: number, input: any) {
  if (input.transport === "openapi") return addApi(userId, { name: input.name, spec: input.url, base: input.base, headers: pairs(input.headers, /^([^:]+):(.*)$/) });
  const { name, catalog, readOnly, auto, config } = configFrom(input);
  const client = await open(config);
  let tools;
  try {
    tools = await listTools(client);
  } finally {
    await client.close().catch(() => {});
  }
  if (!tools.length) throw new Error("Ce serveur ne propose aucun outil.");
  // Par prudence, seul ce qui est annoncé comme une simple lecture s'utilise sans demander.
  const modes = Object.fromEntries(tools.map((t) => [t.name, readOnly || t.readOnly || auto.includes(t.name) ? "auto" : "ask"]));
  const id = randomUUID();
  db()
    .prepare("INSERT INTO connectors (id, user_id, catalog, name, config, tools, modes, agents, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, NULL, ?)")
    .run(id, userId, catalog, name, encrypt(JSON.stringify(config)), JSON.stringify(tools), JSON.stringify(modes), Date.now());
  return id;
}

// N'importe quelle API web, à partir de sa description OpenAPI.
export async function addApi(userId: number, { name, spec, base, headers }: { name: string; spec: string; base?: string; headers?: Record<string, string> }) {
  const label = String(name ?? "").trim().slice(0, 40);
  if (!label) throw new Error("Donne un nom au connecteur.");
  const loaded = await fetchSpec(String(spec ?? "").trim());
  const { base: root, tools, ops } = compile(loaded.spec, loaded.from, base);
  const modes = Object.fromEntries(tools.map((t) => [t.name, t.readOnly ? "auto" : "ask"]));
  const id = randomUUID();
  db()
    .prepare("INSERT INTO connectors (id, user_id, catalog, name, config, tools, modes, agents, created_at) VALUES (?, ?, NULL, ?, ?, ?, ?, NULL, ?)")
    .run(id, userId, label, encrypt(JSON.stringify({ transport: "openapi", base: root, headers: headers ?? {}, ops })), JSON.stringify(tools), JSON.stringify(modes), Date.now());
  return id;
}

// Un service autorisé en OAuth2 : ses outils sont connus d'avance.
export function addOAuthConnector(userId: number, catalog: string, service: { name: string; tools: any[] }, config: any) {
  const tools = service.tools.map(({ run, ...t }) => t);
  const modes = Object.fromEntries(tools.map((t) => [t.name, t.readOnly ? "auto" : "ask"]));
  db().prepare("DELETE FROM connectors WHERE user_id = ? AND catalog = ?").run(userId, catalog);
  db()
    .prepare("INSERT INTO connectors (id, user_id, catalog, name, config, tools, modes, agents, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, NULL, ?)")
    .run(randomUUID(), userId, catalog, service.name, encrypt(JSON.stringify(config)), JSON.stringify(tools), JSON.stringify(modes), Date.now());
}

const find = (userId: number, id: string): any => db().prepare("SELECT * FROM connectors WHERE id = ? AND user_id = ?").get(id, userId);

// Change qui peut s'en servir, ou le mode de certains outils.
export function updateConnector(userId: number, id: string, { agents, modes }: { agents?: any; modes?: any }) {
  const row = find(userId, id);
  if (!row) return false;
  if (agents !== undefined) {
    db().prepare("UPDATE connectors SET agents = ? WHERE id = ?").run(Array.isArray(agents) ? JSON.stringify(agents.map(String)) : null, id);
  }
  if (modes) {
    const next = JSON.parse(row.modes);
    for (const [tool, mode] of Object.entries(modes)) if (tool in next && MODES.includes(mode as string)) next[tool] = mode;
    db().prepare("UPDATE connectors SET modes = ? WHERE id = ?").run(JSON.stringify(next), id);
  }
  return true;
}

export async function removeConnector(userId: number, id: string) {
  if (!find(userId, id)) return false;
  await disconnect(id);
  db().prepare("DELETE FROM connectors WHERE id = ?").run(id);
  return true;
}
