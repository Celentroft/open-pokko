// Brancher n'importe quelle API web à partir de sa description OpenAPI (un fichier JSON) :
// chaque opération devient un outil. Lire (GET) est libre, le reste demande l'accord de l'utilisateur.

const MAX_SPEC = 4 * 1024 * 1024;
const MAX_OPS = 100;
const MAX_RESULT = 12_000;
const METHODS = ["get", "post", "put", "patch", "delete"];

export type Op = { method: string; path: string; pathParams: string[]; query: string[]; body: boolean };

const slug = (text: string) => text.normalize("NFD").replace(/\p{Diacritic}/gu, "").replace(/[^a-zA-Z0-9_]+/g, "_").replace(/^_+|_+$/g, "");

export async function fetchSpec(url: string) {
  let address: URL;
  try {
    address = new URL(url);
  } catch {
    throw new Error("Adresse de la description invalide.");
  }
  if (address.protocol !== "https:") throw new Error("L'adresse de la description doit commencer par https://.");
  const response = await fetch(address, { headers: { Accept: "application/json" }, redirect: "follow", signal: AbortSignal.timeout(20_000) }).catch(() => {
    throw new Error("Impossible de télécharger la description de l'API.");
  });
  if (!response.ok) throw new Error(`La description de l'API répond ${response.status}.`);
  const text = await response.text();
  if (text.length > MAX_SPEC) throw new Error("La description de l'API est trop grosse.");
  try {
    return { spec: JSON.parse(text), from: address };
  } catch {
    throw new Error("La description doit être un fichier OpenAPI au format JSON (pas YAML).");
  }
}

// Transforme la description en outils. `base` : adresse de l'API, si on ne veut pas celle du fichier.
export function compile(spec: any, from: URL, base?: string) {
  if (!spec?.paths || !(spec.openapi || spec.swagger)) throw new Error("Ce fichier n'est pas une description OpenAPI.");
  let root = base?.trim();
  if (!root) {
    if (spec.servers?.[0]?.url) {
      const filled = String(spec.servers[0].url).replace(/\{(\w+)\}/g, (_, key) => spec.servers[0].variables?.[key]?.default ?? "");
      root = new URL(filled, from).href;
    } else if (spec.host) {
      root = `${spec.schemes?.includes("https") || !spec.schemes ? "https" : spec.schemes[0]}://${spec.host}${spec.basePath ?? ""}`;
    }
  }
  if (!root || !/^https?:\/\//.test(root)) throw new Error("Je ne trouve pas l'adresse de l'API : donne-la.");

  // Les références internes (#/components/...) sont dépliées, sur quelques niveaux seulement.
  const unfold = (node: any, depth = 0): any => {
    if (!node || typeof node !== "object") return node;
    if (Array.isArray(node)) return node.slice(0, 30).map((n) => unfold(n, depth + 1));
    if (node.$ref) {
      if (depth > 4) return { type: "object" };
      const target = String(node.$ref).replace(/^#\//, "").split("/").reduce((o: any, key) => o?.[key.replace(/~1/g, "/").replace(/~0/g, "~")], spec);
      return unfold(target, depth + 1);
    }
    return Object.fromEntries(Object.entries(node).filter(([k]) => !/^(example|examples|xml|externalDocs|x-)/.test(k)).map(([k, v]) => [k, unfold(v, depth + 1)]));
  };

  const tools: any[] = [];
  const ops: Record<string, Op> = {};
  for (const [path, item] of Object.entries<any>(spec.paths)) {
    for (const method of METHODS) {
      const op = item?.[method];
      if (!op || tools.length >= MAX_OPS) continue;
      let name = slug(op.operationId || `${method}_${path}`).slice(0, 50) || method;
      for (let n = 2; ops[name]; n++) name = `${name.slice(0, 46)}_${n}`;
      const parameters = [...(item.parameters ?? []), ...(op.parameters ?? [])].map((p) => unfold(p)).filter((p) => p?.name && ["path", "query"].includes(p.in));
      const properties: Record<string, any> = {};
      const required: string[] = [];
      for (const p of parameters) {
        const schema = p.schema ?? p;
        properties[p.name] = { type: ["string", "integer", "number", "boolean"].includes(schema.type) ? schema.type : "string", description: String(p.description ?? "").slice(0, 200), ...(schema.enum ? { enum: schema.enum.slice(0, 30) } : {}) };
        if (p.required || p.in === "path") required.push(p.name);
      }
      // OpenAPI 3 : requestBody ; Swagger 2 : un paramètre « in: body ».
      const content = op.requestBody?.content?.["application/json"]?.schema;
      const old = (op.parameters ?? []).map((p: any) => unfold(p)).find((p: any) => p?.in === "body")?.schema;
      const body = unfold(content ?? old);
      if (body) {
        const text = JSON.stringify(body);
        properties.body = text.length > 3000 ? { type: "object", description: "Corps JSON de la requête" } : body;
        if (op.requestBody?.required) required.push("body");
      }
      const description = [op.summary, op.description].filter(Boolean).join(" : ").replace(/\s+/g, " ").slice(0, 600) || `${method.toUpperCase()} ${path}`;
      tools.push({
        name,
        title: String(op.summary ?? name.replace(/_/g, " ")).slice(0, 80),
        description,
        schema: { type: "object", properties, required: [...new Set(required)], additionalProperties: false },
        readOnly: method === "get",
      });
      ops[name] = { method: method.toUpperCase(), path, pathParams: parameters.filter((p) => p.in === "path").map((p) => p.name), query: parameters.filter((p) => p.in === "query").map((p) => p.name), body: !!body };
    }
  }
  if (!tools.length) throw new Error("Cette API ne décrit aucune opération utilisable.");
  return { base: root.replace(/\/+$/, ""), tools, ops };
}

// Un appel d'outil : jamais ailleurs que sur l'adresse de l'API, et sans suivre de redirection
// (la clé ne doit pas partir chez un autre).
export async function callApi(config: any, name: string, args: any) {
  const op: Op | undefined = config.ops?.[name];
  if (!op) throw new Error("Opération inconnue.");
  let path = op.path;
  for (const key of op.pathParams) {
    const value = args?.[key];
    if (value === undefined || value === "") throw new Error(`Il manque « ${key} ».`);
    path = path.replace(`{${key}}`, encodeURIComponent(String(value)));
  }
  const url = new URL(config.base + path);
  if (url.origin !== new URL(config.base).origin) throw new Error("Adresse refusée.");
  for (const key of op.query) if (args?.[key] !== undefined && args[key] !== "") url.searchParams.set(key, String(args[key]));
  const body = op.body && args?.body !== undefined ? JSON.stringify(args.body) : undefined;
  const response = await fetch(url, {
    method: op.method,
    headers: { ...config.headers, Accept: "application/json", ...(body ? { "Content-Type": "application/json" } : {}) },
    body,
    redirect: "error",
    signal: AbortSignal.timeout(30_000),
  }).catch((error) => {
    throw new Error(`Appel impossible : ${String(error.cause?.message ?? error.message).slice(0, 200)}`);
  });
  const text = (await response.text()).slice(0, MAX_RESULT);
  if (!response.ok) throw new Error(`${response.status} : ${text.slice(0, 300) || response.statusText}`);
  return text || "(réponse vide)";
}
