import { offlineReason } from "@/lib/agents";
import { t } from "@/lib/i18n";

// État d'un Pok, toujours doublé d'un texte. `activity` : ce que fait le Pok dans le chat
// ("thinking" | "working" | "done"), `pending` : nombre de validations en attente, `failed` : sa dernière réponse a échoué.
export function agentStatus(agent, { activity, pending = 0, failed = false }: { activity?: any; pending?: any; failed?: boolean } = {}) {
  if (agent.paused) return { mood: "offline", label: t("En pause"), tone: "warning" };
  if (offlineReason(agent)) return { mood: "offline", label: t("Sans fournisseur IA"), tone: "neutral" };
  if (activity === "thinking") return { mood: "thinking", label: t("Réfléchit…"), tone: "computer" };
  if (activity === "working") return { mood: "working", label: t("Au travail…"), tone: "computer" };
  if (pending) return { mood: "waiting", label: pending > 1 ? t("{0} validations en attente", pending) : t("Attend ta validation"), tone: "warning" };
  if (failed) return { mood: "blocked", label: t("Bloqué"), tone: "warning" };
  if (activity === "done") return { mood: "done", label: t("Réponse prête"), tone: "success" };
  return { mood: "available", label: t("Disponible"), tone: "success" };
}

// Sa dernière réponse a-t-elle échoué ? Une réponse que tu as arrêtée toi-même ne compte pas.
export const lastFailed = (messages) => {
  const last = messages.at(-1);
  return last?.from === "agent" && !!last.error && last.error !== "Réponse arrêtée.";
};

export const TONE_DOT = {
  success: "bg-success",
  warning: "bg-warning",
  destructive: "bg-destructive",
  computer: "bg-computer",
  neutral: "bg-ink-3",
};
