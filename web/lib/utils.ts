import { clsx } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

// tailwind-merge doit connaître l'échelle maison (globals.css) : sinon « text-caption »
// passe pour une couleur et disparaît dès qu'une classe « text-foreground » suit.
const twMerge = extendTailwindMerge({
  extend: {
    theme: {
      text: ["micro", "caption", "ui", "body", "title", "heading", "page", "hero"],
      radius: ["chip", "control", "card", "panel", "composer"],
      shadow: ["hairline", "card", "raised"],
    },
  },
});

export function cn(...inputs) {
  return twMerge(clsx(inputs));
}
