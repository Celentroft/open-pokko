import { useSyncExternalStore } from "react";

// Installer l'app sur un téléphone. Chrome propose l'installation une seule fois, au chargement : on garde sa proposition.
let offer: any = null;
const watchers = new Set<() => void>();
const set = (next: any) => {
  offer = next;
  watchers.forEach((w) => w());
};
if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", set);
  window.addEventListener("appinstalled", () => set(null));
}

export const useInstallOffer = () =>
  useSyncExternalStore(
    (w) => (watchers.add(w), () => void watchers.delete(w)),
    () => offer,
    () => null,
  );

export async function install() {
  const asked = offer;
  set(null);
  await asked?.prompt();
}

// Un iPad récent se présente comme un Mac : seul son écran tactile le trahit.
export function device(): "iphone" | "android" | "computer" {
  if (/iPhone|iPad/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)) return "iphone";
  return /Android/.test(navigator.userAgent) ? "android" : "computer";
}
export const installed = () => window.matchMedia("(display-mode: standalone)").matches;
