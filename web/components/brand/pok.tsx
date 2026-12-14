import { cn } from "@/lib/utils";

// La mascotte : un galet, une pousse, une humeur.
export const POK_COLORS = { coral: "#FF6B4A", amber: "#F59E0B", mint: "#10B981", sky: "#3B82F6" };
export type PokMood = "smile" | "happy" | "wow";

const INK = "#161210";

export type PokProps = { color?: string; mood?: PokMood; size?: number; className?: string; style?: React.CSSProperties; closed?: boolean };

export function Pok({ color = POK_COLORS.coral, mood = "smile", size = 64, className, style, closed }: PokProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden className={cn("shrink-0", className)} style={style}>
      <path d="M50 14c26 0 42 18 42 42 0 23-16 34-42 34S8 79 8 56c0-24 16-42 42-42Z" fill={color} />
      <path d="M50 15c0-8 5-12 12-12-1 8-5 12-12 12Z" fill={color} />
      {/* Le visage et les yeux bougent séparément (voir live-pok.tsx). */}
      <g className="pok-face">
        <g className="pok-eyes">
          {closed ? (
            <path d="M28 49q7 7 14 0M58 49q7 7 14 0" fill="none" stroke={INK} strokeWidth="5" strokeLinecap="round" />
          ) : mood === "happy" ? (
            <path d="M28 51q7-8 14 0M58 51q7-8 14 0" fill="none" stroke={INK} strokeWidth="5" strokeLinecap="round" />
          ) : (
            <g className="pok-blink" fill={INK}>
              <ellipse cx="35" cy="50" rx="5" ry="8" />
              <ellipse cx="65" cy="50" rx="5" ry="8" />
            </g>
          )}
        </g>
        {mood === "wow" ? <circle cx="50" cy="69" r="6" fill={INK} /> : <path d="M42 66q8 8 16 0" fill="none" stroke={INK} strokeWidth="4.5" strokeLinecap="round" />}
      </g>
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
