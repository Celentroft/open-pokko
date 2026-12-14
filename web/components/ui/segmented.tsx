import { cn } from "@/lib/utils";

// Contrôle segmenté : périodes, modes, préréglages.
export function Segmented({ options, value, onChange, label, size = "md", className }: { options?: any; value?: any; onChange?: (...args: any[]) => any; label?: any; size?: any; className?: string }) {
  return (
    <div role="radiogroup" aria-label={label} className={cn("inline-flex shrink-0 rounded-full bg-muted p-0.5", className)}>
      {options.map((o) => {
        const { id, label: text, icon: Icon } = typeof o === "object" ? o : { id: o, label: o };
        const on = id === value;
        return (
          <button
            key={id}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(id)}
            className={cn(
              "inline-flex items-center justify-center gap-1.5 rounded-full font-medium text-muted-foreground transition-colors duration-120 hover:text-foreground",
              size === "sm" ? "h-7 px-2.5 text-caption" : "h-8 px-3.5 text-ui",
              on && "bg-background text-foreground shadow-hairline dark:bg-border-strong dark:shadow-none",
            )}
          >
            {Icon && <Icon size={14} />}
            {text}
          </button>
        );
      })}
    </div>
  );
}
