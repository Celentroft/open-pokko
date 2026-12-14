"use client"

import * as React from "react"
import { Switch as SwitchPrimitive } from "radix-ui"

import { cn } from "@/lib/utils"

function Switch({
  className,
  checked,
  onChange,
  ...props
}: Omit<React.ComponentProps<typeof SwitchPrimitive.Root>, "onChange" | "onCheckedChange"> & {
  onChange?: (checked: boolean) => void
}) {
  return (
    <SwitchPrimitive.Root
      data-slot="switch"
      checked={!!checked}
      onCheckedChange={onChange}
      className={cn(
        "inline-flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition-colors duration-150 data-[state=checked]:bg-primary data-[state=unchecked]:bg-border-strong disabled:cursor-not-allowed disabled:opacity-50",
        className
      )}
      {...props}
    >
      <SwitchPrimitive.Thumb
        data-slot="switch-thumb"
        className="pointer-events-none block size-4 rounded-full bg-white transition-transform duration-180 ease-[var(--ease-out)] data-[state=checked]:translate-x-4 data-[state=checked]:bg-primary-foreground"
      />
    </SwitchPrimitive.Root>
  )
}

// Ligne de réglage : titre, description et interrupteur, toute la ligne est cliquable.
function SwitchRow({
  title,
  description,
  icon,
  checked,
  onChange,
  disabled,
  plain,
  className,
}: {
  title: string
  description?: React.ReactNode
  icon?: React.ReactNode
  checked?: boolean
  onChange?: (checked: boolean) => void
  disabled?: boolean
  // Sans cadre, pour une liste déjà encadrée.
  plain?: boolean
  className?: string
}) {
  return (
    <label className={cn("flex items-center gap-3", plain ? "px-3.5 py-2.5" : "rounded-card border border-border p-4", disabled ? "opacity-60" : "cursor-pointer hover:bg-accent/40", className)}>
      {icon}
      <span className="min-w-0 flex-1">
        <span className="block truncate text-ui font-medium">{title}</span>
        {description && <span className="mt-0.5 block text-caption text-muted-foreground">{description}</span>}
      </span>
      <Switch checked={checked} onChange={onChange} disabled={disabled} aria-label={title} />
    </label>
  )
}

export { Switch, SwitchRow }
