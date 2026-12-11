import { Sparkles } from "lucide-react";
import { SERVICE_PATHS } from "@/components/brand/glyphs";
import { cn } from "@/lib/utils";

// Logo monochrome d'un service (Simple Icons), sinon icône générique.
export function ServiceIcon({ service, size = 16, className }: { service?: any; size?: any; className?: string }) {
  const path = SERVICE_PATHS[service];
  if (!path) {
    return <Sparkles size={size} className={className} aria-hidden />;
  }
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden className={cn("shrink-0", className)}>
      <path d={path} />
    </svg>
  );
}

// Couleur de marque de chaque service, pour les tuiles.
export const SERVICE_COLORS = { telegram: "#26A5E4", discord: "#5865F2" };

// Préréglage de fournisseur IA → glyphe.
export const PROVIDER_SERVICE = { OpenRouter: "openrouter", Mistral: "mistral", Gemini: "gemini", Ollama: "ollama", "LM Studio": "lmstudio" };
