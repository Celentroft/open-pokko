import { Tip } from "@/components/ui/tip";
import { BADGES } from "@/lib/badges";
import { cn } from "@/lib/utils";
import { t } from "@/lib/i18n";

// Un badge : l'image Staff ou un glyphe SVG coloré.
export function BadgeIcon({ id, size = 16, className, locked }: { id?: any; size?: any; className?: string; locked?: any }) {
  const badge = BADGES[id];
  if (!badge) return null;
  const style = { width: size, height: size, ...(locked ? { filter: "grayscale(1)", opacity: 0.35 } : {}) };
  if (badge.image) return <img src={badge.image} alt="" width={size} height={size} className={cn("shrink-0", className)} style={style} />;
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden className={cn("shrink-0", className)} style={style} dangerouslySetInnerHTML={{ __html: badge.art.svg }} />
  );
}

// Rangée de badges avec leur nom au survol, à côté d'un nom d'utilisateur.
export function UserBadges({ ids = [], size = 16, max = 8, className }: { ids?: any; size?: any; max?: any; className?: string }) {
  if (!ids.length) return null;
  const shown = ids.slice(0, max);
  return (
    <span className={cn("inline-flex shrink-0 items-center gap-1", className)} role="list" aria-label={t("Badges")}>
      {shown.map((id) => (
        <Tip key={id} label={BADGES[id]?.label ?? id}>
          <span role="listitem" tabIndex={-1} aria-label={BADGES[id]?.label} className="inline-flex">
            <BadgeIcon id={id} size={size} />
          </span>
        </Tip>
      ))}
      {ids.length > max && <span className="text-micro text-ink-3">+{ids.length - max}</span>}
    </span>
  );
}
