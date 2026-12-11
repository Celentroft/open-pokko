export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { startScheduler, stopScheduler } = await import("./lib/server/scheduler");
  // Bots Discord : nom et avatar des Poks, réponses quand on les mentionne.
  const { startDiscord, stopDiscord } = await import("./lib/server/discord");
  const { connectSupervisor } = await import("./lib/server/update");
  const start = () => {
    startScheduler();
    startDiscord();
  };
  const stop = () => {
    stopScheduler();
    stopDiscord();
  };
  connectSupervisor({ start, stop });
  // Pendant une mise à jour à chaud, la nouvelle version attend que l'ancienne lui passe la main.
  if (process.env.POKKO_STANDBY !== "1") start();
}
