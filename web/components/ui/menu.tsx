"use client";

import { Fragment, useRef } from "react";
import { createPortal } from "react-dom";
import { Check } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

// Menu déroulant shadcn décrit par une liste.
// items : [{ label, icon, onSelect, danger, hint, checked, keepOpen, disabled } | "separator" | { heading }]
// `checked` : ligne cochable ; `keepOpen` : le menu reste ouvert après le choix.
export type MenuItem =
  | "separator"
  | { heading: React.ReactNode }
  | { label: React.ReactNode; icon?: any; onSelect: () => void; danger?: boolean; hint?: React.ReactNode; checked?: boolean; toggle?: boolean; keepOpen?: boolean; disabled?: boolean };

function Items({ items }: { items: MenuItem[] }) {
  return items.map((item, i) => {
    if (item === "separator") return <DropdownMenuSeparator key={i} />;
    if ("heading" in item) return <DropdownMenuLabel key={i}>{item.heading}</DropdownMenuLabel>;
    const Icon = item.icon;
    const select = (e: Event) => {
      if (item.keepOpen) e.preventDefault();
      item.onSelect();
    };
    const content = (
      <>
        {Icon && <Icon size={16} />}
        <span className="min-w-0 flex-1 truncate">{item.label}</span>
        {item.hint && <DropdownMenuShortcut>{item.hint}</DropdownMenuShortcut>}
      </>
    );
    return (
      <Fragment key={i}>
        {item.checked === undefined ? (
          <DropdownMenuItem variant={item.danger ? "destructive" : "default"} disabled={item.disabled} onSelect={select}>{content}</DropdownMenuItem>
        ) : (
          <DropdownMenuCheckboxItem checked={item.checked} disabled={item.disabled} onSelect={select}>
            {content}
            {item.checked && <Check size={14} aria-hidden />}
          </DropdownMenuCheckboxItem>
        )}
      </Fragment>
    );
  });
}

export function Menu({ trigger, items, side = "bottom", align = "end", label, width = 220 }: { trigger: React.ReactNode; items: MenuItem[]; side?: "top" | "right" | "bottom" | "left"; align?: "start" | "center" | "end"; label?: string; width?: number }) {
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>{trigger}</DropdownMenuTrigger>
      <DropdownMenuContent side={side} align={align} aria-label={label} style={{ width }}>
        <Items items={items} />
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

// Menu contextuel (clic droit) : s'ouvre au point du curseur, rend le focus à `returnFocus` en se fermant.
// point : { x, y, returnFocus } ou null.
export function ContextMenu({ point, items, label, width = 240, onClose }: { point?: { x: number; y: number; returnFocus?: HTMLElement | null } | null; items?: MenuItem[]; label?: string; width?: number; onClose: () => void }) {
  const back = useRef<HTMLElement | null>(null);
  if (!point) return null;
  back.current = point.returnFocus ?? null;
  return (
    <DropdownMenu key={`${point.x}-${point.y}`} open modal={false} onOpenChange={(open) => !open && onClose()}>
      {/* Rendu dans body : un parent animé (transform) décalerait le `fixed`. */}
      {createPortal(
        <DropdownMenuTrigger asChild>
          <span aria-hidden className="pointer-events-none fixed size-0" style={{ left: point.x, top: point.y }} />
        </DropdownMenuTrigger>,
        document.body,
      )}
      <DropdownMenuContent
        align="start"
        sideOffset={2}
        aria-label={label}
        style={{ width }}
        onContextMenu={(e) => e.preventDefault()}
        onCloseAutoFocus={(e) => {
          e.preventDefault();
          back.current?.focus();
        }}
      >
        <Items items={items ?? []} />
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
