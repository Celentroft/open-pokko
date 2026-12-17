"use client";

import { useId } from "react";
import { bodyOf, eyeMarkup, faceTransform, mouthMarkup } from "@/lib/avatar";
import { cn } from "@/lib/utils";

// La mascotte, dans le même style que les Poks : une forme pleine, des yeux découpés
// (on voit le fond à travers), tournés de trois-quarts. Pip est un galet à pousse.
export const POK_COLORS = { coral: "#FF6B4A", amber: "#F59E0B", mint: "#10B981", sky: "#3B82F6" };
export type PokMood = "smile" | "happy" | "wow";

export type PokProps = { color?: string; mood?: PokMood; shape?: string; size?: number; className?: string; style?: React.CSSProperties; closed?: boolean };

const html = (markup: string) => ({ dangerouslySetInnerHTML: { __html: markup } });

function features(mood: PokMood, closed?: boolean) {
  // Yeux fermés (mot de passe) : deux arcs vers le bas.
  if (closed) return { eyes: [-3.6, 3.6].map((x) => `<path d="M${x - 1.9} -.6q1.9 2.4 3.8 0" fill="none" stroke-width="1.5" stroke-linecap="round"/>`).join(""), mouth: mouthMarkup("smile") };
  if (mood === "happy") return { eyes: eyeMarkup("capsules", "done"), mouth: mouthMarkup("smile") };
  if (mood === "wow") return { eyes: eyeMarkup("round"), mouth: mouthMarkup("o") };
  return { eyes: eyeMarkup("capsules"), mouth: mouthMarkup("smile") };
}

export function Pok({ color = POK_COLORS.coral, mood = "smile", shape = "pebble", size = 64, className, style, closed }: PokProps) {
  const uid = useId().replace(/:/g, "");
  const { eyes, mouth } = features(mood, closed);
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden className={cn("shrink-0 overflow-visible", className)} style={style}>
      <mask id={`${uid}m`} maskUnits="userSpaceOnUse" x="-10" y="-10" width="60" height="60">
        <rect x="-10" y="-10" width="60" height="60" fill="#fff" />
        <g transform={faceTransform(shape)} fill="#000" stroke="#000">
          {/* Le visage et les yeux bougent séparément (voir live-pok.tsx). */}
          <g className="pok-face">
            <g className="pok-eyes" {...html(eyes)} />
            <g {...html(mouth)} />
          </g>
        </g>
      </mask>
      <path d={bodyOf(shape).d} fill={color} mask={`url(#${uid}m)`} />
    </svg>
  );
}

export function Wordmark({ className, style }: { className?: string; style?: React.CSSProperties }) {
  return (
    <span style={style} className={cn("font-semibold leading-none tracking-[-0.03em]", className)}>
      <span className="text-ink-3">open-</span>pokko
    </span>
  );
}
