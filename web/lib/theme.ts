import { t } from "@/lib/i18n";
// L'accent « mono » suit le mode : blanc sur le sombre, noir sur le clair (valeurs dans globals.css).
export const MONO = "mono";
export const ACCENTS = [MONO, "#FF6B4A", "#3B82F6", "#10B981", "#8B5CF6", "#F59E0B", "#EC4899", "#06B6D4"];
export const ACCENT_NAMES = { [MONO]: t("Monochrome"), "#FF6B4A": t("Corail"), "#3B82F6": t("Bleu"), "#10B981": t("Menthe"), "#8B5CF6": t("Violet"), "#F59E0B": t("Ambre"), "#EC4899": t("Rose"), "#06B6D4": t("Cyan") };

// Fonds du mode sombre.
export const SURFACES = {
  obsidian: { label: t("Obsidienne"), background: "#0B0B0D", surface: "#18181C", muted: "#1D1D22", border: "#222226", input: "#2C2C32", accent: "#222227" },
  black: { label: t("Noir"), background: "#000000", surface: "#111113", muted: "#17171A", border: "#1F1F23", input: "#29292E", accent: "#1C1C20" },
  charcoal: { label: t("Charbon"), background: "#1A1A1C", surface: "#242427", muted: "#2A2A2E", border: "#313135", input: "#3A3A3F", accent: "#2E2E32" },
  slate: { label: t("Ardoise"), background: "#12161D", surface: "#1B212B", muted: "#212834", border: "#28303D", input: "#333D4C", accent: "#262E3B" },
};

export const DEFAULT_THEME = { mode: "dark", surface: "charcoal", accent: MONO };
const STORAGE_KEY = "pokko-theme-2";
// L'ancien corail par défaut n'était pas un choix : il devient monochrome. L'ancien bleu manquait de contraste.
const RENAMED = { "#FF7A59": MONO, "#3678D6": "#3B82F6" };

export function sanitizeTheme(input) {
  const t = { ...DEFAULT_THEME, ...input };
  const accent = /^#[0-9a-fA-F]{6}$/.test(t.accent) ? (RENAMED[t.accent.toUpperCase()] ?? t.accent.toUpperCase()) : DEFAULT_THEME.accent;
  return {
    mode: ["dark", "light", "system"].includes(t.mode) ? t.mode : DEFAULT_THEME.mode,
    surface: Object.hasOwn(SURFACES, t.surface) ? t.surface : DEFAULT_THEME.surface,
    accent,
  };
}

function luminance(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export const contrast = (a, b) => {
  const [x, y] = [luminance(a), luminance(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
};

// Texte noir ou blanc selon la luminosité d'une couleur de fond.
export const readableOn = (hex) => (contrast(hex, "#161210") >= contrast(hex, "#ffffff") ? "#161210" : "#ffffff");

export const prefersDark = () => typeof window !== "undefined" && window.matchMedia("(prefers-color-scheme: dark)").matches;
export const isDark = (theme) => theme.mode === "dark" || (theme.mode === "system" && prefersDark());

// Variables CSS du thème : celles de l'accent, et celles du fond pour le mode sombre.
export function themeVars(input) {
  const theme = sanitizeTheme(input);
  const s = SURFACES[theme.surface];
  return {
    mode: theme.mode,
    brand: theme.accent === MONO ? {} : { "--brand": theme.accent, "--ring": theme.accent, "--brand-foreground": readableOn(theme.accent), "--bubble-me": theme.accent, "--bubble-me-ink": readableOn(theme.accent) },
    dark: { "--background": s.background, "--surface": s.surface, "--muted": s.muted, "--border": s.border, "--input": s.input, "--accent": s.accent },
  };
}

export function applyTheme(input) {
  const vars = themeVars(input);
  const root = document.documentElement;
  const dark = isDark(vars);
  root.classList.toggle("dark", dark);
  for (const k of ["--brand", "--ring", "--brand-foreground", "--bubble-me", "--bubble-me-ink"]) {
    if (vars.brand[k]) root.style.setProperty(k, vars.brand[k]);
    else root.style.removeProperty(k);
  }
  for (const [k, v] of Object.entries(vars.dark)) {
    if (dark) root.style.setProperty(k, v);
    else root.style.removeProperty(k);
  }
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(vars));
  } catch {}
}

// Exécuté avant le premier rendu (voir app/layout.tsx) : pas de flash de couleur.
export const THEME_SCRIPT = `(function(){try{var t=JSON.parse(localStorage.getItem("${STORAGE_KEY}"));if(!t)return;var r=document.documentElement,d=t.mode==="dark"||(t.mode==="system"&&matchMedia("(prefers-color-scheme: dark)").matches);r.classList.toggle("dark",d);var k;for(k in t.brand)r.style.setProperty(k,t.brand[k]);if(d)for(k in t.dark)r.style.setProperty(k,t.dark[k])}catch(e){}})()`;
