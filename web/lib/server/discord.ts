import { createHash } from "node:crypto";
import { avatarMarkup, bannerMarkup } from "@/lib/avatar";
import { readableOn } from "@/lib/theme";
import { decideApproval } from "./approvals";
import { startConversation } from "./conversation";
import { discord, discordGateway, sharedMember } from "./discord-api";
import { approvalMessage, createBag, describeInteraction, findModal, modalPayload } from "./discord-ui";
import { db, getSetting, setSetting } from "./db";
import { friendWrote } from "./friend-talks";
import { claimCode, deafReply, friendClick, friendFor, onceADay } from "./friends";
import { strangerMessage } from "./friend-messages";
import { decrypt } from "./secret";
import { translateApproval } from "@/lib/i18n";
import { langOf, say } from "./lang";
import { publicApproval } from "./tools";

// Discord, côté serveur :
// 1. chaque bot prend le nom, l'avatar et un rôle à la couleur de son agent (resynchronisés quand l'apparence change) ;
//    il peut joindre des encarts, images, boutons, menus et formulaires à ses réponses (outil discord_components) ;
// 2. chaque bot écoute le Gateway et répond quand on le mentionne (@Agent) ou en message privé.
//    Plusieurs agents peuvent partager un salon : seul celui qui est mentionné répond (le premier cité s'ils sont plusieurs).
// 3. les agents se consultent entre eux (outil ask_agent) ; sur Discord, l'échange est publié dans le salon.
// 4. les actions à valider arrivent avec des boutons, réservés au propriétaire de l'application Discord.
// 5. en privé, les amis du propriétaire (friends.ts) ne font que répondre à ses questions : avec des boutons pour une date,
//    ou en discutant avec une IA à part, qui n'a accès à rien (friend-talks.ts).

const INTENTS = (1 << 0) | (1 << 9) | (1 << 12); // GUILDS, GUILD_MESSAGES, DIRECT_MESSAGES (le contenu des mentions est inclus sans intent privilégié)
// MESSAGE_CONTENT (privilégié) : demandé s'il est activé dans le portail, pour lire les réponses sans ping.
// Refusé (4014) : on se reconnecte sans lui.
const MESSAGE_CONTENT = 1 << 15;
const RETRY_SYNC_MS = 10 * 60_000;

const state = () => (globalThis.__pokkoDiscord ??= { bots: new Map(), syncTried: new Map(), started: false });
// Ce que le bot dit de lui-même, dans la langue du propriétaire du Pok.
const tr = (bot, text) => {
  const owner: any = db().prepare("SELECT user_id FROM agents WHERE id = ?").get(bot.agentId);
  return owner ? say(owner.user_id, text) : text;
};
const FATAL = { 4004: "Token refusé par Discord", 4013: "Intents invalides", 4014: "Intents non autorisés" };
const LONG_ANSWER_MS = 15 * 60_000;

// État de connexion d'un bot, pour l'app : connecting, online, reconnecting, refused, paused.
export function botStatus(agentId) {
  const bot = state().bots.get(agentId);
  if (!bot) return null;
  return { status: bot.status, error: bot.error ?? null };
}

// Applique tout de suite un changement (agent créé, modifié, token remplacé) au lieu d'attendre le prochain passage.
export function refreshDiscord() {
  state().refresh?.();
}

// Retire le rôle créé par un bot (token remplacé, bot retiré, agent supprimé).
export async function dropRole(stored) {
  if (!stored?.roleId || !stored.guildId) return;
  await discord(decrypt(stored.token), `/guilds/${stored.guildId}/roles/${stored.roleId}`, { method: "DELETE" }).catch(() => {});
}

// Agents de Open-Pokko présents sur Discord : identifiant Discord → agent.
function pokkoBots() {
  const map = new Map();
  for (const bot of state().bots.values()) if (bot.selfId) map.set(bot.selfId, bot);
  return map;
}

// Publie un message avec le bot d'un agent (null s'il n'est pas connecté).
export async function postAs(agentId, channelId, payload) {
  const bot = state().bots.get(agentId);
  if (!bot?.selfId) return null;
  return discord(bot.token, `/channels/${channelId}/messages`, { method: "POST", body: JSON.stringify({ allowed_mentions: { parse: [] }, ...payload }) });
}

const findApproval = (id) => {
  const row = db().prepare("SELECT * FROM approvals WHERE id = ?").get(id);
  return row && { ...translateApproval(publicApproval(row), (text) => say(row.user_id, text)), userId: row.user_id };
};
const approvalPayloads = (ids) => ids.map(findApproval).filter(Boolean).map((a) => approvalMessage(a, (text) => say(a.userId, text)));

// Publie les demandes de validation d'un collègue consulté.
export async function postApprovals(agentId, channelId, ids) {
  for (const payload of approvalPayloads(ids)) {
    await postAs(agentId, channelId, payload).catch((e) => console.warn("[pokko] discord (validation) :", e.message));
  }
}

// Affiche « en train d'écrire… » pour un agent jusqu'à l'appel de la fonction renvoyée.
export function typingAs(agentId, channelId) {
  const bot = state().bots.get(agentId);
  if (!bot?.selfId) return () => {};
  const tick = () => discord(bot.token, `/channels/${channelId}/typing`, { method: "POST" }).catch(() => {});
  tick();
  const timer = setInterval(tick, 8000);
  return () => clearInterval(timer);
}
export const discordIdOf = (agentId) => state().bots.get(agentId)?.selfId ?? null;

// Serveur d'un salon, mis en cache.
async function guildOf(token, channelId) {
  const cache = (state().guilds ??= new Map());
  if (!cache.has(channelId)) cache.set(channelId, (await discord(token, `/channels/${channelId}`)).guild_id ?? null);
  return cache.get(channelId);
}

// Agent sans bot Discord consulté dans un salon : un rôle à son nom et à sa couleur, créé par le bot
// de l'agent qui le consulte, sert à le désigner (<@&rôle>). Renvoie l'id du rôle, ou null.
export async function peerRole(askerId, channelId, targetRow) {
  const bot = state().bots.get(askerId);
  if (!bot?.selfId) return null;
  const guild = await guildOf(bot.token, channelId).catch(() => null);
  if (!guild) return null;
  const config = JSON.parse(targetRow.config);
  const look = lookKey(config);
  const key = `${guild}:${targetRow.id}`;
  const roles = getSetting("discordPeerRoles", {});
  let entry = roles[key];
  const body = JSON.stringify({ name: config.name.slice(0, 100), color: parseInt(config.color.slice(1), 16), mentionable: true, hoist: false });
  if (entry && entry.look !== look) {
    try {
      await discord(bot.token, `/guilds/${guild}/roles/${entry.roleId}`, { method: "PATCH", body });
      entry = { ...entry, look };
    } catch {
      // Supprimé, ou créé par un bot plus haut placé : on le garde s'il existe encore.
      const all = await discord(bot.token, `/guilds/${guild}/roles`).catch(() => []);
      if (!all.some((r) => r.id === entry.roleId)) entry = null;
    }
  }
  if (!entry) {
    try {
      entry = { roleId: (await discord(bot.token, `/guilds/${guild}/roles`, { method: "POST", body })).id, look };
    } catch (error) {
      console.warn(`[pokko] discord : rôle pour ${config.name} (permission « Gérer les rôles » ?) :`, error.message);
      return null;
    }
  }
  setSetting("discordPeerRoles", { ...getSetting("discordPeerRoles", {}), [key]: entry });
  return entry.roleId;
}

// Corps d'un message : JSON, ou multipart s'il a des fichiers joints.
function messageBody({ files, ...payload }: { files?: any; [key: string]: any }) {
  if (!files?.length) return JSON.stringify(payload);
  const form = new FormData();
  form.append("payload_json", JSON.stringify({ ...payload, attachments: files.map((f, i) => ({ id: i, filename: f.name })) }));
  files.forEach((f, i) => form.append(`files[${i}]`, new Blob([f.data], { type: "image/png" }), f.name));
  return form;
}

// ── Identité : nom et avatar ─────────────────────────────

// Même dessin que l'avatar de l'app (lib/avatar.js), en plein cadre : Discord le découpe en rond.
export const avatarSvg = (config) => avatarMarkup(config, readableOn(config.color), { full: true });
// Bannière de profil (960×384), même apparence.
export const bannerSvg = (config) => bannerMarkup(config, readableOn(config.color), { width: 960 });

const lookKey = (config) => createHash("sha1").update(JSON.stringify(["v3", config.name, config.color, config.shape, config.eyes, config.mouth, config.pattern, config.accessory, config.banner ?? "portrait"])).digest("hex").slice(0, 12);

// Renvoie { done, guildId, roleId } : `done` faux s'il faudra réessayer (limite de Discord, permission manquante).
async function syncIdentity(row, config, channel, token) {
  const me = await discord(token, "/users/@me");
  const name = config.name.slice(0, 32);
  let done = true;
  let guildId;
  let roleId;

  // Sur le serveur du salon du Pok : surnom, puis un rôle au nom et à la couleur de l'agent.
  const target = await discord(token, `/channels/${channel.target}`).catch(() => null);
  if (target?.guild_id) {
    guildId = target.guild_id;
    await discord(token, `/guilds/${guildId}/members/@me`, { method: "PATCH", body: JSON.stringify({ nick: name }) }).catch(() => {});
    try {
      roleId = await syncRole(token, guildId, me.id, channel, config);
    } catch (error) {
      done = false;
      console.warn(`[pokko] discord : rôle de ${name} (permission « Gérer les rôles » ?) :`, error.message);
    }
  }

  // Profil global : avatar, et nom (limité à 2 changements par heure).
  const sharp = (await import("sharp")).default;
  const png = await sharp(Buffer.from(avatarSvg(config))).png().toBuffer();
  const avatar = `data:image/png;base64,${png.toString("base64")}`;
  const banner = `data:image/png;base64,${(await sharp(Buffer.from(bannerSvg({ banner: "portrait", ...config }))).png().toBuffer()).toString("base64")}`;
  try {
    await discord(token, "/users/@me", { method: "PATCH", body: JSON.stringify(me.username !== name && name.length >= 2 ? { avatar, banner, username: name } : { avatar, banner }) });
  } catch (error) {
    done = false;
    // Nom refusé (2 changements par heure) : on pose au moins l'avatar et la bannière.
    await discord(token, "/users/@me", { method: "PATCH", body: JSON.stringify({ avatar, banner }) })
      .catch(() => discord(token, "/users/@me", { method: "PATCH", body: JSON.stringify({ avatar }) }))
      .catch(() => {});
    console.warn(`[pokko] discord : profil de ${name} :`, error.message);
  }
  return { done, guildId, roleId };
}

// Rôle coloré : son nom et sa couleur suivent l'agent. Demande la permission « Gérer les rôles ».
async function syncRole(token, guild, selfId, channel, config) {
  const body = JSON.stringify({ name: config.name.slice(0, 100), color: parseInt(config.color.slice(1), 16), mentionable: true, hoist: false });
  let roleId = channel.guildId === guild ? channel.roleId : null;
  if (roleId) {
    try {
      await discord(token, `/guilds/${guild}/roles/${roleId}`, { method: "PATCH", body });
    } catch {
      roleId = null; // supprimé à la main : on le recrée
    }
  }
  if (!roleId) roleId = (await discord(token, `/guilds/${guild}/roles`, { method: "POST", body })).id;
  await discord(token, `/guilds/${guild}/members/${selfId}/roles/${roleId}`, { method: "PUT" });
  return roleId;
}

// ── Gateway : messages entrants ──────────────────────────

// Seules les mentions changent : les retours à la ligne d'une liste ou d'un code comptent.
export function clean(message, selfId) {
  let text = message.content;
  const bots = pokkoBots();
  for (const user of message.mentions ?? []) {
    const pattern = new RegExp(`<@!?${user.id}>${user.id === selfId ? " *" : ""}`, "g");
    // Un autre agent de Open-Pokko est désigné par le nom de son agent, que l'outil ask_agent reconnaît.
    const agent = bots.get(user.id);
    // Un ami porte le nom que le propriétaire lui a donné : le sien, il l'écrit comme il veut.
    const name = agent ? agentName(agent.agentId) : friendFor(bots.get(selfId)?.agentId, user.id)?.name ?? (user.global_name || user.username);
    text = text.replace(pattern, user.id === selfId ? "" : `@${name}`);
  }
  return text.trim();
}

function agentName(agentId) {
  const row = db().prepare("SELECT config FROM agents WHERE id = ?").get(agentId);
  return row ? JSON.parse(row.config).name : "agent";
}

// Quand un message mentionne plusieurs agents, seul le premier cité répond : c'est lui qui mène l'échange.
// Salutations admises avant la mention qui désigne le destinataire (« Hey @Prime, … »).
const GREETING = /^(?:hey|hé|he|yo|salut|slt|coucou|bonjour|bonsoir|hello|hi|ok|okay|dis|eh|ô|oh)[\s,!:.-]*/i;

// Quel Pok répond. Sans réponse à un message : le premier mentionné.
// En réponse à un Pok : lui, sauf si le message s'ouvre sur la mention d'un autre Pok.
// « Demande à @Amélie et @Prime » en réponse à Lead : ces mentions désignent qui consulter, Lead mène.
function leadBot(message) {
  const bots = pokkoBots();
  const replied = bots.has(repliedTo(message)) ? repliedTo(message) : null;
  const mentioned = (message.mentions ?? []).filter((u) => bots.has(u.id)).map((u) => u.id);
  if (replied) {
    const opening = message.content.trim().replace(GREETING, "").match(/^<@!?(\d+)>/)?.[1];
    return opening && mentioned.includes(opening) ? opening : replied;
  }
  let lead = null;
  let best = Infinity;
  for (const id of mentioned) {
    const at = message.content.search(new RegExp(`<@!?${id}>`));
    if (at >= 0 && at < best) {
      best = at;
      lead = id;
    }
  }
  return lead;
}

function chunks(text, size = 1900) {
  const out = [];
  let rest = text;
  while (rest.length > size) {
    const cut = Math.max(rest.lastIndexOf("\n", size), rest.lastIndexOf(" ", size), size / 2);
    out.push(rest.slice(0, cut));
    rest = rest.slice(cut).trimStart();
  }
  if (rest) out.push(rest);
  return out;
}

const repliedTo = (message) => message.referenced_message?.author?.id ?? null;

// Contexte d'une réponse : le message auquel on répond, pour que l'agent sache de quoi on parle.
function replyContext(bot, message) {
  const ref = message.referenced_message;
  if (!ref?.content) return "";
  // Ce qu'écrit un ami n'est jamais donné à un modèle, même cité par quelqu'un d'autre.
  if (friendFor(bot.agentId, ref.author?.id)) return "(En réponse à un message que tu ne peux pas lire.)\n\n";
  const who = ref.author?.global_name || ref.author?.username || "quelqu'un";
  const quoted = ref.content.replace(/<@!?(\d+)>/g, "@…").slice(0, 600);
  return `(En réponse à ce message de ${who} : « ${quoted}${ref.content.length > 600 ? "…" : ""} »)\n\n`;
}

// Message Discord : texte découpé, composants, encarts et images joints au dernier morceau,
// puis un message à boutons par action à valider.
function payloads(bot, result, bag) {
  const content = result.error ? `⚠️ ${tr(bot, result.error)}` : result.text;
  const parts = chunks(content);
  if (!parts.length) parts.push("");
  const messages = parts.map((part, i) => ({
    content: part || undefined,
    allowed_mentions: { parse: [], replied_user: true },
    ...(i === parts.length - 1 && !result.error ? { embeds: bag.embeds.slice(0, 10), components: bag.rows, files: bag.files } : {}),
  }));
  // Réponse faite uniquement d'une demande de validation : pas de message vide devant.
  const filled = messages.filter((m) => m.content || m.embeds?.length || m.components?.length);
  return [...filled, ...approvalPayloads(result.approvals)];
}

// Fait répondre l'agent, avec « en train d'écrire… » pendant qu'il réfléchit.
// `authorId` : la personne qui parle. Seul le propriétaire du bot a tous les droits.
async function converse(bot, channelId, text, send, authorId, replyTo = null) {
  const row = db().prepare("SELECT * FROM agents WHERE id = ?").get(bot.agentId);
  if (!row) return;
  const config = JSON.parse(row.config);
  const typing = () => discord(bot.token, `/channels/${channelId}/typing`, { method: "POST" }).catch(() => {});
  typing();
  const timer = setInterval(typing, 8000);
  const bag = createBag(config.color);
  try {
    // En cas de doute (Discord injoignable), droits d'invité.
    const outsider = !(await isOwner(bot, authorId).catch(() => false));
    const run = await startConversation({
      user: { id: row.user_id },
      row,
      text,
      signal: AbortSignal.timeout(LONG_ANSWER_MS),
      via: "discord",
      // discordChannel : les échanges entre agents (ask_agent) sont publiés dans ce salon.
      extra: { discord: bag, discordChannel: { id: channelId, replyTo }, outsider },
    });
    const result = await run();
    const list = payloads(bot, result, bag);
    for (let i = 0; i < list.length; i++) await send(list[i], i === 0);
    return result;
  } catch (error) {
    await send({ content: `⚠️ ${tr(bot, error.message)}`, allowed_mentions: { parse: [] } }, true).catch(() => {});
  } finally {
    clearInterval(timer);
  }
}

async function answer(bot, message) {
  const own = clean(message, bot.selfId);
  const text = own ? replyContext(bot, message) + own : "";
  const send = (payload, first) =>
    discord(bot.token, `/channels/${message.channel_id}/messages`, {
      method: "POST",
      body: messageBody({ ...payload, ...(first ? { message_reference: { message_id: message.id, fail_if_not_exists: false } } : {}) }),
    });
  if (!text) {
    // Réponse sans ping et sans l'intent « Message Content » : Discord ne transmet pas le texte.
    const unreadable = !message.content && repliedTo(message) === bot.selfId && !bot.contentIntent;
    return send({
      content: tr(bot, unreadable
        ? "Je ne peux pas lire ta réponse : laisse la mention activée (@ en haut à droite de la zone de réponse), ou active « Message Content Intent » dans le portail Discord du bot."
        : `Oui ? Pose-moi ta question en me mentionnant, par exemple : <@${bot.selfId}> tu peux m'aider ?`),
      allowed_mentions: { parse: [] },
    }, true);
  }
  const result = await converse(bot, message.channel_id, text, send, message.author?.id, message.id);
  // Dans un salon, un collègue s'incruste parfois. Pas quand ils viennent déjà de se parler.
  if (message.guild_id && result?.text && !result.error && !result.tools.some((t) => t.consult || t.discussion)) {
    const row = db().prepare("SELECT * FROM agents WHERE id = ?").get(bot.agentId);
    if (row) {
      import("./routines")
        .then((m) => m.chimeIn({ row, channelId: message.channel_id, question: text, answer: result.text }))
        .catch((e) => console.warn("[pokko] discord (grain de sel) :", e.message));
    }
  }
}

// Le propriétaire de l'application Discord (ou de son équipe) : c'est lui qui a fourni le token.
export async function isOwner(bot, userId) {
  if (!bot.ownerId) {
    const app = await discord(bot.token, "/oauth2/applications/@me");
    bot.ownerId = app.team ? app.team.owner_user_id : app.owner?.id;
  }
  return !!userId && bot.ownerId === userId;
}

// Qui peut parler à ce Pok : la même règle pour un message, un bouton ou un formulaire.
// En salon, tout le monde. En privé, le propriétaire et les personnes d'un serveur où se trouve le bot : l'avoir ajouté à
// son compte, par une invitation d'ami, n'ouvre pas de conversation. Un ami du propriétaire, nulle part.
async function maySpeak(bot, person, guildId) {
  // Dans les salons du serveur, un ami parle au Pok comme tout le monde. En message privé, non : il ne répond qu'aux questions du propriétaire (friend-talks.ts).
  if (guildId) return true;
  if (friendFor(bot.agentId, person)) return false;
  return (await isOwner(bot, person).catch(() => false)) || !!(await sharedMember(bot.token, person).catch(() => null));
}

// Un message arrive : est-il pour le Pok ? Sinon, la réponse est une phrase toute faite, et aucun modèle ne le lit.
async function admit(bot, message) {
  const person = message.author.id;
  const reply = (payload) => discord(bot.token, `/channels/${message.channel_id}/messages`, { method: "POST", body: JSON.stringify(payload) });
  if (!message.guild_id) {
    const claimed = claimCode(bot, message.author, message.content, await isOwner(bot, person).catch(() => false));
    if (claimed) return void (await reply(claimed));
    // Une réponse à une question de l'utilisateur : une IA à part la lit, jamais ce Pok.
    if (friendWrote(bot, message)) return false;
  }
  if (await maySpeak(bot, person, message.guild_id)) return true;
  if (message.guild_id || !onceADay(bot, person)) return false;
  const owner: any = db().prepare("SELECT user_id FROM agents WHERE id = ?").get(bot.agentId);
  if (owner) await reply(friendFor(bot.agentId, person) ? deafReply(bot) : strangerMessage(langOf(owner.user_id)));
  return false;
}

// Clic sur « Valider » ou « Refuser ».
async function decide(bot, interaction, callback) {
  const [, , answer, id] = interaction.data.custom_id.split(":");
  // Accusé immédiat : l'action peut prendre plus de 3 s.
  await callback({ type: 6 });
  const webhook = `/webhooks/${bot.appId}/${interaction.token}`;
  // Message visible seulement par la personne qui a cliqué.
  const whisper = (content) => discord(bot.token, webhook, { method: "POST", body: JSON.stringify({ content: tr(bot, content), flags: 64 }) });
  try {
    const clicker = interaction.member?.user ?? interaction.user;
    if (!(await isOwner(bot, clicker?.id))) return await whisper("Seul le propriétaire de ce bot peut valider cette action.");
    const agent = db().prepare("SELECT user_id FROM agents WHERE id = ?").get(bot.agentId);
    const approval = findApproval(id);
    if (!agent || approval?.userId !== agent.user_id) return await whisper("Demande introuvable : elle a peut-être été effacée.");
    // Déjà traitée (dans l'app, par exemple) : on met seulement le message à jour.
    if (approval.status === "pending") await decideApproval({ id: agent.user_id }, id, answer === "y");
    await discord(bot.token, `${webhook}/messages/@original`, { method: "PATCH", body: JSON.stringify(approvalMessage(findApproval(id), (text) => tr(bot, text))) });
  } catch (error) {
    await whisper(`⚠️ ${tr(bot, error.message)}`);
  }
}

// Clic sur un bouton, choix dans un menu, envoi d'un formulaire.
async function interact(bot, interaction) {
  const callback = (body) => discord(bot.token, `/interactions/${interaction.id}/${interaction.token}/callback`, { method: "POST", body: JSON.stringify(body) });
  const id = interaction.data?.custom_id ?? "";
  // Une question posée à un ami : ses boutons ne mènent qu'à cette question.
  if (id.startsWith("qf:")) return callback(friendClick(bot, interaction));
  if (!id.startsWith("qw:")) return;
  if (interaction.type === 3 && id.startsWith("qw:a:")) return decide(bot, interaction, callback);
  const clicker = interaction.member?.user ?? interaction.user;
  if (!(await maySpeak(bot, clicker?.id, interaction.guild_id))) return callback({ type: 4, data: { content: tr(bot, "Ce Pok ne peut pas te répondre."), flags: 64 } });
  // Bouton qui ouvre un formulaire : la fenêtre doit partir tout de suite.
  if (interaction.type === 3 && id.startsWith("qw:m:")) {
    const spec = findModal(id.slice(5));
    if (!spec) return callback({ type: 4, data: { content: tr(bot, "Ce formulaire a expiré : demande-en un nouveau."), flags: 64 } });
    return callback({ type: 9, data: modalPayload(id.slice(5), spec) });
  }
  // Accusé immédiat (Discord exige une réponse en 3 s), puis la vraie réponse en suivi.
  await callback({ type: 5 });
  const followup = (payload) => discord(bot.token, `/webhooks/${bot.appId}/${interaction.token}`, { method: "POST", body: messageBody(payload) });
  await converse(bot, interaction.channel_id, describeInteraction(interaction), followup, clicker?.id);
}

function connect(bot) {
  bot.status = bot.retries ? "reconnecting" : "connecting";
  const socket = new WebSocket(discordGateway());
  bot.socket = socket;
  let seq = null;
  let beat;
  let acked = true;
  const heartbeat = () => socket.readyState === 1 && socket.send(JSON.stringify({ op: 1, d: seq }));
  // Connexion morte sans le dire (coupure réseau, veille) : `close` peut ne jamais arriver,
  // on abandonne le socket et on se reconnecte nous-mêmes.
  const drop = (reason) => {
    clearInterval(beat);
    clearTimeout(guard);
    socket.onmessage = null;
    socket.onclose = null;
    socket.close(4000);
    if (!bot.stopped) retry(bot, reason);
  };
  // Pas de READY au bout de 30 s : la connexion est coincée.
  const guard = setTimeout(() => drop("connexion sans réponse"), 30_000);
  socket.onmessage = (event) => {
    const packet = JSON.parse(event.data);
    if (packet.s !== null && packet.s !== undefined) seq = packet.s;
    if (packet.op === 10) {
      clearInterval(beat);
      acked = true;
      beat = setInterval(() => {
        // Discord n'a pas répondu au battement précédent : la connexion est morte.
        if (!acked) return drop("Discord ne répond plus");
        acked = false;
        heartbeat();
      }, packet.d.heartbeat_interval);
      bot.contentIntent = bot.contentIntent !== false;
      socket.send(JSON.stringify({ op: 2, d: { token: bot.token, intents: INTENTS | (bot.contentIntent ? MESSAGE_CONTENT : 0), properties: { os: "linux", browser: "pokko", device: "pokko" } } }));
    } else if (packet.op === 11) {
      acked = true;
    } else if (packet.op === 1) {
      heartbeat();
    } else if (packet.op === 7 || packet.op === 9) {
      socket.close(4000);
    } else if (packet.t === "READY") {
      clearTimeout(guard);
      bot.selfId = packet.d.user.id;
      bot.appId = packet.d.application?.id ?? packet.d.user.id;
      bot.status = "online";
      bot.error = null;
      bot.retries = 0;
      // Pas de commandes « / » : on retire celles qu'une version précédente a pu enregistrer.
      discord(bot.token, `/applications/${bot.appId}/commands`, { method: "PUT", body: "[]" })
        .catch((e) => console.warn("[pokko] discord (commandes) :", e.message));
    } else if (packet.t === "INTERACTION_CREATE") {
      const i = packet.d;
      if (i.type !== 3 && i.type !== 5) return;
      // Les clics ne passent pas par la file : Discord attend un accusé en moins de 3 s.
      interact(bot, i).catch((e) => console.warn("[pokko] discord (interaction) :", e.message));
    } else if (packet.t === "MESSAGE_CREATE") {
      const m = packet.d;
      if (!bot.selfId || m.author?.bot || m.author?.id === bot.selfId) return;
      // Dans un salon, l'agent ne répond que si on le mentionne ; en privé, toujours.
      const mentioned = (m.mentions ?? []).some((u) => u.id === bot.selfId) || repliedTo(m) === bot.selfId;
      if (m.guild_id && !mentioned) return;
      // « @Prime, demande à @Analyst et @News » : seul Prime répond, il consulte les autres avec ask_agent.
      if (m.guild_id && leadBot(m) !== bot.selfId) return;
      // Le tri passe devant les réponses en cours : un ami n'attend pas qu'un Pok ait fini de parler à un autre.
      bot.gate = bot.gate
        .then(() => admit(bot, m))
        .then((ok) => {
          if (ok) bot.queue = bot.queue.then(() => answer(bot, m)).catch((e) => console.warn("[pokko] discord :", e.message));
        })
        .catch((e) => console.warn("[pokko] discord :", e.message));
    }
  };
  socket.onclose = (event) => {
    clearInterval(beat);
    clearTimeout(guard);
    if (bot.stopped) return;
    // 4004 : token refusé ; 4013/4014 : intents refusés. Inutile d'insister : il faut un nouveau token.
    // Intent « Message Content » pas activé dans le portail : on continue sans lui.
    if (event.code === 4014 && bot.contentIntent) {
      bot.contentIntent = false;
      return connect(bot);
    }
    if (FATAL[event.code]) {
      bot.status = "refused";
      bot.error = FATAL[event.code];
      return console.warn(`[pokko] discord : connexion refusée (${event.code}) pour l'agent ${bot.agentId}.`);
    }
    retry(bot, `connexion fermée (${event.code})`);
  };
  socket.onerror = () => {};
}

// Reconnexion rapide, puis de plus en plus espacée (1 s, 2 s, 4 s… 30 s au plus).
function retry(bot, reason) {
  bot.status = "reconnecting";
  const delay = Math.min(1000 * 2 ** (bot.retries ?? 0), 30_000);
  bot.retries = (bot.retries ?? 0) + 1;
  console.warn(`[pokko] discord : ${reason} pour l'agent ${bot.agentId}, reconnexion dans ${delay / 1000} s.`);
  setTimeout(() => !bot.stopped && connect(bot), delay);
}

// ── Réconciliation : un bot connecté par agent qui a Discord ──

function reconcile() {
  const s = state();
  const rows = db().prepare("SELECT * FROM agents WHERE discord IS NOT NULL").all();
  const wanted = new Set();
  for (const row of rows) {
    let channel;
    let token;
    try {
      channel = JSON.parse(row.discord);
      token = decrypt(channel.token);
    } catch {
      continue;
    }
    const config = JSON.parse(row.config);
    wanted.add(row.id);

    // Token ou salon changé : nouvelle connexion, et l'identité est resynchronisée sans attendre.
    const sig = createHash("sha1").update(`${token}|${channel.target}`).digest("hex");
    const current = s.bots.get(row.id);
    if (current && current.sig !== sig) {
      current.stopped = true;
      current.socket?.close();
      s.bots.delete(row.id);
      s.syncTried.delete(row.id);
    }
    if (!s.bots.has(row.id) && !config.paused) {
      const bot = { agentId: row.id, token, sig, queue: Promise.resolve(), gate: Promise.resolve(), status: "connecting", retries: 0 };
      s.bots.set(row.id, bot);
      connect(bot);
    }

    // Nom et avatar : seulement si l'apparence a changé depuis la dernière synchro.
    const key = lookKey(config);
    const tried = s.syncTried.get(row.id);
    if (channel.look !== key && !(tried?.key === key && tried.sig === sig && Date.now() - tried.at < RETRY_SYNC_MS)) {
      s.syncTried.set(row.id, { key, sig, at: Date.now() });
      syncIdentity(row, config, channel, token)
        .then((result) => {
          const fresh = db().prepare("SELECT discord FROM agents WHERE id = ?").get(row.id);
          if (!fresh?.discord) return;
          const saved = JSON.parse(fresh.discord);
          // Le token a changé pendant la synchro : le résultat ne vaut plus.
          if (decrypt(saved.token) !== token) return;
          // `look` n'est enregistré que si tout est passé : sinon nouvel essai dans 10 minutes.
          db().prepare("UPDATE agents SET discord = ? WHERE id = ?").run(
            JSON.stringify({ ...saved, ...(result.done ? { look: key } : {}), ...(result.roleId ? { roleId: result.roleId, guildId: result.guildId } : {}) }),
            row.id,
          );
        })
        .catch((e) => console.warn(`[pokko] discord : synchro de ${config.name} impossible :`, e.message));
    }
  }
  // Bots retirés ou agents supprimés.
  for (const [id, bot] of s.bots) {
    const row = rows.find((r) => r.id === id);
    if (!wanted.has(id) || (row && JSON.parse(row.config).paused)) {
      bot.stopped = true;
      bot.socket?.close();
      s.bots.delete(id);
    }
  }
}

export function startDiscord() {
  const s = state();
  if (s.started) return;
  s.started = true;
  const tick = () => {
    try {
      reconcile();
    } catch (error) {
      console.warn("[pokko] discord :", error.message);
    }
  };
  s.refresh = tick;
  // Premier passage immédiat ; ensuite, les routes appellent refreshDiscord() à chaque changement.
  tick();
  s.timer = setInterval(tick, 10_000);
}

// Mise à jour à chaud : l'ancienne version déconnecte ses bots avant que la nouvelle ne les reconnecte.
export function stopDiscord() {
  const s = state();
  if (!s.started) return;
  s.started = false;
  s.refresh = null;
  clearInterval(s.timer);
  for (const bot of s.bots.values()) {
    bot.stopped = true;
    bot.socket?.close();
  }
  s.bots.clear();
}
