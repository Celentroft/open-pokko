import { integer, plural, shortDate } from "@/lib/format";
import { t } from "@/lib/i18n";

// Statistiques calculées à partir des actions réellement enregistrées.
export const KINDS = {
  message: { label: t("Messages envoyés"), color: "var(--chart-1)" },
  notification: { label: t("Notifications bots"), color: "var(--chart-2)" },
  agent: { label: t("Poks créés"), color: "var(--chart-4)" },
};

export const dayKey = (time) => {
  const d = new Date(time);
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
};

export function computeStats(log, createdAt) {
  const events = log.filter((e) => e.kind in KINDS);
  const byDay = {};
  const byKind = Object.fromEntries(Object.keys(KINDS).map((k) => [k, 0]));
  const byAgent = {};
  for (const e of events) {
    const key = dayKey(e.time);
    byDay[key] = (byDay[key] ?? 0) + 1;
    byKind[e.kind] += 1;
    if (e.agentId) byAgent[e.agentId] = (byAgent[e.agentId] ?? 0) + 1;
  }
  const counts = Object.values(byDay);
  const age = Math.max(1, Math.ceil((Date.now() - createdAt) / 864e5));
  return {
    total: events.length,
    peak: Math.max(0, ...(counts as number[])),
    activeDays: counts.length,
    average: events.length / Math.min(age, 365),
    byDay,
    byKind,
    byAgent,
  };
}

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
export { integer };
