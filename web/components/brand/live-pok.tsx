"use client";

import { useEffect, useRef, useState } from "react";
import { Pok, type PokProps } from "@/components/brand/pok";

// Un Pok vivant : il suit la souris des yeux, lit ce que tu tapes, sautille à chaque touche
// et ferme les yeux devant un mot de passe.

type Field = HTMLInputElement | HTMLTextAreaElement;
const TEXT_TYPES = ["text", "email", "password", "search", "url", "tel"];
const isTextField = (el: unknown): el is Field => el instanceof HTMLTextAreaElement || (el instanceof HTMLInputElement && TEXT_TYPES.includes(el.type));

// Position à l'écran de la fin du texte déjà saisi.
function caretPoint(field: Field) {
  const rect = field.getBoundingClientRect();
  const style = getComputedStyle(field);
  const context = document.createElement("canvas").getContext("2d");
  let width = 0;
  if (context) {
    context.font = `${style.fontSize} ${style.fontFamily}`;
    width = context.measureText(field.value.slice(0, field.selectionEnd ?? field.value.length)).width;
  }
  return { x: rect.left + Math.min(parseFloat(style.paddingLeft) + width, rect.width), y: rect.top + rect.height / 2 };
}

export function LivePok(props: PokProps) {
  const ref = useRef<HTMLSpanElement>(null);
  const [secret, setSecret] = useState(false);

  useEffect(() => {
    const host = ref.current;
    if (!host) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    function lookAt(x: number, y: number) {
      if (still) return;
      const rect = host!.getBoundingClientRect();
      const dx = x - (rect.left + rect.width / 2);
      const dy = y - (rect.top + rect.height / 2);
      const distance = Math.hypot(dx, dy) || 1;
      // Plus la cible est loin, plus il tourne la tête (jusqu'à une limite).
      const pull = Math.min(1, distance / 220);
      const ux = (dx / distance) * pull;
      const uy = (dy / distance) * pull;
      const face = host!.querySelector<SVGGElement>(".pok-face");
      const eyes = host!.querySelector<SVGGElement>(".pok-eyes");
      // Unités du dessin (viewBox 40) : le visage glisse, les yeux un peu plus.
      if (face) face.style.transform = `translate(${ux * 3}px, ${uy * 2.4}px)`;
      if (eyes) eyes.style.transform = `translate(${ux * 1.2}px, ${uy * 1.2}px)`;
    }

    const read = (field: Field) => {
      const { x, y } = caretPoint(field);
      lookAt(x, y);
    };
    // Un mot de passe affiché en clair, il a le droit de le regarder.
    const focus = () => {
      const field = document.activeElement;
      setSecret(field instanceof HTMLInputElement && field.type === "password");
      if (isTextField(field)) read(field);
    };
    const move = (event: PointerEvent) => lookAt(event.clientX, event.clientY);
    const type = (event: Event) => {
      if (!isTextField(event.target)) return;
      read(event.target);
      if (!still) host.animate([{ transform: "scale(1)" }, { transform: "scale(1.07, 0.93)" }, { transform: "scale(1)" }], { duration: 180, easing: "ease-out" });
    };
    // focusout passe avant que le focus suivant soit posé : on attend un tour.
    const blur = () => setTimeout(focus, 0);

    focus();
    window.addEventListener("pointermove", move);
    document.addEventListener("input", type);
    document.addEventListener("focusin", focus);
    document.addEventListener("focusout", blur);
    // Le bouton « afficher le mot de passe » change le type du champ.
    document.addEventListener("click", blur);
    return () => {
      window.removeEventListener("pointermove", move);
      document.removeEventListener("input", type);
      document.removeEventListener("focusin", focus);
      document.removeEventListener("focusout", blur);
      document.removeEventListener("click", blur);
    };
  }, []);

  const { style, ...rest } = props;
  return (
    // L'animation d'entrée reste sur l'enveloppe, le rebond de frappe sur l'intérieur.
    <span className="inline-block shrink-0" style={style}>
      <span ref={ref} className="block origin-bottom">
        <Pok {...rest} closed={secret} />
      </span>
    </span>
  );
}
