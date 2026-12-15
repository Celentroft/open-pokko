import { t } from "@/lib/i18n";

// Préréglages : tout service exposant une API compatible OpenAI fonctionne.
// `subscription` : connexion avec un abonnement, sans clé (voir lib/server/chatgpt.ts).
// `kind: "anthropic"` : l'API Messages d'Anthropic (voir lib/server/anthropic.ts).
export const PRESETS: { name: string; baseUrl: string; needsKey: boolean; subscription?: boolean; kind?: string }[] = [
  { name: "ChatGPT", baseUrl: "https://api.openai.com/v1", needsKey: false, subscription: true },
  { name: "Claude", baseUrl: "https://api.anthropic.com/v1", needsKey: true, kind: "anthropic" },
  { name: "OpenAI", baseUrl: "https://api.openai.com/v1", needsKey: true },
  { name: "OpenCode Zen", baseUrl: "https://opencode.ai/zen/v1", needsKey: true },
  { name: "OpenCode Go", baseUrl: "https://opencode.ai/zen/go/v1", needsKey: true },
  { name: "OpenRouter", baseUrl: "https://openrouter.ai/api/v1", needsKey: true },
  { name: "Groq", baseUrl: "https://api.groq.com/openai/v1", needsKey: true },
  { name: "Mistral", baseUrl: "https://api.mistral.ai/v1", needsKey: true },
  { name: "NVIDIA NIM", baseUrl: "https://integrate.api.nvidia.com/v1", needsKey: true },
  { name: "Gemini", baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai", needsKey: true },
  { name: "OmniRoute", baseUrl: "http://localhost:20128/v1", needsKey: false },
  { name: "Ollama", baseUrl: "http://localhost:11434/v1", needsKey: false },
  { name: "LM Studio", baseUrl: "http://localhost:1234/v1", needsKey: false },
  { name: "Autre", baseUrl: "", needsKey: false },
];

// Pourquoi un fournisseur ne répond plus (voir lib/server/relay.ts).
export const TROUBLES: Record<string, string> = {
  limit: t("Limite atteinte"),
  key: t("Clé API refusée"),
  credit: t("Plus de crédit"),
  down: t("Injoignable ou en panne"),
  size: t("Requête trop longue pour lui"),
  other: t("Requête refusée"),
};
