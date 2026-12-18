"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useTween } from "@/lib/use-tween";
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
  cloudy: "linear-gradient(170deg, #46546A 0%, #66778E 55%, #93A3B8 100%)",
  fog: "linear-gradient(170deg, #5F6876 0%, #868F9D 55%, #B5BCC7 100%)",
  rain: "linear-gradient(170deg, #1F3550 0%, #36557A 55%, #5F80A6 100%)",
  snow: "linear-gradient(170deg, #587291 0%, #86A0BE 55%, #BFD0E4 100%)",
  storm: "linear-gradient(170deg, #17132E 0%, #2D2759 55%, #4E4785 100%)",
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

// ── Les icônes : des formes pleines en dégradé, animées en grand ──

const CLOUD = "M13.5 37a8.5 8.5 0 0 1-1-16.9A11.5 11.5 0 0 1 34 17.6 9.7 9.7 0 0 1 35 37z";
const SMALL_CLOUD = "M17 39a7 7 0 0 1-.8-13.9A9.5 9.5 0 0 1 34.3 23a8 8 0 0 1 .7 16z";
const BACK_CLOUD = "M30 26a6 6 0 0 1-.6-12A8 8 0 0 1 44 15.7 6.5 6.5 0 0 1 44 26z";
const DROP = "M0 -4.5C1.4 -2.2 2.6 -0.6 2.6 1a2.6 2.6 0 0 1-5.2 0C-2.6 -0.6 -1.4 -2.2 0 -4.5z";

function Sun({ id, cx, cy, r, live }: { id: string; cx: number; cy: number; r: number; live?: boolean }) {
  return (
    <g>
      <circle cx={cx} cy={cy} r={r * 2} fill={`url(#${id}-glow)`} className={live ? "wx-pulse" : undefined} style={{ transformOrigin: `${cx}px ${cy}px` }} />
      <g className={live ? "wx-spin" : undefined} style={{ transformOrigin: `${cx}px ${cy}px` }}>
        {Array.from({ length: 12 }, (_, i) => (
          <path key={i} d={`M${cx - r * 0.12} ${cy - r * 1.28}L${cx} ${cy - r * (i % 2 ? 1.6 : 1.85)}L${cx + r * 0.12} ${cy - r * 1.28}z`} fill="#FDBA2C" strokeLinejoin="round" stroke="#FDBA2C" strokeWidth={r * 0.1} transform={`rotate(${i * 30} ${cx} ${cy})`} />
        ))}
      </g>
      <circle cx={cx} cy={cy} r={r} fill={`url(#${id}-sun)`} />
      <circle cx={cx - r * 0.3} cy={cy - r * 0.35} r={r * 0.35} fill="#fff" opacity={0.35} />
    </g>
  );
}

function Moon({ id, cx, cy, r }: { id: string; cx: number; cy: number; r: number }) {
  return (
    <g>
      <circle cx={cx} cy={cy} r={r * 1.7} fill={`url(#${id}-moonglow)`} />
      <path d={`M${cx + r * 0.35} ${cy - r}a${r} ${r} 0 1 0 ${r * 0.65} ${r * 1.45}A${r * 0.8} ${r * 0.8} 0 0 1 ${cx + r * 0.35} ${cy - r}z`} fill={`url(#${id}-moon)`} />
      <circle cx={cx - r * 0.35} cy={cy + r * 0.1} r={r * 0.14} fill="#A5B4FC" opacity={0.45} />
      <circle cx={cx - r * 0.05} cy={cy + r * 0.55} r={r * 0.09} fill="#A5B4FC" opacity={0.4} />
    </g>
  );
}

function Flake({ x, y, r }: { x: number; y: number; r: number }) {
  return (
    <g transform={`translate(${x} ${y})`} stroke="#fff" strokeWidth={1.3} strokeLinecap="round">
      {[0, 60, 120].map((a) => <line key={a} x1={0} y1={-r} x2={0} y2={r} transform={`rotate(${a})`} />)}
    </g>
  );
}

export function SkyIcon({ code, day = true, size = 28, live = false }: { code: number; day?: boolean; size?: number; live?: boolean }) {
  const kind = kindOf(code);
  const id = useId().replace(/:/g, "");
  const wet = kind === "drizzle" || kind === "rain" || kind === "snow" || kind === "storm";
  const cloudFill = kind === "storm" ? `url(#${id}-storm)` : wet ? `url(#${id}-wet)` : `url(#${id}-cloud)`;
  const cloud = (d = CLOUD) => (
    <g className={live ? "wx-drift" : undefined}>
      <path d={d} fill="rgb(15 23 42 / 0.18)" transform="translate(0 1.6)" />
      <path d={d} fill={cloudFill} />
    </g>
  );
  return (
    <svg viewBox="0 0 48 48" width={size} height={size} aria-hidden className="shrink-0 overflow-visible">
      <defs>
        <radialGradient id={`${id}-sun`} cx="0.4" cy="0.35" r="0.75">
          <stop offset="0" stopColor="#FFF4B0" />
          <stop offset="0.55" stopColor="#FFD43B" />
          <stop offset="1" stopColor="#FFA41B" />
        </radialGradient>
        <radialGradient id={`${id}-glow`}>
          <stop offset="0.45" stopColor="#FFD43B" stopOpacity="0.45" />
          <stop offset="1" stopColor="#FFD43B" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`${id}-moon`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#FFFFFF" />
          <stop offset="1" stopColor="#C7D2FE" />
        </linearGradient>
        <radialGradient id={`${id}-moonglow`}>
          <stop offset="0.5" stopColor="#C7D2FE" stopOpacity="0.3" />
          <stop offset="1" stopColor="#C7D2FE" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`${id}-cloud`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#FFFFFF" />
          <stop offset="1" stopColor="#D6E2F0" />
        </linearGradient>
        <linearGradient id={`${id}-wet`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#F1F5F9" />
          <stop offset="1" stopColor="#A8B8CC" />
        </linearGradient>
        <linearGradient id={`${id}-storm`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#CBD5E1" />
          <stop offset="1" stopColor="#64748B" />
        </linearGradient>
        <linearGradient id={`${id}-drop`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#BAE6FD" />
          <stop offset="1" stopColor="#3B82F6" />
        </linearGradient>
        <linearGradient id={`${id}-bolt`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#FEF08A" />
          <stop offset="1" stopColor="#F59E0B" />
        </linearGradient>
      </defs>
      {kind === "clear" && (day ? <Sun id={id} cx={24} cy={24} r={9.5} live={live} /> : <Moon id={id} cx={22} cy={24} r={12} />)}
      {kind === "partly" && (
        <>
          {day ? <Sun id={id} cx={18} cy={17} r={7.5} live={live} /> : <Moon id={id} cx={17} cy={16} r={9} />}
          {cloud(SMALL_CLOUD)}
        </>
      )}
      {kind === "cloudy" && (
        <>
          <path d={BACK_CLOUD} fill={`url(#${id}-wet)`} opacity={0.8} className={live ? "wx-drift-back" : undefined} />
          {cloud()}
        </>
      )}
      {kind === "fog" && (
        <>
          <path d={BACK_CLOUD} fill={`url(#${id}-cloud)`} opacity={0.6} transform="translate(-8 -2)" />
          {[22, 29, 36].map((y, i) => (
            <rect key={y} x={i === 1 ? 5 : 9} y={y} width={i === 1 ? 38 : 30} height={4} rx={2} fill="#fff" opacity={0.95 - i * 0.22} className={live ? "wx-drift" : undefined} style={{ animationDelay: `${i * -1.5}s` }} />
          ))}
        </>
      )}
      {(kind === "drizzle" || kind === "rain" || kind === "storm") && (
        <g>
          {(kind === "drizzle" ? [17, 27] : [14, 22, 30]).map((x, i) => (
            <g key={x} transform={`translate(${x} 43)`}>
              <path d={DROP} fill={`url(#${id}-drop)`} transform={kind === "drizzle" ? "scale(0.75)" : undefined} className={live ? "wx-fall" : undefined} style={{ animationDelay: `${i * 0.3}s` }} />
            </g>
          ))}
        </g>
      )}
      {kind === "snow" && (
        <g>
          {[[15, 42.5, 2.6], [24, 44, 2.2], [33, 42.5, 2.6]].map(([x, y, r], i) => (
            <g key={x} className={live ? "wx-snow" : undefined} style={{ animationDelay: `${i * 0.6}s` }}>
              <Flake x={x} y={y} r={r} />
            </g>
          ))}
        </g>
      )}
      {wet && kind !== "storm" && cloud()}
      {kind === "storm" && (
        <>
          {cloud()}
          <path d="M25 29h-5.5l3.2-8.5h6.3l-3 6h4.5l-8.5 13z" fill={`url(#${id}-bolt)`} stroke="#FFF7CC" strokeWidth={0.6} strokeLinejoin="round" className={live ? "wx-flash" : undefined} />
        </>
      )}
    </svg>
  );
}

// ── La carte ──

const COLUMN = 56;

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
      <Ambience key={`${kind}${head.day}`} kind={kind} day={head.day} />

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
                      <span className={cn("transition-transform duration-200", focus?.time === s.hour.time && "scale-125")}><SkyIcon code={s.hour.code} day={s.hour.day} size={30} live={focus?.time === s.hour.time} /></span>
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
            <span className="transition-transform duration-200 group-hover:scale-125"><SkyIcon code={d.code} size={27} live={picked === i} /></span>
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

// ── Le décor : l'ambiance du ciel regardé, sur toute la carte ──

// Un hasard toujours le même (la carte se redessine sans que la pluie saute).
const seeded = (n: number) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

function Ambience({ kind, day }: { kind: Kind; day: boolean }) {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      {kind === "clear" && day && <Glare />}
      {(kind === "clear" || kind === "partly") && !day && <Stars />}
      {kind === "partly" && day && <Glare soft />}
      {(kind === "partly" || kind === "cloudy" || kind === "rain" || kind === "storm" || kind === "drizzle") && <Clouds dark={kind !== "partly"} />}
      {kind === "fog" && <Fog />}
      {(kind === "rain" || kind === "drizzle" || kind === "storm") && <Rain heavy={kind !== "drizzle"} />}
      {kind === "storm" && <Lightning />}
      {kind === "snow" && <Snow />}
    </div>
  );
}

// Le soleil hors champ : un halo et des rayons qui tournent lentement.
function Glare({ soft }: { soft?: boolean }) {
  return (
    <>
      <div className="wx-pulse absolute -right-24 -top-24 size-72 rounded-full" style={{ background: "radial-gradient(circle, rgb(255 230 140 / 0.55), rgb(255 210 90 / 0.15) 45%, transparent 70%)", opacity: soft ? 0.6 : 1 }} />
      <div
        className="wx-spin absolute -right-[22rem] -top-[22rem] size-[44rem]"
        style={{ background: "repeating-conic-gradient(from 0deg, rgb(255 255 255 / 0.09) 0deg 6deg, transparent 6deg 22deg)", maskImage: "radial-gradient(circle, black 8%, transparent 48%)", animationDuration: "90s", opacity: soft ? 0.5 : 1 }}
      />
    </>
  );
}

function Stars() {
  return (
    <div className="absolute inset-x-0 top-0 h-64">
      {Array.from({ length: 26 }, (_, i) => {
        const big = seeded(i + 3) > 0.8;
        return (
          <span
            key={i}
            className="wx-twinkle absolute rounded-full bg-white"
            style={{ left: `${seeded(i) * 100}%`, top: `${seeded(i + 50) * 100}%`, width: big ? 3 : 2, height: big ? 3 : 2, boxShadow: big ? "0 0 6px 1px rgb(255 255 255 / 0.6)" : undefined, animationDelay: `${(seeded(i + 9) * 4).toFixed(2)}s`, animationDuration: `${2.5 + seeded(i + 7) * 3}s` }}
          />
        );
      })}
      <span className="wx-shoot absolute left-[70%] top-[8%] h-px w-24 rounded-full" style={{ background: "linear-gradient(90deg, transparent, white)" }} />
    </div>
  );
}

// De gros nuages flous qui passent en haut de la carte.
function Clouds({ dark }: { dark: boolean }) {
  const color = dark ? "rgb(15 23 42 / 0.35)" : "rgb(255 255 255 / 0.35)";
  return (
    <>
      {[0, 1, 2].map((i) => (
        <div
          key={i}
          className="wx-cloud absolute rounded-full blur-2xl"
          style={{ top: `${-6 + i * 9}%`, width: 260 + i * 60, height: 90 + i * 20, background: color, animationDuration: `${60 + i * 25}s`, animationDelay: `${-i * 23}s` }}
        />
      ))}
    </>
  );
}

function Fog() {
  return (
    <>
      {[0, 1, 2, 3].map((i) => (
        <div
          key={i}
          className="wx-mist absolute -left-1/2 h-24 w-[200%] blur-xl"
          style={{ top: `${8 + i * 22}%`, background: "linear-gradient(90deg, transparent, rgb(255 255 255 / 0.28) 20%, rgb(255 255 255 / 0.1) 45%, rgb(255 255 255 / 0.3) 70%, transparent)", animationDuration: `${26 + i * 9}s`, animationDirection: i % 2 ? "reverse" : "normal" }}
        />
      ))}
    </>
  );
}

// La pluie en trois profondeurs (loin : fine et lente, près : longue et vive) et des gouttes sur la vitre.
function Rain({ heavy }: { heavy: boolean }) {
  const layers = heavy
    ? [{ n: 55, len: 16, width: 1, alpha: 0.3, speed: 0.9 }, { n: 32, len: 28, width: 1.4, alpha: 0.45, speed: 0.65 }, { n: 14, len: 44, width: 2, alpha: 0.6, speed: 0.48 }]
    : [{ n: 30, len: 10, width: 1, alpha: 0.28, speed: 1.3 }, { n: 14, len: 16, width: 1.3, alpha: 0.4, speed: 1 }];
  let k = 0;
  return (
    <>
      <div className="absolute inset-0" style={{ background: "linear-gradient(180deg, rgb(10 20 40 / 0.25), transparent 60%)" }} />
      {layers.map((layer, depth) =>
        Array.from({ length: layer.n }, () => {
          const i = k++;
          return (
            <span
              key={i}
              className="wx-streak absolute -top-12 rounded-full"
              style={{
                left: `${seeded(i) * 125}%`,
                width: layer.width,
                height: layer.len,
                background: `linear-gradient(180deg, transparent, rgb(200 225 255 / ${layer.alpha}))`,
                animationDuration: `${(layer.speed * (0.85 + seeded(i + 99) * 0.3)).toFixed(2)}s`,
                animationDelay: `${(-seeded(i + 33) * 2).toFixed(2)}s`,
                filter: depth === 0 ? "blur(0.4px)" : undefined,
              }}
            />
          );
        }),
      )}
      {/* Des gouttes posées sur la vitre ; certaines finissent par glisser. */}
      {Array.from({ length: heavy ? 9 : 5 }, (_, i) => {
        const size = 5 + seeded(i + 200) * 8;
        return (
          <span
            key={`g${i}`}
            className={cn("absolute rounded-full", i % 3 === 0 && "wx-slide")}
            style={{
              left: `${6 + seeded(i + 300) * 88}%`,
              top: `${4 + seeded(i + 400) * 80}%`,
              width: size,
              height: size * 1.1,
              // Une goutte d'eau : transparente, un reflet en haut, la lumière concentrée en bas.
              background: "radial-gradient(circle at 32% 28%, rgb(255 255 255 / 0.85) 0 14%, transparent 18%), radial-gradient(circle at 50% 75%, rgb(255 255 255 / 0.28), rgb(255 255 255 / 0.06) 55%, transparent 72%)",
              boxShadow: "inset 0 -1.5px 1px rgb(255 255 255 / 0.3), inset 0 1px 1.5px rgb(10 25 50 / 0.18)",
              animationDuration: `${9 + seeded(i + 500) * 8}s`,
              animationDelay: `${(-seeded(i + 600) * 10).toFixed(1)}s`,
            }}
          />
        );
      })}
    </>
  );
}

function Lightning() {
  return (
    <>
      <div className="wx-strike absolute inset-0 bg-white" />
      <svg viewBox="0 0 60 200" className="wx-bolt absolute right-[14%] top-0 h-56 w-16" fill="none">
        <path d="M34 0 L22 70 L34 72 L16 140 L28 142 L10 200" stroke="rgb(255 255 240 / 0.9)" strokeWidth="2.2" strokeLinejoin="round" style={{ filter: "drop-shadow(0 0 6px rgb(200 200 255))" }} />
      </svg>
    </>
  );
}

function Snow() {
  return (
    <>
      {Array.from({ length: 36 }, (_, i) => {
        const near = seeded(i + 70) > 0.7;
        const size = near ? 4 + seeded(i) * 3 : 2 + seeded(i) * 2;
        return (
          <span
            key={i}
            className="wx-flake absolute -top-3 rounded-full bg-white"
            style={{
              left: `${seeded(i + 1) * 100}%`,
              width: size,
              height: size,
              opacity: near ? 0.9 : 0.55,
              filter: near ? "blur(0.6px)" : undefined,
              ["--sway" as string]: `${(seeded(i + 2) - 0.5) * 60}px`,
              animationDuration: `${(near ? 5 : 8) + seeded(i + 3) * 4}s`,
              animationDelay: `${(-seeded(i + 4) * 12).toFixed(1)}s`,
            }}
          />
        );
      })}
    </>
  );
}
