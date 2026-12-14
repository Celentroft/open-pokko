"use client";

import { useId } from "react";
import { accessoryLayers, eyeShapes, mouthShape, patternLayer, shapeOutline } from "@/lib/avatar";
import { readableOn } from "@/lib/theme";
import { TONE_DOT } from "@/lib/status";
import { cn } from "@/lib/utils";

// Décalage propre à chaque Pok : ils ne clignent pas tous en même temps.
const seed = (id = "") => [...String(id)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);

const svg = (markup) => ({ dangerouslySetInnerHTML: { __html: markup } });

// Les yeux gardent le style choisi ; certaines humeurs ont une expression commune à tous.
function Eyes({ mood, ink, delay, style }: { mood?: any; ink?: any; delay?: any; style?: any }) {
  const shapes = eyeShapes(style);
  switch (mood) {
    case "offline":
      return <path d="M11 19h6M23 19h6" stroke={ink} strokeWidth="2.5" strokeLinecap="round" />;
    case "done":
      return <path d="M11 21l3.25-3.5L17.5 21M22.5 21l3.25-3.5L29 21" fill="none" stroke={ink} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />;
    case "blocked":
      return (
        <g fill={ink}>
          <path d="M10.5 11.5l7 2.5M29.5 11.5l-7 2.5" stroke={ink} strokeWidth="2.2" strokeLinecap="round" />
          <g transform="translate(0 2.5)" {...svg(shapes)} />
        </g>
      );
    case "waiting":
      return <g fill={ink} className="origin-[20px_21px] motion-safe:animate-[breathe_3s_ease-in-out_infinite]" style={{ transform: "scaleY(0.5)" }} {...svg(shapes)} />;
    case "thinking":
      return <g fill={ink} className="motion-safe:animate-[ponder_2.4s_ease-in-out_infinite]" style={{ transform: "translate(0,-2px)" }} {...svg(shapes)} />;
    case "working":
      return <g fill={ink} className="motion-safe:animate-[look_1.8s_ease-in-out_infinite]" {...svg(shapes)} />;
    default:
      return <g fill={ink} className="origin-[20px_19px] motion-safe:animate-[blink_5s_infinite]" style={{ animationDelay: `-${delay}ms` }} {...svg(shapes)} />;
  }
}

// Visage géométrique : forme, motif, yeux, bouche et accessoire (banque de lib/avatar.js) ;
// le corps et les yeux portent l'état (animations `pok-*` de globals.css). `mood` : available | thinking | working | waiting | blocked | done | offline
export function AgentAvatar({ agent, size = 40, mood, tone, className }: { agent?: any; size?: any; mood?: any; tone?: any; className?: string }) {
  const uid = useId().replace(/:/g, "");
  const state = mood ?? (agent.paused || agent.offline ? "offline" : "available");
  const offline = state === "offline";
  const ink = readableOn(agent.color);
  const delay = seed(agent.id ?? agent.name) % 5000;
  const acc = accessoryLayers(agent.accessory, ink);

  return (
    <span className={cn("relative inline-grid shrink-0", className)} style={{ width: size, height: size }}>
      <svg aria-hidden width={size} height={size} viewBox="0 0 40 40" className={cn("pok-body overflow-visible", `pok-${state}`, offline && "opacity-60 saturate-0")} style={{ animationDelay: state === "available" ? `-${delay}ms` : undefined }}>
        <clipPath id={`${uid}c`} {...svg(shapeOutline(agent.shape))} />
        <g clipPath={`url(#${uid}c)`}>
          <rect width="40" height="40" fill={agent.color} />
          <g {...svg(patternLayer(agent.pattern, uid) + acc.inside)} />
        </g>
        {acc.above && <g {...svg(acc.above)} />}
        <Eyes mood={state} ink={ink} delay={delay} style={agent.eyes} />
        {agent.mouth && agent.mouth !== "none" && <g {...svg(mouthShape(agent.mouth, ink))} />}
        {acc.front && <g {...svg(acc.front)} />}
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
