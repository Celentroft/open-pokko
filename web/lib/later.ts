import { lazy, type ComponentType } from "react";

// Le code qu'on ne voit pas en ouvrant l'app (une page, un dialogue) se charge à part : l'app s'affiche plus vite.
// Dès qu'elle est là et tranquille, tout le reste arrive en avance (warmUp) : ouvrir une page ne fait pas attendre.

const parts: (() => Promise<unknown>)[] = [];
const RELOADED = "pokko-reloaded";

export function later<P>(load: () => Promise<ComponentType<P>>) {
  parts.push(load);
  return lazy(() =>
    load().then(
      (found) => ({ default: found }),
      (error) => {
        // L'app a été mise à jour pendant que la page était ouverte : son ancien code n'est plus sur le serveur.
        // On recharge la page, une seule fois : si le réseau est en cause, l'erreur se dit.
        const recent = Date.now() - Number(sessionStorage.getItem(RELOADED) ?? 0) < 30_000;
        if (recent || !navigator.onLine) throw error;
        sessionStorage.setItem(RELOADED, String(Date.now()));
        location.reload();
        return new Promise<never>(() => {});
      },
    ),
  );
}

export function warmUp() {
  if ((navigator as any).connection?.saveData) return;
  const run = async () => {
    for (const load of parts) await load().catch(() => {});
  };
  // Safari ne connaît pas requestIdleCallback.
  if (window.requestIdleCallback) requestIdleCallback(() => void run(), { timeout: 5000 });
  else setTimeout(run, 2000);
}
