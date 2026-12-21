// Un faux Discord, pour les tests : l'API et le Gateway, avec les règles qui comptent ici. Un bot n'écrit en privé qu'à
// quelqu'un qui partage un serveur avec lui ou qui l'a ajouté à son compte, et les composants sont vérifiés comme le dit la doc.
import { createHash } from "node:crypto";
import http from "node:http";

const REFUSED = { 50007: "Cannot send messages to this user", 50278: "Cannot send messages to this user due to having no mutual guilds", 10013: "Unknown User", 10008: "Unknown Message", 40003: "You are opening direct messages too fast" };

// Le minimum d'un serveur WebSocket : la poignée de main, et des messages texte dans les deux sens.
function accept(request, socket, onText) {
  const key = createHash("sha1").update(`${request.headers["sec-websocket-key"]}258EAFA5-E914-47DA-95CA-C5AB0DC85B11`).digest("base64");
  socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${key}\r\n\r\n`);
  let data = Buffer.alloc(0);
  socket.on("error", () => {});
  // L'app s'arrête net : la connexion est finie, même sans au revoir.
  socket.on("end", () => socket.destroy());
  socket.on("data", (chunk) => {
    data = Buffer.concat([data, chunk]);
    while (data.length >= 2) {
      let size = data[1] & 127;
      let at = 2;
      if (size === 126) (size = data.readUInt16BE(2)), (at = 4);
      if (data.length < at + 4 + size) return;
      const mask = data.subarray(at, at + 4);
      const body = Buffer.from(data.subarray(at + 4, at + 4 + size).map((byte, i) => byte ^ mask[i % 4]));
      const code = data[0] & 15;
      data = data.subarray(at + 4 + size);
      if (code === 8) return socket.end();
      if (code === 1) onText(JSON.parse(body.toString()));
    }
  });
  return (packet) => {
    const body = Buffer.from(JSON.stringify(packet));
    const head = body.length < 126 ? Buffer.from([129, body.length]) : Buffer.from([129, 126, body.length >> 8, body.length & 255]);
    if (!socket.destroyed) socket.write(Buffer.concat([head, body]));
  };
}

// Les limites de la doc (components/reference), pour qu'un message refusé par le vrai Discord le soit aussi ici.
function invalid(message) {
  if ((message.content ?? "").length > 2000) return "content: 2000";
  if (!message.content && !message.embeds?.length && !message.components?.length) return "message vide";
  if (String(message.nonce ?? "").length > 25) return "nonce: 25";
  if ((message.components ?? []).length > 5) return "rangées: 5";
  const ids = [];
  for (const row of message.components ?? []) {
    if (row.type !== 1 || !row.components?.length || row.components.length > 5) return "rangée";
    for (const c of row.components) {
      if (c.style !== 5 && !(c.custom_id?.length >= 1 && c.custom_id.length <= 100)) return "custom_id";
      ids.push(c.custom_id);
      if (c.type === 2 && !(c.label?.length <= 80)) return "label: 80";
      if (c.type !== 3) continue;
      if (row.components.length !== 1 || !(c.options?.length >= 1 && c.options.length <= 25)) return "options: 25";
      if (c.max_values > c.options.length || c.min_values > c.max_values) return "max_values";
      if (c.options.some((o) => !o.label || o.label.length > 100 || (o.description ?? "").length > 100 || !o.value)) return "option";
      if (new Set(c.options.map((o) => o.value)).size !== c.options.length) return "valeurs en double";
    }
  }
  return new Set(ids).size === ids.length ? null : "custom_id en double";
}

export async function fakeDiscord({ port = 0 } = {}) {
  let next = 900000000000000000n;
  const id = () => String(++next);
  const d = {
    bots: new Map(), // token → { id, app, ownerId, name, public, types }
    users: new Map(), // id → { id, username, global_name }
    guilds: new Map(), // id → Set d'identifiants (bots compris)
    installed: new Set(), // « bot:personne » : l'app ajoutée au compte
    closed: new Set(), // ceux qui refusent les messages privés (ou ont bloqué le bot)
    down: 0, // nombre d'effacements à faire échouer (pas les autres appels : un Pok qui se reconnecte consommerait la panne)
    late: false, // le message part, mais la réponse se perd
    channels: new Map(), // « bot:personne » → salon privé
    messages: new Map(), // id → message
    calls: [], // tout ce que l'app a demandé
    gateways: new Map(), // token → envoi vers l'app
  };
  const waiting = new Map(); // interaction → réponse de l'app
  const user = (u) => ({ id: u.id, username: u.username, global_name: u.global_name ?? null });
  const channelOf = (bot, person) => {
    const key = `${bot.id}:${person}`;
    if (!d.channels.has(key)) d.channels.set(key, { id: id(), bot: bot.id, person });
    return d.channels.get(key);
  };
  const reach = (bot, person) => {
    if (!d.users.has(person)) return 10013;
    if (d.closed.has(person)) return 50007;
    const shared = [...d.guilds.values()].some((g) => g.has(bot.id) && g.has(person));
    return shared || d.installed.has(`${bot.id}:${person}`) ? 0 : 50278;
  };

  const server = http.createServer(async (request, response) => {
    let raw = "";
    for await (const chunk of request) raw += chunk;
    const url = new URL(request.url, "http://x");
    const path = url.pathname.replace(/^\/api/, "");
    const body = raw && raw[0] === "{" ? JSON.parse(raw) : raw ? JSON.parse(raw.match(/\{.*\}/s)?.[0] ?? "{}") : {};
    const reply = (status, json) => response.writeHead(status, { "content-type": "application/json" }).end(status === 204 ? undefined : JSON.stringify(json));
    const refuse = (code, status = 403) => reply(status, { message: REFUSED[code] ?? "Erreur", code });
    const bot = d.bots.get(request.headers.authorization?.slice(4));
    const route = `${request.method} ${path}`;
    const answered = route.match(/^POST \/interactions\/(\d+)\/\w+\/callback$/);
    d.calls.push({ route, body });
    if (answered) {
      waiting.get(answered[1])?.(body);
      return reply(204);
    }
    if (!bot) return reply(401, { message: "401: Unauthorized", code: 0 });
    if (d.down > 0 && route.startsWith("DELETE ")) return d.down--, reply(503, { message: "Service Unavailable", code: 0 });
    if (route === "GET /users/@me") return reply(200, { id: bot.id, username: bot.name, bot: true });
    if (route === "GET /oauth2/applications/@me") return reply(200, { id: bot.app, owner: { id: bot.ownerId } });
    if (route === "GET /applications/@me") return reply(200, { id: bot.app, bot_public: bot.public !== false, integration_types_config: bot.types ?? { 0: {} } });
    if (route === "PATCH /applications/@me") return (bot.types = body.integration_types_config), reply(200, {});
    if (route === "GET /users/@me/guilds") return reply(200, [...d.guilds].filter(([, g]) => g.has(bot.id)).map(([g]) => ({ id: g, name: "Serveur" })));
    if (route === "POST /users/@me/channels") return d.users.has(body.recipient_id) ? reply(200, { id: channelOf(bot, body.recipient_id).id, type: 1 }) : refuse(10013, 404);
    let m = route.match(/^GET \/guilds\/(\d+)\/members\/search$/);
    if (m) return reply(200, [...d.guilds.get(m[1])].map((u) => d.users.get(u)).filter((u) => u && [u.username, u.global_name].some((n) => n?.toLowerCase().startsWith(url.searchParams.get("query").toLowerCase()))).map((u) => ({ user: user(u), nick: null })));
    m = route.match(/^GET \/guilds\/(\d+)\/members\/(\d+)$/);
    if (m) return d.guilds.get(m[1])?.has(m[2]) && d.users.has(m[2]) ? reply(200, { user: user(d.users.get(m[2])) }) : refuse(10013, 404);
    m = route.match(/^(POST|DELETE) \/channels\/(\d+)\/messages(?:\/(\d+))?$/);
    if (m?.[1] === "DELETE") return d.messages.delete(m[3]) ? reply(204) : refuse(10008, 404);
    if (m) {
      const channel = [...d.channels.values()].find((c) => c.id === m[2]);
      const code = channel ? reach(bot, channel.person) : 0;
      if (code) return refuse(code);
      const wrong = invalid(body);
      if (wrong) return reply(400, { message: `Invalid Form Body (${wrong})`, code: 50035 });
      const same = body.enforce_nonce && [...d.messages.values()].find((x) => x.bot === bot.id && x.nonce === body.nonce);
      const message = same || { id: id(), channel_id: m[2], bot: bot.id, person: channel?.person ?? null, at: Date.now(), ...body };
      d.messages.set(message.id, message);
      if (d.late) return (d.late = false), reply(502, { message: "Bad Gateway", code: 0 });
      return reply(200, message);
    }
    if (/^GET \/channels\/\d+$/.test(route)) return reply(200, { id: path.split("/").at(-1), guild_id: [...d.guilds.keys()][0] });
    if (/typing$/.test(path)) return reply(204);
    reply(200, request.method === "GET" ? [] : { id: id() });
  });
  server.on("upgrade", (request, socket) => {
    const send = accept(request, socket, (packet) => {
      if (packet.op === 1) return send({ op: 11 });
      if (packet.op !== 2) return;
      const bot = d.bots.get(packet.d.token);
      if (!bot) return socket.destroy();
      d.gateways.set(packet.d.token, send);
      socket.on("close", () => d.gateways.get(packet.d.token) === send && d.gateways.delete(packet.d.token));
      send({ op: 0, s: 1, t: "READY", d: { user: { id: bot.id }, application: { id: bot.app } } });
    });
    send({ op: 10, d: { heartbeat_interval: 40_000 } });
  });
  await new Promise((done) => server.listen(port, "127.0.0.1", done));
  const address = `127.0.0.1:${server.address().port}`;

  const gatewayOf = (botId) => d.gateways.get([...d.bots].find(([, b]) => b.id === botId)?.[0]);
  return Object.assign(d, {
    id,
    api: `http://${address}/api`,
    gateway: `ws://${address}/gateway`,
    person: (username, global_name) => {
      const u = { id: id(), username, global_name };
      d.users.set(u.id, u);
      return u.id;
    },
    bot: (token, name, ownerId, more = {}) => {
      const bot = { id: id(), app: id(), name, ownerId, ...more };
      d.bots.set(token, bot);
      return bot;
    },
    guild: (...members) => {
      const g = id();
      d.guilds.set(g, new Set(members));
      return g;
    },
    // Les messages privés qu'une personne a reçus, du plus ancien au plus récent.
    inbox: (person) => [...d.messages.values()].filter((m) => m.person === person),
    // Quelqu'un écrit au bot, en privé ou dans un salon.
    write: (bot, author, content, more = {}) =>
      gatewayOf(bot.id)?.({ op: 0, s: 2, t: "MESSAGE_CREATE", d: { id: id(), channel_id: more.guild_id ? "777777777777777777" : channelOf(bot, author).id, author: user(d.users.get(author)), content, mentions: [], ...more } }),
    // Quelqu'un clique. Renvoie ce que Discord afficherait, ou null sans réponse en 3 s.
    click: async (message, who, custom_id, values) => {
      const send = gatewayOf(message.bot);
      if (!send) return null;
      const interaction = id();
      const answer = new Promise((done) => {
        waiting.set(interaction, done);
        setTimeout(() => done(null), 3000).unref();
      });
      send({ op: 0, s: 3, t: "INTERACTION_CREATE", d: { id: interaction, token: "jeton", type: 3, channel_id: message.channel_id, message: { id: message.id }, user: user(d.users.get(who)), data: { custom_id, component_type: values ? 3 : 2, ...(values ? { values } : {}) } } });
      const back = await answer;
      waiting.delete(interaction);
      if (back?.type === 7) {
        const wrong = invalid(back.data);
        if (wrong) throw new Error(`Discord refuserait cette réponse : ${wrong}`);
        Object.assign(message, back.data);
      }
      return back;
    },
    close: () => (server.close(), server.closeAllConnections()),
  });
}

// Les identifiants des boutons d'un message, par ordre d'affichage : menu, envoyer, aucun, stop.
export const controls = (message) => Object.fromEntries((message.components ?? []).flatMap((r) => r.components).map((c) => [c.custom_id.split(":")[1], c]));
