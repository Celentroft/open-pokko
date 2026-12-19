"use client";

import { useEffect, useId, useRef } from "react";
import { bodyOf, eyeMarkup, faceTransform, mouthMarkup, shadeLayer } from "@/lib/avatar";
import { lookAround } from "@/lib/gaze";
import { TONE_DOT } from "@/lib/status";
import { cn } from "@/lib/utils";

// Décalage propre à chaque Pok : ils ne clignent pas tous en même temps.
const seed = (id = "") => [...String(id)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);

const svg = (markup) => ({ dangerouslySetInnerHTML: { __html: markup } });

// Le regard porte l'humeur : coup d'œil au repos, yeux en l'air quand il réfléchit,
// balayage quand il travaille (animations `pok-gaze-*` de globals.css).
const GAZE = { available: "pok-gaze-idle", thinking: "pok-gaze-think", working: "pok-gaze-scan", waiting: "pok-gaze-wait" };

// Petit personnage : une forme pleine de sa couleur, des yeux découpés dedans (on voit le fond),
// tournés de trois-quarts. Le corps et le regard portent l'état.
// `mood` : available | thinking | working | waiting | blocked | done | offline
export function AgentAvatar({ agent, size = 40, mood, tone, className }: { agent?: any; size?: any; mood?: any; tone?: any; className?: string }) {
  const uid = useId().replace(/:/g, "");
  const state = mood ?? (agent.paused || agent.offline ? "offline" : "available");
  const offline = state === "offline";
  const delay = seed(agent.id ?? agent.name) % 6000;
  const body = bodyOf(agent.shape);
  const face = eyeMarkup(agent.eyes, state) + (state === "offline" || state === "blocked" ? "" : mouthMarkup(agent.mouth));

  const drawing = useRef<SVGSVGElement>(null);
  useEffect(() => (state === "available" ? lookAround(drawing.current!, delay) : undefined), [state, delay]);

  return (
    <span className={cn("pok-avatar relative inline-grid shrink-0", className)} style={{ width: size, height: size }}>
      <svg
        ref={drawing}
        aria-hidden
        width={size}
        height={size}
        viewBox="0 0 40 40"
        className={cn("pok-body overflow-visible", `pok-${state}`, offline && "opacity-55 saturate-0")}
        style={{ animationDelay: state === "available" ? `-${delay}ms` : undefined, ["--pok-delay" as any]: `-${delay}ms` }}
      >
        <mask id={`${uid}m`} maskUnits="userSpaceOnUse" x="-10" y="-10" width="60" height="60">
          <rect x="-10" y="-10" width="60" height="60" fill="#fff" />
          <g transform={faceTransform(agent.shape)}>
            <g className={GAZE[state]} fill="#000" stroke="#000" {...svg(face)} />
          </g>
        </mask>
        <g mask={`url(#${uid}m)`}>
          <path d={body.d} fill={agent.color} />
          <g {...svg(shadeLayer(agent.pattern, body.d, uid))} />
        </g>
      </svg>
      {state === "blocked" && !tone && (
        <span aria-hidden className="absolute -right-0.5 -top-0.5 rounded-full bg-[#F59E0B] ring-2 ring-background" style={{ width: Math.max(6, Math.round(size * 0.22)), height: Math.max(6, Math.round(size * 0.22)) }} />
      )}
      {tone && (
        <span
          aria-hidden
          className={cn("absolute -bottom-0.5 -right-0.5 rounded-full ring-2 ring-background", TONE_DOT[tone])}
          style={{ width: Math.max(6, Math.round(size * 0.28)), height: Math.max(6, Math.round(size * 0.28)) }}
        />
      )}
    </span>
  );
}

// Deux ou trois Poks serrés dans un même rond : la bande, un groupe.
const CLUSTERS = {
  1: [{ left: "14%", top: "14%", size: 0.72 }],
  2: [{ left: "0%", top: "6%", size: 0.6 }, { left: "40%", top: "36%", size: 0.6 }],
  3: [{ left: "24%", top: "-2%", size: 0.52 }, { left: "-2%", top: "46%", size: 0.52 }, { left: "50%", top: "46%", size: 0.52 }],
};

export function AvatarCluster({ agents, size = 36, className }: { agents: any[]; size?: number; className?: string }) {
  const shown = agents.slice(0, 3);
  return (
    <span aria-hidden className={cn("relative inline-block shrink-0", className)} style={{ width: size, height: size }}>
      {shown.map((a, i) => {
        const at = CLUSTERS[shown.length][i];
        return (
          <span key={a.id} className="absolute" style={{ left: at.left, top: at.top }}>
            <AgentAvatar agent={{ ...a, paused: false, offline: null }} size={Math.round(size * at.size)} />
          </span>
        );
      })}
    </span>
  );
}
