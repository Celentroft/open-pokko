import { randomUUID } from "node:crypto";
import { PLATFORMS, sendMessage } from "./bots";
import { CREW_TOOLS } from "./crew-tools";
import { db, logActivity } from "./db";
import { DEED_TOOLS, recordDeed } from "./deeds";
import { tell } from "./push";
import { DISCUSSION_TOOLS } from "./discussion";
import { DOCUMENT_TOOLS } from "./documents";
import { extraTools } from "./extra-tools";
import { FILE_TOOLS } from "./files";
import { HANDY_TOOLS } from "./handy-tools";
import { MINI_APP_TOOLS } from "./mini-apps";
import { PDF_TOOLS } from "./pdf-tools";
import { MISSION_TOOLS } from "./missions";
import { POK_TOOLS } from "./pok-tools";
import { ROUTINE_TOOLS } from "./routines";
import { WEB_TOOLS } from "./web";

// Outils que le modèle peut appeler. Ceux qui lisent s'exécutent directement ;
// ceux qui modifient ou envoient quelque chose attendent une validation de l'utilisateur.

// Profondeur des consultations entre agents (Prime → Analyst → News).
const MAX_AGENT_DEPTH = 3;

const PLATFORM_LABEL = { telegram: "Telegram", discord: "Discord", slack: "Slack", teams: "Teams" };
const string = (description) => ({ type: "string", description });
const object = (properties, required = []) => ({ type: "object", properties, required, additionalProperties: false });

export const TOOLS: Record<string, any> = {
  ...WEB_TOOLS,
  ...FILE_TOOLS,
  ...DOCUMENT_TOOLS,
  ...DISCUSSION_TOOLS,
  ...ROUTINE_TOOLS,
  ...MISSION_TOOLS,
  ...POK_TOOLS,
  ...CREW_TOOLS,
  ...HANDY_TOOLS,
  ...MINI_APP_TOOLS,
  ...PDF_TOOLS,
  ...DEED_TOOLS,
  discord_components: {
    label: "Mise en forme Discord",
    icon: "read",
    only: "discord",
    description:
      "Ajoute des éléments interactifs à ta réponse Discord : encart (embed) avec image, images, boutons (réponse ou lien), menu déroulant, formulaire (modal ouvert par un bouton). " +
      "Quand l'utilisateur clique, choisit ou envoie le formulaire, tu reçois un nouveau message qui le décrit. Appelle cet outil avant d'écrire ta réponse ; ton texte reste le contenu principal.",
    parameters: object({
      embed: object({
        title: string("Titre"),
        description: string("Texte (Markdown Discord)"),
        color: string("Couleur hex, ex. #CB7D5E (par défaut : la tienne)"),
        url: string("Lien du titre"),
        image_url: string("Grande image (https)"),
        thumbnail_url: string("Vignette (https)"),
        footer: string("Pied"),
        fields: { type: "array", maxItems: 10, items: object({ name: string("Nom"), value: string("Valeur"), inline: { type: "boolean" } }, ["name", "value"]) },
      }),
      images: { type: "array", maxItems: 4, items: { type: "string" }, description: "Images supplémentaires (URL https)" },
      buttons: {
        type: "array",
        maxItems: 5,
        description: "Boutons. style « link » + url pour un lien ; sinon le clic t'est renvoyé comme message.",
        items: object({ label: string("Texte du bouton"), style: { type: "string", enum: ["primary", "secondary", "success", "danger", "link"] }, url: string("Pour style link"), emoji: string("Émoji facultatif") }, ["label"]),
      },
      select: object(
        {
          placeholder: string("Texte d'invite"),
          max_values: { type: "integer", minimum: 1, maximum: 25 },
          options: { type: "array", minItems: 1, maxItems: 25, items: object({ label: string("Libellé"), value: string("Valeur"), description: string("Détail"), emoji: string("Émoji") }, ["label"]) },
        },
        ["options"],
      ),
      modal: object(
        {
          title: string("Titre du formulaire"),
          button_label: string("Texte du bouton qui l'ouvre"),
          fields: {
            type: "array",
            minItems: 1,
            maxItems: 5,
            items: object({ label: string("Question"), placeholder: string("Exemple"), style: { type: "string", enum: ["short", "paragraph"] }, required: { type: "boolean" } }, ["label"]),
          },
        },
        ["title", "fields"],
      ),
    }),
    chip: (a) => [a.embed && "encart", a.images?.length && "images", a.buttons?.length && "boutons", a.select && "menu", a.modal && "formulaire"].filter(Boolean).join(", "),
    async run(args, { discord }: { discord?: any }) {
      if (!discord) throw new Error("Disponible seulement sur Discord.");
      const { addComponents } = await import("./discord-ui");
      const summary = addComponents(discord, args);
      return { data: { ok: true, added: summary }, lines: [`Ajouté : ${summary.join(", ")}`] };
    },
  },
  ask_agent: {
    label: "Consulter un Pok",
    icon: "read",
    description:
      "Pose une question à un autre de tes Poks (collègues) et reçois sa réponse. Il a ses propres outils et sa propre mémoire de vos échanges. " +
      "Pour une décision, consulte chaque collègue utile, confronte leurs avis, relance-les autant de fois que nécessaire jusqu'à un accord, puis donne la conclusion commune.",
    parameters: object({ agent: string("Nom du collègue, ex. Analyst"), message: string("Ta question ou ton argument") }, ["agent", "message"]),
    chip: (a) => `${a.agent ?? "?"} · ${String(a.message ?? "").slice(0, 50)}`,
    async run(args, context) {
      const { user, row, config } = context;
      const chain = context.chain ?? [row.id];
      const wanted = String(args.agent ?? "").replace(/^@/, "").trim().toLowerCase();
      const others = db().prepare("SELECT * FROM agents WHERE user_id = ? AND id != ?").all(row.user_id, row.id);
      const target = others.find((r) => JSON.parse(r.config).name.toLowerCase() === wanted || r.id === wanted);
      const names = others.map((r) => JSON.parse(r.config).name).join(", ") || "aucun";
      if (!target) throw new Error(`Pok « ${args.agent} » introuvable. Collègues : ${names}.`);
      if (chain.includes(target.id)) throw new Error(`${JSON.parse(target.config).name} participe déjà à cet échange : réponds-lui dans ta réponse.`);
      if (chain.length >= MAX_AGENT_DEPTH) throw new Error("Trop de Poks en cascade : conclus avec ce que tu sais.");
      const message = String(args.message ?? "").slice(0, 4000);
      const targetName = JSON.parse(target.config).name;

      // Sur Discord, l'échange se voit dans le salon : la question, puis la réponse publiée par le bot du collègue.
      const room = context.discordChannel;
      const discordApi = room ? await import("./discord") : null;
      let question = null;
      const peerBot = room ? discordApi.discordIdOf(target.id) : null;
      if (room) {
        // Collègue sans bot : on le désigne par un rôle à son nom et à sa couleur.
        const role = peerBot ? null : await discordApi.peerRole(row.id, room.id, target).catch(() => null);
        const tag = peerBot ? `<@${peerBot}>` : role ? `<@&${role}>` : `**@${targetName}**`;
        question = await discordApi
          .postAs(row.id, room.id, {
            content: `${tag} ${message}`.slice(0, 2000),
            ...(room.replyTo ? { message_reference: { message_id: room.replyTo, fail_if_not_exists: false } } : {}),
          })
          .catch(() => null);
      }
      const stopTyping = room ? discordApi.typingAs(target.id, room.id) : () => {};

      const { startConversation } = await import("./conversation");
      let reply;
      try {
        const run = await startConversation({
          user,
          row: target,
          text: message,
          from: config.name,
          fromId: row.id,
          signal: context.signal,
          via: "agent",
          // Les droits de la personne qui parle suivent la consultation.
          extra: { chain: [...chain, target.id], outsider: context.outsider, discordChannel: room ? { id: room.id, replyTo: question?.id ?? room.replyTo } : null },
        });
        reply = await run();
      } finally {
        stopTyping();
      }
      // Les actions demandées par le collègue se valident aussi depuis le salon.
      if (room && reply.approvals.length) await discordApi.postApprovals(peerBot ? target.id : row.id, room.id, reply.approvals);
      if (reply.error) throw new Error(`${targetName} : ${reply.error}`);

      // Seul un collègue qui a son bot publie sa réponse ; sinon le Pok qui consulte s'en sert sans l'afficher.
      if (room && peerBot) {
        const text = reply.text.length > 1900 ? `${reply.text.slice(0, 1890)}…` : reply.text;
        await discordApi
          .postAs(target.id, room.id, { content: text, ...(question ? { message_reference: { message_id: question.id, fail_if_not_exists: false } } : {}) })
          .catch(() => null);
      }
      const excerpt = reply.text.replace(/\s+/g, " ").trim();
      return {
        data: { agent: targetName, reply: reply.text, pendingApprovals: reply.approvals.length },
        // Dans l'app, la réponse du collègue s'affiche en entier, avec son avatar.
        view: { consult: { agentId: target.id, name: targetName, question: message, reply: reply.text.slice(0, 6000) } },
        lines: [`${targetName} : ${excerpt.length > 220 ? `${excerpt.slice(0, 220)}…` : excerpt}`],
      };
    },
  },
  send_notification: {
    label: "Envoyer une notification",
    icon: "run",
    approval: true,
    description: "Envoie un message sur les bots Telegram, Discord, Slack et Teams connectés à toi. Demande une validation.",
    parameters: object({ message: string("Texte à envoyer") }, ["message"]),
    chip: (a) => String(a.message ?? "").slice(0, 60),
    prepare(args, { row }: { row?: any }) {
      const message = String(args.message ?? "").trim().slice(0, 1500);
      const targets = PLATFORMS.filter((p) => row[p]);
      if (!message) throw new Error("Message vide.");
      if (!targets.length) throw new Error("Aucun bot Telegram, Discord, Slack ou Teams n'est connecté à ce Pok.");
      return {
        args: { message },
        title: "Envoyer un message",
        action: "Envoyer le message",
        details: [["Vers", targets.map((p) => `${PLATFORM_LABEL[p]} (${JSON.parse(row[p]).target})`).join(", ")], ["Message", message]],
      };
    },
    async execute({ message }: { message?: any }, { user, row }: { user?: any; row?: any }) {
      const sent = [];
      const failed = [];
      for (const platform of PLATFORMS.filter((p) => row[p])) {
        try {
          await sendMessage(platform, JSON.parse(row[platform]), message);
          logActivity(user.id, row.id, "notification", { platform });
          sent.push(platform);
        } catch (error) {
          failed.push(`${platform} : ${error.message}`);
        }
      }
      if (!sent.length) throw new Error(failed.join(" · ") || "Aucun bot connecté.");
      const label = (p) => PLATFORM_LABEL[p];
      return `Message envoyé sur ${sent.map(label).join(" et ")}.${failed.length ? ` Échec : ${failed.join(" · ")}` : ""}`;
    },
  },
};

// Ce que le navigateur reçoit d'une demande de validation.
export function publicApproval(row) {
  // `friend` : le message à un ami, montré tel quel (friends.ts). `exact` : les détails à ne pas traduire.
  const { title, details, action, input, friend, exact, trial } = JSON.parse(row.args);
  return { ...(trial ? { trial } : {}), id: row.id, tool: row.tool, agentId: row.agent_id, title, details, action, ...(friend ? { friend, exact } : {}), input: input ?? {}, status: row.status, result: row.result, createdAt: row.created_at };
}

// Invité (membre d'une équipe sur le site, ou sur Discord toute personne qui n'est pas le propriétaire
// du bot) : lecture publique seulement. Rien qui touche aux données du propriétaire, ni qui modifie
// ou envoie quelque chose.
const GUEST_TOOLS = new Set(["read_file", "search_documents", "read_document", "web_search", "read_page", "ask_agent", "group_discussion", "discord_components", "team_vote", "calculate", "date_calc", "weather", "convert_currency", "read_feed", "show_chart", "show_kpi", "show_table", "suggest_replies"]);
const guestAllows = (id) => GUEST_TOOLS.has(id);
export const isGuest = (user, row) => row.user_id !== undefined && row.user_id !== user.id;

// `via` : canal de la conversation ; certains outils n'existent que sur Discord.
// `available` : outil qui dépend d'un service configuré sur le serveur.
// Une initiative ne fait que lire : tout ce qui demande une validation lui est fermé.
const usable = (tool, via) => (!tool.only || tool.only === via) && (tool.available?.() ?? true) && !(via === "initiative" && tool.approval);
// `extra` : connecteurs et navigateur du Pok, jamais proposés à un invité.
// Mode prudent : un Pok inconnu n'a pas de quoi sortir des données (Internet, collègues, connecteurs).
// Il ne touche pas non plus à la bande, ni à ce que les autres Poks liront (la liste de choses à faire).
const CAUTIOUS_BLOCKED = new Set([
  "web_search", "read_page", "ask_agent", "group_discussion", "team_vote", "discord_components",
  "weather", "convert_currency", "read_feed", "search_chats", "todo", "list_poks", "create_pok", "update_pok", "delete_pok", "add_document", "update_mini_app",
]);
export const toolDefinitions = (via = "web", guest = false, extra: Record<string, any> = {}, cautious = false) =>
  Object.entries({ ...TOOLS, ...(guest || cautious ? {} : extra) } as Record<string, any>)
    .filter(([id, t]) => usable(t, via) && (!guest || guestAllows(id)) && !(cautious && CAUTIOUS_BLOCKED.has(id)))
    .map(([id, t]) => ({ type: "function", function: { name: id, description: t.description, parameters: t.parameters } }));

// Exécute un appel du modèle. Renvoie ce qu'on affiche et ce qu'on répond au modèle.
export async function runTool(call, context) {
  const cautious = !!context.config?.untrusted;
  const all: Record<string, any> = Object.hasOwn(TOOLS, call.name) ? TOOLS : cautious ? {} : extraTools(context.user.id, context.row);
  const found = Object.hasOwn(all, call.name) ? all[call.name] : null;
  const tool = found && usable(found, context.via) ? found : null;
  const started = Date.now();
  const base = { name: call.name, label: tool?.label ?? call.name, icon: tool?.icon ?? "run", chip: "" };
  const failed = (message) => ({
    view: { ...base, ok: false, lines: [message], ms: Date.now() - started },
    result: JSON.stringify({ error: message }),
  });
  const note = (text: string, undo: any[]) => recordDeed({ userId: context.user.id, agentId: context.row.id, tool: call.name, label: base.label, text, undo });
  if (!tool) return failed("Outil inconnu.");
  if (cautious && CAUTIOUS_BLOCKED.has(call.name)) return failed("Ce Pok est en mode prudent : il n'a pas accès à cet outil.");
  // Vérifié ici aussi : le modèle peut appeler un outil qu'on ne lui a pas proposé.
  const guest = context.outsider || isGuest(context.user, context.row);
  if (guest && !guestAllows(call.name)) return failed("Réservé au propriétaire de ce Pok.");
  let args;
  try {
    args = JSON.parse(call.arguments || "{}") ?? {};
    base.chip = String(tool.chip(args)).slice(0, 80);
    // Le logo du service concerné (connecteurs), affiché devant son nom.
    if (tool.logo) Object.assign(base, { logo: tool.logo(args) || undefined });
  } catch {
    return failed("Arguments illisibles.");
  }
  try {
    // Certains outils ne demandent une validation que pour les actions qui engagent quelque chose.
    if (typeof tool.approval === "function" ? await tool.approval(args, context) : tool.approval) {
      // On garde aussi les arguments bruts : l'utilisateur peut les modifier avant de valider.
      const prepared = { ...(await tool.prepare(args, context)), input: args };
      const id = randomUUID();
      const createdAt = Date.now();
      db()
        .prepare("INSERT INTO approvals VALUES (?, ?, ?, ?, ?, 'pending', NULL, ?)")
        .run(id, context.user.id, context.row.id, call.name, JSON.stringify(prepared), createdAt);
      void tell.approval(context.user.id, { id: context.row.id, name: JSON.parse(context.row.config).name, group: context.group }, prepared.title);
      return {
        // Rien n'est fait : l'action attend la validation de l'utilisateur.
        view: { ...base, ok: true, pending: true, approvalId: id, lines: ["En attente de ta validation"], ms: Date.now() - started },
        approval: publicApproval({ id, tool: call.name, args: JSON.stringify(prepared), status: "pending", result: null, created_at: createdAt, agent_id: context.row.id }),
        result: JSON.stringify({ status: "pending_user_approval", note: "Rien n'a été fait. L'utilisateur doit valider avec la carte affichée sous ta réponse." }),
      };
    }
    // `view` : données d'affichage propres à l'outil (ex. la consultation d'un collègue).
    // `image` : une capture d'écran que le modèle doit voir.
    // `last` : l'affichage est la réponse, le Pok ne parle pas après (« check mes mails »).
    // `undo` : comment revenir en arrière. L'action s'écrit alors dans le journal (deeds.ts).
    // `did` : ce qui a été fait, quand la première ligne ne le dit pas (la sortie d'une commande).
    const { data, lines, view, image, last, undo, did } = await tool.run(args, context);
    const more = lines?.length > 1 ? ` (+${lines.length - 1})` : "";
    const deed = undo?.length ? { deed: note(did ?? `${lines[0]}${more}`, undo) } : {};
    return { view: { ...base, ...view, ...deed, ok: true, lines, ms: Date.now() - started }, result: JSON.stringify(data), image, last: !!last };
  } catch (error) {
    const { view, result } = failed(error.message);
    // Arrêtée en route, elle a pu changer des fichiers.
    return { view: { ...view, ...(error.undo ? { deed: note(error.did, error.undo) } : {}) }, result };
  }
}
