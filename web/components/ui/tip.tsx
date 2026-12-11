"use client";

import { cloneElement, useRef, useState } from "react";
import { Floating } from "@/components/ui/floating";

// Infobulle stylée au survol (après un court délai) ou au focus clavier.
export function Tip({ label, side = "top", align = "center", disabled, children }: { label?: any; side?: any; align?: any; disabled?: any; children?: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const anchor = useRef(null);
  const timer = useRef(null);

  if (disabled || !label) return children;

  const show = (target, delay) => {
    anchor.current = target;
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setOpen(true), delay);
  };
  const hide = () => {
    clearTimeout(timer.current);
    setOpen(false);
  };
  const props = (children as React.ReactElement<any>).props;

  return (
    <>
      {cloneElement(children as React.ReactElement<any>, {
        onPointerEnter: (e) => {
          props.onPointerEnter?.(e);
          if (e.pointerType !== "touch") show(e.currentTarget, 350);
        },
        onPointerLeave: (e) => {
          props.onPointerLeave?.(e);
          hide();
        },
        onPointerDown: (e) => {
          props.onPointerDown?.(e);
          hide();
        },
        onFocus: (e) => {
          props.onFocus?.(e);
          if (e.currentTarget.matches(":focus-visible")) show(e.currentTarget, 0);
        },
        onBlur: (e) => {
          props.onBlur?.(e);
          hide();
        },
      })}
      {open && (
        <Floating anchor={anchor} side={side} align={align} offset={8} className="pointer-events-none">
          <span
            role="tooltip"
            className="block max-w-64 rounded-chip px-2.5 py-1 text-caption font-medium shadow-raised"
            style={{ background: "var(--tooltip-bg)", color: "var(--tooltip-fg)", animation: "fade-in 120ms ease-out both" }}
          >
            {label}
          </span>
        </Floating>
      )}
    </>
  );
}
