import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { cookies, headers } from "next/headers";
import { db } from "./db";

const COOKIE = "pokko_session";
const MAX_AGE = 60 * 60 * 24 * 30;
const scryptAsync = promisify(scrypt);
const sha = (value) => createHash("sha256").update(value).digest("hex");

export const fail = (message, status = 400) => Response.json({ error: message }, { status });

// Une réponse redemandée sans cesse : si rien n'a changé depuis l'étiquette que le navigateur a gardée, elle ne repart pas.
export function unlessSame(request, data) {
  const body = JSON.stringify(data);
  const etag = `"${createHash("sha1").update(body).digest("base64url")}"`;
  // Un proxy qui compresse ajoute « W/ » devant.
  if (request.headers.get("if-none-match")?.replace(/^W\//, "") === etag) return new Response(null, { status: 304, headers: { ETag: etag } });
  return new Response(body, { headers: { "Content-Type": "application/json", ETag: etag } });
}

export async function hashPassword(password, salt = randomBytes(16).toString("hex")) {
  const hash = (((await scryptAsync(password, salt, 64)) as Buffer)).toString("hex");
  return { salt, hash };
}

export async function checkPassword(password, user) {
  const { hash } = await hashPassword(password, user.salt);
  return timingSafeEqual(Buffer.from(hash, "hex"), Buffer.from(user.hash, "hex"));
}

// Arrivée par l'adresse publique des liens de partage (Funnel, voir lib/server/tailnet.ts) : Tailscale ajoute cet en-tête,
// et personne ne peut l'enlever. Là-bas, aucun compte n'existe, même si le navigateur envoie un cookie de session.
export const fromInternet = async () => (await headers()).has("tailscale-funnel-request");

export async function startSession(userId) {
  if (await fromInternet()) throw new Error("Connexion impossible depuis un lien de partage.");
  const token = randomBytes(32).toString("hex");
  db().prepare("INSERT INTO sessions VALUES (?, ?, ?)").run(sha(token), userId, Date.now() + MAX_AGE * 1000);
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    sameSite: "strict",
    path: "/",
    maxAge: MAX_AGE,
  });
}

export async function endSession() {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) db().prepare("DELETE FROM sessions WHERE token_hash = ?").run(sha(token));
  jar.delete(COOKIE);
}

export async function currentUser() {
  if (await fromInternet()) return null;
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  return (
    db()
      .prepare(
        "SELECT users.* FROM sessions JOIN users ON users.id = sessions.user_id WHERE token_hash = ? AND expires_at > ?",
      )
      .get(sha(token), Date.now()) ?? null
  );
}

const currentToken = async () => sha((await cookies()).get(COOKIE)?.value ?? "");

export const otherSessions = async (userId) =>
  (db().prepare("SELECT COUNT(*) AS n FROM sessions WHERE user_id = ? AND token_hash != ? AND expires_at > ?").get(userId, await currentToken(), Date.now()) as any).n;

// Ferme le compte sur les autres navigateurs, notifications comprises. `endpoint` : les notifications à garder.
export async function closeOtherSessions(userId, endpoint?) {
  db().prepare("DELETE FROM sessions WHERE user_id = ? AND token_hash != ?").run(userId, await currentToken());
  db().prepare("DELETE FROM push_devices WHERE user_id = ? AND endpoint != ?").run(userId, String(endpoint ?? ""));
}

// Ferme un compte partout, notifications comprises : un admin vient de changer son mot de passe.
export function closeAllSessions(userId: number) {
  db().prepare("DELETE FROM sessions WHERE user_id = ?").run(userId);
  db().prepare("DELETE FROM push_devices WHERE user_id = ?").run(userId);
}

const attempts = new Map<string, number[]>();

// Au plus 8 essais de mot de passe par minute et par compte.
export function throttled(email: string) {
  const now = Date.now();
  const recent = (attempts.get(email) ?? []).filter((t) => now - t < 60_000);
  attempts.set(email, [...recent, now]);
  return recent.length >= 8;
}

// Refuse les requêtes venant d'un autre site.
export function sameOrigin(request) {
  const origin = request.headers.get("origin");
  if (!origin) return true;
  try {
    return new URL(origin).host === request.headers.get("host");
  } catch {
    return false;
  }
}

// Réponse au fil de l'eau : une ligne JSON par événement. `run` reçoit de quoi en envoyer, et de quoi savoir si l'on est parti.
// detached : la réponse continue si la page se ferme (elle est gardée côté serveur, voir live.ts).
export function eventStream(abort: AbortController, run: (emit: (event: any) => void, aborted: () => boolean) => Promise<unknown>, { detached = false } = {}) {
  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const emit = (event) => {
        try {
          controller.enqueue(encoder.encode(JSON.stringify(event) + "\n"));
        } catch {}
      };
      await run(emit, () => abort.signal.aborted);
      try {
        controller.close();
      } catch {}
    },
    cancel() {
      if (!detached) abort.abort();
    },
  });
  return new Response(stream, { headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store" } });
}

export const admin = (handler) =>
  authed((context) => (context.user.role === "admin" ? handler(context) : fail("Réservé à l'administrateur.", 403)));

// Enveloppe pour les routes qui modifient des données d'un utilisateur connecté.
export function authed(handler) {
  return async (request, context) => {
    const user = await currentUser();
    if (!user) return fail("Non connecté.", 401);
    if (!sameOrigin(request)) return fail("Origine refusée.", 403);
    const body = request.method === "GET" ? {} : await request.json().catch(() => ({}));
    return handler({ request, user, body, params: await context?.params });
  };
}
