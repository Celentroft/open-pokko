"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Pipette } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { readableOn } from "@/lib/theme";
import { cn } from "@/lib/utils";
import { t } from "@/lib/i18n";

// Un sélecteur de couleur à nous : saturation et luminosité dans le carré, teinte sur la barre,
// code hexadécimal, pipette (si le navigateur la connaît) et quelques couleurs prêtes.
// La couleur n'est envoyée qu'au relâchement : on ne sauvegarde pas à chaque pixel.

type HSV = { h: number; s: number; v: number };
const clamp = (n: number, min = 0, max = 1) => Math.min(max, Math.max(min, n));
const HEX = /^#?([0-9a-f]{6}|[0-9a-f]{3})$/i;

export function hexToHsv(hex: string): HSV {
  let m = hex.replace("#", "");
  if (m.length === 3) m = [...m].map((c) => c + c).join("");
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(m.slice(i, i + 2), 16) / 255);
  const max = Math.max(r, g, b);
  const d = max - Math.min(r, g, b);
  const h = d === 0 ? 0 : max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return { h: ((h * 60) + 360) % 360, s: max ? d / max : 0, v: max };
}

export function hsvToHex({ h, s, v }: HSV) {
  const f = (n: number) => {
    const k = (n + h / 60) % 6;
    return Math.round((v - v * s * Math.max(0, Math.min(k, 4 - k, 1))) * 255);
  };
  return `#${[f(5), f(3), f(1)].map((x) => x.toString(16).padStart(2, "0")).join("")}`.toUpperCase();
}

// Glisser dans une zone : renvoie la position relative (0..1) tant que le doigt ou la souris est posé.
function useDrag(onMove: (x: number, y: number) => void, onEnd: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  const handlers = {
    onPointerDown(e: React.PointerEvent) {
      const box = ref.current!;
      box.setPointerCapture(e.pointerId);
      const at = (ev: { clientX: number; clientY: number }) => {
        const r = box.getBoundingClientRect();
        onMove(clamp((ev.clientX - r.left) / r.width), clamp((ev.clientY - r.top) / r.height));
      };
      at(e);
      const move = (ev: PointerEvent) => at(ev);
      const up = () => {
        box.removeEventListener("pointermove", move);
        box.removeEventListener("pointerup", up);
        box.removeEventListener("pointercancel", up);
        onEnd();
      };
      box.addEventListener("pointermove", move);
      box.addEventListener("pointerup", up);
      box.addEventListener("pointercancel", up);
    },
  };
  return { ref, ...handlers };
}

export function ColorPicker({ value, onChange, presets = [], label, children, align = "end" }: { value: string; onChange: (hex: string) => void; presets?: string[]; label: string; children: React.ReactNode; align?: "start" | "center" | "end" }) {
  const [open, setOpen] = useState(false);
  const [hsv, setHsv] = useState<HSV>(() => hexToHsv(HEX.test(value) ? value : "#FF6B4A"));
  const [text, setText] = useState(value.toUpperCase());
  const latest = useRef(hsv);
  latest.current = hsv;
  // À l'ouverture, on repart de la couleur actuelle.
  useEffect(() => {
    if (!open || !HEX.test(value)) return;
    setHsv(hexToHsv(value));
    setText(value.toUpperCase());
  }, [open, value]);

  const hex = hsvToHex(hsv);
  const update = (next: HSV) => {
    setHsv(next);
    setText(hsvToHex(next));
  };
  const commit = () => onChange(hsvToHex(latest.current));
  const pick = (color: string) => {
    update(hexToHsv(color));
    onChange(color.toUpperCase());
  };
  const area = useDrag((x, y) => update({ ...latest.current, s: x, v: 1 - y }), commit);
  const hue = useDrag((x) => update({ ...latest.current, h: x * 359.9 }), commit);
  const dropper = typeof window !== "undefined" && "EyeDropper" in window;

  // Les flèches déplacent le repère, comme un curseur.
  const keys = (axis: "sv" | "h") => (e: React.KeyboardEvent) => {
    const step = e.shiftKey ? 0.1 : 0.01;
    const d = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] }[e.key];
    if (!d) return;
    e.preventDefault();
    const c = latest.current;
    update(axis === "h" ? { ...c, h: (c.h + d[0] * 360 + 360) % 360 } : { ...c, s: clamp(c.s + d[0]), v: clamp(c.v + d[1]) });
  };

  return (
    <Popover open={open} onOpenChange={(next) => (setOpen(next), !next && HEX.test(text) && text.toUpperCase() !== value.toUpperCase() && onChange(hsvToHex(latest.current)))}>
      <PopoverTrigger asChild>{children}</PopoverTrigger>
      <PopoverContent align={align} className="w-[264px] p-3" aria-label={label}>
        <div
          {...area}
          role="slider"
          tabIndex={0}
          aria-label={t("Saturation et luminosité")}
          aria-valuetext={hex}
          onKeyDown={keys("sv")}
          onKeyUp={commit}
          className="relative h-40 cursor-crosshair touch-none rounded-[12px] outline-none focus-visible:ring-2 focus-visible:ring-ring"
          style={{ background: `linear-gradient(to top, #000, transparent), linear-gradient(to right, #fff, hsl(${hsv.h} 100% 50%))` }}
        >
          <span className="pointer-events-none absolute size-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-[0_0_0_1px_rgb(0_0_0/0.35),0_2px_6px_rgb(0_0_0/0.35)]" style={{ left: `${hsv.s * 100}%`, top: `${(1 - hsv.v) * 100}%`, background: hex }} />
        </div>
        <div
          {...hue}
          role="slider"
          tabIndex={0}
          aria-label={t("Teinte")}
          aria-valuemin={0}
          aria-valuemax={360}
          aria-valuenow={Math.round(hsv.h)}
          onKeyDown={keys("h")}
          onKeyUp={commit}
          className="relative mt-3 h-3 cursor-pointer touch-none rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring"
          style={{ background: "linear-gradient(to right, #f00, #ff0, #0f0, #0ff, #00f, #f0f, #f00)" }}
        >
          <span className="pointer-events-none absolute top-1/2 size-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-[0_0_0_1px_rgb(0_0_0/0.35)]" style={{ left: `${(hsv.h / 360) * 100}%`, background: `hsl(${hsv.h} 100% 50%)` }} />
        </div>
        <div className="mt-3 flex items-center gap-2">
          <span className="size-8 shrink-0 rounded-full ring-1 ring-border-strong" style={{ background: hex }} />
          <label className="relative min-w-0 flex-1">
            <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 font-mono text-caption text-ink-3">#</span>
            <input
              value={text.replace("#", "")}
              onChange={(e) => {
                const raw = e.target.value.replace(/[^0-9a-f]/gi, "").slice(0, 6);
                setText(`#${raw}`.toUpperCase());
                if (raw.length === 6) setHsv(hexToHsv(raw));
              }}
              onBlur={() => HEX.test(text) && text.length === 7 && commit()}
              onKeyDown={(e) => e.key === "Enter" && HEX.test(text) && text.length === 7 && (commit(), setOpen(false))}
              aria-label={t("Code hexadécimal")}
              spellCheck={false}
              className="h-8 w-full rounded-[8px] border border-border bg-background pl-6 pr-2 font-mono text-caption uppercase outline-none focus:border-border-strong"
            />
          </label>
          {dropper && (
            <button
              type="button"
              aria-label={t("Prendre une couleur à l’écran")}
              title={t("Pipette")}
              onClick={async () => {
                try {
                  const { sRGBHex } = await new (window as any).EyeDropper().open();
                  pick(sRGBHex);
                } catch {}
              }}
              className="grid size-8 shrink-0 place-items-center rounded-[8px] border border-border text-muted-foreground hover:bg-accent hover:text-foreground"
            >
              <Pipette size={14} />
            </button>
          )}
        </div>
        {presets.length > 0 && (
          <div className="mt-3 grid grid-cols-8 gap-1.5 border-t border-border pt-3">
            {presets.map((c) => (
              <button key={c} type="button" aria-label={c} title={c} onClick={() => pick(c)} className={cn("grid aspect-square place-items-center rounded-full ring-offset-2 ring-offset-popover transition-transform hover:scale-110", c.toUpperCase() === hex && "ring-2 ring-foreground/70")} style={{ background: c, color: readableOn(c) }}>
                {c.toUpperCase() === hex && <Check size={11} strokeWidth={3} />}
              </button>
            ))}
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}
