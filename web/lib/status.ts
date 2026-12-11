import { offlineReason } from "@/lib/agents";

// État d'un Pok, toujours doublé d'un texte. `activity` : ce que fait le Pok dans le chat
// ("thinking" | "working" | "done"), `pending` : nombre de validations en attente.
export function agentStatus(agent, { activity, pending = 0 }: { activity?: any; pending?: any } = {}) {
  if (agent.paused) return { mood: "offline", label: "En pause", tone: "warning" };
  if (offlineReason(agent)) return { mood: "offline", label: "Sans fournisseur IA", tone: "neutral" };
  if (activity === "thinking") return { mood: "thinking", label: "Réfléchit…", tone: "computer" };
  if (activity === "working") return { mood: "working", label: "Au travail…", tone: "computer" };
  if (pending) return { mood: "waiting", label: pending > 1 ? `${pending} validations en attente` : "Attend ta validation", tone: "warning" };
  if (activity === "done") return { mood: "done", label: "Réponse prête", tone: "success" };
  return { mood: "available", label: "Disponible", tone: "success" };
}

export const TONE_DOT = {
  success: "bg-success",
  warning: "bg-warning",
  destructive: "bg-destructive",
  computer: "bg-computer",
  neutral: "bg-ink-3",
};
