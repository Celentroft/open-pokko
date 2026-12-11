"use client";

import { useId } from "react";
import { accessoryLayers, eyeShapes, mouthShape, patternLayer, shapeOutline } from "@/lib/avatar";
import { readableOn } from "@/lib/theme";
import { TONE_DOT, agentStatus } from "@/lib/status";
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
// les yeux reflètent l'état. `mood` : available | thinking | working | waiting | blocked | done | offline
export function AgentAvatar({ agent, size = 40, mood, tone, className }: { agent?: any; size?: any; mood?: any; tone?: any; className?: string }) {
  const uid = useId().replace(/:/g, "");
  const state = mood ?? (agent.paused || agent.offline ? "offline" : "available");
  const offline = state === "offline";
  const ink = readableOn(agent.color);
  const delay = seed(agent.id ?? agent.name) % 5000;
  const acc = accessoryLayers(agent.accessory, ink);

  return (
    <span className={cn("relative inline-grid shrink-0", className)} style={{ width: size, height: size }}>
      <svg aria-hidden width={size} height={size} viewBox="0 0 40 40" className={cn(offline && "opacity-70 saturate-0")}>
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

export function Status({ agent, activity, pending, className }: { agent?: any; activity?: any; pending?: any; className?: string }) {
  const { label, tone } = agentStatus(agent, { activity, pending });
  return (
    <span className={cn("inline-flex min-w-0 items-center gap-1.5 text-caption text-muted-foreground", className)}>
      <span className={cn("size-1.5 shrink-0 rounded-full", TONE_DOT[tone], tone === "computer" && "motion-safe:animate-pulse")} />
      <span className="truncate">{label}</span>
    </span>
  );
}
