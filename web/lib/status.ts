import { offlineReason } from "@/lib/agents";
import { t } from "@/lib/i18n";

// État d'un Pok, toujours doublé d'un texte. `activity` : ce que fait le Pok dans le chat
// ("thinking" | "working" | "done"), `pending` : nombre de validations en attente.
export function agentStatus(agent, { activity, pending = 0 }: { activity?: any; pending?: any } = {}) {
  if (agent.paused) return { mood: "offline", label: t("En pause"), tone: "warning" };
  if (offlineReason(agent)) return { mood: "offline", label: t("Sans fournisseur IA"), tone: "neutral" };
  if (activity === "thinking") return { mood: "thinking", label: t("Réfléchit…"), tone: "computer" };
  if (activity === "working") return { mood: "working", label: t("Au travail…"), tone: "computer" };
  if (pending) return { mood: "waiting", label: pending > 1 ? t("{0} validations en attente", pending) : t("Attend ta validation"), tone: "warning" };
  if (activity === "done") return { mood: "done", label: t("Réponse prête"), tone: "success" };
  return { mood: "available", label: t("Disponible"), tone: "success" };
}

export const TONE_DOT = {
  success: "bg-success",
  warning: "bg-warning",
  destructive: "bg-destructive",
  computer: "bg-computer",
  neutral: "bg-ink-3",
};
