import { randomBytes } from "node:crypto";

// Composants Discord ajoutés par un agent à sa réponse.
// `bag` : { embeds: [], rows: [] } propre à une réponse, rempli par l'outil discord_components.

const STYLES = { primary: 1, secondary: 2, success: 3, danger: 4, link: 5 };
const MODAL_TTL = 24 * 3600_000;
const https = (url) => (typeof url === "string" && /^https:\/\/\S+$/i.test(url) ? url.slice(0, 2000) : undefined);
const text = (value, max) => (value === undefined || value === null ? undefined : String(value).slice(0, max) || undefined);
const color = (hex) => (/^#?[0-9a-f]{6}$/i.test(hex ?? "") ? parseInt(hex.replace("#", ""), 16) : undefined);
// Émoji Unicode seulement (les émojis personnalisés demandent un identifiant).
const emoji = (value) => (value && /\p{Extended_Pictographic}/u.test(value) ? { name: String(value).slice(0, 8) } : undefined);

// Formulaires en attente d'ouverture : la définition est retrouvée au clic.
const modals = () => (globalThis.__pokkoModals ??= new Map());
export function findModal(key) {
  const entry = modals().get(key);
  return entry && Date.now() - entry.at < MODAL_TTL ? entry.spec : null;
}

export const createBag = (agentColor) => ({ embeds: [], rows: [], files: [], agentColor });

const STATUS = { approved: ["✅ Approuvé", 0x1f9d6b], rejected: ["✖️ Refusé", 0x80848e], failed: ["⚠️ Échec", 0xd64545] };

// Demande de validation : boutons tant qu'elle est en attente, puis son résultat.
export function approvalMessage({ id, title, details, action, status, result }: { id?: any; title?: any; details?: any; action?: any; status?: any; result?: any }, tr: (text: string) => string = (x) => x) {
  const done = STATUS[status];
  return {
    embeds: [{
      title: text(done ? `${tr(done[0])} · ${title}` : `⏳ ${title} ?`, 256),
      description: text(result, 4000),
      color: done?.[1] ?? 0xe0a030,
      fields: (details ?? []).slice(0, 10).map(([name, value]) => ({ name: text(name, 256) ?? "—", value: text(value, 1024) ?? "—" })),
      footer: done ? undefined : { text: tr("Seul le propriétaire du bot peut valider.") },
    }],
    components: done ? [] : [{
      type: 1,
      components: [
        { type: 2, style: 3, label: text(action ?? tr("Valider"), 80), custom_id: `qw:a:y:${id}` },
        { type: 2, style: 2, label: tr("Refuser"), custom_id: `qw:a:n:${id}` },
      ],
    }],
  };
}

export function addComponents(bag, args) {
  const added = [];
  const room = () => 5 - bag.rows.length;

  if (args.embed && (args.embed.title || args.embed.description || args.embed.image_url)) {
    const e = args.embed;
    bag.embeds.push({
      title: text(e.title, 256),
      description: text(e.description, 4000),
      url: https(e.url),
      color: color(e.color) ?? color(bag.agentColor),
      image: https(e.image_url) && { url: https(e.image_url) },
      thumbnail: https(e.thumbnail_url) && { url: https(e.thumbnail_url) },
      footer: text(e.footer, 2048) && { text: text(e.footer, 2048) },
      fields: (e.fields ?? []).slice(0, 10).map((f) => ({ name: text(f.name, 256) ?? "—", value: text(f.value, 1024) ?? "—", inline: !!f.inline })),
    });
    added.push("encart");
  }
  for (const url of (args.images ?? []).map(https).filter(Boolean).slice(0, 4)) {
    if (bag.embeds.length >= 10) break;
    bag.embeds.push({ image: { url }, color: color(bag.agentColor) });
    added.push("image");
  }

  const buttons = (args.buttons ?? []).slice(0, 5).flatMap((b) => {
    const label = text(b.label, 80);
    if (!label) return [];
    if (b.style === "link") return https(b.url) ? [{ type: 2, style: 5, label, url: https(b.url), emoji: emoji(b.emoji) }] : [];
    return [{ type: 2, style: STYLES[b.style] ?? 2, label, emoji: emoji(b.emoji), custom_id: `qw:b:${randomBytes(3).toString("hex")}:${label}`.slice(0, 100) }];
  });
  if (args.modal?.fields?.length) {
    const key = randomBytes(6).toString("hex");
    const spec = {
      title: text(args.modal.title, 45) ?? "Formulaire",
      fields: args.modal.fields.slice(0, 5).map((f) => ({
        label: text(f.label, 45) ?? "Réponse",
        placeholder: text(f.placeholder, 100),
        style: f.style === "paragraph" ? 2 : 1,
        required: f.required !== false,
      })),
    };
    modals().set(key, { spec, at: Date.now() });
    buttons.push({ type: 2, style: 1, label: text(args.modal.button_label, 80) ?? spec.title, emoji: { name: "📝" }, custom_id: `qw:m:${key}` });
    added.push("formulaire");
  }
  // 5 boutons par rangée au plus : le bouton du formulaire peut passer sur une deuxième.
  for (let i = 0; i < buttons.length && room() > 0; i += 5) bag.rows.push({ type: 1, components: buttons.slice(i, i + 5) });
  if (buttons.length) added.push("boutons");

  if (args.select?.options?.length && room() > 0) {
    const options = args.select.options.slice(0, 25).map((o, i) => ({
      label: text(o.label, 100) ?? `Option ${i + 1}`,
      value: text(o.value ?? o.label, 100) ?? String(i),
      description: text(o.description, 100),
      emoji: emoji(o.emoji),
    }));
    bag.rows.push({
      type: 1,
      components: [{
        type: 3,
        custom_id: `qw:s:${randomBytes(3).toString("hex")}`,
        placeholder: text(args.select.placeholder, 150) ?? "Choisir…",
        min_values: 1,
        max_values: Math.min(options.length, Math.max(1, Number(args.select.max_values) || 1)),
        options,
      }],
    });
    added.push("menu");
  }
  if (!added.length) throw new Error("Rien à ajouter : fournis un encart, des images, des boutons, un menu ou un formulaire.");
  return added;
}

// Fenêtre de formulaire à renvoyer au clic sur son bouton.
export const modalPayload = (key, spec) => ({
  custom_id: `qw:f:${key}`,
  title: spec.title,
  components: spec.fields.map((f, i) => ({
    type: 1,
    components: [{ type: 4, custom_id: `f${i}`, label: f.label, style: f.style, required: f.required, placeholder: f.placeholder, max_length: f.style === 2 ? 1500 : 200 }],
  })),
});

// Ce que l'agent reçoit quand quelqu'un utilise un composant.
export function describeInteraction(interaction) {
  const who = interaction.member?.user ?? interaction.user;
  const name = who?.global_name || who?.username || "Quelqu'un";
  const data = interaction.data ?? {};
  if (interaction.type === 5) {
    const key = data.custom_id.slice(5);
    const spec = findModal(key);
    const answers = (data.components ?? []).map((row, i) => {
      const input = row.components?.[0] ?? {};
      const label = spec?.fields[Number(String(input.custom_id).slice(1))]?.label ?? `Champ ${i + 1}`;
      return `- ${label} : ${input.value || "(vide)"}`;
    });
    return `[${name} a rempli le formulaire « ${spec?.title ?? "Formulaire"} »]\n${answers.join("\n")}`;
  }
  if (data.component_type === 3) return `[${name} a choisi dans le menu : ${(data.values ?? []).join(", ")}]`;
  const label = String(data.custom_id).split(":").slice(3).join(":");
  return `[${name} a cliqué sur le bouton « ${label} »]`;
}
