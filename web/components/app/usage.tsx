"use client";

import { useState } from "react";
import NumberFlow from "@number-flow/react";
import { ChevronDown } from "lucide-react";
import { ModelIcon } from "@/components/brand/services";
import { AgentAvatar } from "@/components/agents/agent-avatar";
import { useTooltip } from "@/components/ui/chart-tip";
import { Menu } from "@/components/ui/menu";
import { compact, integer, shortDate } from "@/lib/format";
import { costOf, priceOf } from "@/lib/pricing";
import { dayKey } from "@/lib/stats";
import { useLog } from "@/lib/use-log";
import { cn } from "@/lib/utils";
import { language, t } from "@/lib/i18n";

// L'utilisation : les tokens consommés, et ce qu'ils auraient coûté au prix public des API.
// Avec un modèle gratuit, c'est l'argent économisé ; avec un modèle payant, une estimation de la facture.

const usd = (n: number) => n.toLocaleString(language(), { style: "currency", currency: "USD", minimumFractionDigits: 2, maximumFractionDigits: n < 1 ? 3 : 2 });
const short = (model: string) => String(model).split("/").pop();

function Select({ label, value, options, onChange }: { label: string; value: string | number; options: { id: string | number; label: string }[]; onChange: (id: any) => void }) {
  return (
    <Menu
      label={label}
      width={200}
      items={options.map((o) => ({ label: o.label, checked: o.id === value, onSelect: () => onChange(o.id) }))}
      trigger={
        <button type="button" className="flex h-8 items-center gap-1.5 rounded-[9px] px-2.5 text-caption font-medium text-ink-2 hover:bg-accent hover:text-foreground">
          {options.find((o) => o.id === value)?.label} <ChevronDown size={13} className="text-ink-3" />
        </button>
      }
    />
  );
}

export function Usage({ data }: { data: any }) {
  const [days, setDays] = useState(30);
  const [who, setWho] = useState("all");
  const [metric, setMetric] = useState<"cost" | "tokens">("cost");
  const tooltip = useTooltip();
  const log = useLog(data);
  if (!log) return null;
  const dates = Array.from({ length: days }, (_, i) => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() - (days - 1 - i));
    return d;
  });
  const rows = log.filter((e) => e.kind === "tokens" && e.tokens && e.time >= dates[0].getTime() && (who === "all" || e.agentId === who));
  const asked = log.filter((e) => e.kind === "message" && e.time >= dates[0].getTime() && (who === "all" || e.agentId === who)).length;
  const value = (e) => (metric === "cost" ? costOf(e) : e.tokens);
  const total = { cost: 0, tokens: 0, input: 0, output: 0 };
  const byDay: Record<string, number> = {};
  const byModel: Record<string, { tokens: number; cost: number; calls: number }> = {};
  const byAgent: Record<string, number> = {};
  for (const e of rows) {
    const cost = costOf(e);
    total.cost += cost;
    total.tokens += e.tokens;
    total.input += e.input ?? 0;
    total.output += e.output ?? 0;
    byDay[dayKey(e.time)] = (byDay[dayKey(e.time)] ?? 0) + value(e);
    const m = (byModel[e.model || t("Modèle inconnu")] ??= { tokens: 0, cost: 0, calls: 0 });
    m.tokens += e.tokens;
    m.cost += cost;
    m.calls += 1;
    if (e.agentId) byAgent[e.agentId] = (byAgent[e.agentId] ?? 0) + value(e);
  }
  const peak = Math.max(0, ...dates.map((d) => byDay[dayKey(d)] ?? 0));
  const models = Object.entries(byModel).sort((a, b) => b[1].tokens - a[1].tokens);
  const agents = data.agents.map((a) => [a, byAgent[a.id] ?? 0] as const).filter(([, n]) => n).sort((a, b) => b[1] - a[1]);
  const fmt = (n: number) => (metric === "cost" ? usd(n) : compact(n));
  const providers = data.providers?.length ? data.providers : data.ai.ready ? [{ id: "active", name: data.ai.name, active: true }] : [];

  return (
    <div className="flex h-full flex-col">
      <header className="flex h-14 shrink-0 items-center gap-1 border-b border-border px-5 max-md:hidden">
        <h1 className="flex-1 text-ui font-semibold">{t("Utilisation")}</h1>
        <Select label={t("Pok")} value={who} onChange={setWho} options={[{ id: "all", label: t("Tous les Poks") }, ...data.agents.map((a) => ({ id: a.id, label: a.name }))]} />
        <Select label={t("Mesure")} value={metric} onChange={setMetric} options={[{ id: "cost", label: t("Coût") }, { id: "tokens", label: t("Tokens") }]} />
        <Select label={t("Période")} value={days} onChange={setDays} options={[{ id: 7, label: t("7 jours") }, { id: 30, label: t("30 jours") }, { id: 90, label: t("90 jours") }]} />
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto flex max-w-5xl flex-col gap-10 px-5 py-8 max-sm:px-3">
          {/* Les fournisseurs branchés et les modèles utilisés, en cartes. */}
          <section className="rounded-[18px] bg-surface/60 p-5 ring-1 ring-border">
            <h2 className="mb-4 text-micro font-semibold uppercase tracking-wide text-ink-3">{t("Tes modèles")}</h2>
            {models.length ? (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {models.map(([model, m]) => {
                  const [inPrice, outPrice] = priceOf(model);
                  return (
                    <div key={model} className="rounded-[14px] bg-background/60 p-4 ring-1 ring-border">
                      <p className="flex items-center gap-2 text-ui font-semibold"><ModelIcon model={model} provider={providers.find((p) => p.active)} /> <span className="truncate">{short(model)}</span></p>
                      <p className="mt-0.5 truncate text-caption text-ink-3">{model.includes("/") ? model.split("/")[0] : providers.find((p) => p.active)?.name ?? ""}</p>
                      <div className="mt-3 flex items-baseline justify-between gap-2 text-caption">
                        <span className="text-ink-2">{compact(m.tokens)} tokens · {integer(m.calls)} {t("appels")}</span>
                        <span className="font-semibold tabular-nums">{usd(m.cost)}</span>
                      </div>
                      <p className="mt-1 text-micro text-ink-3">{t("Prix public estimé : {0} $ / {1} $ par million de tokens", inPrice, outPrice)}</p>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="text-ui text-ink-3">{t("Aucun token consommé sur cette période.")}</p>
            )}
          </section>

          <section className="grid grid-cols-1 gap-8 md:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]">
            <div>
              <p className="text-[40px] font-semibold leading-none tracking-tight tabular-nums">
                {metric === "cost" ? <NumberFlow value={total.cost} locales={language()} format={{ style: "currency", currency: "USD", maximumFractionDigits: 2 }} /> : <NumberFlow value={total.tokens} locales={language()} format={{ notation: "compact", maximumFractionDigits: 1 }} />}
              </p>
              <p className="mt-2 text-caption text-ink-3">{t("{0} messages · {1} appels à l’IA", integer(asked), integer(rows.length))}</p>
              <p className="text-caption text-ink-3">{compact(total.tokens)} tokens{total.input ? ` · ${compact(total.input)} ${t("en entrée")} · ${compact(total.output)} ${t("en sortie")}` : ""}</p>
              <p className="mt-4 max-w-xs text-caption text-ink-2">{t("Ce que ces conversations auraient coûté au prix public des API. Avec un modèle gratuit, c’est ce que tu économises.")}</p>
            </div>
            <div>
              <div className="mb-3 flex items-baseline justify-between">
                <h2 className="text-ui font-semibold">{metric === "cost" ? t("Coût par jour") : t("Tokens par jour")}</h2>
                <span className="text-caption text-ink-3">{t("max {0}", fmt(peak))}</span>
              </div>
              <div ref={tooltip.box} className="relative flex h-40 items-end gap-[3px] border-b border-border-strong">
                <span className="pointer-events-none absolute inset-x-0 top-0 border-t border-dashed border-border" aria-hidden />
                <span className="pointer-events-none absolute inset-x-0 top-1/2 border-t border-dashed border-border" aria-hidden />
                {dates.map((d) => {
                  const n = byDay[dayKey(d)] ?? 0;
                  const label = `${shortDate(d)} : ${fmt(n)}`;
                  return (
                    <div key={d.getTime()} {...tooltip.bind(label)} role="img" aria-label={label} tabIndex={0} className="group relative flex h-full flex-1 items-end justify-center outline-none hover:bg-accent/50 focus-visible:bg-accent/50">
                      <div className="w-full max-w-3 rounded-t-[4px] bg-[#FF6B4A] transition-opacity group-hover:opacity-85" style={{ height: `${peak ? (n / peak) * 100 : 0}%`, minHeight: n ? 2 : 0 }} />
                    </div>
                  );
                })}
                {tooltip.node}
              </div>
              <div className="mt-1.5 flex justify-between text-[11px] text-ink-3">
                <span>{shortDate(dates[0])}</span>
                <span>{t("Aujourd’hui")}</span>
              </div>
            </div>
          </section>

          <section>
            <h2 className="mb-3 text-ui font-semibold">{t("Par Pok")}</h2>
            {agents.length ? (
              <ul className="flex flex-col gap-1">
                {agents.map(([a, n]) => (
                  <li key={a.id} className="relative flex h-11 items-center gap-3 overflow-hidden rounded-[10px] px-3 text-ui">
                    <span className="absolute inset-y-0 left-0 bg-accent" style={{ width: `${(n / Math.max(1e-9, metric === "cost" ? total.cost : total.tokens)) * 100}%` }} aria-hidden />
                    <span className="relative"><AgentAvatar agent={a} size={24} /></span>
                    <span className="relative min-w-0 flex-1 truncate font-medium">{a.name}</span>
                    <span className="relative shrink-0 font-medium tabular-nums">{fmt(n)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className={cn("text-ui text-ink-3")}>{t("Rien sur cette période.")}</p>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
