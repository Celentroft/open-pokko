import { createHash, randomBytes } from "node:crypto";
import { publicAgent } from "./agents";
import { db } from "./db";
import { discordApi } from "./discord-api";
import { decrypt } from "./secret";

// Équipe : un utilisateur donne accès à ses Poks à d'autres comptes de l'instance, par
// invitation directe (e-mail) ou par lien. Un membre discute avec les Poks, avec sa propre
// conversation ; il ne les configure pas et n'a pas accès aux données du propriétaire.

const INVITE_TTL = 7 * 864e5;
const sha = (value) => createHash("sha256").update(value).digest("hex");
const person = (r) => ({ id: r.id, name: r.name, avatar: r.avatar });

const isMember = (ownerId, memberId) => !!db().prepare("SELECT 1 FROM team_members WHERE owner_id = ? AND member_id = ?").get(ownerId, memberId);

// Un Pok que l'utilisateur peut utiliser : le sien, ou celui d'une équipe qu'il a rejointe.
export function accessibleAgent(userId, agentId) {
  const row = db().prepare("SELECT * FROM agents WHERE id = ?").get(agentId);
  return row && (row.user_id === userId || isMember(row.user_id, userId)) ? row : null;
}

// Poks des autres, tels qu'un membre les voit : sans instructions ni bots.
export function sharedAgents(userId, aiReady) {
  return db()
    .prepare(
      `SELECT agents.*, users.name AS owner_name FROM team_members
       JOIN agents ON agents.user_id = team_members.owner_id
       JOIN users ON users.id = agents.user_id
       WHERE team_members.member_id = ? ORDER BY users.name, agents.created_at`,
    )
    .all(userId)
    .map((row) => {
      const { prompt, telegram, discord, slack, teams, busy, ...agent } = publicAgent(row, aiReady);
      return { ...agent, telegram: null, discord: null, slack: null, teams: null, busy: null, shared: { ownerId: row.user_id, ownerName: row.owner_name } };
    });
}

export function teamState(userId) {
  const people = (sql) => db().prepare(sql).all(userId).map(person);
  return {
    members: people("SELECT users.* FROM team_members JOIN users ON users.id = member_id WHERE owner_id = ? ORDER BY users.name"),
    joined: people("SELECT users.* FROM team_members JOIN users ON users.id = owner_id WHERE member_id = ? ORDER BY users.name"),
    // Invitations reçues, à accepter ou refuser.
    invitations: db()
      .prepare("SELECT team_invites.id AS invite_id, users.* FROM team_invites JOIN users ON users.id = owner_id WHERE invitee_id = ? AND expires_at > ?")
      .all(userId, Date.now())
      .map((r) => ({ id: r.invite_id, from: person(r) })),
    // Invitations envoyées, pas encore acceptées. `to` vide : un lien.
    sent: db()
      .prepare("SELECT team_invites.id, expires_at, users.name FROM team_invites LEFT JOIN users ON users.id = invitee_id WHERE owner_id = ? AND expires_at > ? ORDER BY team_invites.id DESC")
      .all(userId, Date.now())
      .map((r) => ({ id: r.id, to: r.name, expiresAt: r.expires_at })),
  };
}

function insertInvite(ownerId, inviteeId, tokenHash) {
  db().prepare("DELETE FROM team_invites WHERE expires_at <= ?").run(Date.now());
  if (db().prepare("SELECT COUNT(*) AS n FROM team_invites WHERE owner_id = ?").get(ownerId).n >= 20) throw new Error("Trop d'invitations en attente : annules-en une.");
  db()
    .prepare("INSERT INTO team_invites (owner_id, invitee_id, token_hash, created_at, expires_at) VALUES (?, ?, ?, ?, ?)")
    .run(ownerId, inviteeId, tokenHash, Date.now(), Date.now() + INVITE_TTL);
}

export function inviteByEmail(user, email) {
  const target = db().prepare("SELECT * FROM users WHERE email = ?").get(String(email ?? "").trim().toLowerCase());
  if (!target) throw new Error("Aucun compte avec cet e-mail sur ce site. Ton ami doit d'abord s'inscrire.");
  if (target.id === user.id) throw new Error("C'est ton propre compte.");
  if (isMember(user.id, target.id)) throw new Error(`${target.name} fait déjà partie de ton équipe.`);
  db().prepare("DELETE FROM team_invites WHERE owner_id = ? AND invitee_id = ?").run(user.id, target.id);
  insertInvite(user.id, target.id, null);
  return target.name;
}

// Le lien ne sert qu'une fois. Seule l'empreinte du jeton est enregistrée.
export function createInviteLink(user) {
  const token = randomBytes(24).toString("base64url");
  insertInvite(user.id, null, sha(token));
  return token;
}

function findByToken(token) {
  const invite = db().prepare("SELECT * FROM team_invites WHERE token_hash = ? AND expires_at > ?").get(sha(String(token)), Date.now());
  if (!invite) throw new Error("Ce lien d'invitation n'est plus valable.");
  return invite;
}

function findReceived(userId, id) {
  const invite = db().prepare("SELECT * FROM team_invites WHERE id = ? AND invitee_id = ? AND expires_at > ?").get(Number(id) || 0, userId, Date.now());
  if (!invite) throw new Error("Cette invitation n'est plus valable.");
  return invite;
}

// Qui invite, avant d'accepter un lien.
export function previewInvite(user, token) {
  const invite = findByToken(token);
  if (invite.owner_id === user.id) throw new Error("C'est ton propre lien : envoie-le à ton ami.");
  return person(db().prepare("SELECT * FROM users WHERE id = ?").get(invite.owner_id));
}

export function acceptInvite(user, { id, token }: { id?: any; token?: any }) {
  const invite = token ? findByToken(token) : findReceived(user.id, id);
  if (invite.owner_id === user.id) throw new Error("C'est ton propre lien : envoie-le à ton ami.");
  db().prepare("INSERT OR IGNORE INTO team_members VALUES (?, ?, ?)").run(invite.owner_id, user.id, Date.now());
  db().prepare("DELETE FROM team_invites WHERE id = ?").run(invite.id);
}

export function declineInvite(user, id) {
  db().prepare("DELETE FROM team_invites WHERE id = ? AND invitee_id = ?").run(findReceived(user.id, id).id, user.id);
}

export function cancelInvite(user, id) {
  db().prepare("DELETE FROM team_invites WHERE id = ? AND owner_id = ?").run(Number(id) || 0, user.id);
}

export function removeMember(ownerId, memberId) {
  db().prepare("DELETE FROM team_members WHERE owner_id = ? AND member_id = ?").run(Number(ownerId) || 0, Number(memberId) || 0);
}

// Invitation Discord à usage unique vers le serveur des Poks du propriétaire, créée par un de ses bots.
export async function discordInvite(user, ownerId) {
  if (!isMember(Number(ownerId), user.id)) throw new Error("Tu ne fais pas partie de cette équipe.");
  const rows = db().prepare("SELECT discord FROM agents WHERE user_id = ? AND discord IS NOT NULL").all(Number(ownerId));
  if (!rows.length) throw new Error("Aucun Pok de cette équipe n'est sur Discord.");
  for (const row of rows) {
    const { token, target } = JSON.parse(row.discord);
    const response = await fetch(`${discordApi()}/channels/${target}/invites`, {
      method: "POST",
      headers: { Authorization: `Bot ${decrypt(token)}`, "Content-Type": "application/json" },
      body: JSON.stringify({ max_age: 86_400, max_uses: 1, unique: true }),
      signal: AbortSignal.timeout(8000),
    }).catch(() => null);
    if (response?.ok) return `https://discord.gg/${(await response.json()).code}`;
  }
  throw new Error("Le bot ne peut pas créer d'invitation (permission « Créer une invitation »). Demande-la au propriétaire.");
}
