// Réveille les Poks régulièrement : rappels, réunions quotidiennes, discussions spontanées.
const EVERY_MS = 30_000;

export function startScheduler() {
  globalThis.__pokkoScheduler ??= setInterval(() => {
    import("./routines")
      .then((m) => m.runRoutines())
      .catch((e) => console.warn("[pokko] routines :", e.message));
  }, EVERY_MS);
}

// Mise à jour à chaud : l'ancienne version cède la main à la nouvelle.
export function stopScheduler() {
  clearInterval(globalThis.__pokkoScheduler);
  globalThis.__pokkoScheduler = undefined;
}
