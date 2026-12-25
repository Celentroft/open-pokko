// Le regard d'un Pok au repos : un coup d'œil de temps en temps, un clignement.
// Une animation CSS sans fin dans un SVG redessine la page soixante fois par seconde, même quand rien ne bouge : avec
// huit Poks à l'écran, 15 % d'un processeur. Ici chaque Pok garde ses gestes à lui (les mêmes que `pok-gaze-idle` et
// `pok-eye-blink` dans globals.css), mais ils tombent tous sur un même battement : entre deux, la page se repose.

import { resting } from "@/lib/rest";

const BEAT = 1500;
const MOVE = 360;
// Le geste de chaque battement, puis on recommence.
const LOOKS = [null, null, null, "translate(-1.6px, 0.4px)", "translate(0.8px, -0.6px)", "translate(0, 0)"];
const BLINK_EVERY = 4;
const CLOSED = [1, 0.12, 1].map((y) => ({ transform: `scaleY(${y})`, easing: "ease" }));

type Face = { svg: SVGSVGElement; eyes: SVGGElement; seed: number };
const faces = new Set<Face>();
let timer: ReturnType<typeof setTimeout> | undefined;
let beat = 0;

function next() {
  timer = setTimeout(next, BEAT);
  // Page au repos (lib/rest.ts) : les yeux restent où ils sont.
  if (resting()) return;
  beat++;
  for (const { svg, eyes, seed } of faces) {
    const look = LOOKS[(beat + seed) % LOOKS.length];
    if (look) eyes.style.transform = look;
    if ((beat + (seed >> 3)) % BLINK_EVERY === 0) for (const eye of svg.querySelectorAll(".pok-eye")) eye.animate(CLOSED, MOVE);
  }
}

export function lookAround(svg: SVGSVGElement, seed: number) {
  const eyes = svg.querySelector<SVGGElement>(".pok-gaze-idle");
  if (!eyes || !window.matchMedia("(prefers-reduced-motion: no-preference)").matches) return;
  const face = { svg, eyes, seed };
  svg.dataset.live = ""; // arrête l'animation CSS
  eyes.style.transition = `transform ${MOVE}ms ease-in-out`;
  faces.add(face);
  timer ??= setTimeout(next, BEAT);
  return () => {
    faces.delete(face);
    if (!faces.size) timer = void clearTimeout(timer);
    delete svg.dataset.live;
    eyes.style.transition = eyes.style.transform = "";
  };
}
