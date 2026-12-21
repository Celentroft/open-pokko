import { randomBytes, randomUUID } from "node:crypto";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { type Connector, CATALOG } from "@/lib/connectors";
import { db } from "./db";
import { askAccount, callGoogle, fillDefaults, GOOGLE, googleToken } from "./google";
import { LoginNeeded, REFUSED, type OAuthState, oauthProvider, tidyOAuthError } from "./mcp-oauth";
import { callApi, compile, fetchSpec } from "./openapi";
import { decrypt, encrypt } from "./secret";
import { callServer, checkHost, type Host, pasteCommand, readHost, serverTools, sshKey } from "./servers";
import { callService, SERVICES } from "./services";
import { agendaView } from "./result-views";
import { privateFetch } from "./tailnet";

// Connecteurs MCP : des services extérieurs dont les outils sont proposés aux Poks.
// Chaque outil a un mode : « auto » (utilisé directement), « ask » (validation) ou « off ».

const CONNECT_MS = 90_000; // « npx » télécharge le serveur la première fois.
const MAX_TOOLS = 100;
const MAX_RESULT = 12_000;
export const MODES = ["auto", "ask", "off"];

const clients = (): Map<string, Promise<Client>> => ((globalThis as any).__pokkoMcp ??= new Map());

// `provider` : pour un service où l'utilisateur s'est connecté avec son compte (OAuth).
async function open(config: any, provider?: ReturnType<typeof oauthProvider>): Promise<Client> {
  const client = new Client({ name: "open-pokko", version: "0.3.4" });
  let errors = "";
  let transport;
  if (config.transport === "stdio") {
    // Le programme ne reçoit que l'environnement minimal du SDK et ses propres variables :
    // jamais les secrets d'Open-Pokko.
    transport = new StdioClientTransport({ command: config.command, args: config.args, env: config.env, stderr: "pipe" });
    transport.stderr?.on("data", (chunk) => (errors = (errors + chunk).slice(-600)));
  } else {
    transport = new StreamableHTTPClientTransport(new URL(config.url), { requestInit: { headers: config.headers }, fetch: privateFetch, authProvider: provider });
  }
  try {
    await client.connect(transport, { timeout: CONNECT_MS });
  } catch (error) {
    await client.close().catch(() => {});
    const message = String(error.message ?? error);
    if (error instanceof LoginNeeded || (provider && REFUSED.test(message))) throw error;
    if (/401|403|unauthorized|forbidden|invalid_token|authorization header/i.test(message)) throw new Error("Le service refuse la connexion : vérifie la clé.");
    if (/ENOENT/.test(message)) throw new Error(`Commande « ${config.command} » introuvable sur le serveur.`);
    throw new Error(`Connexion impossible : ${(errors.trim().split("\n").at(-1) || message).slice(0, 300)}`);
  }
  return client;
}

// Les jetons se renouvellent tout seuls : on garde les derniers.
function patchConfig(id: string, change: any) {
  const row: any = db().prepare("SELECT config FROM connectors WHERE id = ?").get(id);
  if (row) db().prepare("UPDATE connectors SET config = ? WHERE id = ?").run(encrypt(JSON.stringify({ ...JSON.parse(decrypt(row.config)), ...change })), id);
}

// Une connexion par connecteur, gardée ouverte entre deux appels.
function connected(row: any): Promise<Client> {
  let client = clients().get(row.id);
  if (!client) {
    const config = JSON.parse(decrypt(row.config));
    client = open(config, config.oauth ? oauthProvider(config.oauth, { save: (oauth) => patchConfig(row.id, { oauth }) }) : undefined).then((c) => {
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

// ── Google : son serveur MCP officiel quand il répond, sinon son API ──
// Même compte, même jeton. On vérifie à la connexion (et de temps en temps ensuite) que le serveur MCP
// accepte vraiment nos appels : il faut que le service MCP soit activé dans le projet Google Cloud.
const RECHECK_MS = 6 * 3600_000;
const GOOGLE_AUTH = /\b401\b|unauthori[sz]ed|invalid.?token|invalid authentication|authentication credential/i;
const GOOGLE_REFUSED = new RegExp(`SERVICE_DISABLED|has not been used|is disabled|not been enabled|billing|ACCESS_TOKEN_SCOPE_INSUFFICIENT|insufficient.*scope|${GOOGLE_AUTH.source}`, "i");
const googleClients = (): Map<string, { client: Promise<Client>; token: string }> => ((globalThis as any).__pokkoGoogleMcp ??= new Map());

async function googleClient(row: any, force = false) {
  const config = JSON.parse(decrypt(row.config));
  const token = await googleToken(row, force);
  const cached = googleClients().get(row.id);
  if (cached && cached.token === token) return cached.client;
  cached?.client.then((c) => c.close()).catch(() => {});
  const client = open({ transport: "http", url: GOOGLE[config.service].mcp, headers: { Authorization: `Bearer ${token}` } });
  googleClients().set(row.id, { client, token });
  client.catch(() => googleClients().delete(row.id));
  return client;
}

async function viaGoogleMcp(row: any, name: string, args: any) {
  const config = JSON.parse(decrypt(row.config));
  const defaults = GOOGLE[config.service]?.defaults;
  if (defaults) args = { ...fillDefaults(defaults, config), ...Object.fromEntries(Object.entries(args ?? {}).filter(([, v]) => v !== "" && v != null)) };
  // Jeton refusé (en erreur HTTP ou dans la réponse) : l'appel n'a pas eu lieu, on réessaie une fois avec un jeton neuf.
  const refused = (text: string) => GOOGLE_AUTH.test(text);
  const first = (result: any) => (result.isError ? String(result.content?.[0]?.text ?? "") : "");
  let result: any;
  try {
    result = await (await googleClient(row)).callTool({ name, arguments: args });
  } catch (error) {
    if (!refused(String(error.message))) throw new Error(`${row.name} : ${String(error.message).slice(0, 300)}`);
  }
  if (!result || refused(first(result))) result = await (await googleClient(row, true)).callTool({ name, arguments: args });
  const text = (result.content ?? []).map((part) => (part.type === "text" ? part.text : `[${part.type}]`)).join("\n").trim() || (result.structuredContent ? JSON.stringify(result.structuredContent) : "(réponse vide)");
  if (result.isError) throw new Error(`${row.name} : ${text.slice(0, 300)}`);
  const note = GOOGLE[config.service]?.note;
  return note ? `${text.slice(0, MAX_RESULT - note.length - 2)}\n\n${note}` : text.slice(0, MAX_RESULT);
}

// Choisit le chemin d'un connecteur Google et met sa liste d'outils à jour : ceux du serveur MCP
// (plus les nôtres qu'il n'a pas), ou ceux de l'API. Ne lève jamais d'erreur : au pire, on reste sur l'API.
export async function checkGoogleMcp(id: string) {
  const row: any = db().prepare("SELECT * FROM connectors WHERE id = ?").get(id);
  if (!row) return;
  const config = JSON.parse(decrypt(row.config));
  const service = GOOGLE[config.service];
  if (config.transport !== "oauth" || !service) return;
  const ours = service.tools.map(({ run, ...t }) => t);
  let next: any;
  try {
    const client = await googleClient(row);
    const listed = await listTools(client);
    // Une liste vide : le serveur existe mais ne nous ouvre rien (programme Developer Preview de Google…).
    if (!listed.length) throw new Error("Le serveur MCP de Google ne propose aucun outil à ce compte.");
    const tools = listed.map((t) => ({
      ...t,
      ...(service.readOnly ? { readOnly: true } : {}),
      // Le modèle ne connaît pas l'id du projet : on le lui donne.
      ...(service.defaults ? { description: `${t.description ?? ""}\n(Par défaut : ${Object.entries(fillDefaults(service.defaults, config)).map(([k, v]) => `${k} = ${v}`).join(", ")})` } : {}),
    }));
    // La liste se lit sans jeton : un vrai appel, en lecture seule, prouve que le service est activé.
    if (service.probe) {
      const [probe, probeArgs] = service.probe;
      if (tools.some((t) => t.name === probe)) {
        const answer: any = await client.callTool({ name: probe, arguments: fillDefaults(probeArgs, config) });
        if (answer.isError) throw new Error(String(answer.content?.[0]?.text ?? "refus").slice(0, 200));
      }
    } else {
      // Pas d'outil de lecture sans argument : on lit un fichier qui n'existe pas. « Introuvable » prouve
      // que le serveur a accepté le jeton ; seul un refus d'accès (service non activé, droit manquant) compte.
      const reader = tools.find((t) => /^(read|get)_/.test(t.name));
      if (reader) {
        const args = Object.fromEntries((reader.schema?.required ?? []).map((key: string) => [key, "pokko-probe"]));
        let refused = "";
        try {
          const answer: any = await client.callTool({ name: reader.name, arguments: args });
          if (answer.isError) refused = String(answer.content?.[0]?.text ?? "");
        } catch (error) {
          refused = String(error.message ?? error);
        }
        if (GOOGLE_REFUSED.test(refused)) throw new Error(refused.slice(0, 200));
      }
    }
    const names = new Set(tools.map((t) => t.name));
    next = { via: "mcp", mcpTools: [...names], tools: [...tools, ...ours.filter((t) => service.keep.includes(t.name) && !names.has(t.name))] };
  } catch (error) {
    googleClients().delete(row.id);
    next = { via: "api", mcpError: String(error.message ?? error).slice(0, 200), tools: ours };
  }
  const latest: any = db().prepare("SELECT * FROM connectors WHERE id = ?").get(id);
  if (!latest) return;
  const { tools, ...change } = next;
  replaceTools(latest, { ...JSON.parse(decrypt(latest.config)), ...change, checkedAt: Date.now() }, tools);
}

async function callGoogleTool(row: any, config: any, name: string, args: any) {
  // Sur l'API : de temps en temps, on regarde si le serveur MCP est devenu disponible.
  if (config.via !== "mcp" && Date.now() - (config.checkedAt ?? 0) > RECHECK_MS) void checkGoogleMcp(row.id);
  if (config.via === "mcp" && (config.mcpTools ?? []).includes(name)) return viaGoogleMcp(row, name, args);
  return callGoogle(row, name, args);
}

async function call(row: any, name: string, args: any) {
  const config = JSON.parse(decrypt(row.config));
  // Un service Google branché avec le compte de l'utilisateur : son serveur MCP officiel, ou son API.
  if (config.transport === "oauth") return callGoogleTool(row, config, name, args);
  if (config.transport === "openapi") return callApi(config, name, args);
  if (config.transport === "ssh") return callServer(row.user_id, config, name, args);
  if (config.transport === "service") return (await callService(config, name, args)).slice(0, MAX_RESULT);
  const client = await connected(row);
  let result: any;
  try {
    result = await client.callTool({ name, arguments: args });
  } catch (error) {
    // Pas de nouvel essai : l'action a peut-être déjà eu lieu.
    await disconnect(row.id);
    if (error instanceof LoginNeeded) throw error;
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

// La carte à valider d'une commande se lit sans connaître les noms des paramètres.
const SERVER_LABELS: Record<string, string> = { server: "Serveur", command: "Commande", seconds: "Durée maximale (s)" };

const SEEN = "L'utilisateur voit déjà ces événements sur une frise (trous et conflits compris) : ne recopie JAMAIS la liste. Réponds en une phrase au plus, seulement si on t'a demandé autre chose que de les voir.";

// Les outils des connecteurs d'un Pok, sous la même forme que les outils intégrés (voir tools.ts).
export function connectorTools(userId: number, agentId: string): Record<string, any> {
  const tools: Record<string, any> = {};
  // null : tous les Poks.
  const mine = rowsOf(userId).filter((row) => !row.agents || JSON.parse(row.agents).includes(agentId));
  for (const row of mine) {
    // Plusieurs comptes Google pour ce service : un seul jeu d'outils, avec le compte en paramètre.
    const same = Object.hasOwn(GOOGLE, row.catalog ?? "") ? mine.filter((r) => r.catalog === row.catalog) : [];
    if (same.length > 1) {
      if (same[0] === row) Object.assign(tools, accountTools(same));
      continue;
    }
    const modes = JSON.parse(row.modes);
    for (const t of JSON.parse(row.tools)) {
      const mode = modes[t.name] ?? "ask";
      if (mode === "off") continue;
      tools[toolId(row, t.name)] = {
        group: { id: row.catalog ?? row.id, name: row.name, tool: t.name },
        label: `${row.name} · ${t.title}`,
        icon: mode === "auto" ? "read" : "run",
        approval: mode === "ask",
        description: `[${row.name}] ${t.description}`,
        parameters: t.schema,
        chip: (args) => String(Object.values(args ?? {}).find((v) => typeof v === "string") ?? "").slice(0, 60),
        async run(args, context) {
          const text = await call(row, t.name, args);
          const excerpt = text.replace(/\s+/g, " ");
          const view = context?.via === "web" ? agendaView(t.name, text) : null;
          return {
            data: { result: text, ...(view ? { note: SEEN } : {}) },
            ...(view ? { view, last: true } : {}),
            lines: [excerpt.length > 220 ? `${excerpt.slice(0, 220)}…` : excerpt],
          };
        },
        prepare: (args) => ({
          args,
          title: `${row.name} : ${t.title}`,
          action: "Autoriser",
          details: Object.entries(args ?? {}).slice(0, 8).map(([k, v]) => [row.catalog === "servers" ? (SERVER_LABELS[k] ?? k) : k, (typeof v === "string" ? v : JSON.stringify(v)).slice(0, 600)]),
        }),
        execute: async (args) => {
          const result = await call(row, t.name, args);
          return { text: result.slice(0, 1500), data: { result } };
        },
      };
    }
  }
  return tools;
}

// Les outils de Gmail qui font la même chose que mail_search, mail_read et mail_attachment.
export const GMAIL_READS = ["search_threads", "search_mail", "get_thread", "get_message", "read_mail"];
// Les Gmail que ce Pok peut lire sans demander. Un réglage plus prudent garde les outils de Gmail, un par un.
export const readableMail = (userId: number, agentId: string) =>
  rowsOf(userId)
    .filter((row) => row.catalog === "gmail" && (!row.agents || JSON.parse(row.agents).includes(agentId)))
    .filter((row) => {
      const modes = JSON.parse(row.modes);
      const reads = JSON.parse(row.tools).filter((t: any) => GMAIL_READS.includes(t.name));
      return reads.length > 0 && reads.every((t: any) => modes[t.name] === "auto");
    })
    .map((row) => ({ row, email: accountOf(row) }));

export const gmailCount = (userId: number, agentId: string) => rowsOf(userId).filter((row) => row.catalog === "gmail" && (!row.agents || JSON.parse(row.agents).includes(agentId))).length;

const accountOf = (row: any): string => JSON.parse(decrypt(row.config)).email ?? "";
// Le compte tel qu'on le montre. Un compte branché avant qu'on retienne l'adresse n'en a pas toujours.
const accountName = (row: any) => accountOf(row) || `compte ${row.id.slice(0, 4)}`;

// Les outils d'un service Google branché sur plusieurs comptes. Lire sans dire lequel lit tout ; écrire demande le compte.
function accountTools(rows: any[]) {
  const tools: Record<string, any> = {};
  const list = rows.map((row) => ({ row, name: accountName(row), modes: JSON.parse(row.modes), tools: JSON.parse(row.tools) as any[] }));
  for (const t of new Map(list.flatMap((a) => a.tools.map((x) => [x.name, x] as const))).values()) {
    const able = list.filter((a) => a.tools.some((x) => x.name === t.name) && (a.modes[t.name] ?? "ask") !== "off");
    if (!able.length) continue;
    const names = able.map((a) => a.name);
    const service = rows[0].name;
    // Le réglage le plus prudent l'emporte.
    const ask = able.some((a) => (a.modes[t.name] ?? "ask") === "ask");
    const chosen = (args: any) => {
      const { google_account: said, ...rest } = args ?? {};
      const wanted = String(said ?? "").trim().toLowerCase();
      const exact = able.filter((a) => a.name === wanted);
      const found = exact.length || !wanted ? exact : able.filter((a) => a.name.includes(wanted));
      if (wanted && found.length !== 1) throw new Error(`Compte Google inconnu : « ${wanted.slice(0, 60)} ». Choisis parmi : ${names.join(", ")}.`);
      if (!wanted && !t.readOnly && able.length > 1) throw new Error(`Dis avec quel compte (google_account) : ${names.join(", ")}. Demande à l'utilisateur si tu ne sais pas.`);
      return { accounts: wanted ? found : able, rest };
    };
    const read = async (args: any) => {
      const { accounts, rest } = chosen(args);
      if (accounts.length === 1) return call(accounts[0].row, t.name, rest);
      const room = Math.floor(MAX_RESULT / accounts.length) - 100;
      const answers = await Promise.all(accounts.map((a) => call(a.row, t.name, rest).then((text) => ({ name: a.name, text, ok: true }), (error) => ({ name: a.name, text: String(error.message).slice(0, 300), ok: false }))));
      if (!answers.some((a) => a.ok)) throw new Error(answers.map((a) => `${a.name} : ${a.text}`).join("\n"));
      return mergeAnswers(answers, room);
    };
    tools[toolId(rows[0], t.name)] = {
      group: { id: rows[0].catalog, name: service, tool: t.name },
      label: `${service} · ${t.title}`,
      icon: ask ? "run" : "read",
      approval: ask,
      description: `[${service}] ${t.description}\n(${able.length} comptes : ${names.join(", ")}. ${t.readOnly ? "Sans google_account : tous les comptes d'un coup. Pour ouvrir un résultat par son id, donne le compte d'où il vient." : "google_account obligatoire."})`,
      parameters: {
        ...t.schema,
        properties: { ...t.schema?.properties, google_account: { type: "string", enum: names, description: "Le compte Google à utiliser" } },
        ...(t.readOnly ? {} : { required: [...(t.schema?.required ?? []), "google_account"] }),
      },
      chip: (args: any) => String(args?.google_account || Object.values(args ?? {}).find((v) => typeof v === "string") || "").slice(0, 60),
      async run(args: any, context: any) {
        const text = await read(args);
        const excerpt = text.replace(/\s+/g, " ");
        const view = context?.via === "web" ? agendaView(t.name, text) : null;
        return {
          data: { result: text, ...(view ? { note: SEEN } : {}) },
          ...(view ? { view, last: true } : {}),
          lines: [excerpt.length > 220 ? `${excerpt.slice(0, 220)}…` : excerpt],
        };
      },
      prepare(args: any) {
        const { accounts, rest } = chosen(args);
        // L'adresse exacte est figée dans la carte : c'est ce compte-là qui servira, pas un autre.
        const account = accounts.length === 1 ? accounts[0].name : "";
        return {
          args: { ...rest, ...(account ? { google_account: account } : {}) },
          title: `${service} : ${t.title}`,
          action: "Autoriser",
          details: [["Compte", account || names.join(", ")], ...Object.entries(rest).slice(0, 8).map(([k, v]) => [k, (typeof v === "string" ? v : JSON.stringify(v)).slice(0, 600)])],
        };
      },
      execute: async (args: any) => {
        const result = await read(args);
        return { text: result.slice(0, 1500), data: { result } };
      },
    };
  }
  return tools;
}

// Des listes : une seule, chaque élément avec son compte. Sinon, un paragraphe par compte.
export function mergeAnswers(answers: { name: string; text: string; ok: boolean }[], room: number) {
  const lists = answers.map((a) => {
    try {
      const list = a.ok ? JSON.parse(a.text) : null;
      return Array.isArray(list) ? list : null;
    } catch {
      return null;
    }
  });
  if (lists.every(Boolean)) {
    // Coupé à un élément entier, et à parts égales : un compte bavard ne cache pas les autres.
    const parts = lists.map((list, i) => {
      const kept: any[] = [];
      let size = 0;
      for (const item of list!) {
        const one = item && typeof item === "object" ? { google_account: answers[i].name, ...item } : { google_account: answers[i].name, value: item };
        if ((size += JSON.stringify(one).length + 1) > room) break;
        kept.push(one);
      }
      return kept;
    });
    return JSON.stringify(parts.flat());
  }
  return answers.map((a) => `── ${a.name}${a.ok ? "" : " (échec)"} ──\n${a.text.slice(0, room)}`).join("\n\n");
}

// D'où vient un connecteur : l'adresse sans ses paramètres (ils peuvent contenir une clé), ou le seul nom du programme.
function sourceOf(config: any) {
  if (config.transport === "oauth") {
    if (config.via === "mcp") return "Connecté avec ton compte Google · serveur MCP officiel";
    // Un service sans outils de secours (Maps) : rien ne marche tant que Google refuse.
    if (config.mcpError && !GOOGLE[config.service]?.tools.length) return GOOGLE[config.service]?.billing ? "Google ne répond pas encore : lie un compte de facturation au projet Google Cloud" : "Le serveur MCP de Google ne répond pas encore";
    return "Connecté avec ton compte Google";
  }
  if (config.transport === "stdio") return config.command;
  if (config.transport === "ssh") return config.hosts.map((h: Host) => h.name).join(", ");
  if (config.transport === "service") return config.values.address || config.values.profile || config.values.server || (config.values.url ? new URL(config.values.url.replace(/^webcals?:/i, "https:")).hostname : "Avec ta clé");
  return new URL(config.url ?? config.base).origin;
}

// Ce que le navigateur voit d'un connecteur : jamais ses clés.
function publicConnector(row: any) {
  const config = JSON.parse(decrypt(row.config));
  const modes = JSON.parse(row.modes);
  return {
    id: row.id,
    catalog: row.catalog,
    name: row.name,
    source: sourceOf(config),
    // Pour distinguer plusieurs comptes Google.
    ...(config.transport === "oauth" && config.email ? { account: config.email as string } : {}),
    // Droits Google élargis depuis, ou client trop ancien pour le serveur MCP de Google : il faut rebrancher.
    outdated: config.transport === "oauth" && (config.scope !== GOOGLE[config.service]?.scope || (config.via === "api" && !config.agent && !!config.mcpError)),
    // Connexion refusée ou périmée : il faut se reconnecter.
    expired: !!config.oauth?.expired,
    ...(config.hosts ? { hosts: config.hosts } : {}),
    agents: row.agents ? JSON.parse(row.agents) : null,
    tools: JSON.parse(row.tools).map((t) => ({ name: t.name, title: t.title, description: t.description, mode: modes[t.name] ?? "ask" })),
  };
}

export const listConnectors = (userId: number) => rowsOf(userId).map(publicConnector);

// Le connecteur du catalogue, s'il est branché et que ce Pok peut s'en servir.
export function connectorFor(userId: number, catalog: string, agentId: string) {
  return rowsOf(userId).find((r) => r.catalog === catalog && (!r.agents || JSON.parse(r.agents).includes(agentId)));
}

// Les Den branchés, tous comptes confondus, et l'adresse d'un connecteur : pour que la maison (house.ts) vérifie qu'ils répondent.
export const denRows = (): any[] => db().prepare("SELECT * FROM connectors WHERE catalog = 'den' ORDER BY created_at").all();
export const addressOf = (row: any): { url: string; headers: Record<string, string> } => {
  const { url, headers = {} } = JSON.parse(decrypt(row.config));
  return { url, headers };
};

// Les Google Agenda, pour les afficher à leur propriétaire (quels que soient les Poks autorisés).
export const googleCalendars = (userId: number) => rowsOf(userId).filter((r) => r.catalog === "google-calendar");

const googleRows = (userId: number) => rowsOf(userId).filter((r) => Object.hasOwn(GOOGLE, r.catalog ?? ""));
export const googleAccounts = (userId: number) => googleRows(userId).map((row) => ({ service: row.catalog as string, email: accountOf(row) }));

// Les connexions d'avant n'ont pas retenu leur adresse : on la demande à Google, une fois par compte.
export async function learnGoogleAccounts(userId: number) {
  const groups = Map.groupBy(googleRows(userId).filter((row) => !accountOf(row)), (row) => JSON.parse(decrypt(row.config)).refreshToken);
  for (const rows of groups.values()) {
    for (const row of rows) {
      const email = await askAccount(row).catch(() => "");
      if (!email) continue;
      for (const r of rows) patchConfig(r.id, { email });
      break;
    }
  }
}

// Branche ces services sur le compte qui vient d'autoriser. Rend le nom de ceux qui le sont.
export function attachGoogle(userId: number, ids: string[], token: any, account: { email: string; project: string; clientId: string; clientSecret: string }) {
  if (!token.refresh_token) throw new Error("Google n’a pas donné d’accès durable. Recommence.");
  // Google laisse décocher des droits : un service sans aucun de ses droits n'est pas branché, un service
  // à qui il en manque l'est, mais reste « à mettre à jour ».
  const granted = new Set(String(token.scope ?? "").split(" ").filter(Boolean));
  const done: string[] = [];
  for (const id of ids) {
    const service = GOOGLE[id];
    const asked = service.scope.split(" ");
    const got = asked.filter((s) => granted.has(s));
    if (granted.size && !got.length) continue;
    addOAuthConnector(userId, id, service, {
      transport: "oauth",
      service: id,
      scope: !granted.size || got.length === asked.length ? service.scope : got.join(" "),
      agent: true,
      ...account,
      refreshToken: token.refresh_token,
      accessToken: token.access_token,
      expires: Date.now() + token.expires_in * 1000,
    });
    done.push(service.name);
  }
  if (!done.length) throw new Error("Tu n’as donné aucun droit à Google. Recommence et laisse les cases cochées.");
  return done;
}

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

// Ceux qu'on branche plusieurs fois portent le nom qui les distingue.
const nameOf = (entry: Connector, values: Record<string, string>) => (!entry.many ? entry.name : values.label || (values.address ? `Mail ${values.address.split("@").at(-1)}` : entry.name)).slice(0, 40);

// La configuration demandée : une fiche de la marketplace, ou un connecteur personnalisé.
function configFrom(input: any) {
  if (input.catalog) {
    const entry = CATALOG.find((c) => c.id === input.catalog);
    if (!entry) throw new Error("Connecteur inconnu.");
    if (entry.transport === "ssh") throw new Error("Ajoute un serveur depuis « Mes serveurs ».");
    if (entry.transport === "oauth") throw new Error(`Demande à un Pok qui a un ordinateur : « Branche ${entry.name} ».`);
    // Deux façons d'entrer : avec son compte, ou avec une clé.
    const way: Pick<Connector, "transport" | "url" | "headers" | "command" | "args" | "env" | "fields"> = entry.key && input.values ? entry.key : entry;
    const values: Record<string, string> = {};
    for (const field of way.fields ?? []) {
      values[field.key] = String(input.values?.[field.key] ?? "").trim();
      if (!values[field.key] && !field.optional) throw new Error(`Il manque : ${field.label}.`);
    }
    // Une adresse tapée sans http:// : celle d'une machine de la maison.
    if (values.address && way.transport === "http") values.address = (/^https?:\/\//.test(values.address) ? values.address : `http://${values.address}`).replace(/\/+$/, "");
    const config =
      way.transport === "service"
        ? { transport: "service", service: entry.id, values }
        : way.transport === "http"
          ? { transport: "http", url: fill(way.url, values), headers: fillAll(way.headers, values), ...(entry.login && way === entry ? { oauth: {} } : {}) }
          : { transport: "stdio", command: way.command, args: way.args.map((a) => fill(a, values)), env: fillAll(way.env, values) };
    return { name: nameOf(entry, values), catalog: entry.id, readOnly: !!entry.readOnly, auto: entry.autoTools ?? [], config };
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

type Draft = { name: string; catalog: string | null; config: any; readOnly?: boolean; auto?: string[] };

// Par prudence, seul ce qui est annoncé comme une simple lecture s'utilise sans demander.
function save(userId: number, { name, catalog, config, readOnly = false, auto = [] }: Draft, tools: any[]) {
  const modes = Object.fromEntries(tools.map((t) => [t.name, readOnly || t.readOnly || auto.includes(t.name) ? "auto" : "ask"]));
  const id = randomUUID();
  db()
    .prepare("INSERT INTO connectors (id, user_id, catalog, name, config, tools, modes, agents, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, NULL, ?)")
    .run(id, userId, catalog, name, encrypt(JSON.stringify(config)), JSON.stringify(tools), JSON.stringify(modes), Date.now());
  return id;
}

// La liste des outils a changé : ceux qu'on connaît gardent leur mode.
function replaceTools(row: any, config: any, tools: any[]) {
  const before = JSON.parse(row.modes);
  const modes = Object.fromEntries(tools.map((t) => [t.name, before[t.name] ?? (t.readOnly ? "auto" : "ask")]));
  db().prepare("UPDATE connectors SET config = ?, tools = ?, modes = ? WHERE id = ?").run(encrypt(JSON.stringify(config)), JSON.stringify(tools), JSON.stringify(modes), row.id);
}

async function toolsOf(client: Client) {
  try {
    const tools = await listTools(client);
    if (!tools.length) throw new Error("Ce serveur ne propose aucun outil.");
    return tools;
  } finally {
    await client.close().catch(() => {});
  }
}

// Connexions en cours : l'utilisateur est parti chez le service, il va revenir avec un code.
type Pending = { userId: number; draft: Draft; row: string | null; at: number };
const pending = (): Map<string, Pending> => ((globalThis as any).__pokkoOAuth ??= new Map());
const PENDING_MS = 15 * 60_000;

// Se connecte, lit la liste des outils, et n'enregistre que si tout marche.
// `origin` : l'adresse de l'app dans le navigateur, où le service renverra l'utilisateur.
export async function addConnector(userId: number, input: any, origin = ""): Promise<{ id?: string; redirect?: string }> {
  if (input.transport === "openapi") return { id: await addApi(userId, { name: input.name, spec: input.url, base: input.base, headers: pairs(input.headers, /^([^:]+):(.*)$/) }) };
  const draft: Draft = configFrom(input);
  if (draft.config.transport === "service") {
    const service = SERVICES[draft.config.service];
    draft.config.values = (await service.check(draft.config.values)) ?? draft.config.values;
    return { id: save(userId, draft, service.tools.map(({ run, ...t }) => t)) };
  }
  // Un serveur personnalisé, sans clé, peut lui aussi demander de se connecter avec un compte.
  const login = draft.config.oauth || (!draft.catalog && draft.config.transport === "http" && !Object.keys(draft.config.headers).length && origin);
  if (login) return logIn(userId, draft, origin);
  return { id: save(userId, draft, await toolsOf(await open(draft.config))) };
}

// Refait la connexion d'un connecteur dont l'accès a expiré.
export async function reconnect(userId: number, id: string, origin: string) {
  const row = find(userId, id);
  const config = row && JSON.parse(decrypt(row.config));
  if (!config?.oauth) throw new Error("Connecteur introuvable.");
  return logIn(userId, { name: row.name, catalog: row.catalog, config }, origin, id);
}

async function logIn(userId: number, draft: Draft, origin: string, row: string | null = null) {
  if (!origin) throw new Error(`${draft.name} demande de se connecter avec son compte : clique « Se connecter » sur l’écran Connecteurs.`);
  const state = randomBytes(24).toString("base64url");
  const oauth: OAuthState = (draft.config.oauth = { redirectUrl: `${origin}/api/connectors/callback` });
  let redirect = "";
  const provider = oauthProvider(oauth, { state, go: (url) => (redirect = url) });
  let client;
  try {
    client = await open(draft.config, provider);
  } catch (error) {
    if (!redirect) throw tidyOAuthError(error, draft);
    for (const [key, p] of pending()) if (Date.now() - p.at > PENDING_MS) pending().delete(key);
    pending().set(state, { userId, draft, row, at: Date.now() });
    return { redirect };
  }
  // Finalement, pas besoin de compte.
  if (!oauth.tokens) delete draft.config.oauth;
  return { id: save(userId, draft, await toolsOf(client)) };
}

// Retour du service : on échange le code contre un accès, et on enregistre.
export async function finishLogin(userId: number, { state, code, error }: { state?: string; code?: string; error?: string }) {
  const going = pending().get(String(state ?? ""));
  if (!going || going.userId !== userId || Date.now() - going.at > PENDING_MS) throw new Error("Cette connexion a expiré : recommence.");
  pending().delete(String(state));
  const { draft } = going;
  if (error || !code) throw new Error(error === "access_denied" ? `Tu as refusé l’accès à ${draft.name}.` : `${draft.name} n’a pas donné l’accès${error ? ` (${String(error).slice(0, 80)})` : ""}.`);
  const provider = oauthProvider(draft.config.oauth, {});
  const transport = new StreamableHTTPClientTransport(new URL(draft.config.url), { authProvider: provider, fetch: privateFetch });
  try {
    await transport.finishAuth(String(code));
  } catch (e) {
    throw tidyOAuthError(e, draft);
  }
  delete draft.config.oauth.verifier;
  const tools = await toolsOf(await open(draft.config, provider));
  const row = going.row && find(userId, going.row);
  if (!row) return save(userId, draft, tools);
  await disconnect(row.id);
  replaceTools(row, draft.config, tools);
  return row.id as string;
}

// Les serveurs de l'utilisateur : un seul connecteur, « Mes serveurs », avec plusieurs machines.
const serversRow = (userId: number) => rowsOf(userId).find((r) => r.catalog === "servers");
export const listHosts = (userId: number): Host[] => {
  const row = serversRow(userId);
  return row ? JSON.parse(decrypt(row.config)).hosts : [];
};
export const keyCommand = (userId: number, input: any) => pasteCommand(sshKey(userId).public, readHost(input).user);

export async function addHost(userId: number, input: any) {
  const host = readHost(input);
  // `replace` : le nom du serveur qu'on modifie. Même machine : son identité reste celle qu'on connaît.
  const old = input.replace ? listHosts(userId).find((h) => h.name === input.replace) : undefined;
  if (input.replace && !old) throw new Error("Ce serveur n’existe plus.");
  if (old && old.host === host.host && old.port === host.port) host.fingerprint = old.fingerprint;
  if (listHosts(userId).some((h) => h.name !== old?.name && h.name.toLowerCase() === host.name.toLowerCase())) throw new Error(`Tu as déjà un serveur « ${host.name} ».`);
  const checked = await checkHost(userId, host, String(input.password ?? "") || undefined);
  // Relu après la vérification, qui prend du temps.
  const now = listHosts(userId);
  const at = now.findIndex((h) => h.name === (old?.name ?? checked.name));
  const hosts = at < 0 ? [...now, checked] : now.with(at, checked);
  const config = { transport: "ssh", hosts };
  const row = serversRow(userId);
  if (row) replaceTools(row, config, serverTools(hosts));
  else save(userId, { name: "Mes serveurs", catalog: "servers", config }, serverTools(hosts));
}

// Les serveurs branchés avant qu'on retienne leur système : on le leur demande une fois.
export async function learnSystems(userId: number) {
  const found = await Promise.all(listHosts(userId).filter((h) => !h.os).map((h) => checkHost(userId, h).catch(() => null)));
  // Relu après coup : la liste a pu changer.
  const row = serversRow(userId);
  if (!row || !found.some(Boolean)) return;
  const hosts = listHosts(userId).map((h) => ({ ...h, os: h.os ?? found.find((f) => f?.name === h.name && f.host === h.host)?.os }));
  replaceTools(row, { transport: "ssh", hosts }, serverTools(hosts));
}

export function removeHost(userId: number, name: string) {
  const row = serversRow(userId);
  const hosts = listHosts(userId).filter((h) => h.name !== name);
  if (!row) return;
  if (hosts.length) replaceTools(row, { transport: "ssh", hosts }, serverTools(hosts));
  else db().prepare("DELETE FROM connectors WHERE id = ?").run(row.id);
}

// N'importe quelle API web, à partir de sa description OpenAPI.
export async function addApi(userId: number, { name, spec, base, headers }: { name: string; spec: string; base?: string; headers?: Record<string, string> }) {
  const label = String(name ?? "").trim().slice(0, 40);
  if (!label) throw new Error("Donne un nom au connecteur.");
  const loaded = await fetchSpec(String(spec ?? "").trim());
  const { base: root, tools, ops } = compile(loaded.spec, loaded.from, base);
  return save(userId, { name: label, catalog: null, config: { transport: "openapi", base: root, headers: headers ?? {}, ops } }, tools);
}

// Un service autorisé en OAuth2 : ses outils sont connus d'avance.
export function addOAuthConnector(userId: number, catalog: string, service: { name: string; tools: any[] }, config: any) {
  const tools = service.tools.map(({ run, ...t }) => t);
  // Rebranché (mise à niveau) : on garde le connecteur, ses Poks et les modes de ses outils.
  // Le même compte seulement : un autre s'ajoute à côté. Une connexion dont Google ne veut plus dire l'adresse est remplacée.
  const all = rowsOf(userId).filter((r) => r.catalog === catalog);
  const old: any = all.find((r) => accountOf(r) === (config.email ?? "")) ?? all.find((r) => !accountOf(r));
  if (old) {
    googleClients().get(old.id)?.client.then((c) => c.close()).catch(() => {});
    googleClients().delete(old.id);
    replaceTools(old, config, tools);
  }
  const id = old?.id ?? save(userId, { name: service.name, catalog, config }, tools);
  // Tout de suite sur l'API ; le serveur MCP de Google prend le relais s'il répond.
  void checkGoogleMcp(id);
  return id;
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
