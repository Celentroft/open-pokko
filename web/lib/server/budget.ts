// Fait tenir une requête dans la limite du fournisseur (ex. Groq gratuit : 7000 tokens en entrée par minute).
// La limite est apprise à la première erreur « trop grosse », puis appliquée aux requêtes suivantes.

const budgets = () => (globalThis.__pokkoBudgets ??= new Map());
const keyOf = (provider, model) => `${provider.id}:${model}`;
// Sous ce seuil, il ne reste plus assez de place pour une conversation.
const MIN_BUDGET = 900;
const NOTE_TOKENS = 90;

export const isTooLarge = (error) =>
  error?.status === 413 || /request too large|\[413\]|context.length|context_length_exceeded|maximum context|reduce the length/i.test(error?.message ?? "");

// Estimation prudente : environ 3 caractères par token (français et JSON).
// Une image compte pour environ 1000 tokens, quelle que soit la longueur de son encodage.
const light = (key, value) => (typeof value === "string" && value.startsWith("data:image/") ? "x".repeat(3000) : value);
export const estimateTokens = (messages, tools) => Math.ceil((JSON.stringify(messages, light).length + (tools ? JSON.stringify(tools).length : 0)) / 3);

// Un allègement de prudence, quand le fournisseur coupe sans dire pourquoi : il ne dure qu'un moment.
const CAUTION_MS = 15 * 60_000;
const cautions = () => (globalThis.__pokkoCautions ??= new Map());

export function budgetFor(provider, model) {
  const key = keyOf(provider, model);
  const caution = cautions().get(key);
  if (caution && caution.until < Date.now()) cautions().delete(key);
  const limits = [budgets().get(key), cautions().get(key)?.budget].filter(Boolean);
  return limits.length ? Math.min(...limits) : undefined;
}

export function lighten(provider, model, sent = 8000) {
  const budget = Math.floor(Math.min(sent, budgetFor(provider, model) ?? Infinity) * 0.7);
  if (budget >= MIN_BUDGET) cautions().set(keyOf(provider, model), { budget, until: Date.now() + CAUTION_MS });
}
// Alléger n'a rien changé : ce n'était pas la taille.
export const unburden = (provider, model) => cautions().delete(keyOf(provider, model));

// Abaisse le budget après un refus. Renvoie false s'il est impossible de réduire davantage.
export function shrinkBudget(provider, model, error, sent = 8000) {
  const limit = Number(error?.message?.match(/limit:?\s*(\d{3,})/i)?.[1]) || sent;
  const current = budgetFor(provider, model);
  const next = Math.floor(Math.min(limit, current ?? Infinity) * 0.7);
  if (next < MIN_BUDGET) return false;
  budgets().set(keyOf(provider, model), next);
  return true;
}

const clip = (message, max) =>
  typeof message.content === "string" && message.content.length > max ? { ...message, content: `${message.content.slice(0, max)}… (coupé)` } : message;

// Schéma sans les descriptions des paramètres, et description d'outil raccourcie.
const strip = (value) =>
  Array.isArray(value)
    ? value.map(strip)
    : value && typeof value === "object"
      ? Object.fromEntries(Object.entries(value).filter(([k, v]) => !(k === "description" && typeof v === "string")).map(([k, v]) => [k, strip(v)]))
      : value;
const slim = (tool) => ({ type: "function", function: { name: tool.function.name, description: tool.function.description.slice(0, 90), parameters: strip(tool.function.parameters) } });

// Outils retirés en premier quand la place manque.
const OPTIONAL = [
  "convert_currency", "date_calc", "read_feed", "weather", "suggest_replies", "list_files", "add_document", "delete_pok", "update_pok", "list_poks", "search_chats", "calculate", "todo",
  "get_pok_card", "team_vote", "cancel_reminder", "list_reminders", "forget", "list_memories", "set_reminder", "remember", "suggest_improvement",
  "discord_components", "set_random_chat", "set_daily_meeting", "send_notification", "read_page", "web_search",
  "show_table", "show_kpi", "show_chart", "update_mini_app", "create_mini_app", "create_file", "create_pdf", "create_pok",
];

// Renvoie { messages, tools } réduits jusqu'à tenir dans `budget`, sans toucher aux originaux.
export function fit(messages, tools, budget) {
  if (!budget || estimateTokens(messages, tools) <= budget) return { messages, tools, cut: 0 };
  const system = messages[0];
  const asked = Math.max(1, messages.findLastIndex((m) => m.role === "user"));
  let history = messages.slice(1, asked).map((m) => clip(m, 500));
  // La question en cours, et les appels d'outils qui l'ont suivie.
  let turn = messages.slice(asked);
  let kept = tools;
  const build = () => [system, ...history, ...turn];
  // De la place pour la note ajoutée plus bas quand l'historique est réduit.
  const room = budget - NOTE_TOKENS;
  const over = () => estimateTokens(build(), kept) > room;
  const clipResults = (max) => (turn = turn.map((m) => (m.role === "tool" ? clip(m, max) : m)));

  clipResults(3000);
  while (over() && history.length > 4) history = history.slice(2);
  if (over() && kept) kept = kept.map(slim);
  if (over()) clipResults(1200);
  // Un outil déjà appelé reste déclaré.
  const used = new Set(turn.flatMap((m) => m.tool_calls?.map((c) => c.function.name) ?? []));
  const dropOptional = () => {
    for (const name of OPTIONAL) {
      if (!over() || !kept) break;
      if (!used.has(name)) kept = kept.filter((t) => t.function.name !== name);
    }
  };
  // Mieux vaut perdre des outils secondaires que le dernier échange : sans lui, le Pok ne sait plus de quoi on parle.
  if (over()) history = history.slice(-2);
  dropOptional();
  while (over() && history.length) history = history.slice(1);
  dropOptional();
  if (over()) clipResults(500);
  // Un long document joint est raccourci : le reste se lit avec read_file.
  if (over()) turn = turn.map((m) => (m.role === "user" ? clip(m, 2500) : m));
  const trimmed = messages.slice(1, asked).length - history.length;
  // Le Pok doit le savoir, sinon il répond comme si la question tombait du ciel.
  const note = trimmed > 0 ? { ...system, content: `${system.content}\nNote : faute de place (limite du fournisseur IA), tu ne vois qu'une partie de la conversation précédente. Si la question dépend de ce que tu ne vois pas, dis-le simplement à l'utilisateur au lieu de poser une série de questions.` } : system;
  return { messages: [note, ...history, ...turn], tools: kept, cut: Math.max(0, trimmed) };
}
