"use client";

import { Check, RotateCcw, TriangleAlert } from "lucide-react";
import { Choice, SettingRow, SettingsGroup } from "@/components/settings/rows";
import { ColorPicker } from "@/components/ui/color-picker";
import { COLORS } from "@/lib/agents";
import { ACCENTS, ACCENT_NAMES, DEFAULT_THEME, MONO, SURFACES, contrast, isDark, readableOn } from "@/lib/theme";
import { cn } from "@/lib/utils";
import { t } from "@/lib/i18n";

// Apparence : le mode, le fond du mode sombre et la couleur d'accent, en rangées.
export function AppearancePanel({ data, onTheme }: { data?: any; onTheme?: (...args: any[]) => any }) {
  const theme = data.user.theme;
  const set = (patch) => onTheme({ ...theme, ...patch });
  const dark = isDark(theme);
  const custom = !ACCENTS.includes(theme.accent);
  const bg = dark ? SURFACES[theme.surface].background : "#FFFFFF";
  const hex = (accent) => (accent === MONO ? (dark ? "#F4F4F5" : "#0A0A0A") : accent);
  const weak = contrast(hex(theme.accent), bg) < 3;
  const isDefault = JSON.stringify(theme) === JSON.stringify(DEFAULT_THEME);

  return (
    <>
      <SettingsGroup title={t("Couleurs")}>
        <SettingRow title={t("Thème")} description={t("Clair ou sombre. « Système » suit le réglage de ton appareil.")}>
          <Choice label={t("Thème")} value={theme.mode} onChange={(mode) => set({ mode })} options={[{ value: "light", label: t("Clair") }, { value: "dark", label: t("Sombre") }, { value: "system", label: t("Système") }]} />
        </SettingRow>
        <SettingRow title={t("Fond du mode sombre")} description={dark ? t("Du noir profond au gris charbon.") : t("S’applique quand le mode sombre est actif.")}>
          <div className="flex gap-2" role="radiogroup" aria-label={t("Fond du mode sombre")}>
            {Object.entries(SURFACES).map(([id, s]) => (
              <button key={id} type="button" role="radio" aria-checked={theme.surface === id} title={s.label} aria-label={s.label} onClick={() => set({ surface: id })} className={cn("grid size-8 place-items-center rounded-full ring-1 ring-border-strong ring-offset-2 ring-offset-surface transition-shadow", theme.surface === id && "ring-2 ring-foreground/70")} style={{ background: `linear-gradient(135deg, ${s.background} 50%, ${s.surface} 50%)` }}>
                {theme.surface === id && <Check size={14} className="text-white" strokeWidth={2.5} />}
              </button>
            ))}
          </div>
        </SettingRow>
        <SettingRow title={t("Couleur d’accent")} description={t("Tes bulles, les boutons et les repères.")}>
          <div className="grid grid-cols-5 gap-2 max-sm:flex max-sm:flex-wrap">
            {ACCENTS.map((color) => (
              <button key={color} type="button" aria-label={ACCENT_NAMES[color]} title={ACCENT_NAMES[color]} aria-pressed={theme.accent === color} onClick={() => set({ accent: color })} className={cn("grid size-7 place-items-center rounded-full ring-offset-2 ring-offset-surface", theme.accent === color && "ring-2 ring-foreground/70")} style={{ background: hex(color), color: readableOn(hex(color)) }}>
                {theme.accent === color && <Check size={13} strokeWidth={2.5} />}
              </button>
            ))}
            <ColorPicker label={t("Couleur d’accent personnalisée")} value={hex(theme.accent)} presets={COLORS} onChange={(accent) => set({ accent })}>
              <button type="button" title={t("Personnalisée")} aria-label={t("Couleur d’accent personnalisée")} className={cn("grid size-7 place-items-center rounded-full ring-offset-2 ring-offset-surface", custom && "ring-2 ring-foreground/70")} style={{ background: custom ? theme.accent : "conic-gradient(#FF6B4A, #F59E0B, #10B981, #3B82F6, #8B5CF6, #EC4899, #FF6B4A)" }}>
                {custom && <Check size={13} strokeWidth={2.5} style={{ color: readableOn(theme.accent) }} />}
              </button>
            </ColorPicker>
          </div>
        </SettingRow>
        {weak && (
          <p className="flex items-start gap-2 px-4 py-3 text-caption text-muted-foreground">
            <TriangleAlert size={14} className="mt-0.5 shrink-0 text-warning" />
            {t("Cette couleur ressort peu sur ce fond : les repères et boutons d’accent seront moins lisibles.")}
          </p>
        )}
        <SettingRow title={t("Thème par défaut")} description={t("Sombre, fond charbon, accent monochrome.")}>
          <button type="button" disabled={isDefault} onClick={() => onTheme(DEFAULT_THEME)} className="flex h-9 items-center gap-1.5 rounded-[10px] border border-border px-3 text-caption font-medium hover:bg-accent disabled:pointer-events-none disabled:opacity-40">
            <RotateCcw size={13} /> {t("Rétablir")}
          </button>
        </SettingRow>
      </SettingsGroup>
    </>
  );
}
