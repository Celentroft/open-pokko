import { cn } from "@/lib/utils";
import { t } from "@/lib/i18n";

// La mascotte de la D.A. « Galet de nuit » : un galet, une pousse, une humeur.
export const POK_COLORS = { coral: "#FF7A59", amber: "#FFC05C", mint: "#5FD6A0", sky: "#8AA4FF" };
export type PokMood = "smile" | "happy" | "wow";

const INK = "#2B1D16";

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
    <span style={style} className={cn("font-display font-bold leading-none tracking-[-0.01em]", className)}>
      {t("open")}<span className="text-brand">{t("pokko")}</span>
    </span>
  );
}

// Fond des écrans d'accueil : des pois et des collines, tout en aplats.
export function CozyBackdrop() {
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 overflow-hidden">
      <div className="absolute inset-0 opacity-[0.07]" style={{ backgroundImage: "radial-gradient(var(--foreground) 3px, transparent 3.5px)", backgroundSize: "44px 44px" }} />
      <svg className="absolute inset-x-0 bottom-0 h-[26vh] w-full" viewBox="0 0 1440 240" preserveAspectRatio="none">
        <path d="M0 110C180 40 380 40 590 105s420 80 600 5c90-37 180-45 250-25v155H0Z" fill="color-mix(in oklab, var(--background), #5FD6A0 14%)" />
        <path d="M0 185c220-70 440-55 660-5s470 40 780-45v105H0Z" fill="color-mix(in oklab, var(--background), #5FD6A0 22%)" />
      </svg>
    </div>
  );
}
