"use client";

import { useEffect, useRef, useState } from "react";
import { ChartColumn, Table2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tip } from "@/components/ui/tip";
import { language, t } from "@/lib/i18n";

type Chart = { title: string; type: "bars" | "line"; labels: string[]; series: { name: string; values: number[] }[]; unit: string };

const COLORS = ["var(--chart-1)", "var(--chart-2)", "var(--chart-3)", "var(--chart-4)"];
const HEIGHT = 210;
const TOP = 18;
const BOTTOM = 26;

// Des graduations rondes : 0, 20, 40… Les barres partent toujours de zéro ; une courbe, seulement si c'est proche.
function ticks(values: number[], zero: boolean) {
  let low = Math.min(...values);
  let high = Math.max(...values);
  if (zero || low > 0 && low < high * 0.5) low = Math.min(0, low);
  if (zero) high = Math.max(0, high);
  if (low === high) high = low + (Math.abs(low) || 1);
  const rough = (high - low) / 4;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 2.5, 5, 10].find((n) => n * power >= rough) * power;
  const first = Math.floor(low / step + 1e-9);
  const last = Math.ceil(high / step - 1e-9);
  return Array.from({ length: last - first + 1 }, (_, i) => Number(((first + i) * step).toPrecision(12)));
}

// Barre arrondie du côté de la valeur, droite sur la ligne de base.
function bar(x: number, width: number, base: number, end: number) {
  const r = Math.min(4, width / 2, Math.abs(end - base));
  const s = end < base ? 1 : -1;
  return `M${x},${base}V${end + s * r}Q${x},${end} ${x + r},${end}H${x + width - r}Q${x + width},${end} ${x + width},${end + s * r}V${base}Z`;
}

// Un graphique demandé par un Pok : barres ou courbes, avec les chiffres au survol ou en tableau.
export function ChartCard({ chart }: { chart: Chart }) {
  const { title, type, labels, series, unit } = chart;
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(560);
  const [at, setAt] = useState<number | null>(null);
  const [table, setTable] = useState(false);
  useEffect(() => {
    if (!box.current) return;
    const watch = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    watch.observe(box.current);
    return () => watch.disconnect();
  }, [table]);

  const full = (n: number) => `${n.toLocaleString(language(), { maximumFractionDigits: 2 })}${unit ? ` ${unit}` : ""}`;
  const scale = ticks(series.flatMap((s) => s.values), type === "bars");
  const big = Math.max(...scale.map(Math.abs)) >= 10_000;
  const short = (n: number) => n.toLocaleString(language(), big ? { notation: "compact", maximumFractionDigits: 1 } : { maximumFractionDigits: 4 });
  const left = Math.max(...scale.map((n) => short(n).length)) * 7 + 10;
  const plot = Math.max(80, width - left - 8);
  const band = plot / labels.length;
  const y = (n: number) => TOP + ((scale.at(-1) - n) / (scale.at(-1) - scale[0])) * (HEIGHT - TOP - BOTTOM);
  const x = (i: number) => left + (i + 0.5) * band;
  const base = y(Math.max(scale[0], Math.min(0, scale.at(-1))));
  const thick = Math.max(1, Math.min(24, (band * 0.72 - 2 * (series.length - 1)) / series.length));
  const group = thick * series.length + 2 * (series.length - 1);
  // Autant d'étiquettes que la largeur en laisse lire.
  const longest = Math.max(...labels.map((l) => Math.min(14, l.length))) * 6.6 + 12;
  const every = Math.ceil(longest / band);
  const cut = (label: string) => {
    const room = Math.floor((band * every - 6) / 6.6);
    return label.length > room ? `${label.slice(0, Math.max(1, room - 1))}…` : label;
  };
  // Une seule série de quelques barres : sa valeur s'écrit dessus.
  const direct = type === "bars" && series.length === 1 && band > Math.max(...series[0].values.map((v) => short(v).length)) * 7 + 4;

  return (
    <figure className="my-1.5 w-full rounded-card border border-border bg-surface p-4" style={{ animation: "fade-up 320ms var(--ease-out) both" }}>
      <div className="flex items-start justify-between gap-3">
        <figcaption className="text-ui font-semibold">{title}</figcaption>
        <Tip label={table ? t("Voir le graphique") : t("Voir les chiffres")}>
          <Button variant="ghost" icon aria-label={table ? t("Voir le graphique") : t("Voir les chiffres")} onClick={() => setTable(!table)} className="-mr-1.5 -mt-1.5 size-8">{table ? <ChartColumn size={16} /> : <Table2 size={16} />}</Button>
        </Tip>
      </div>
      {series.length > 1 && !table && (
        <ul className="mt-1 flex flex-wrap gap-x-4 gap-y-1">
          {series.map((s, i) => <li key={i} className="flex items-center gap-1.5 text-caption text-muted-foreground"><span className="size-2.5 rounded-[3px]" style={{ background: COLORS[i] }} aria-hidden /> {s.name}</li>)}
        </ul>
      )}
      {table ? (
        <div className="markdown mt-2 max-h-72 overflow-auto">
          <table>
            <thead><tr><th />{series.map((s, i) => <th key={i}>{s.name}</th>)}</tr></thead>
            <tbody>{labels.map((label, i) => <tr key={i}><td>{label}</td>{series.map((s, n) => <td key={n}>{full(s.values[i])}</td>)}</tr>)}</tbody>
          </table>
        </div>
      ) : (
        <div ref={box} className="relative mt-2" onPointerLeave={() => setAt(null)}>
          <svg width={width} height={HEIGHT} role="img" aria-label={title} className="block">
            {scale.map((n) => (
              <g key={n}>
                <line x1={left} x2={left + plot} y1={y(n)} y2={y(n)} stroke="var(--border)" />
                <text x={left - 8} y={y(n) + 4} textAnchor="end" fontSize={11} fill="var(--ink-3)" className="tabular-nums">{short(n)}</text>
              </g>
            ))}
            {labels.map((label, i) => i % every === 0 && <text key={i} x={x(i)} y={HEIGHT - 8} textAnchor="middle" fontSize={11} fill="var(--ink-3)">{cut(label)}</text>)}
            {type === "bars"
              ? series.map((s, n) => s.values.map((v, i) => <path key={`${n}-${i}`} d={bar(x(i) - group / 2 + n * (thick + 2), thick, base, y(v))} fill={COLORS[n]} opacity={at === null || at === i ? 1 : 0.45} />))
              : series.map((s, n) => <path key={n} d={s.values.map((v, i) => `${i ? "L" : "M"}${x(i)},${y(v)}`).join("")} fill="none" stroke={COLORS[n]} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />)}
            {type === "bars" && <line x1={left} x2={left + plot} y1={base} y2={base} stroke="var(--border-strong)" />}
            {direct && series[0].values.map((v, i) => <text key={i} x={x(i)} y={y(v) + (v < 0 ? 14 : -6)} textAnchor="middle" fontSize={11} fontWeight={500} fill="var(--foreground)" className="tabular-nums">{short(v)}</text>)}
            {type === "line" && at !== null && <line x1={x(at)} x2={x(at)} y1={TOP} y2={HEIGHT - BOTTOM} stroke="var(--border-strong)" />}
            {type === "line" && series.map((s, n) => <circle key={n} cx={x(at ?? labels.length - 1)} cy={y(s.values[at ?? labels.length - 1])} r={4} fill={COLORS[n]} stroke="var(--surface)" strokeWidth={2} />)}
            {/* Toute la colonne réagit, pas seulement la marque. */}
            {labels.map((label, i) => (
              <rect key={i} x={left + i * band} y={0} width={band} height={HEIGHT} fill="transparent" tabIndex={0} aria-label={`${label} : ${series.map((s) => `${s.name} ${full(s.values[i])}`).join(", ")}`} onPointerEnter={() => setAt(i)} onFocus={() => setAt(i)} onBlur={() => setAt(null)} className="outline-none" />
            ))}
          </svg>
          {at !== null && (
            <div role="presentation" className="pointer-events-none absolute top-0 z-10 rounded-control bg-surface px-3 py-2 text-caption shadow-raised" style={x(at) > width / 2 ? { right: width - x(at) + 14 } : { left: x(at) + 14 }}>
              <p className="max-w-52 text-ink-3">{labels[at]}</p>
              {series.map((s, n) => (
                <p key={n} className="mt-0.5 flex items-center gap-2 whitespace-nowrap">
                  <span className="size-2 rounded-[2px]" style={{ background: COLORS[n] }} aria-hidden />
                  <span className="font-medium tabular-nums">{full(s.values[at])}</span>
                  {series.length > 1 && <span className="text-muted-foreground">{s.name}</span>}
                </p>
              ))}
            </div>
          )}
        </div>
      )}
    </figure>
  );
}
