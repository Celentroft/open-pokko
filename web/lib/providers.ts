// Préréglages : tout service exposant une API compatible OpenAI fonctionne.
export const PRESETS = [
  { name: "OpenAI", baseUrl: "https://api.openai.com/v1", needsKey: true },
  { name: "OpenRouter", baseUrl: "https://openrouter.ai/api/v1", needsKey: true },
  { name: "Groq", baseUrl: "https://api.groq.com/openai/v1", needsKey: true },
  { name: "Mistral", baseUrl: "https://api.mistral.ai/v1", needsKey: true },
  { name: "Gemini", baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai", needsKey: true },
  { name: "OmniRoute", baseUrl: "http://localhost:20128/v1", needsKey: false },
  { name: "Ollama", baseUrl: "http://localhost:11434/v1", needsKey: false },
  { name: "LM Studio", baseUrl: "http://localhost:1234/v1", needsKey: false },
  { name: "Autre", baseUrl: "", needsKey: false },
];
