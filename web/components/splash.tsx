"use client";

import { useEffect, useState } from "react";
import { Wordmark } from "@/components/brand/pok";

// L'écran de lancement : le Pok tombe, s'écrase un peu, cligne des yeux, puis s'efface quand l'application
// est prête (événement READY, envoyé par pokko-app une fois les données là). Une seule fois par
// chargement de la page. Il dure au moins le temps de son animation, et jamais plus de MAX : un serveur lent
// retrouve alors l'écran de chargement, qui le dit.

export const READY = "pokko:ready";
const MIN = 1100;
const MAX = 6000;
const OUT = 450;

export function Splash() {
  const [phase, setPhase] = useState<"in" | "out" | "gone">("in");
  useEffect(() => {
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const start = performance.now();
    let timer: ReturnType<typeof setTimeout>;
    const leave = () => {
      clearTimeout(timer);
      window.removeEventListener(READY, ready);
      timer = setTimeout(() => setPhase("out"), Math.max(0, (calm ? 200 : MIN) - (performance.now() - start)));
    };
    const ready = () => leave();
    window.addEventListener(READY, ready);
    timer = setTimeout(leave, MAX);
    return () => {
      clearTimeout(timer);
      window.removeEventListener(READY, ready);
    };
  }, []);
  useEffect(() => {
    if (phase !== "out") return;
    const timer = setTimeout(() => setPhase("gone"), OUT);
    return () => clearTimeout(timer);
  }, [phase]);
  if (phase === "gone") return null;
  return (
    <div className="splash fixed inset-0 z-[200] grid place-items-center bg-background text-foreground" data-phase={phase} aria-hidden>
      <div className="flex flex-col items-center">
        <div className="splash-shadow" />
        <svg viewBox="0 0 100 100" className="splash-pok size-[88px]">
          <path d="M50 14c26 0 42 18 42 42 0 23-16 34-42 34S8 79 8 56c0-24 16-42 42-42Z" fill="#FF6B4A" />
          <path className="splash-stem" d="M50 15c0-8 5-12 12-12-1 8-5 12-12 12Z" fill="#FF6B4A" />
          <g className="splash-eyes" fill="#161210">
            <ellipse cx="35" cy="50" rx="5" ry="8" />
            <ellipse cx="65" cy="50" rx="5" ry="8" />
          </g>
          <path d="M42 66q8 8 16 0" fill="none" stroke="#161210" strokeWidth="4.5" strokeLinecap="round" />
        </svg>
        <Wordmark className="splash-word mt-5 block text-[22px]" />
      </div>
    </div>
  );
}
