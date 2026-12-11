import { cn } from "@/lib/utils";

// Photo choisie, sinon motif géométrique généré à partir de l'e-mail (initiale sous 24 px).
export function UserAvatar({ user, size = 32, className }: { user?: any; size?: any; className?: string }) {
  const base = cn("shrink-0 rounded-full ring-1 ring-border", className);
  if (user.avatar) {
    return <img src={user.avatar} alt="" width={size} height={size} className={cn(base, "object-cover")} style={{ width: size, height: size }} />;
  }
  const seed = [...String(user.email ?? user.name ?? "")].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
  const hue = seed % 360;
  if (size < 24) {
    return (
      <span
        aria-hidden
        className={cn(base, "grid place-items-center font-semibold uppercase")}
        style={{ width: size, height: size, fontSize: Math.round(size * 0.5), background: `hsl(${hue} 50% 62%)`, color: "#161210" }}
      >
        {String(user.name ?? "?").trim().charAt(0)}
      </span>
    );
  }
  const flip = (seed >> 9) % 2;
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden className={base}>
      <rect width="40" height="40" fill={`hsl(${hue} 45% 90%)`} />
      {[0, 90, 180, 270].map((r) => (
        <g key={r} transform={`rotate(${r} 20 20)`}>
          <path d={flip ? "M20 20L6 6H20Z" : "M20 20L20 4L10 14Z"} fill={`hsl(${hue} 55% 58%)`} />
          <path d="M20 20L4 20L4 10Z" fill={`hsl(${hue} 45% 74%)`} />
          {(seed >> 4) % 2 === 0 && <circle cx="9" cy="9" r="3.5" fill={`hsl(${hue} 55% 58%)`} />}
        </g>
      ))}
    </svg>
  );
}
