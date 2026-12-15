import type { HttpError } from "@/lib/types";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { db, getSetting, setSetting } from "./db";
import { decrypt, encrypt } from "./secret";

// Connexion avec un abonnement ChatGPT, par le chemin officiel d'OpenAI pour les applis open source
// (« Sign in with ChatGPT », https://developers.openai.com/siwc/token-sharing-open-source).
// Pas de secret : OpenAI enregistre l'appli à la première connexion et lui donne son identifiant.
//
// L'adresse de retour est fixée par OpenAI : http://127.0.0.1:1455/auth/callback.
// Rien n'y répond, la page ne s'ouvre pas : on colle son adresse dans Open-Pokko, qui finit la connexion.
// Ça marche aussi quand Open-Pokko tourne sur un serveur.

const AUTH = "https://auth.openai.com/api/accounts";
const REDIRECT = "http://127.0.0.1:1455/auth/callback";
const RESOURCE = "https://api.openai.com/v1";
export const CHATGPT_URL = RESOURCE;
const SCOPE = "openid profile email offline_access resource.invoke chatgpt.tokens.use.direct";
const PENDING_MS = 15 * 60_000;

const base64url = (buffer) => buffer.toString("base64url");

// Identifiant de cette installation, demandé par OpenAI, toujours le même.
function hostId() {
  let id = getSetting("chatgpt:host", null);
  if (!id) setSetting("chatgpt:host", (id = `urn:uuid:${randomUUID()}`));
  return id;
}

export function startSignIn() {
  const verifier = base64url(randomBytes(32));
  const state = base64url(randomBytes(16));
  const client = getSetting("chatgpt:client", null);
  setSetting("chatgpt:pending", { verifier, state, at: Date.now() });
  const params = new URLSearchParams({
    client_id: client ?? "dynamic_agent_client",
    ext_agent_host_id: hostId(),
    response_type: "code",
    redirect_uri: REDIRECT,
    scope: SCOPE,
    resource: RESOURCE,
    state,
    nonce: base64url(randomBytes(16)),
    code_challenge_method: "S256",
    code_challenge: base64url(createHash("sha256").update(verifier).digest()),
  });
  if (!client) params.set("agent_name_hint", "Open-Pokko");
  return `${AUTH}/authorize?${params}`;
}

function fail(message, status = 400) {
  const error: HttpError = new Error(message);
  error.status = status;
  return error;
}

async function tokens(form) {
  let response;
  try {
    response = await fetch(`${AUTH}/oauth/token`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams(form),
      signal: AbortSignal.timeout(20_000),
    });
  } catch {
    throw fail("OpenAI injoignable.", 502);
  }
  const json = await response.json().catch(() => null);
  if (!response.ok || !json?.access_token) {
    const code = String(json?.error ?? "");
    // Jeton de renouvellement expiré ou déjà utilisé : il faut se reconnecter.
    if (code === "invalid_grant" || code.startsWith("refresh_token")) throw fail("Connexion ChatGPT expirée. Reconnecte-toi (Réglages → Fournisseurs IA).", 401);
    throw fail(`OpenAI a refusé la connexion. ${String(json?.error_description ?? code).slice(0, 200)}`.trim(), response.status === 401 ? 401 : 400);
  }
  return json;
}

const emailOf = (idToken) => {
  try {
    return JSON.parse(Buffer.from(String(idToken).split(".")[1], "base64url").toString()).email ?? null;
  } catch {
    return null;
  }
};

const credentials = (client, json, old?) => ({
  client,
  access: json.access_token,
  refresh: json.refresh_token ?? old?.refresh,
  expires: Date.now() + (Number(json.expires_in) || 3600) * 1000,
  email: emailOf(json.id_token) ?? old?.email ?? null,
});

// L'adresse collée par l'utilisateur, celle de la page qui ne s'ouvre pas.
export async function finishSignIn(pasted) {
  let params;
  try {
    params = new URL(String(pasted).trim()).searchParams;
  } catch {
    throw fail("Colle l'adresse complète de la page, elle commence par http://127.0.0.1:1455.");
  }
  const pending = getSetting("chatgpt:pending", null);
  if (params.get("error")) throw fail(`OpenAI a refusé la connexion. ${params.get("error_description") ?? params.get("error")}`);
  if (!pending || Date.now() - pending.at > PENDING_MS) throw fail("Demande trop ancienne. Relance la connexion.");
  if (!params.get("code") || params.get("state") !== pending.state) throw fail("Cette adresse ne correspond pas à la connexion en cours. Relance la connexion.");
  const saved = getSetting("chatgpt:client", null);
  const client = params.get("client_id") ?? saved;
  if (!client || (saved && client !== saved)) throw fail("Identifiant d'appli inattendu. Relance la connexion.");
  const json = await tokens({
    grant_type: "authorization_code",
    client_id: client,
    code: params.get("code"),
    code_verifier: pending.verifier,
    redirect_uri: REDIRECT,
    resource: RESOURCE,
  });
  setSetting("chatgpt:client", client);
  setSetting("chatgpt:pending", null);
  return credentials(client, json);
}

// Jeton valide pour ce fournisseur, renouvelé deux minutes avant la fin.
// Le jeton de renouvellement change à chaque fois : un seul renouvellement à la fois.
const refreshing = () => (globalThis.__pokkoChatgpt ??= new Map());

export async function accessToken(provider) {
  const read = () => JSON.parse(decrypt(db().prepare("SELECT api_key FROM providers WHERE id = ?").get(provider.id)?.api_key ?? encrypt("{}")));
  let creds = read();
  if (creds.access && creds.expires - 120_000 > Date.now()) return creds.access;
  if (!creds.refresh) throw fail("Connexion ChatGPT expirée. Reconnecte-toi (Réglages → Fournisseurs IA).", 401);
  if (!refreshing().has(provider.id)) {
    const job = (async () => {
      creds = read();
      const json = await tokens({ grant_type: "refresh_token", client_id: creds.client, refresh_token: creds.refresh, resource: RESOURCE });
      db().prepare("UPDATE providers SET api_key = ? WHERE id = ?").run(encrypt(JSON.stringify(credentials(creds.client, json, creds))), provider.id);
    })().finally(() => refreshing().delete(provider.id));
    refreshing().set(provider.id, job);
  }
  await refreshing().get(provider.id);
  return read().access;
}

export const chatgptEmail = (provider) => {
  try {
    return JSON.parse(decrypt(provider.api_key)).email ?? null;
  } catch {
    return null;
  }
};

// Modèles ouverts à cet abonnement.
export async function chatgptModels(access) {
  let response;
  try {
    response = await fetch(`${RESOURCE}/models`, { headers: { Authorization: `Bearer ${access}` }, signal: AbortSignal.timeout(15_000) });
  } catch {
    throw fail("OpenAI injoignable.", 502);
  }
  const json = await response.json().catch(() => null);
  if (!response.ok) throw fail(`OpenAI a répondu ${response.status}. ${String(json?.detail?.message ?? json?.detail ?? json?.error?.message ?? "").slice(0, 200)}`.trim(), response.status);
  const list = json?.models ?? json?.data ?? [];
  const models = list
    .filter((m) => !m.visibility || m.visibility === "list")
    .map((m) => m.slug ?? m.id)
    .filter((id) => typeof id === "string" && id.length <= 200);
  if (!models.length) throw fail("Aucun modèle ouvert à cet abonnement.");
  return models;
}
