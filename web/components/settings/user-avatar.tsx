import { cn } from "@/lib/utils";

// Photo choisie, sinon les initiales dans un rond gris : la couleur est réservée aux Poks.
export function UserAvatar({ user, size = 32, className }: { user?: any; size?: any; className?: string }) {
  if (user.avatar) {
    return <img src={user.avatar} alt="" width={size} height={size} className={cn("shrink-0 rounded-full object-cover ring-1 ring-border", className)} style={{ width: size, height: size }} />;
  }
  const words = String(user.name ?? "?").trim().split(/\s+/);
  const initials = `${words[0]?.charAt(0) ?? "?"}${size >= 26 && words.length > 1 ? words.at(-1).charAt(0) : ""}`;
  return (
    <span aria-hidden className={cn("grid shrink-0 select-none place-items-center rounded-full bg-active font-medium uppercase leading-none text-muted-foreground", className)} style={{ width: size, height: size, fontSize: Math.round(size * 0.38) }}>
      {initials}
    </span>
  );
}
