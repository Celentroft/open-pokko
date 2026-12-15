import { Sparkles } from "lucide-react";
import { SERVICE_PATHS } from "@/components/brand/glyphs";
import cerebras from "./logos/cerebras.svg";
import claude from "./logos/claude.svg";
import deepseek from "./logos/deepseek.svg";
import fireworks from "./logos/fireworks.svg";
import gemini from "./logos/gemini.svg";
import groq from "./logos/groq.svg";
import huggingface from "./logos/huggingface.svg";
import lmstudio from "./logos/lmstudio.svg";
import mistral from "./logos/mistral.svg";
import nvidia from "./logos/nvidia.svg";
import omniroute from "./logos/omniroute.svg";
import openrouter from "./logos/openrouter.svg";
import perplexity from "./logos/perplexity.svg";
import together from "./logos/together.svg";
import { cn } from "@/lib/utils";

// Logos officiels en couleur (Lobe Icons, MIT ; OmniRoute : son propre dépôt).
const LOGOS: Record<string, { src: string }> = { cerebras, claude, deepseek, fireworks, gemini, groq, huggingface, lmstudio, mistral, nvidia, omniroute, openrouter, perplexity, together };

// Le logo d'un service : en couleur s'il en a un, sinon son tracé dans la couleur du texte
// (OpenAI, Ollama et xAI sont noirs ou blancs), sinon une icône générique.
export function ServiceIcon({ service, size = 16, className }: { service?: any; size?: any; className?: string }) {
  if (LOGOS[service]) return <img src={LOGOS[service].src} width={size} height={size} alt="" className={cn("shrink-0", className)} />;
  const path = SERVICE_PATHS[service];
  if (!path) return <Sparkles size={size} className={cn("shrink-0", className)} aria-hidden />;
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" fillRule="evenodd" aria-hidden className={cn("shrink-0", className)}>
      <path d={path} />
    </svg>
  );
}

// Couleur de marque de chaque service, pour les tuiles.
export const SERVICE_COLORS = { telegram: "#26A5E4", discord: "#5865F2", slack: "#E01E5A", teams: "#6264A7" };

// On reconnaît un fournisseur à son adresse, même renommé ; sinon à son nom.
const HOSTS: [string, string][] = [
  ["openai.com", "openai"],
  ["anthropic.com", "claude"],
  ["openrouter.ai", "openrouter"],
  ["groq.com", "groq"],
  ["mistral.ai", "mistral"],
  ["googleapis.com", "gemini"],
  ["deepseek.com", "deepseek"],
  ["x.ai", "xai"],
  ["cerebras.ai", "cerebras"],
  ["fireworks.ai", "fireworks"],
  ["huggingface.co", "huggingface"],
  ["nvidia.com", "nvidia"],
  ["perplexity.ai", "perplexity"],
  ["together.xyz", "together"],
  ["together.ai", "together"],
];
const PORTS: Record<string, string> = { "11434": "ollama", "1234": "lmstudio", "20128": "omniroute" };

export function providerService({ name = "", baseUrl = "" }: { name?: string; baseUrl?: string }) {
  if (URL.canParse(baseUrl)) {
    const { hostname, port } = new URL(baseUrl);
    const known = HOSTS.find(([host]) => hostname === host || hostname.endsWith(`.${host}`))?.[1] ?? PORTS[port];
    if (known) return known;
  }
  return (name ?? "").toLowerCase().replace(/\s/g, "");
}
