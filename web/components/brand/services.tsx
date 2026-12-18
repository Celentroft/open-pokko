import { Sparkles } from "lucide-react";
import { SERVICE_PATHS } from "@/components/brand/glyphs";
import alibaba from "./logos/alibaba.svg";
import baidu from "./logos/baidu.svg";
import bytedance from "./logos/bytedance.svg";
import cerebras from "./logos/cerebras.svg";
import claude from "./logos/claude.svg";
import cohere from "./logos/cohere.svg";
import deepseek from "./logos/deepseek.svg";
import fireworks from "./logos/fireworks.svg";
import gemini from "./logos/gemini.svg";
import gemma from "./logos/gemma.svg";
import google from "./logos/google.svg";
import groq from "./logos/groq.svg";
import huggingface from "./logos/huggingface.svg";
import hunyuan from "./logos/hunyuan.svg";
import kling from "./logos/kling.svg";
import lmstudio from "./logos/lmstudio.svg";
import meta from "./logos/meta.svg";
import microsoft from "./logos/microsoft.svg";
import minimax from "./logos/minimax.svg";
import mistral from "./logos/mistral.svg";
import nvidia from "./logos/nvidia.svg";
import omniroute from "./logos/omniroute.svg";
import openrouter from "./logos/openrouter.svg";
import perplexity from "./logos/perplexity.svg";
import qwen from "./logos/qwen.svg";
import stability from "./logos/stability.svg";
import stepfun from "./logos/stepfun.svg";
import together from "./logos/together.svg";
import upstage from "./logos/upstage.svg";
import { modelBrand } from "@/lib/model-brand";
import { cn } from "@/lib/utils";

// Logos officiels en couleur (Lobe Icons, MIT ; OmniRoute : son propre dépôt).
const LOGOS: Record<string, { src: string }> = { alibaba, baidu, bytedance, cerebras, claude, cohere, deepseek, fireworks, gemini, gemma, google, groq, huggingface, hunyuan, kling, lmstudio, meta, microsoft, minimax, mistral, nvidia, omniroute, openrouter, perplexity, qwen, stability, stepfun, together, upstage };

// Le logo d'un service : en couleur s'il en a un, sinon son tracé dans la couleur du texte
// (OpenAI, Ollama, xAI, Z.ai… sont noirs ou blancs), sinon une icône générique.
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

// Le logo de la marque d'un modèle, reconnue à son nom. Un nom qui ne dit rien (« auto/best-fast »)
// prend le logo du fournisseur.
export const ModelIcon = ({ model, provider, size = 15, className }: { model?: string | null; provider?: { name?: string; baseUrl?: string } | null; size?: number; className?: string }) => (
  <ServiceIcon service={modelBrand(model) ?? providerService(provider ?? {})} size={size} className={className} />
);
