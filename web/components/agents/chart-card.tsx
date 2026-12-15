"use client";

import { useEffect, useRef, useState } from "react";
import { ChartColumn, Table2, ZoomOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tip } from "@/components/ui/tip";
import { cn } from "@/lib/utils";
import { language, t } from "@/lib/i18n";

type Chart = { title: string; type: "bars" | "line" | "area" | "pie"; labels: string[]; series: { name: string; values: number[] }[]; unit: string };

const COLORS = ["var(--chart-1)", "var(--chart-2)", "var(--chart-3)", "var(--chart-4)", "var(--chart-5)", "var(--chart-6)"];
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

// Un secteur d'anneau, de l'angle a0 à a1 (en radians, depuis le haut, dans le sens des aiguilles).
function slice(cx: number, cy: number, inner: number, outer: number, a0: number, a1: number) {
  const at = (r: number, a: number) => `${cx + r * Math.sin(a)},${cy - r * Math.cos(a)}`;
  const large = a1 - a0 > Math.PI ? 1 : 0;
  return `M${at(outer, a0)}A${outer},${outer} 0 ${large} 1 ${at(outer, a1)}L${at(inner, a1)}A${inner},${inner} 0 ${large} 0 ${at(inner, a0)}Z`;
}

const clamp = (n: number, low: number, high: number) => Math.max(low, Math.min(high, n));

// Un graphique demandé par un Pok : barres, courbes, aires empilées ou anneau. On masque une série en cliquant
// sa légende, on zoome en glissant sur le graphique, et les chiffres sont au survol ou en tableau.
export function ChartCard({ chart }: { chart: Chart }) {
  const { title, type, labels, series, unit } = chart;
  const [table, setTable] = useState(false);
  const [hidden, setHidden] = useState<number[]>([]);
  const [range, setRange] = useState<[number, number] | null>(null);
  const full = (n: number) => `${n.toLocaleString(language(), { maximumFractionDigits: 2 })}${unit ? ` ${unit}` : ""}`;
  const pie = type === "pie";
  // Le tableau et la légende parlent des parts pour un anneau, des séries sinon.
  const items = pie ? labels : series.map((s) => s.name);
  const toggle = (i: number) => setHidden((h) => (h.includes(i) ? h.filter((x) => x !== i) : h.length < items.length - 1 ? [...h, i] : h));
  const legend = pie ? false : series.length > 1;

  return (
    <figure className="my-1.5 w-full rounded-card border border-border bg-surface p-4" style={{ animation: "fade-up 320ms var(--ease-out) both" }}>
      <div className="flex items-start justify-between gap-3">
        <figcaption className="text-ui font-semibold">{title}</figcaption>
        <div className="-mr-1.5 -mt-1.5 flex gap-0.5">
          {range && !table && (
            <Tip label={t("Tout afficher")}>
              <Button variant="ghost" icon aria-label={t("Tout afficher")} onClick={() => setRange(null)} className="size-8"><ZoomOut size={16} /></Button>
            </Tip>
          )}
          <Tip label={table ? t("Voir le graphique") : t("Voir les chiffres")}>
            <Button variant="ghost" icon aria-label={table ? t("Voir le graphique") : t("Voir les chiffres")} onClick={() => setTable(!table)} className="size-8">{table ? <ChartColumn size={16} /> : <Table2 size={16} />}</Button>
          </Tip>
        </div>
      </div>
      {legend && !table && (
        <ul className="mt-1 flex flex-wrap gap-x-1 gap-y-0.5">
          {series.map((s, i) => (
            <li key={i}>
              <button type="button" aria-pressed={!hidden.includes(i)} onClick={() => toggle(i)} className={cn("flex items-center gap-1.5 rounded-control px-1.5 py-0.5 text-caption transition-opacity hover:bg-muted", hidden.includes(i) ? "text-ink-3 line-through opacity-60" : "text-muted-foreground")}>
                <span className="size-2.5 rounded-[3px]" style={{ background: COLORS[i] }} aria-hidden /> {s.name}
              </button>
            </li>
          ))}
        </ul>
      )}
      {table ? (
        <div className="markdown mt-2 max-h-72 overflow-auto">
          <table>
            <thead><tr><th />{series.map((s, i) => <th key={i}>{s.name}</th>)}</tr></thead>
            <tbody>{labels.map((label, i) => <tr key={i}><td>{label}</td>{series.map((s, n) => <td key={n}>{full(s.values[i])}</td>)}</tr>)}</tbody>
          </table>
        </div>
      ) : pie ? (
        <Donut chart={chart} hidden={hidden} toggle={toggle} full={full} />
      ) : (
        <Plot chart={chart} hidden={hidden} range={range} setRange={setRange} full={full} />
      )}
    </figure>
  );
}

type Shared = { chart: Chart; hidden: number[]; full: (n: number) => string };

// Barres, courbes et aires empilées.
function Plot({ chart, hidden, range, setRange, full }: Shared & { range: [number, number] | null; setRange: (r: [number, number] | null) => void }) {
  const { title, type, series, unit } = chart;
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(560);
  const [hover, setAt] = useState<number | null>(null);
  const [drag, setDrag] = useState<[number, number] | null>(null);
  useEffect(() => {
    if (!box.current) return;
    const watch = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    watch.observe(box.current);
    return () => watch.disconnect();
  }, []);

  const from = range ? range[0] : 0;
  const labels = chart.labels.slice(from, range ? range[1] + 1 : undefined);
  // Le curseur peut venir d'avant un zoom : on ne le garde que s'il tombe encore sur une colonne.
  const at = hover !== null && hover < labels.length ? hover : null;
  const shown = series.map((s, i) => ({ ...s, color: i, values: s.values.slice(from, from + labels.length) })).filter((s) => !hidden.includes(s.color));
  const stacked = type === "area";
  // Aires : chaque série s'empile sur les précédentes.
  const tops = shown.map((_, n) => labels.map((_, i) => shown.slice(0, n + 1).reduce((sum, s) => sum + s.values[i], 0)));
  const scale = ticks(stacked ? tops.flat() : shown.flatMap((s) => s.values), type !== "line");
  const big = Math.max(...scale.map(Math.abs)) >= 10_000;
  const short = (n: number) => n.toLocaleString(language(), big ? { notation: "compact", maximumFractionDigits: 1 } : { maximumFractionDigits: 4 });
  const left = Math.max(...scale.map((n) => short(n).length)) * 7 + 10;
  const plot = Math.max(80, width - left - 8);
  const band = plot / labels.length;
  const y = (n: number) => TOP + ((scale.at(-1) - n) / (scale.at(-1) - scale[0])) * (HEIGHT - TOP - BOTTOM);
  const x = (i: number) => left + (i + 0.5) * band;
  const base = y(Math.max(scale[0], Math.min(0, scale.at(-1))));
  const thick = Math.max(1, Math.min(24, (band * 0.72 - 2 * (shown.length - 1)) / shown.length));
  const group = thick * shown.length + 2 * (shown.length - 1);
  // Autant d'étiquettes que la largeur en laisse lire.
  const longest = Math.max(...labels.map((l) => Math.min(14, l.length))) * 6.6 + 12;
  const every = Math.ceil(longest / band);
  const cut = (label: string) => {
    const room = Math.floor((band * every - 6) / 6.6);
    return label.length > room ? `${label.slice(0, Math.max(1, room - 1))}…` : label;
  };
  // Une seule série de quelques barres : sa valeur s'écrit dessus.
  const direct = type === "bars" && shown.length === 1 && band > Math.max(...shown[0].values.map((v) => short(v).length)) * 7 + 4;
  // Le dessin se rejoue quand ce qu'il montre change (série masquée, zoom), pas au survol.
  const replay = `${hidden.join(",")}|${from}|${labels.length}`;
  const zoomable = chart.labels.length > 4;

  const index = (e: React.PointerEvent) => clamp(Math.floor((e.clientX - e.currentTarget.getBoundingClientRect().left - left) / band), 0, labels.length - 1);
  const stop = () => setDrag(null);
  const finish = () => {
    if (drag && drag[0] !== drag[1]) setRange([from + Math.min(...drag), from + Math.max(...drag)]);
    stop();
  };
  const sweep = drag && [Math.min(...drag), Math.max(...drag)];
  const total = at !== null && stacked && shown.length > 1 ? tops.at(-1)![at] : null;

  return (
    <div ref={box} className="relative mt-2" onPointerLeave={() => { setAt(null); stop(); }}>
      <svg
        width={width}
        height={HEIGHT}
        role="img"
        aria-label={title}
        className="block select-none"
        style={{ touchAction: "pan-y" }}
        onPointerDown={zoomable ? (e) => { if (e.button === 0) setDrag([index(e), index(e)]); } : undefined}
        onPointerMove={(e) => { const i = index(e); setAt(i); if (drag) setDrag([drag[0], i]); }}
        onPointerUp={finish}
        onPointerCancel={stop}
        onDoubleClick={() => setRange(null)}
      >
        {scale.map((n) => (
          <g key={n}>
            <line x1={left} x2={left + plot} y1={y(n)} y2={y(n)} stroke="var(--border)" />
            <text x={left - 8} y={y(n) + 4} textAnchor="end" fontSize={11} fill="var(--ink-3)" className="tabular-nums">{short(n)}</text>
          </g>
        ))}
        {labels.map((label, i) => i % every === 0 && <text key={i} x={x(i)} y={HEIGHT - 8} textAnchor="middle" fontSize={11} fill="var(--ink-3)">{cut(label)}</text>)}
        <g key={replay}>
          {type === "bars" && shown.map((s, n) => s.values.map((v, i) => (
            <path key={`${s.color}-${i}`} d={bar(x(i) - group / 2 + n * (thick + 2), thick, base, y(v))} fill={COLORS[s.color]} opacity={at === null || at === i ? 1 : 0.45} className="chart-grow" style={{ transformOrigin: `0px ${base}px`, animationDelay: `${Math.min(i * 22, 400)}ms` }} />
          )))}
          {type === "line" && shown.map((s) => (
            <path key={s.color} d={s.values.map((v, i) => `${i ? "L" : "M"}${x(i)},${y(v)}`).join("")} pathLength={1} fill="none" stroke={COLORS[s.color]} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" className="chart-draw" />
          ))}
          {stacked && (
            <g className="chart-grow" style={{ transformOrigin: `0px ${base}px` }}>
              {shown.map((s, n) => {
                const edge = tops[n].map((v, i) => `${i ? "L" : "M"}${x(i)},${y(v)}`).join("");
                const below = n ? tops[n - 1].map((v, i) => `L${x(i)},${y(v)}`).reverse().join("") : `L${x(labels.length - 1)},${base}L${x(0)},${base}`;
                return (
                  <g key={s.color}>
                    <path d={`${edge}${below}Z`} fill={COLORS[s.color]} opacity={0.78} stroke="var(--surface)" strokeWidth={1.5} strokeLinejoin="round" />
                    <path d={edge} fill="none" stroke={COLORS[s.color]} strokeWidth={2} strokeLinejoin="round" />
                  </g>
                );
              })}
            </g>
          )}
        </g>
        {type !== "line" && <line x1={left} x2={left + plot} y1={base} y2={base} stroke="var(--border-strong)" />}
        {direct && shown[0].values.map((v, i) => <text key={i} x={x(i)} y={y(v) + (v < 0 ? 14 : -6)} textAnchor="middle" fontSize={11} fontWeight={500} fill="var(--foreground)" className="tabular-nums">{short(v)}</text>)}
        {type !== "bars" && at !== null && <line x1={x(at)} x2={x(at)} y1={TOP} y2={HEIGHT - BOTTOM} stroke="var(--border-strong)" />}
        {type !== "bars" && shown.map((s, n) => <circle key={s.color} cx={x(at ?? labels.length - 1)} cy={y(stacked ? tops[n][at ?? labels.length - 1] : s.values[at ?? labels.length - 1])} r={4} fill={COLORS[s.color]} stroke="var(--surface)" strokeWidth={2} />)}
        {sweep && <rect x={left + sweep[0] * band} y={TOP} width={(sweep[1] - sweep[0] + 1) * band} height={HEIGHT - TOP - BOTTOM} fill="var(--brand)" opacity={0.14} stroke="var(--brand)" strokeOpacity={0.5} />}
        {/* Pour le clavier : chaque colonne reçoit le focus et se lit à voix haute. */}
        {labels.map((label, i) => (
          <rect key={i} x={left + i * band} y={0} width={band} height={HEIGHT} fill="transparent" tabIndex={0} aria-label={`${label} : ${shown.map((s) => `${series[s.color].name} ${full(s.values[i])}`).join(", ")}`} onFocus={() => setAt(i)} onBlur={() => setAt(null)} className="outline-none" />
        ))}
      </svg>
      {zoomable && !range && <p className="mt-0.5 text-micro text-ink-3">{t("Glisse sur le graphique pour zoomer")}</p>}
      {at !== null && !drag && (
        <div role="presentation" className="pointer-events-none absolute top-0 z-10 rounded-control bg-surface px-3 py-2 text-caption shadow-raised" style={x(at) > width / 2 ? { right: width - x(at) + 14 } : { left: x(at) + 14 }}>
          <p className="max-w-52 text-ink-3">{labels[at]}</p>
          {shown.map((s) => (
            <p key={s.color} className="mt-0.5 flex items-center gap-2 whitespace-nowrap">
              <span className="size-2 rounded-[2px]" style={{ background: COLORS[s.color] }} aria-hidden />
              <span className="font-medium tabular-nums">{full(s.values[at])}</span>
              {series.length > 1 && <span className="text-muted-foreground">{s.name}</span>}
            </p>
          ))}
          {total !== null && <p className="mt-1 border-t border-border pt-1 font-medium tabular-nums">{t("Total")} {full(total)}</p>}
        </div>
      )}
    </div>
  );
}

// Un anneau : chaque part se masque depuis la légende, et le centre dit ce qu'on survole.
function Donut({ chart, hidden, toggle, full }: Shared & { toggle: (i: number) => void }) {
  const { labels, series } = chart;
  const values = series[0].values;
  const [hover, setAt] = useState<number | null>(null);
  // Une part qu'on vient de masquer ne se survole plus.
  const at = hover !== null && !hidden.includes(hover) ? hover : null;
  const total = values.reduce((sum, v, i) => sum + (hidden.includes(i) ? 0 : v), 0);
  const percent = (v: number) => `${((v / total) * 100).toLocaleString(language(), { maximumFractionDigits: 1 })} %`;
  const SIZE = 200;
  const middle = SIZE / 2;
  let angle = 0;
  const parts = values.map((v, i) => {
    if (hidden.includes(i)) return null;
    const span = (v / total) * Math.PI * 2;
    const part = { i, a0: angle, a1: angle + span };
    angle += span;
    return part;
  });
  const visible = parts.filter(Boolean).length;
  const gap = visible > 1 ? 0.025 : 0;

  return (
    <div className="mt-2 flex flex-wrap items-center justify-center gap-x-8 gap-y-3" onPointerLeave={() => setAt(null)}>
      <div className="relative shrink-0" style={{ width: SIZE, height: SIZE }}>
        <svg width={SIZE} height={SIZE} role="img" aria-label={chart.title} key={hidden.join(",")}>
          {parts.map((p, n) => p && (
            <path
              key={p.i}
              d={slice(middle, middle, 60, at === p.i ? 96 : 92, p.a0 + gap, Math.max(p.a0 + gap + 0.001, Math.min(p.a1 - gap, p.a0 + Math.PI * 2 - 0.001)))}
              fill={COLORS[p.i % COLORS.length]}
              opacity={at === null || at === p.i ? 1 : 0.45}
              className="chart-pop outline-none"
              style={{ animationDelay: `${n * 70}ms`, transition: "opacity 120ms" }}
              tabIndex={0}
              aria-label={`${labels[p.i]} : ${full(values[p.i])}, ${percent(values[p.i])}`}
              onPointerEnter={() => setAt(p.i)}
              onFocus={() => setAt(p.i)}
              onBlur={() => setAt(null)}
            />
          ))}
        </svg>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-9 text-center">
          <span className="max-w-full truncate text-caption text-ink-3">{at === null ? t("Total") : labels[at]}</span>
          <span className="text-title font-semibold tabular-nums">{full(at === null ? total : values[at])}</span>
          {at !== null && <span className="text-caption text-muted-foreground tabular-nums">{percent(values[at])}</span>}
        </div>
      </div>
      <ul className="min-w-44 max-w-full flex-1 sm:max-w-72">
        {labels.map((label, i) => (
          <li key={i}>
            <button type="button" aria-pressed={!hidden.includes(i)} onClick={() => toggle(i)} onPointerEnter={() => !hidden.includes(i) && setAt(i)} className={cn("flex w-full items-center gap-2 rounded-control px-1.5 py-1 text-left text-caption transition-opacity hover:bg-muted", hidden.includes(i) && "line-through opacity-50")}>
              <span className="size-2.5 shrink-0 rounded-[3px]" style={{ background: COLORS[i % COLORS.length] }} aria-hidden />
              <span className="min-w-0 flex-1 truncate">{label}</span>
              <span className="tabular-nums text-muted-foreground">{hidden.includes(i) ? "" : percent(values[i])}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
