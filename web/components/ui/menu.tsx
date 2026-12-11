"use client";

import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { Check } from "lucide-react";
import { Floating, useDismiss } from "@/components/ui/floating";
import { cn } from "@/lib/utils";

// Menu déroulant accessible : flèches, Entrée, Échap qui rend le focus au déclencheur.
// items : [{ label, icon, onSelect, danger, hint, checked, toggle, keepOpen, disabled } | "separator" | { heading }]
// checked + toggle : case à cocher (menuitemcheckbox) ; keepOpen : le menu reste ouvert après le choix.
export function Menu({ trigger, items, side = "bottom", align = "end", label, width = 220 }: { trigger?: any; items?: any; side?: any; align?: any; label?: any; width?: any }) {
  const [open, setOpen] = useState(false);
  const anchor = useRef(null);
  const id = useId();
  const close = useCallback((refocus) => {
    setOpen(false);
    if (refocus) anchor.current?.focus();
  }, []);

  return (
    <>
      {trigger({
        ref: anchor,
        "aria-haspopup": "menu",
        "aria-expanded": open,
        "aria-controls": open ? id : undefined,
        onClick: () => setOpen((o) => !o),
      })}
      {open && <MenuPanel id={id} anchor={anchor} side={side} align={align} label={label} width={width} items={items} onClose={close} />}
    </>
  );
}

// Menu contextuel (clic droit) : s'ouvre au point du curseur, rend le focus à `returnFocus` en se fermant.
// point : { x, y, returnFocus } ou null.
export function ContextMenu({ point, items, label, width = 240, onClose }: { point?: any; items?: any; label?: any; width?: any; onClose?: (...args: any[]) => any }) {
  const anchor = useMemo(
    () => ({
      current: point && {
        getBoundingClientRect: () => new DOMRect(point.x, point.y, 0, 0),
        contains: () => false,
        focus: () => point.returnFocus?.focus(),
      },
    }),
    [point],
  );
  const close = useCallback(
    (refocus) => {
      if (refocus) point?.returnFocus?.focus();
      onClose();
    },
    [point, onClose],
  );
  if (!point) return null;
  return <MenuPanel anchor={anchor} side="bottom" align="start" offset={2} label={label} width={width} items={items} onClose={close} />;
}

function MenuPanel({ id, anchor, side, align, offset, label, width, items, onClose }: { id?: any; anchor?: any; side?: any; align?: any; offset?: any; label?: any; width?: any; items?: any; onClose?: (...args: any[]) => any }) {
  const [active, setActive] = useState(0);
  const list = useRef(null);
  const actions = items.filter((i) => typeof i === "object" && !i.heading);
  useDismiss(true, onClose, [anchor, list]);

  useEffect(() => {
    list.current?.querySelector("[role^=menuitem]:not([aria-disabled=true])")?.focus();
  }, []);

  function onKeyDown(e) {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const next = (active + (e.key === "ArrowDown" ? 1 : actions.length - 1)) % actions.length;
      setActive(next);
      list.current.querySelectorAll("[role^=menuitem]")[next]?.focus();
    } else if (e.key === "Tab") onClose();
  }

  let index = -1;
  return (
    <Floating anchor={anchor} side={side} align={align} offset={offset}>
      <div
        ref={list}
        id={id}
        role="menu"
        aria-label={label}
        onKeyDown={onKeyDown}
        onContextMenu={(e) => e.preventDefault()}
        className="max-h-[min(70vh,520px)] overflow-y-auto rounded-card bg-surface p-1 shadow-raised"
        style={{ width, animation: "pop-in 140ms var(--ease-out) both" }}
      >
        {items.map((item, i) => {
          if (item === "separator") return <div key={i} className="mx-1 my-1 h-px bg-border" role="separator" />;
          if (item.heading) return <div key={i} className="px-2 pb-1 pt-1.5 text-micro font-medium text-ink-3">{item.heading}</div>;
          index += 1;
          const mine = index;
          const Icon = item.icon;
          const role = item.checked === undefined ? "menuitem" : item.toggle ? "menuitemcheckbox" : "menuitemradio";
          return (
            <button
              key={i}
              type="button"
              role={role}
              aria-checked={item.checked}
              aria-disabled={item.disabled || undefined}
              tabIndex={mine === active ? 0 : -1}
              onMouseEnter={(e) => {
                setActive(mine);
                e.currentTarget.focus();
              }}
              onClick={() => {
                if (item.disabled) return;
                if (!item.keepOpen) onClose(true);
                item.onSelect();
              }}
              className={cn(
                "flex min-h-8 w-full items-center gap-2.5 rounded-chip px-2 py-1 text-left text-ui outline-none focus:bg-accent",
                item.danger ? "text-destructive" : "text-foreground",
                item.disabled && "cursor-not-allowed opacity-50",
              )}
            >
              {Icon && <Icon size={16} className={item.danger ? "" : "text-muted-foreground"} />}
              <span className="min-w-0 flex-1 truncate">{item.label}</span>
              {item.hint && <span className="text-micro text-ink-3">{item.hint}</span>}
              {item.checked && (item.toggle ? <Check size={14} className="text-brand" aria-hidden /> : <span className="size-1.5 rounded-full bg-brand" aria-hidden />)}
            </button>
          );
        })}
      </div>
    </Floating>
  );
}
