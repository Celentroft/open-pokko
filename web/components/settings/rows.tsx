"use client";

import { ChevronsUpDown } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";

// Les briques des pages de réglages : un groupe titré, une carte, des rangées « titre · description · réglage ».

export function SettingsGroup({ title, badge, hint, children, className }: { title?: React.ReactNode; badge?: React.ReactNode; hint?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section className={cn("mb-8", className)}>
      {title && (
        <h3 className="mb-2 flex items-center gap-2 text-ui font-semibold">
          {title}
          {badge && <span className="rounded-full bg-accent px-2 py-0.5 text-micro font-medium text-muted-foreground">{badge}</span>}
        </h3>
      )}
      {hint && <p className="-mt-1 mb-2.5 text-caption text-muted-foreground">{hint}</p>}
      <div className="divide-y divide-border overflow-hidden rounded-[14px] bg-surface ring-1 ring-border">{children}</div>
    </section>
  );
}

export function SettingRow({ title, description, children, className, stack }: { title: React.ReactNode; description?: React.ReactNode; children?: React.ReactNode; className?: string; stack?: boolean }) {
  return (
    <div className={cn("flex gap-4 px-4 py-3.5", stack ? "flex-col" : "items-center max-sm:flex-col max-sm:items-stretch", className)}>
      <div className="min-w-0 flex-1">
        <div className="text-ui font-medium">{title}</div>
        {description && <div className="mt-0.5 text-caption text-muted-foreground">{description}</div>}
      </div>
      {children !== undefined && <div className="flex shrink-0 flex-wrap items-center gap-2">{children}</div>}
    </div>
  );
}

// Une rangée avec interrupteur : toute la rangée est cliquable.
export function ToggleRow({ title, description, checked, onChange, disabled }: { title: string; description?: React.ReactNode; checked: boolean; onChange: (on: boolean) => void; disabled?: boolean }) {
  return (
    <label className={cn("flex items-center gap-4 px-4 py-3.5", disabled ? "opacity-60" : "cursor-pointer hover:bg-accent/30")}>
      <span className="min-w-0 flex-1">
        <span className="block text-ui font-medium">{title}</span>
        {description && <span className="mt-0.5 block text-caption text-muted-foreground">{description}</span>}
      </span>
      <Switch checked={checked} onChange={onChange} disabled={disabled} aria-label={title} />
    </label>
  );
}

// Un choix compact, à droite d'une rangée.
export function Choice<T extends string>({ value, options, onChange, label, className }: { value: T; options: { value: T; label: string }[]; onChange: (value: T) => void; label: string; className?: string }) {
  return (
    <span className={cn("relative inline-flex", className)}>
      <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value as T)} className="h-9 w-full min-w-[180px] cursor-pointer appearance-none truncate rounded-[10px] border border-border bg-background pl-3 pr-8 text-caption font-medium outline-none transition-colors hover:border-border-strong focus-visible:border-border-strong">
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
      <ChevronsUpDown size={14} className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-ink-3" />
    </span>
  );
}
