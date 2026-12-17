"use client";

import { ArrowDownRight, ArrowUpRight } from "lucide-react";
import { language, t } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { useTween } from "@/lib/use-tween";

export type Kpi = { label: string; value: string | number; delta?: number; good?: "up" | "down"; trend?: number[] };

const W = 96;
const H = 28;

// La petite courbe d'évolution, qui se dessine à l'arrivée.
function Sparkline({ values, color }: { values: number[]; color: string }) {
  const low = Math.min(...values);
  const span = Math.max(...values) - low || 1;
  const point = (v: number, i: number) => `${((i / (values.length - 1)) * (W - 4) + 2).toFixed(1)},${(H - 3 - ((v - low) / span) * (H - 6)).toFixed(1)}`;
  return (
    <svg width={W} height={H} aria-hidden className="shrink-0">
      <path d={values.map((v, i) => `${i ? "L" : "M"}${point(v, i)}`).join("")} pathLength={1} fill="none" stroke={color} strokeWidth={1.75} strokeLinejoin="round" strokeLinecap="round" className="chart-draw" />
    </svg>
  );
}

// Un ou plusieurs chiffres clés : la valeur, son évolution (vert si c'est bon signe, rouge sinon) et sa courbe.
// Un chiffre qui monte depuis zéro en arrivant, avec autant de décimales que le vrai.
function Rising({ value }: { value: number }) {
  const shown = useTween(value, 900, 0);
  const decimals = Math.min(2, (String(value).split(".")[1] ?? "").length);
  return <>{shown.toLocaleString(language(), { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}</>;
}

export function KpiCards({ items }: { items: Kpi[] }) {
  return (
    <div className="my-1.5 grid w-full gap-2" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(11rem, 1fr))", animation: "fade-up 320ms var(--ease-out) both" }}>
      {items.map((k, i) => {
        const better = k.delta === undefined || k.delta === 0 ? null : (k.delta > 0) === (k.good !== "down");
        const color = better === null ? "var(--ink-3)" : better ? "var(--success)" : "var(--destructive)";
        return (
          <div key={i} className="card-rise flex items-end justify-between gap-2 rounded-card border border-border bg-surface p-3.5 transition-[border-color,transform] hover:-translate-y-0.5 hover:border-border-strong" style={{ animationDelay: `${i * 70}ms` }}>
            <div className="min-w-0">
              <p className="truncate text-caption text-ink-3">{k.label}</p>
              <p className="mt-0.5 truncate text-heading font-semibold tabular-nums">{typeof k.value === "number" ? <Rising value={k.value} /> : k.value}</p>
              {k.delta !== undefined && (
                <p className={cn("mt-0.5 flex items-center gap-0.5 text-caption font-medium tabular-nums")} style={{ color }}>
                  {k.delta > 0 ? <ArrowUpRight size={13} aria-hidden /> : k.delta < 0 ? <ArrowDownRight size={13} aria-hidden /> : null}
                  {k.delta > 0 ? "+" : ""}{k.delta.toLocaleString(language(), { maximumFractionDigits: 1 })} %
                  <span className="sr-only">{better === null ? "" : better ? t("bon signe") : t("mauvais signe")}</span>
                </p>
              )}
            </div>
            {k.trend && k.trend.length > 1 && <Sparkline values={k.trend} color={better === false ? "var(--destructive)" : "var(--chart-1)"} />}
          </div>
        );
      })}
    </div>
  );
}
