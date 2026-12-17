"use client";

import { Check, Monitor, Moon, RotateCcw, Sun, TriangleAlert } from "lucide-react";
import { Segmented } from "@/components/ui/segmented";
import { ColorPicker } from "@/components/ui/color-picker";
import { COLORS } from "@/lib/agents";
import { ACCENTS, ACCENT_NAMES, DEFAULT_THEME, MONO, SURFACES, contrast, isDark, readableOn } from "@/lib/theme";
import { cn } from "@/lib/utils";
import { t } from "@/lib/i18n";

const MODES = [
  { id: "light", label: t("Clair"), icon: Sun },
  { id: "dark", label: t("Sombre"), icon: Moon },
  { id: "system", label: t("Système"), icon: Monitor },
];

function Group({ title, hint, children }: { title?: any; hint?: any; children?: React.ReactNode }) {
  return (
    <fieldset>
      <legend className="mb-1 text-ui font-medium">{title}</legend>
      {hint && <p className="mb-2.5 text-caption text-muted-foreground">{hint}</p>}
      <div className={cn("flex flex-wrap items-center gap-2", !hint && "mt-2")}>{children}</div>
    </fieldset>
  );
}

// Mini-aperçu d'une fenêtre Open-Pokko sur ce fond.
function Preview({ surface, accent }: { surface?: any; accent?: any }) {
  return (
    <span className="flex h-[72px] gap-1.5 p-2" style={{ background: surface.background }}>
      <span className="flex w-6 flex-col gap-1 rounded-[4px] p-1" style={{ background: surface.muted }}>
        <span className="h-1 rounded-full" style={{ background: accent }} />
        <span className="h-1 rounded-full" style={{ background: surface.border }} />
        <span className="h-1 rounded-full" style={{ background: surface.border }} />
      </span>
      <span className="flex flex-1 flex-col justify-end gap-1 rounded-[4px] p-1.5" style={{ background: surface.surface, boxShadow: `inset 0 0 0 1px ${surface.border}` }}>
        <span className="h-1 w-3/4 rounded-full" style={{ background: surface.border }} />
        <span className="h-2.5 rounded-[3px]" style={{ background: surface.accent, boxShadow: `inset 0 0 0 1px ${surface.border}` }} />
      </span>
    </span>
  );
}

export function ThemePicker({ theme, onChange, compact }: { theme?: any; onChange?: (...args: any[]) => any; compact?: any }) {
  const set = (patch) => onChange({ ...theme, ...patch });
  const dark = isDark(theme);
  const custom = !ACCENTS.includes(theme.accent);
  // Contraste de l'accent comme texte sur le fond courant.
  const bg = dark ? SURFACES[theme.surface].background : "#FFFFFF";
  const hex = (accent) => (accent === MONO ? (dark ? "#F4F4F5" : "#0A0A0A") : accent);
  const weak = contrast(hex(theme.accent), bg) < 3;
  const isDefault = JSON.stringify(theme) === JSON.stringify(DEFAULT_THEME);

  return (
    <div className="flex flex-col gap-6">
      <Group title={t("Mode")}>
        <Segmented label={t("Mode")} value={theme.mode} onChange={(mode) => set({ mode })} options={MODES} />
      </Group>
      <Group title={t("Fond du mode sombre")} hint={dark ? undefined : t("S’applique quand le mode sombre est actif.")}>
        {Object.entries(SURFACES).map(([id, s]) => (
          <button
            type="button"
            key={id}
            aria-pressed={theme.surface === id}
            onClick={() => set({ surface: id })}
            className={cn(
              "w-[116px] max-sm:w-[calc((100%-24px)/4)] overflow-hidden rounded-card border border-border-strong text-left ring-offset-2 ring-offset-background transition-shadow",
              theme.surface === id && "ring-2 ring-brand",
              !dark && "opacity-70 hover:opacity-100",
            )}
          >
            <Preview surface={s} accent={theme.accent === MONO ? "#F4F4F5" : theme.accent} />
            <span className="flex items-center justify-between border-t border-border px-2.5 py-1.5 text-caption font-medium">
              {s.label}
              {theme.surface === id && <Check size={13} className="text-brand-text" />}
            </span>
          </button>
        ))}
      </Group>
      <Group title={t("Couleur d’accent")}>
        {ACCENTS.map((color) => (
          <button
            type="button"
            key={color}
            aria-label={ACCENT_NAMES[color]}
            title={ACCENT_NAMES[color]}
            aria-pressed={theme.accent === color}
            onClick={() => set({ accent: color })}
            className={cn("grid size-8 place-items-center rounded-full ring-offset-2 ring-offset-background", theme.accent === color && "ring-2 ring-foreground/70")}
            style={{ background: hex(color), color: readableOn(hex(color)) }}
          >
            {theme.accent === color && <Check size={15} strokeWidth={2.5} />}
          </button>
        ))}
        <ColorPicker label={t("Couleur d’accent personnalisée")} value={hex(theme.accent)} presets={COLORS} onChange={(accent) => set({ accent })} align="start">
          <button type="button" className={cn("relative ml-1 flex h-8 cursor-pointer items-center gap-2 rounded-full border border-border-strong pl-1 pr-3 text-caption font-medium hover:bg-accent/50", custom && "border-brand bg-accent-tint")}>
            <span className="size-6 rounded-full" style={{ background: custom ? theme.accent : "conic-gradient(#FF6B4A, #F59E0B, #10B981, #3B82F6, #8B5CF6, #EC4899, #FF6B4A)" }} />
            {t("Personnalisée")}
          </button>
        </ColorPicker>
      </Group>
      {weak && (
        <p className="flex items-start gap-2 rounded-card border border-warning/40 bg-warning-tint px-3 py-2.5 text-caption">
          <TriangleAlert size={14} className="mt-0.5 shrink-0 text-warning" />
          {t("Cette couleur ressort peu sur ce fond : les repères et boutons d’accent seront moins lisibles.")}
        </p>
      )}
      {!compact && (
        <div>
          <button
            type="button"
            disabled={isDefault}
            onClick={() => onChange(DEFAULT_THEME)}
            className="flex items-center gap-1.5 text-caption font-medium text-muted-foreground hover:text-foreground disabled:pointer-events-none disabled:opacity-40"
          >
            <RotateCcw size={13} /> {t("Rétablir le thème par défaut")}
          </button>
        </div>
      )}
    </div>
  );
}
