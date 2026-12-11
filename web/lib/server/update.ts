import fs from "node:fs";

// Pont avec le superviseur (scripts/serve.mjs) qui fait les mises à jour à chaud.
// Le serveur tourne comme processus enfant : l'app parle au superviseur par le canal IPC de Node.

type SupervisorMessage = { pokko?: "status" | "standby" | "activate"; status?: unknown };

const bridge = () => (globalThis.__pokkoUpdate ??= { status: null });
const supervised = () => process.env.POKKO_SUPERVISED === "1" && typeof process.send === "function";

export function connectSupervisor({ start, stop }: { start?: any; stop?: any }) {
  if (!supervised() || bridge().connected) return;
  bridge().connected = true;
  process.on("message", (message: SupervisorMessage) => {
    if (message?.pokko === "status") bridge().status = message.status;
    // Passage de relais : l'ancienne version arrête flux et bots, puis la nouvelle les relance.
    else if (message?.pokko === "standby") {
      stop();
      process.send({ pokko: "standby-ok" });
    } else if (message?.pokko === "activate") start();
  });
  // Superviseur arrêté : ce serveur ne doit pas lui survivre.
  process.on("disconnect", () => process.exit(0));
  process.send({ pokko: "hello" });
}

function unsupportedReason() {
  if (process.env.NODE_ENV !== "production") return "dev";
  if (process.env.POKKO_COMMIT === "docker" || fs.existsSync("/.dockerenv")) return "docker";
  return "manual";
}

export function updateState() {
  if (!supervised()) return { supported: false, reason: unsupportedReason(), status: null };
  return { supported: true, status: bridge().status };
}

export function requestUpdate(action) {
  if (!supervised()) return false;
  process.send({ pokko: "update", action });
  return true;
}
