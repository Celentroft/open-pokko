// La vie d'un Pok au repos : il respire, jette un coup d'œil de temps en temps, cligne des yeux.
// Une animation sans fin redessine la page soixante fois par seconde, même pour un mouvement de moins d'un pixel. Sous
// WebKitGTK (Nest sous Linux), quatre Poks qui respiraient, c'était un tiers d'un cœur dès qu'on utilisait l'app. Ici
// tous les Poks vivent sur une même horloge lente : le souffle avance cinq fois par seconde, le regard saute d'un
// point à l'autre comme de vrais yeux, le clignement tient en deux images. Mêmes gestes que `pok-idle`,
// `pok-gaze-idle` et `pok-eye-blink` dans globals.css, qui restent pour les pages sans JavaScript.

import { resting } from "@/lib/rest";

const TICK = 200;
const BEAT = 1500;
const BREATH = 4500;
const BLINK = 140;
// Le geste de chaque battement, puis on recommence.
const LOOKS = [null, null, null, "translate(-1.6px, 0.4px)", "translate(0.8px, -0.6px)", "translate(0, 0)"];
const BLINK_EVERY = 4;

type Face = { svg: SVGSVGElement; eyes: SVGGElement | null; seed: number; breathe: boolean };
const faces = new Set<Face>();
let timer: ReturnType<typeof setInterval> | undefined;
let beat = 0;
let lastBeat = 0;

function tick() {
  // Page au repos (lib/rest.ts) : le Pok s'arrête là où il en est.
  if (resting()) return;
  const now = performance.now();
  const onBeat = now - lastBeat >= BEAT;
  if (onBeat) {
    lastBeat = now;
    beat++;
  }
  for (const { svg, eyes, seed, breathe } of faces) {
    if (breathe) {
      // Le souffle : s'élargir un peu en s'aplatissant, puis revenir (pok-idle).
      const k = (1 - Math.cos(((now + seed) / BREATH) * 2 * Math.PI)) / 2;
      svg.style.transform = `scale(${(1 + 0.018 * k).toFixed(4)}, ${(1 - 0.015 * k).toFixed(4)})`;
    }
    if (!onBeat) continue;
    const look = eyes && LOOKS[(beat + seed) % LOOKS.length];
    if (look) eyes.style.transform = look;
    if ((beat + (seed >> 3)) % BLINK_EVERY === 0) blink(svg);
  }
}

function blink(svg: SVGSVGElement) {
  const lids = [...svg.querySelectorAll<SVGElement>(".pok-eye")];
  for (const eye of lids) eye.style.transform = "scaleY(0.12)";
  setTimeout(() => lids.forEach((eye) => (eye.style.transform = "")), BLINK);
}

export function lookAround(svg: SVGSVGElement, seed: number, breathe = true) {
  if (!window.matchMedia("(prefers-reduced-motion: no-preference)").matches) return;
  const face = { svg, eyes: svg.querySelector<SVGGElement>(".pok-gaze-idle"), seed, breathe };
  svg.dataset.live = ""; // arrête les animations CSS
  faces.add(face);
  timer ??= setInterval(tick, TICK);
  return () => {
    faces.delete(face);
    if (!faces.size) timer = void clearInterval(timer);
    delete svg.dataset.live;
    if (breathe) svg.style.transform = "";
    if (face.eyes) face.eyes.style.transform = "";
    for (const eye of svg.querySelectorAll<SVGElement>(".pok-eye")) eye.style.transform = "";
  };
}
