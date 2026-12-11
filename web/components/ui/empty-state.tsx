import { Pok } from "@/components/brand/pok";
import { cn } from "@/lib/utils";

export function EmptyState({ title, children, action, className, compact }: { icon?: any; title?: any; children?: React.ReactNode; action?: any; className?: string; compact?: any }) {
  return (
    <div className={cn("flex flex-col items-center text-center", compact ? "py-8" : "py-14", className)}>
      <Pok size={compact ? 56 : 80} className="mb-3" />
      <p className="text-title font-semibold">{title}</p>
      {children && <p className="mt-1 max-w-sm text-ui text-muted-foreground">{children}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
