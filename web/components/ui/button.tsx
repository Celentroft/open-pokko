import { LoaderCircle } from "lucide-react";
import { cn } from "@/lib/utils";

const VARIANTS = { primary: "btn-primary", secondary: "", ghost: "btn-ghost", danger: "btn-danger", "danger-solid": "btn-danger-solid" };

// Bouton : le spinner prend la place du libellé, la largeur ne bouge pas.
export function Button({ variant = "secondary", size, icon, busy, className, children, disabled, type = "button", ...props }: { variant?: any; size?: any; icon?: any; busy?: any; className?: string; children?: React.ReactNode; disabled?: any; type?: any; [key: string]: any }) {
  return (
    <button
      type={type}
      aria-busy={busy || undefined}
      disabled={disabled || busy}
      className={cn("btn", VARIANTS[variant], size === "sm" && "btn-sm", icon && "btn-icon", className)}
      {...props}
    >
      {busy && (
        <span className="btn-spinner" aria-hidden>
          <LoaderCircle size={size === "sm" ? 14 : 16} className="animate-spin" />
        </span>
      )}
      {busy ? <span className="contents">{children}</span> : children}
    </button>
  );
}

export function Spinner({ size = 16, className }: { size?: any; className?: string }) {
  return <LoaderCircle size={size} className={cn("shrink-0 animate-spin text-ink-3", className)} aria-hidden />;
}
