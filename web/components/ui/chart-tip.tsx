"use client";

import { useRef, useState } from "react";

// Petite bulle au survol d'un graphique. `bind(texte)` se pose sur chaque élément.
export function useTooltip() {
  const box = useRef(null);
  const [tip, setTip] = useState(null);

  function show(event, text) {
    const frame = box.current.getBoundingClientRect();
    const target = event.currentTarget.getBoundingClientRect();
    const x = target.left - frame.left + target.width / 2;
    setTip({ text, x: Math.max(90, Math.min(frame.width - 90, x)), y: target.top - frame.top });
  }

  const bind = (text) => ({
    "aria-label": text,
    onPointerEnter: (e) => show(e, text),
    onPointerLeave: () => setTip(null),
    onFocus: (e) => show(e, text),
    onBlur: () => setTip(null),
  });

  const node = tip && (
    <span
      role="tooltip"
      className="pointer-events-none absolute z-30 -translate-x-1/2 -translate-y-full whitespace-nowrap rounded-chip px-2.5 py-1 text-caption font-medium shadow-raised"
      style={{ left: tip.x, top: tip.y - 6, background: "var(--foreground)", color: "var(--background)" }}
    >
      {tip.text}
    </span>
  );

  return { box, bind, node };
}
