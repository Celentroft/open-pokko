"use client";

import { useEffect, useRef, useState } from "react";

// Un nombre qui glisse vers sa nouvelle valeur au lieu de sauter.
// `start` : d'où partir au premier affichage (0 pour un chiffre qui monte en arrivant).
export function useTween(value: number, ms = 450, start = value) {
  const [shown, setShown] = useState(start);
  const from = useRef(start);
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return setShown(value);
    const start = performance.now();
    const origin = from.current;
    let frame = 0;
    const step = (now: number) => {
      const k = Math.min(1, (now - start) / ms);
      const v = origin + (value - origin) * (1 - (1 - k) ** 3);
      from.current = v;
      setShown(v);
      if (k < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [value, ms]);
  return shown;
}
