"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowDownRight, ArrowUpRight, ChartArea, ChartColumn, ChartLine, Table2, ZoomOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tip } from "@/components/ui/tip";
import { cn } from "@/lib/utils";
import { language, t } from "@/lib/i18n";
import { useTween } from "@/lib/use-tween";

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
  const { title, labels, series, unit } = chart;
  // On passe des barres à la courbe (ou aux aires) d'un clic ; un anneau reste un anneau.
  const [type, setType] = useState(chart.type);
  const shapes = chart.type === "pie" ? [] : chart.type === "area" ? (["area", "line", "bars"] as const) : (["bars", "line"] as const);
  const drawn = { ...chart, type };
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
        <div className="-mr-1.5 -mt-1.5 flex items-center gap-0.5">
          {!table && shapes.length > 1 && (
            <div className="mr-1 flex rounded-control bg-muted p-0.5" role="radiogroup" aria-label={t("Type de graphique")}>
              {shapes.map((shape) => {
                const Icon = shape === "bars" ? ChartColumn : shape === "line" ? ChartLine : ChartArea;
                const name = shape === "bars" ? t("Barres") : shape === "line" ? t("Courbe") : t("Aires");
                return (
                  <Tip key={shape} label={name}>
                    <button type="button" role="radio" aria-checked={type === shape} aria-label={name} onClick={() => setType(shape)} className={cn("tap grid size-7 touch:w-9 place-items-center rounded-[7px] transition-[background-color,color,transform] active:scale-90", type === shape ? "bg-surface text-foreground shadow-sm" : "text-ink-3 hover:text-foreground")}>
                      <Icon size={15} />
                    </button>
                  </Tip>
                );
              })}
            </div>
          )}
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
              <button type="button" aria-pressed={!hidden.includes(i)} onClick={() => toggle(i)} className={cn("tap flex items-center gap-1.5 rounded-control px-1.5 py-0.5 text-caption transition-opacity hover:bg-muted", hidden.includes(i) ? "text-ink-3 line-through opacity-60" : "text-muted-foreground")}>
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
        <Donut chart={drawn} hidden={hidden} toggle={toggle} full={full} />
      ) : (
        <Plot chart={drawn} hidden={hidden} range={range} setRange={setRange} full={full} />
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

  // Au doigt, la valeur reste affichée une fois le doigt levé : toucher ailleurs l'efface.
  const reading = hover !== null;
  useEffect(() => {
    if (!reading) return;
    const away = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setAt(null); };
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [reading]);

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
  const replay = `${type}|${hidden.join(",")}|${from}|${labels.length}`;
  const zoomable = chart.labels.length > 4;

  const index = (e: React.PointerEvent) => clamp(Math.floor((e.clientX - e.currentTarget.getBoundingClientRect().left - left) / band), 0, labels.length - 1);
  const stop = () => setDrag(null);
  const finish = () => {
    if (drag && drag[0] !== drag[1]) setRange([from + Math.min(...drag), from + Math.max(...drag)]);
    stop();
  };
  const sweep = drag && [Math.min(...drag), Math.max(...drag)];
  const total = at !== null && stacked && shown.length > 1 ? tops.at(-1)![at] : null;

  // Le grand chiffre du haut : la valeur survolée, sinon la dernière (courbe) ou la plus haute (barres).
  const one = shown.length === 1 || (stacked && shown.length > 1);
  const line = shown.length === 1 ? shown[0].values : stacked ? tops.at(-1) : [];
  const peak = line.length ? line.indexOf(Math.max(...line)) : 0;
  const pointAt = at ?? (type === "bars" ? peak : line.length - 1);
  const value = line[pointAt] ?? 0;
  // L'écart : avec le point d'avant au survol, depuis le début sinon.
  const ref = at !== null ? line[pointAt - 1] : type === "bars" ? undefined : line[0];
  const change = ref ? ((value - ref) / Math.abs(ref)) * 100 : null;
  const heroValue = useTween(value);

  return (
    <div ref={box} className="relative mt-2" onPointerLeave={(e) => { if (e.pointerType === "mouse") setAt(null); stop(); }}>
      {one && line.length > 0 && (
        <div className="mb-1 flex flex-wrap items-baseline gap-x-2.5">
          <span className="text-title font-semibold tabular-nums">{full(Number(heroValue.toPrecision(12)) === value ? value : Math.round(heroValue * 100) / 100)}</span>
          {change !== null && Number.isFinite(change) && (
            <span className={cn("inline-flex items-center gap-0.5 text-caption font-medium tabular-nums", change >= 0 ? "text-success" : "text-destructive")}>
              {change >= 0 ? <ArrowUpRight size={13} aria-hidden /> : <ArrowDownRight size={13} aria-hidden />}
              {change > 0 ? "+" : ""}{change.toLocaleString(language(), { maximumFractionDigits: 1 })} %
            </span>
          )}
          <span key={pointAt} className="min-w-0 truncate text-caption text-ink-3" style={{ animation: "fade-up 200ms var(--ease-out) both" }}>
            {at !== null ? labels[at] : type === "bars" ? t("Le plus haut · {0}", labels[peak]) : t("{0} → {1}", labels[0], labels.at(-1))}
          </span>
        </div>
      )}
      <svg
        width={width}
        height={HEIGHT}
        role="img"
        aria-label={title}
        className="block select-none"
        style={{ touchAction: "pan-y" }}
        onPointerDown={(e) => {
          // Au doigt, glisser lit les valeurs ; à la souris, glisser zoome.
          if (e.pointerType !== "mouse") setAt(index(e));
          else if (zoomable && e.button === 0) setDrag([index(e), index(e)]);
        }}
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
        {/* La colonne survolée, en léger fond. */}
        {at !== null && !drag && <rect x={left + at * band} y={TOP} width={band} height={HEIGHT - TOP - BOTTOM} rx={6} fill="var(--muted)" opacity={0.55} />}
        <g key={replay}>
          {type === "line" && shown.length === 1 && (
            <>
              <defs>
                <linearGradient id={`fill-${replay}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" stopColor={COLORS[shown[0].color]} stopOpacity={0.28} />
                  <stop offset="1" stopColor={COLORS[shown[0].color]} stopOpacity={0} />
                </linearGradient>
              </defs>
              <path d={`${shown[0].values.map((v, i) => `${i ? "L" : "M"}${x(i)},${y(v)}`).join("")}L${x(labels.length - 1)},${HEIGHT - BOTTOM}L${x(0)},${HEIGHT - BOTTOM}Z`} fill={`url(#fill-${replay})`} className="wx-fade" />
            </>
          )}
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
        {type !== "bars" && shown.map((s, n) => <circle key={s.color} cx={x(at ?? labels.length - 1)} cy={y(stacked ? tops[n][at ?? labels.length - 1] : s.values[at ?? labels.length - 1])} r={at === null ? 4 : 5.5} fill={COLORS[s.color]} stroke="var(--surface)" strokeWidth={2} style={{ transition: "r 150ms, cx 120ms var(--ease-out), cy 120ms var(--ease-out)" }} />)}
        {sweep && <rect x={left + sweep[0] * band} y={TOP} width={(sweep[1] - sweep[0] + 1) * band} height={HEIGHT - TOP - BOTTOM} fill="var(--brand)" opacity={0.14} stroke="var(--brand)" strokeOpacity={0.5} />}
        {/* Pour le clavier : chaque colonne reçoit le focus et se lit à voix haute. */}
        {labels.map((label, i) => (
          <rect key={i} x={left + i * band} y={0} width={band} height={HEIGHT} fill="transparent" tabIndex={0} aria-label={`${label} : ${shown.map((s) => `${series[s.color].name} ${full(s.values[i])}`).join(", ")}`} onFocus={() => setAt(i)} onBlur={() => setAt(null)} className="outline-none" />
        ))}
      </svg>
      {zoomable && !range && <p className="mt-0.5 text-micro text-ink-3"><span className="touch:hidden">{t("Glisse sur le graphique pour zoomer")}</span><span className="mouse:hidden">{t("Glisse le doigt pour lire les valeurs")}</span></p>}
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
    <div className="mt-2 flex flex-wrap items-center justify-center gap-x-8 gap-y-3" onPointerLeave={(e) => e.pointerType === "mouse" && setAt(null)}>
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
          <span className="text-title font-semibold tabular-nums"><Tweened value={at === null ? total : values[at]} full={full} /></span>
          {at !== null && <span className="text-caption text-muted-foreground tabular-nums">{percent(values[at])}</span>}
        </div>
      </div>
      <ul className="min-w-44 max-w-full flex-1 sm:max-w-72">
        {labels.map((label, i) => (
          <li key={i}>
            <button type="button" aria-pressed={!hidden.includes(i)} onClick={() => toggle(i)} onPointerEnter={() => !hidden.includes(i) && setAt(i)} className={cn("flex w-full items-center gap-2 rounded-control px-1.5 py-1 touch:py-2 text-left text-caption transition-opacity hover:bg-muted", hidden.includes(i) && "line-through opacity-50")}>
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

// Un chiffre qui glisse vers le suivant (le centre de l'anneau).
function Tweened({ value, full }: { value: number; full: (n: number) => string }) {
  const shown = useTween(value);
  return <>{full(Math.abs(shown - value) < 1e-9 ? value : Math.round(shown * 100) / 100)}</>;
}
