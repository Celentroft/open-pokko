import { sanitizeBadges } from "@/lib/badges";
import { db } from "./db";

const DAY = 864e5;

// Ce que disent les messages et les tokens de toujours : relus une fois par minute au plus, l'app demande ses badges toutes les 5 s.
const read = new Map<number, { at: number; chatty: boolean; nightowl: boolean; powerhouse: boolean }>();
function habits(userId: number) {
  const known = read.get(userId);
  if (known && Date.now() - known.at < 60_000) return known;
  const one = (sql: string): any => db().prepare(sql).get(userId);
  const fresh = {
    at: Date.now(),
    chatty: one("SELECT COUNT(*) AS n FROM activity WHERE user_id = ? AND kind = 'message'").n >= 100,
    nightowl: !!one(
      `SELECT 1 FROM activity WHERE user_id = ? AND kind = 'message'
        AND CAST(strftime('%H', created_at / 1000, 'unixepoch', 'localtime') AS INTEGER) < 5 LIMIT 1`,
    ),
    powerhouse: one("SELECT COALESCE(SUM(json_extract(data, '$.total')), 0) AS n FROM activity WHERE user_id = ? AND kind = 'tokens'").n >= 1e6,
  };
  read.set(userId, fresh);
  return fresh;
}

// Badges d'un compte, dans l'ordre d'affichage : rôle, badges décernés, puis badges gagnés.
export function badgesFor(user) {
  const out = [];
  if (user.role === "admin") out.push("admin");
  out.push(...sanitizeBadges(JSON.parse(user.badges || "[]")));

  const rank = db().prepare("SELECT COUNT(*) AS n FROM users WHERE id < ?").get(user.id).n;
  const agents = db().prepare("SELECT config, discord, telegram, slack, teams FROM agents WHERE user_id = ?").all(user.id);
  const { chatty, nightowl, powerhouse } = habits(user.id);
  const earned = {
    founder: rank === 0,
    pioneer: rank > 0 && rank < 10,
    squad: agents.length >= 5,
    builder: agents.length >= 3 && agents.length < 5,
    conductor: agents.some((a) => JSON.parse(a.config).type === "leader"),
    discordian: agents.some((a) => a.discord),
    messenger: agents.some((a) => a.telegram || a.slack || a.teams),
    chatty,
    nightowl,
    powerhouse,
    veteran: Date.now() - user.created_at > 90 * DAY,
  };
  for (const [id, ok] of Object.entries(earned)) if (ok) out.push(id);
  return out;
}

// Compte vu par l'admin dans Réglages → Utilisateurs.
export function adminUser(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    avatar: user.avatar,
    role: user.role,
    createdAt: user.created_at,
    awarded: sanitizeBadges(JSON.parse(user.badges || "[]")),
    badges: badgesFor(user),
    poks: db().prepare("SELECT COUNT(*) AS n FROM agents WHERE user_id = ?").get(user.id).n,
    lastActive: db().prepare("SELECT MAX(created_at) AS t FROM activity WHERE user_id = ?").get(user.id).t,
  };
}
