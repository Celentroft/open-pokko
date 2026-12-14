"use client";

import { useState } from "react";
import NumberFlow from "@number-flow/react";
import { AgentAvatar } from "@/components/agents/agent-avatar";
import { SectionTitle } from "@/components/ui/page";
import { Segmented } from "@/components/ui/segmented";
import { useTooltip } from "@/components/ui/chart-tip";
import { compact, integer, shortDate } from "@/lib/format";
import { KINDS, computeStats, dayKey, tokenLabel, tokenStats } from "@/lib/stats";
import { t } from "@/lib/i18n";

function Cards({ items }: { items?: any }) {
  return (
    <div className="grid grid-cols-2 gap-px overflow-hidden rounded-card border border-border bg-border sm:grid-cols-4">
      {items.map(([label, value]) => (
        <div key={label} className="bg-background px-4 py-3.5">
          <div className="text-heading font-semibold tabular-nums">
            {value >= 10000 ? <NumberFlow value={value} locales="fr-FR" format={{ notation: "compact", maximumFractionDigits: 1 }} /> : <NumberFlow value={value} locales="fr-FR" />}
          </div>
          <div className="mt-0.5 text-caption text-muted-foreground">{label}</div>
        </div>
      ))}
    </div>
  );
}

// Liste avec barre de proportion derrière chaque ligne.
function Shares({ rows, total, empty }: { rows?: any; total?: any; empty?: any }) {
  if (!rows.length) return <p className="py-3 text-ui text-muted-foreground">{empty}</p>;
  return (
    <ul className="flex flex-col gap-1">
      {rows.map(({ key, label, value, lead }) => (
        <li key={key} className="relative flex h-9 items-center gap-2.5 overflow-hidden rounded-control px-2.5 text-ui">
          <span className="absolute inset-y-0 left-0 bg-accent" style={{ width: `${(value / Math.max(1, total)) * 100}%` }} aria-hidden />
          {lead && <span className="relative">{lead}</span>}
          <span className="relative min-w-0 flex-1 truncate">{label}</span>
          <span className="relative shrink-0 font-medium tabular-nums">{compact(value)}</span>
          <span className="relative w-10 shrink-0 text-right text-caption tabular-nums text-ink-3">{Math.round((value / Math.max(1, total)) * 100)} %</span>
        </li>
      ))}
    </ul>
  );
}

export function UsagePanel({ data }: { data?: any }) {
  const [days, setDays] = useState(7);
  const tooltip = useTooltip();
  const dates = Array.from({ length: days }, (_, i) => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() - (days - 1 - i));
    return d;
  });
  const period = data.log.filter((e) => e.time >= dates[0].getTime());
  const tokens = tokenStats(period, data.user.createdAt);
  const actions = computeStats(period, data.user.createdAt);
  const peak = Math.max(0, ...dates.map((d) => tokens.byDay[dayKey(d)] ?? 0));
  // Échelle arrondie pour l'axe.
  const step = peak ? 10 ** Math.floor(Math.log10(peak)) : 1;
  const max = peak ? Math.ceil(peak / step) * step : 1;
  const models = (Object.entries(tokens.byModel) as [string, number][]).sort((a, b) => b[1] - a[1]);
  const agents = data.agents.map((a) => [a, tokens.byAgent[a.id] ?? 0]).filter(([, n]) => n).sort((a, b) => b[1] - a[1]);

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-4">
        <Segmented label={t("Période")} size="sm" value={days} onChange={setDays} options={[{ id: 7, label: t("7 jours") }, { id: 30, label: t("30 jours") }]} className="self-start" />
        <Cards items={[["Tokens", tokens.total], [t("Entrée"), tokens.input], [t("Sortie"), tokens.output], [t("Appels à l’IA"), tokens.calls]]} />
      </div>

      <section>
        <SectionTitle>{t("Tokens par jour")}</SectionTitle>
        <div ref={tooltip.box} className="relative flex gap-2">
          <div className="flex h-36 flex-col justify-between text-right text-[10px] tabular-nums text-ink-3" aria-hidden>
            <span className="-translate-y-1/2">{compact(max)}</span>
            <span className="-translate-y-1/2">{compact(max / 2)}</span>
            <span className="translate-y-1/2">0</span>
          </div>
          <div className="relative flex h-36 flex-1 items-end gap-[3px] border-b border-border-strong">
            <span className="pointer-events-none absolute inset-x-0 top-0 border-t border-dashed border-border" aria-hidden />
            <span className="pointer-events-none absolute inset-x-0 top-1/2 border-t border-dashed border-border" aria-hidden />
            {dates.map((d) => {
              const count = tokens.byDay[dayKey(d)] ?? 0;
              return (
                <div
                  key={d.getTime()}
                  {...tooltip.bind(tokenLabel(count, d))}
                  role="img"
                  aria-label={tokenLabel(count, d)}
                  tabIndex={0}
                  className="group relative flex h-full flex-1 items-end justify-center rounded-t-[3px] outline-none hover:bg-accent/60 focus-visible:bg-accent/60"
                >
                  <div className="w-full max-w-7 rounded-t-[3px] bg-brand transition-opacity group-hover:opacity-85" style={{ height: `${(count / max) * 100}%`, minHeight: count ? 2 : 0 }} />
                </div>
              );
            })}
          </div>
          {tooltip.node}
        </div>
        <div className="ml-8 mt-1.5 flex justify-between text-[11px] text-ink-3">
          <span>{shortDate(dates[0])}</span>
          <span>{t("Aujourd’hui")}</span>
        </div>
      </section>

      <div className="grid gap-8 sm:grid-cols-2">
        <section>
          <SectionTitle>{t("Par modèle")}</SectionTitle>
          <Shares total={tokens.total} empty={t("Rien sur cette période.")} rows={models.map(([model, n]) => ({ key: model, label: model, value: n }))} />
        </section>
        <section>
          <SectionTitle>{t("Par Pok")}</SectionTitle>
          <Shares
            total={tokens.total}
            empty={t("Aucun Pok n’a consommé de tokens sur cette période.")}
            rows={agents.map(([a, n]) => ({ key: a.id, label: a.name, value: n, lead: <AgentAvatar agent={a} size={20} /> }))}
          />
        </section>
      </div>

      <section>
        <SectionTitle>{t("Activité")}</SectionTitle>
        <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-card border border-border bg-border sm:grid-cols-3">
          {Object.entries(KINDS).map(([kind, k]) => (
            <div key={kind} className="flex flex-col-reverse bg-background px-4 py-3">
              <dt className="mt-0.5 text-caption text-muted-foreground">{k.label}</dt>
              <dd className="flex items-center gap-2 text-title font-semibold tabular-nums">
                <span className="size-2 rounded-full" style={{ background: k.color }} />
                {integer(actions.byKind[kind])}
              </dd>
            </div>
          ))}
        </dl>
        <p className="mt-4 text-caption text-muted-foreground">{t("Les tokens sont ceux que renvoie ton fournisseur IA. S’il n’en envoie pas, rien n’est compté.")}</p>
      </section>
    </div>
  );
}
