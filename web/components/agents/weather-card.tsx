"use client";

import { useEffect, useRef, useState } from "react";
import { Droplets, RotateCcw, Sunrise, Sunset, Wind } from "lucide-react";
import { language, t } from "@/lib/i18n";
import { cn } from "@/lib/utils";

// La carte de l'outil météo (lib/server/handy-tools.ts, view.weather) : maintenant, heure par heure, 7 jours.
// Les heures arrivent à l'heure locale de la ville (« 2026-12-18T14:00 ») : on les lit telles quelles, en UTC.

type Hour = { time: string; temp: number; code: number; rain: number | null; day: boolean };
type Day = { date: string; code: number; min: number; max: number; rain: number | null; sunrise?: string; sunset?: string; wind?: number; uv?: number };
export type Weather = { place: string; region?: string; now: { time: string; code: number; temp: number; feels: number; wind: number; humidity?: number; day: boolean }; hours: Hour[]; days: Day[] };

type Kind = "clear" | "partly" | "cloudy" | "fog" | "drizzle" | "rain" | "snow" | "storm";

// Codes météo de l'OMM.
function kindOf(code: number): Kind {
  if (code <= 0) return "clear";
  if (code <= 2) return "partly";
  if (code === 3) return "cloudy";
  if (code <= 48) return "fog";
  if (code <= 57) return "drizzle";
  if (code <= 67 || (code >= 80 && code <= 82)) return "rain";
  if (code <= 77 || code === 85 || code === 86) return "snow";
  return "storm";
}

function skyLabel(code: number) {
  if (code <= 0) return t("Ciel clair");
  if (code === 1) return t("Plutôt clair");
  if (code === 2) return t("Partiellement nuageux");
  if (code === 3) return t("Couvert");
  if (code <= 48) return t("Brouillard");
  if (code <= 57) return t("Bruine");
  if (code <= 67) return t("Pluie");
  if (code <= 77) return t("Neige");
  if (code <= 82) return t("Averses");
  if (code <= 86) return t("Averses de neige");
  return t("Orage");
}

const BACKGROUND: Record<string, string> = {
  "clear-day": "linear-gradient(160deg, #2563EB 0%, #3B82F6 45%, #7DB4F5 100%)",
  "clear-night": "linear-gradient(160deg, #0B1026 0%, #1E1B4B 55%, #312E81 100%)",
  "partly-day": "linear-gradient(160deg, #2F6FD6 0%, #5B8FD8 50%, #93B4DC 100%)",
  "partly-night": "linear-gradient(160deg, #0F172A 0%, #1E293B 55%, #334155 100%)",
  cloudy: "linear-gradient(160deg, #3F4A5A 0%, #56657A 55%, #7A889C 100%)",
  fog: "linear-gradient(160deg, #4B5563 0%, #6B7280 55%, #9CA3AF 100%)",
  rain: "linear-gradient(160deg, #1B2433 0%, #2B3A4F 55%, #44546B 100%)",
  snow: "linear-gradient(160deg, #475A72 0%, #6E829C 55%, #A3B3C7 100%)",
  storm: "linear-gradient(160deg, #15122B 0%, #2A2156 55%, #4A3A7A 100%)",
};

function backgroundOf(kind: Kind, day: boolean) {
  if (kind === "clear" || kind === "partly") return BACKGROUND[`${kind}-${day ? "day" : "night"}`];
  if (kind === "drizzle") return BACKGROUND.rain;
  return BACKGROUND[kind];
}

// Une couleur par température, du froid au chaud, pour les barres des jours.
const SCALE: [number, string][] = [[-10, "#A5B4FC"], [0, "#7DD3FC"], [8, "#5EEAD4"], [15, "#FDE047"], [22, "#FDBA74"], [30, "#F87171"]];
function tempColor(v: number) {
  if (v <= SCALE[0][0]) return SCALE[0][1];
  for (let i = 1; i < SCALE.length; i++) if (v <= SCALE[i][0]) return mix(SCALE[i - 1], SCALE[i], v);
  return SCALE.at(-1)[1];
}
function mix([a, ca]: [number, string], [b, cb]: [number, string], v: number) {
  const k = (v - a) / (b - a);
  const rgb = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
  const [x, y] = [rgb(ca), rgb(cb)];
  return `rgb(${x.map((n, i) => Math.round(n + (y[i] - n) * k)).join(" ")})`;
}

const deg = (v: number) => `${Math.round(v)}°`;
const locale = () => (language() === "fr" ? "fr-FR" : "en-US");
const utc = (time: string) => new Date(`${time.length === 10 ? `${time}T12:00` : time}:00Z`);
const hourLabel = (time: string) => (language() === "fr" ? `${utc(time).getUTCHours()} h` : utc(time).toLocaleTimeString(locale(), { hour: "numeric", timeZone: "UTC" }));
const clockLabel = (time: string) => utc(time).toLocaleTimeString(locale(), { hour: "2-digit", minute: "2-digit", timeZone: "UTC" });
function dayLabel(date: string, today: string) {
  if (date === today) return t("Aujourd’hui");
  if (utc(date).getTime() - utc(today).getTime() === 86_400_000) return t("Demain");
  const name = utc(date).toLocaleDateString(locale(), { weekday: "short", timeZone: "UTC" }).replace(/\.$/, "");
  return name.charAt(0).toUpperCase() + name.slice(1);
}

// ── Les icônes : des formes pleines, animées en grand ──

const CLOUD = "M13.5 37a8.5 8.5 0 0 1-1-16.9A11.5 11.5 0 0 1 34 17.6 9.7 9.7 0 0 1 35 37z";

function Sun({ cx, cy, r, live }: { cx: number; cy: number; r: number; live?: boolean }) {
  return (
    <g>
      <g className={live ? "wx-spin" : undefined} style={{ transformOrigin: `${cx}px ${cy}px` }}>
        {Array.from({ length: 8 }, (_, i) => (
          <rect key={i} x={cx - r * 0.13} y={cy - r * 1.75} width={r * 0.26} height={r * 0.5} rx={r * 0.13} fill="#FDE047" transform={`rotate(${i * 45} ${cx} ${cy})`} />
        ))}
      </g>
      <circle cx={cx} cy={cy} r={r} fill="#FDE047" />
    </g>
  );
}

const Moon = ({ cx, cy, r }: { cx: number; cy: number; r: number }) => (
  <path d={`M${cx + r * 0.35} ${cy - r}a${r} ${r} 0 1 0 ${r * 0.65} ${r * 1.45}A${r * 0.8} ${r * 0.8} 0 0 1 ${cx + r * 0.35} ${cy - r}z`} fill="#E0E7FF" />
);

export function SkyIcon({ code, day = true, size = 28, live = false }: { code: number; day?: boolean; size?: number; live?: boolean }) {
  const kind = kindOf(code);
  const cloud = (fill = "#fff", opacity = 1) => <path d={CLOUD} fill={fill} opacity={opacity} className={live ? "wx-drift" : undefined} />;
  return (
    <svg viewBox="0 0 48 48" width={size} height={size} aria-hidden className="shrink-0 overflow-visible">
      {kind === "clear" && (day ? <Sun cx={24} cy={24} r={10} live={live} /> : <Moon cx={22} cy={24} r={12} />)}
      {kind === "partly" && (
        <>
          {day ? <Sun cx={18} cy={17} r={8} live={live} /> : <Moon cx={17} cy={16} r={9} />}
          <path d="M17 39a7 7 0 0 1-.8-13.9A9.5 9.5 0 0 1 34.3 23a8 8 0 0 1 .7 16z" fill="#fff" className={live ? "wx-drift" : undefined} />
        </>
      )}
      {kind === "cloudy" && (
        <>
          <path d="M30 26a6 6 0 0 1-.6-12A8 8 0 0 1 44 15.7 6.5 6.5 0 0 1 44 26z" fill="#fff" opacity={0.55} />
          {cloud()}
        </>
      )}
      {kind === "fog" && (
        <g fill="#fff">
          {[16, 24, 32].map((y, i) => <rect key={y} x={i === 1 ? 6 : 10} y={y} width={i === 1 ? 36 : 30} height={4} rx={2} opacity={0.95 - i * 0.2} className={live ? "wx-drift" : undefined} style={{ animationDelay: `${i * -1.2}s` }} />)}
        </g>
      )}
      {(kind === "drizzle" || kind === "rain" || kind === "storm") && (
        <g stroke={kind === "storm" ? "#C4B5FD" : "#93C5FD"} strokeWidth={kind === "drizzle" ? 2.4 : 2.6} strokeLinecap="round">
          {[15, 23, 31].map((x, i) =>
            kind === "drizzle" ? (
              <line key={x} x1={x + 1} y1={41} x2={x} y2={42.5} className={live ? "wx-fall" : undefined} style={{ animationDelay: `${i * 0.33}s` }} />
            ) : (
              <line key={x} x1={x + 2} y1={39} x2={x - 0.5} y2={45} className={live ? "wx-fall" : undefined} style={{ animationDelay: `${i * 0.33}s` }} />
            ),
          )}
        </g>
      )}
      {kind === "snow" && (
        <g fill="#fff">
          {[15, 24, 33].map((x, i) => <circle key={x} cx={x} cy={42.5} r={2.8} className={live ? "wx-snow" : undefined} style={{ animationDelay: `${i * 0.6}s` }} />)}
        </g>
      )}
      {(kind === "drizzle" || kind === "rain" || kind === "snow") && cloud("#fff", 0.95)}
      {kind === "storm" && (
        <>
          {cloud("#CBD5E1")}
          <path d="M25 30h-5l3-8h6l-3 6h4l-8 12z" fill="#FDE047" className={live ? "wx-flash" : undefined} />
        </>
      )}
    </svg>
  );
}

// ── La carte ──

const COLUMN = 56;

// Un nombre qui glisse vers sa nouvelle valeur au lieu de sauter.
function useTween(value: number, ms = 450) {
  const [shown, setShown] = useState(value);
  const from = useRef(value);
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return setShown(value);
    const start = performance.now();
    const origin = from.current;
    let frame = 0;
    const step = (now: number) => {
      const k = Math.min(1, (now - start) / ms);
      const v = origin + (value - origin) * (1 - (1 - k) ** 3);
      from.current = v;
      setShown(v);
      if (k < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [value, ms]);
  return shown;
}

export function WeatherCard({ weather }: { weather: Weather }) {
  const [picked, setPicked] = useState(0);
  // L'heure regardée : survolée (aperçu) ou touchée (épinglée).
  const [hovered, setHovered] = useState<Hour | null>(null);
  const [pinned, setPinned] = useState<Hour | null>(null);
  const strip = useRef<HTMLDivElement>(null);
  const { now, days = [], hours = [] } = weather;
  const focus = hovered ?? pinned;
  const day = days[picked] ?? days[0];
  const today = (now?.time ?? day?.date ?? "").slice(0, 10);

  // Ce que montre l'en-tête : l'heure regardée, sinon le jour choisi, sinon maintenant.
  const head = focus
    ? { temp: focus.temp, code: focus.code, day: focus.day, when: `${dayLabel(focus.time.slice(0, 10), today)} · ${hourLabel(focus.time)}`, rain: focus.rain }
    : picked > 0 && day
      ? { temp: day.max, code: day.code, day: true, when: dayLabel(day.date, today), rain: day.rain }
      : now
        ? { temp: now.temp, code: now.code, day: now.day, when: null, rain: null }
        : null;
  const temp = useTween(head?.temp ?? 0);

  // Une molette verticale fait défiler les heures de côté.
  useEffect(() => {
    const el = strip.current;
    if (!el) return;
    const wheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaY) <= Math.abs(e.deltaX) || el.scrollWidth <= el.clientWidth) return;
      const end = e.deltaY > 0 ? el.scrollLeft + el.clientWidth >= el.scrollWidth - 1 : el.scrollLeft <= 0;
      if (end) return;
      e.preventDefault();
      el.scrollLeft += e.deltaY;
    };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  }, []);

  if (!now || !day || !head) return null;

  // Aujourd'hui : les 24 prochaines heures. Un autre jour : ce jour-là, de 0 h à 23 h.
  const start = picked === 0 ? hours.findIndex((h) => h.time.slice(0, 13) >= now.time.slice(0, 13)) : hours.findIndex((h) => h.time.startsWith(day.date));
  const shown = start < 0 ? [] : hours.slice(start, start + 24);
  // Le lever et le coucher du soleil, glissés à leur place.
  const marks = days.flatMap((d) => [d.sunrise && { time: d.sunrise, rise: true }, d.sunset && { time: d.sunset, rise: false }]).filter(Boolean) as { time: string; rise: boolean }[];
  const slots: ({ hour: Hour } | { mark: { time: string; rise: boolean } })[] = [];
  shown.forEach((hour, i) => {
    slots.push({ hour });
    const next = shown[i + 1]?.time;
    for (const mark of marks) if (mark.time > hour.time && (!next || mark.time < next) && (next || mark.time.slice(0, 13) === hour.time.slice(0, 13))) slots.push({ mark });
  });

  const temps = shown.map((h) => h.temp);
  const [low, high] = [Math.min(...temps), Math.max(...temps)];
  const y = (v: number) => (high === low ? 20 : 30 - ((v - low) / (high - low)) * 22);
  const points = slots.map((s, i) => ("hour" in s ? { x: i * COLUMN + COLUMN / 2, y: y(s.hour.temp), hour: s.hour } : null)).filter(Boolean);
  const curve = points.map((p, i) => (i ? `S${p.x - COLUMN / 2} ${p.y} ${p.x} ${p.y}` : `M${p.x} ${p.y}`)).join(" ");
  const area = points.length ? `${curve} L${points.at(-1).x} 36 L${points[0].x} 36 Z` : "";
  const focused = points.find((p) => p.hour.time === focus?.time);

  const weekLow = Math.min(...days.map((d) => d.min));
  const weekHigh = Math.max(...days.map((d) => d.max));
  const at = (v: number) => (weekHigh === weekLow ? 0 : ((v - weekLow) / (weekHigh - weekLow)) * 100);
  const backdrop = (code: number, isDay: boolean) => backgroundOf(kindOf(code), isDay);
  const current = backdrop(head.code, head.day);
  // Tous les fonds possibles, empilés : on passe de l'un à l'autre en fondu.
  const layers = [...new Set([backdrop(now.code, now.day), ...shown.map((h) => backdrop(h.code, h.day)), ...days.map((d) => backdrop(d.code, true))])];
  const kind = kindOf(head.code);

  const pick = (i: number) => {
    setPicked(i);
    setPinned(null);
    setHovered(null);
    strip.current?.scrollTo({ left: 0, behavior: "smooth" });
  };

  return (
    <section
      aria-label={t("Météo à {0}", weather.place)}
      className="relative my-1.5 w-full max-w-[30rem] overflow-hidden rounded-card text-white shadow-[0_10px_30px_-12px_rgb(0_0_0/0.45)]"
      style={{ animation: "fade-up 320ms var(--ease-out) both" }}
    >
      {layers.map((bg) => (
        <div key={bg} aria-hidden className="absolute inset-0 transition-opacity duration-700" style={{ background: bg, opacity: bg === current ? 1 : 0 }} />
      ))}
      {kind === "clear" && !head.day && <Stars />}
      {(kind === "rain" || kind === "drizzle" || kind === "storm") && <Rain heavy={kind !== "drizzle"} />}

      <header className="relative flex items-start justify-between gap-3 px-5 pt-4">
        <div className="min-w-0">
          <p className="truncate text-body font-semibold">{weather.place}</p>
          {weather.region && <p className="truncate text-caption text-white/65">{weather.region}</p>}
          <p className="mt-1 text-[3.25rem] font-extralight leading-none tracking-tight tabular-nums" aria-live="polite">{deg(temp)}</p>
          <p key={`${head.code}${head.when}`} className="mt-1.5 flex items-center gap-2 text-body font-medium" style={{ animation: "fade-up 260ms var(--ease-out) both" }}>
            {skyLabel(head.code)}
            {head.when && <span className="rounded-full bg-white/20 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide">{head.when}</span>}
          </p>
          <p className="text-caption text-white/75 tabular-nums">
            {focus
              ? [(focus.rain ?? 0) > 0 && t("Pluie {0} %", focus.rain), t("Maintenant {0}", deg(now.temp))].filter(Boolean).join(" · ")
              : picked > 0
                ? [t("Max {0}", deg(day.max)), t("Min {0}", deg(day.min)), (day.rain ?? 0) > 0 && t("Pluie {0} %", day.rain)].filter(Boolean).join(" · ")
                : `${t("Max {0}", deg(days[0].max))} · ${t("Min {0}", deg(days[0].min))} · ${t("Ressenti {0}", deg(now.feels))}`}
          </p>
        </div>
        <div className="flex flex-col items-end gap-2">
          <span key={`${head.code}${head.day}`} className="wx-in block transition-transform duration-300 hover:-rotate-6 hover:scale-110">
            <SkyIcon code={head.code} day={head.day} size={84} live />
          </span>
          {(pinned || picked > 0) && (
            <button
              type="button"
              onClick={() => pick(0)}
              className="inline-flex items-center gap-1 rounded-full bg-white/20 px-2.5 py-1 text-[11px] font-semibold transition-colors hover:bg-white/30 active:scale-95"
              style={{ animation: "fade-up 200ms var(--ease-out) both" }}
            >
              <RotateCcw size={11} aria-hidden /> {t("Maintenant")}
            </button>
          )}
        </div>
      </header>

      <div className="relative mx-3 mt-3 flex flex-wrap gap-x-4 gap-y-1 px-2 text-caption text-white/80 tabular-nums">
        <span className="inline-flex items-center gap-1"><Wind size={13} aria-hidden />{t("{0} km/h", Math.round(picked > 0 && day.wind != null ? day.wind : now.wind))}</span>
        {picked === 0 && now.humidity != null && <span className="inline-flex items-center gap-1"><Droplets size={13} aria-hidden />{t("Humidité {0} %", Math.round(now.humidity))}</span>}
        {day.sunrise && <span className="inline-flex items-center gap-1"><Sunrise size={13} aria-hidden />{clockLabel(day.sunrise)}</span>}
        {day.sunset && <span className="inline-flex items-center gap-1"><Sunset size={13} aria-hidden />{clockLabel(day.sunset)}</span>}
      </div>

      {slots.length > 0 && (
        <div className="relative mx-3 mt-3 rounded-[14px] bg-white/10 backdrop-blur-sm">
          <p className="px-3 pt-2.5 text-[11px] font-medium uppercase tracking-wide text-white/60">
            {picked === 0 ? t("Heure par heure") : `${dayLabel(day.date, today)} · ${t("Heure par heure")}`}
          </p>
          <div ref={strip} className="overflow-x-auto pb-2 [scrollbar-width:none]" onPointerLeave={() => setHovered(null)}>
            <div key={picked} className="relative" style={{ width: slots.length * COLUMN }}>
              <div className="flex">
                {slots.map((s, i) =>
                  "hour" in s ? (
                    <button
                      key={i}
                      type="button"
                      onPointerEnter={(e) => e.pointerType === "mouse" && setHovered(s.hour)}
                      onFocus={() => setHovered(s.hour)}
                      onBlur={() => setHovered(null)}
                      onClick={() => setPinned(pinned?.time === s.hour.time ? null : s.hour)}
                      aria-pressed={pinned?.time === s.hour.time}
                      aria-label={`${hourLabel(s.hour.time)}, ${deg(s.hour.temp)}, ${skyLabel(s.hour.code)}`}
                      className={cn("wx-rise flex flex-col items-center gap-1 rounded-[10px] pb-1 pt-1.5 outline-none transition-colors focus-visible:bg-white/15", focus?.time === s.hour.time && "bg-white/15")}
                      style={{ width: COLUMN, animationDelay: `${Math.min(i, 12) * 30}ms` }}
                    >
                      <span className="text-caption text-white/80">{i === 0 && picked === 0 ? t("Maint.") : hourLabel(s.hour.time)}</span>
                      <span className={cn("transition-transform duration-200", focus?.time === s.hour.time && "scale-125")}><SkyIcon code={s.hour.code} day={s.hour.day} size={26} live={focus?.time === s.hour.time} /></span>
                      <span className={cn("h-3.5 text-[11px] font-medium leading-none text-sky-200 tabular-nums", (s.hour.rain ?? 0) < 20 && "invisible")}>{s.hour.rain ?? 0} %</span>
                    </button>
                  ) : (
                    <div key={i} className="wx-rise flex flex-col items-center gap-1 pb-1 pt-1.5" style={{ width: COLUMN, animationDelay: `${Math.min(i, 12) * 30}ms` }}>
                      <span className="text-caption text-white/80 tabular-nums">{clockLabel(s.mark.time)}</span>
                      {s.mark.rise ? <Sunrise size={22} className="my-0.5 text-amber-200" aria-hidden /> : <Sunset size={22} className="my-0.5 text-orange-200" aria-hidden />}
                      <span className="h-3.5 text-[11px] leading-none text-white/70">{s.mark.rise ? t("Lever") : t("Coucher")}</span>
                    </div>
                  ),
                )}
              </div>
              {/* La courbe des températures : elle se dessine, et suit l'heure regardée. */}
              <div className="pointer-events-none relative h-12">
                <svg className="absolute inset-0 overflow-visible" width={slots.length * COLUMN} height={48} aria-hidden>
                  <defs>
                    <linearGradient id={`wx-fill-${picked}`} x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0" stopColor="#fff" stopOpacity="0.22" />
                      <stop offset="1" stopColor="#fff" stopOpacity="0" />
                    </linearGradient>
                  </defs>
                  <g transform="translate(0 12)">
                    <path d={area} fill={`url(#wx-fill-${picked})`} className="wx-fade" />
                    <path d={curve} pathLength={1} fill="none" stroke="rgb(255 255 255 / 0.6)" strokeWidth={2} strokeLinecap="round" className="chart-draw" />
                    {focused && <line x1={focused.x} x2={focused.x} y1={-12} y2={36} stroke="#fff" strokeOpacity={0.5} strokeDasharray="2 3" />}
                    {points.map((p, i) => (
                      <circle key={i} cx={p.x} cy={p.y} r={focused === p ? 5 : i === 0 && picked === 0 ? 3.5 : 2.5} fill="#fff" className="transition-all duration-200" />
                    ))}
                  </g>
                </svg>
                {points.map((p, i) => (
                  <span
                    key={i}
                    className={cn("absolute -translate-x-1/2 text-caption font-semibold tabular-nums transition-transform duration-200", focused === p && "scale-125")}
                    style={{ left: p.x + 2, top: p.y - 8 }}
                  >
                    {deg(p.hour.temp)}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="relative mx-3 mb-3 mt-2 rounded-[14px] bg-white/10 py-1.5 backdrop-blur-sm">
        <p className="px-3 pb-1 pt-1 text-[11px] font-medium uppercase tracking-wide text-white/60">{t("{0} jours", days.length)}</p>
        {days.map((d, i) => (
          <button
            key={d.date}
            type="button"
            onClick={() => pick(i)}
            aria-pressed={picked === i}
            className={cn("group grid w-full grid-cols-[5.75rem_1.75rem_2.5rem_2rem_1fr_2rem] items-center gap-2 px-3 py-1.5 text-left text-body tabular-nums transition-colors hover:bg-white/10 active:bg-white/20", picked === i && "bg-white/15")}
          >
            <span className="truncate font-medium">{dayLabel(d.date, today)}</span>
            <span className="transition-transform duration-200 group-hover:scale-125"><SkyIcon code={d.code} size={24} live={picked === i} /></span>
            <span className={cn("text-[11px] font-medium text-sky-200", (d.rain ?? 0) < 20 && "invisible")}>{d.rain ?? 0} %</span>
            <span className="text-right text-white/65">{deg(d.min)}</span>
            <span className="relative h-1.5 rounded-full bg-black/20">
              <span
                className="wx-grow absolute inset-y-0 rounded-full"
                style={{ left: `${at(d.min)}%`, right: `${100 - at(d.max)}%`, background: `linear-gradient(90deg, ${tempColor(d.min)}, ${tempColor(d.max)})`, animationDelay: `${120 + i * 60}ms` }}
              />
              {i === 0 && now.temp >= d.min && now.temp <= d.max && (
                <span className="wx-in absolute top-1/2 size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-transparent shadow" style={{ left: `${at(now.temp)}%`, animationDelay: "600ms" }} />
              )}
            </span>
            <span className="text-right font-medium">{deg(d.max)}</span>
          </button>
        ))}
      </div>

      <p className="relative px-5 pb-3 text-[11px] text-white/55">
        {[day.wind != null && t("Vent max {0} km/h", Math.round(day.wind)), day.uv != null && t("UV {0}", Math.round(day.uv)), t("Source : Open-Meteo")].filter(Boolean).join(" · ")}
      </p>
    </section>
  );
}

// ── Le décor : des étoiles la nuit, de la pluie quand il pleut ──

function Stars() {
  const stars = [[8, 12], [22, 6], [38, 18], [55, 9], [70, 4], [62, 22], [84, 14], [93, 7], [47, 30], [15, 28]];
  return (
    <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-40">
      {stars.map(([x, top], i) => (
        <span key={i} className="wx-twinkle absolute size-[3px] rounded-full bg-white" style={{ left: `${x}%`, top: `${top}%`, animationDelay: `${(i % 5) * 0.7}s` }} />
      ))}
    </div>
  );
}

function Rain({ heavy }: { heavy: boolean }) {
  const drops = Array.from({ length: heavy ? 22 : 12 }, (_, i) => i);
  return (
    <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-48 overflow-hidden opacity-25">
      {drops.map((i) => (
        <span
          key={i}
          className="wx-rain absolute top-0 h-4 w-px rounded-full bg-white"
          style={{ left: `${(i * 37) % 100}%`, animationDelay: `${((i * 0.29) % 1.4).toFixed(2)}s`, animationDuration: `${heavy ? 0.9 : 1.3}s` }}
        />
      ))}
    </div>
  );
}
