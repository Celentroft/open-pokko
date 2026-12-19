import { plural, shortDate } from "@/lib/format";
import { t } from "@/lib/i18n";

export const dayKey = (time) => {
  const d = new Date(time);
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
};

// Consommation de tokens, telle que renvoyée par le fournisseur IA.
export function tokenStats(log, createdAt) {
  const events = log.filter((e) => e.kind === "tokens" && e.tokens);
  const byDay = {};
  const byModel = {};
  const byAgent = {};
  let total = 0;
  let input = 0;
  let output = 0;
  for (const e of events) {
    const key = dayKey(e.time);
    byDay[key] = (byDay[key] ?? 0) + e.tokens;
    if (e.model) byModel[e.model] = (byModel[e.model] ?? 0) + e.tokens;
    if (e.agentId) byAgent[e.agentId] = (byAgent[e.agentId] ?? 0) + e.tokens;
    total += e.tokens;
    input += e.input ?? 0;
    output += e.output ?? 0;
  }
  const days = Object.values(byDay);
  const age = Math.min(365, Math.max(1, Math.ceil((Date.now() - createdAt) / 864e5)));
  return { total, input, output, byDay, byModel, byAgent, calls: events.length, peak: Math.max(0, ...(days as number[])), activeDays: days.length, average: total / age };
}

export const tokenLabel = (n, date) => t("{0} le {1}", n ? plural(n, "token") : "Aucun token", shortDate(date));
