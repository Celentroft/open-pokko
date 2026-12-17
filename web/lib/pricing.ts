// Ce qu'aurait coûté une conversation au prix public des API, en dollars par million de tokens
// (entrée, sortie). Une estimation, pour donner un ordre de grandeur : un modèle gratuit (NVIDIA NIM,
// Ollama…) est compté au prix d'un modèle payant de même taille. Le premier motif qui correspond gagne.
const PRICES: [RegExp, number, number][] = [
  [/opus/i, 15, 75],
  [/sonnet/i, 3, 15],
  [/haiku/i, 1, 5],
  [/gpt-5.*(mini|nano)|gpt-4\.1-(mini|nano)|gpt-4o-mini/i, 0.25, 2],
  [/gpt-5|o3|o4/i, 1.25, 10],
  [/gpt-4\.1|gpt-4o/i, 2.5, 10],
  [/gemini.*flash/i, 0.3, 2.5],
  [/gemini/i, 1.25, 10],
  [/grok.*(mini|fast)/i, 0.3, 0.5],
  [/grok/i, 3, 15],
  [/deepseek/i, 0.3, 1.1],
  [/kimi|moonshot/i, 0.6, 2.5],
  [/mistral-large|magistral/i, 2, 6],
  [/mistral|ministral|codestral/i, 0.3, 0.9],
  [/nemotron.*ultra|405b|253b/i, 0.6, 1.8],
  [/nemotron|70b|72b|235b|qwen3-?coder|qwen.*max/i, 0.2, 0.6],
  [/8b|7b|9b|12b|14b|mini|small|nano/i, 0.05, 0.1],
  [/llama|qwen|gemma|phi|glm/i, 0.2, 0.6],
];
const FALLBACK: [number, number] = [1, 3];

export function priceOf(model: string): [number, number] {
  const found = PRICES.find(([pattern]) => pattern.test(model ?? ""));
  return found ? [found[1], found[2]] : FALLBACK;
}

// Coût en dollars d'une ligne de tokens. Sans le détail entrée/sortie, on compte 3/4 d'entrée.
export function costOf({ model, tokens = 0, input, output }: { model?: string; tokens?: number; input?: number; output?: number }) {
  const [inPrice, outPrice] = priceOf(model ?? "");
  const known = (input ?? 0) + (output ?? 0) > 0;
  const i = known ? (input ?? 0) : tokens * 0.75;
  const o = known ? (output ?? 0) : tokens * 0.25;
  return (i * inPrice + o * outPrice) / 1e6;
}
