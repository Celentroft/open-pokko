import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { LoaderCircle } from "lucide-react"
import { Slot } from "radix-ui"

import { cn } from "@/lib/utils"

const buttonVariants = cva(
  "relative inline-flex shrink-0 select-none items-center justify-center gap-1.5 whitespace-nowrap rounded-full text-ui font-medium transition-[background-color,border-color,color,opacity,transform] duration-120 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-45 aria-busy:cursor-progress [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        primary: "bg-primary text-primary-foreground hover:bg-primary/88",
        secondary: "border border-input bg-transparent text-foreground hover:bg-accent",
        ghost: "text-muted-foreground hover:bg-accent hover:text-foreground",
        danger: "border border-destructive/40 text-destructive hover:bg-destructive/10",
        "danger-solid": "bg-destructive text-white hover:bg-destructive/88 dark:text-[#1c0f0f]",
      },
      size: {
        default: "h-9 px-4 pointer-coarse:min-h-11",
        sm: "h-8 px-3 text-caption pointer-coarse:min-h-9",
        lg: "h-11 px-6 text-title",
        icon: "size-9 pointer-coarse:size-11",
        "icon-sm": "size-8 pointer-coarse:size-9",
      },
    },
    defaultVariants: { variant: "secondary", size: "default" },
  }
)

// Bouton shadcn, avec un état `busy` : le spinner prend la place du libellé, la largeur ne bouge pas.
function Button({
  className,
  variant,
  size,
  icon,
  busy,
  asChild = false,
  disabled,
  type = "button",
  children,
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    icon?: boolean
    busy?: boolean
    asChild?: boolean
  }) {
  const classes = cn(buttonVariants({ variant, size: icon ? (size === "sm" ? "icon-sm" : "icon") : size }), className)
  if (asChild) return <Slot.Root data-slot="button" className={classes} {...props}>{children}</Slot.Root>
  return (
    <button data-slot="button" type={type} aria-busy={busy || undefined} disabled={disabled || busy} className={classes} {...props}>
      {busy ? (
        <>
          <span className="absolute inset-0 grid place-items-center" aria-hidden>
            <LoaderCircle size={size === "sm" ? 14 : 16} className="animate-spin" />
          </span>
          <span className="invisible inline-flex items-center gap-1.5">{children}</span>
        </>
      ) : (
        children
      )}
    </button>
  )
}

function Spinner({ size = 16, className }: { size?: number; className?: string }) {
  return <LoaderCircle size={size} className={cn("shrink-0 animate-spin text-ink-3", className)} aria-hidden />
}

export { Button, Spinner, buttonVariants }
