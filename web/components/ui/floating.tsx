"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/utils";

// Élément flottant placé dans la couche supérieure du navigateur (API Popover) :
// jamais coupé par un `overflow`, toujours au-dessus des dialogues ouverts.
export function Floating({ anchor, side = "bottom", align = "start", offset = 6, matchWidth, className, style, children, ...props }: { anchor?: any; side?: any; align?: any; offset?: any; matchWidth?: any; className?: string; style?: any; children?: React.ReactNode; [key: string]: any }) {
  const ref = useRef(null);
  const [pos, setPos] = useState(null);
  // Une modale ouverte rend inerte tout ce qui est hors d'elle : on s'y place pour rester cliquable.
  const [host] = useState(() => (typeof document === "undefined" ? null : [...document.querySelectorAll("dialog[open]")].at(-1) ?? document.body));

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    try {
      el.showPopover?.();
    } catch {}
    function place() {
      const a = anchor.current?.getBoundingClientRect();
      if (!a) return;
      const box = el.getBoundingClientRect();
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      let top;
      let left;
      let s = side;
      // Retourne le côté s'il n'y a pas la place.
      if (s === "bottom" && a.bottom + offset + box.height > vh - 8 && a.top - offset - box.height > 8) s = "top";
      else if (s === "top" && a.top - offset - box.height < 8 && a.bottom + offset + box.height < vh - 8) s = "bottom";
      if (s === "right" && a.right + offset + box.width > vw - 8) s = "left";
      if (s === "bottom" || s === "top") {
        top = s === "bottom" ? a.bottom + offset : a.top - offset - box.height;
        left = align === "end" ? a.right - box.width : align === "center" ? a.left + a.width / 2 - box.width / 2 : a.left;
      } else {
        left = s === "right" ? a.right + offset : a.left - offset - box.width;
        top = align === "center" ? a.top + a.height / 2 - box.height / 2 : align === "end" ? a.bottom - box.height : a.top;
      }
      left = Math.max(8, Math.min(vw - box.width - 8, left));
      top = Math.max(8, Math.min(vh - box.height - 8, top));
      setPos({ top, left, width: matchWidth ? Math.max(a.width, matchWidth === true ? 0 : matchWidth) : undefined, side: s });
    }
    place();
    const observer = new ResizeObserver(place);
    observer.observe(el);
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [anchor, side, align, offset, matchWidth]);

  if (!host) return null;
  return createPortal(
    <div
      ref={ref}
      popover="manual"
      data-side={pos?.side ?? side}
      className={cn("fixed m-0 overflow-visible border-0 bg-transparent p-0 text-foreground", className)}
      style={{ inset: "auto", top: pos?.top ?? -9999, left: pos?.left ?? -9999, width: pos?.width, ...style }}
      {...props}
    >
      {children}
    </div>,
    host,
  );
}

// Ferme au clic extérieur et à Échap.
export function useDismiss(open, onClose, refs) {
  useLayoutEffect(() => {
    if (!open) return;
    const down = (e) => {
      if (refs.every((r) => !r.current?.contains(e.target))) onClose();
    };
    const key = (e) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        e.preventDefault();
        onClose(true);
      }
    };
    document.addEventListener("pointerdown", down, true);
    document.addEventListener("keydown", key, true);
    return () => {
      document.removeEventListener("pointerdown", down, true);
      document.removeEventListener("keydown", key, true);
    };
  }, [open, onClose, refs]);
}
