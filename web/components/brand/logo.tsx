import { Wordmark } from "@/components/brand/pok";
import { cn } from "@/lib/utils";

// Le Pok : un galet avec une pousse sur la tête.
export const BRAND = "#17110F";

export function LogoMark({ size = 28, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden className={cn("shrink-0", className)}>
      <path d="M50 14c26 0 42 18 42 42 0 23-16 34-42 34S8 79 8 56c0-24 16-42 42-42Z" fill="#FF7A59" />
      <path d="M50 15c0-8 5-12 12-12-1 8-5 12-12 12Z" fill="#FF7A59" />
      <g fill="#2B1D16">
        <ellipse cx="35" cy="50" rx="5" ry="8" />
        <ellipse cx="65" cy="50" rx="5" ry="8" />
      </g>
      <path d="M42 66q8 8 16 0" fill="none" stroke="#2B1D16" strokeWidth="4.5" strokeLinecap="round" />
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
