"use client";

import { useEffect, useState } from "react";
import { Wordmark } from "@/components/brand/pok";
import { bodyOf, eyeMarkup, faceTransform, mouthMarkup } from "@/lib/avatar";

const [BODY, STEM] = bodyOf("pebble").d.split(/z(?=M)/).map((d, i) => (i ? d : `${d}z`));
const html = (markup: string) => ({ dangerouslySetInnerHTML: { __html: markup } });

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
        {/* Pip, dans le style des Poks : yeux et bouche découpés (on voit le fond). */}
        <svg viewBox="0 0 40 40" className="splash-pok size-[88px]">
          <mask id="splash-m" maskUnits="userSpaceOnUse" x="-10" y="-10" width="60" height="60">
            <rect x="-10" y="-10" width="60" height="60" fill="#fff" />
            <g transform={faceTransform("pebble")} fill="#000" stroke="#000">
              <g className="splash-eyes" {...html(eyeMarkup("capsules"))} />
              <g {...html(mouthMarkup("smile"))} />
            </g>
          </mask>
          <g mask="url(#splash-m)" fill="#FF6B4A">
            <path d={BODY} />
            <path className="splash-stem" d={STEM} />
          </g>
        </svg>
        <Wordmark className="splash-word mt-5 block text-[22px]" />
      </div>
    </div>
  );
}
