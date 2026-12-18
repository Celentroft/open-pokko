// La marque d'un modèle, devinée à son nom : « nvidia/nemotron-3.5-super » → nvidia, « auto/gpt » → openai.
// Les noms viennent de n'importe quel fournisseur ou relais : « relais/éditeur/modèle:variante ».

// Le début d'un mot : « qwen3 » et « my-qwen », pas « groqwen ».
const word = (names: string) => new RegExp(`(?<![a-z])(?:${names})`);
const BRANDS: [string, RegExp][] = [
  ["claude", word("claude|anthropic")],
  ["openai", word("gpt|chatgpt|openai|o[1-9](?![a-z0-9.])|whisper|dall-?e|sora(?![a-z])|codex|davinci|text-embedding-(?:3|ada)|tts-1")],
  ["gemma", word("gemma")],
  ["gemini", word("gemini|nano-banana")],
  ["google", word("google|veo(?![a-z])|imagen|chirp|lyria|palm-2")],
  ["mistral", word("mistral|ministral|mixtral|codestral|devstral|magistral|pixtral|voxtral|mathstral")],
  ["deepseek", word("deepseek")],
  ["qwen", word("qwen|qwq|qvq")],
  ["meta", word("llama|meta(?![a-z])|muse(?![a-z])")],
  ["nvidia", word("nvidia|parakeet|canary")],
  ["xai", word("grok|x-ai|xai")],
  ["zai", word("glm|chatglm|z-ai|zai|zhipu|thudm")],
  ["moonshot", word("kimi|moonshot")],
  ["minimax", word("minimax|hailuo|abab")],
  ["microsoft", word("microsoft|phi-?[1-9]|mai-|wizardlm")],
  ["cohere", word("cohere|command-(?:r|a)(?![a-z])|aya(?![a-z])")],
  ["bytedance", word("bytedance|seedance|seedream|seed-oss|doubao")],
  ["alibaba", word("alibaba|wan-?[1-9]")],
  ["kling", word("kling|kwai")],
  ["flux", word("flux|black-forest")],
  ["runway", word("runway")],
  ["perplexity", word("perplexity|sonar(?![a-z])")],
  ["stepfun", word("stepfun|step-[1-9]")],
  ["hunyuan", word("hunyuan|tencent")],
  ["stability", word("stability|stable-|sdxl")],
  ["baidu", word("baidu|ernie")],
  ["upstage", word("upstage|solar(?![a-z])")],
  ["ibm", word("ibm(?![a-z])|granite")],
  ["ai21", word("ai21|jamba")],
  ["liquid", word("liquid(?![a-z])|lfm")],
  ["aws", word("bedrock|amazon(?![a-z-])")],
  ["baai", word("baai|bge")],
];

export function modelBrand(model?: string | null): string | null {
  // Le nom du modèle d'abord, puis qui le publie, puis les relais par lesquels il passe.
  for (const part of String(model ?? "").toLowerCase().split("/").reverse()) {
    // « llama-3.1-nemotron » est de NVIDIA, même si le nom commence par celui du modèle d'origine.
    if (/nemotron/.test(part)) return "nvidia";
    // Plusieurs marques dans un nom : la première. « deepseek-r1-distill-qwen » est de DeepSeek.
    let best: { brand: string; at: number } | null = null;
    for (const [brand, pattern] of BRANDS) {
      const at = part.search(pattern);
      if (at >= 0 && (!best || at < best.at)) best = { brand, at };
    }
    if (best) return best.brand;
  }
  return null;
}
