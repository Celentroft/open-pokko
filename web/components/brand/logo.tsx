"use client";

import { useEffect, useRef } from "react";
import { Wordmark } from "@/components/brand/pok";
import { bodyOf, eyeMarkup, faceTransform, mouthMarkup } from "@/lib/avatar";
import { lookAround } from "@/lib/gaze";
import { cn } from "@/lib/utils";

// La mascotte, de trois-quarts comme les Poks. En petit, la bouche ne serait qu'une tache : juste des yeux, plus grands.
// Les yeux sont à l'encre et non découpés : ils restent nets quand le fond change (survol).
export function LogoMark({ size = 28, className }: { size?: number; className?: string }) {
  const small = size < 40;
  // Il cligne sur l'horloge des Poks (lib/gaze.ts), sans respirer : c'est le logo.
  const drawing = useRef<SVGSVGElement>(null);
  useEffect(() => lookAround(drawing.current!, 0, false), []);
  return (
    <svg ref={drawing} width={size} height={size} viewBox="0 0 40 40" aria-hidden className={cn("shrink-0 overflow-visible", className)}>
      <path d={bodyOf("pebble").d} fill="#FF6B4A" />
      <g transform={`${faceTransform("pebble")}${small ? " scale(1.2)" : ""}`} fill="#161210" stroke="#161210" strokeWidth="0" dangerouslySetInnerHTML={{ __html: eyeMarkup("capsules") + (small ? "" : mouthMarkup("smile")) }} />
    </svg>
  );
}

export function Logo({ size = 28, instance }: { size?: any; instance?: any }) {
  const custom = instance && instance !== "Open-Pokko";
  return (
    <span className="flex min-w-0 items-center gap-2.5">
      <LogoMark size={size} />
      <span className="min-w-0 leading-none">
        <Wordmark className="block" style={{ fontSize: Math.round(size * 0.7) }} />
        {custom && <span className="mt-0.5 block truncate text-micro text-muted-foreground">{instance}</span>}
      </span>
    </span>
  );
}
