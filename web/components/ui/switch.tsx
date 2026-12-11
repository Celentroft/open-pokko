import { cn } from "@/lib/utils";

export function Switch({ checked, onChange, disabled, className, ...props }: { checked?: any; onChange?: (...args: any[]) => any; disabled?: any; className?: string; [key: string]: any }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={!!checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn(
        "relative inline-flex h-5 w-9 shrink-0 items-center rounded-full bg-border-strong transition-colors duration-150 aria-checked:bg-brand disabled:cursor-not-allowed disabled:opacity-50",
        className,
      )}
      {...props}
    >
      <span
        className={cn(
          "absolute left-0.5 size-4 rounded-full bg-white shadow-[0_1px_2px_rgb(0_0_0/0.3)] transition-transform duration-180 ease-[var(--ease-out)]",
          checked && "translate-x-4",
        )}
      />
    </button>
  );
}

// Ligne de réglage : titre, description et interrupteur, toute la ligne est cliquable.
export function SwitchRow({ title, description, checked, onChange, disabled, className }: { title?: any; description?: any; checked?: any; onChange?: (...args: any[]) => any; disabled?: any; className?: string }) {
  return (
    <label className={cn("flex items-start gap-4 rounded-card border border-border p-4", disabled ? "opacity-60" : "cursor-pointer hover:bg-accent/40", className)}>
      <span className="min-w-0 flex-1">
        <span className="block font-medium">{title}</span>
        {description && <span className="mt-0.5 block text-caption text-muted-foreground">{description}</span>}
      </span>
      <Switch checked={checked} onChange={onChange} disabled={disabled} aria-label={title} />
    </label>
  );
}
