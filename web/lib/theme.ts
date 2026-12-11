import { t } from "@/lib/i18n";
export const ACCENTS = ["#FF7A59", "#CB7D5E", "#2F6BC4", "#319B71", "#9775E8", "#D69A42", "#D95484"];
export const ACCENT_NAMES = { "#FF7A59": "Corail", "#CB7D5E": "Terracotta", "#2F6BC4": "Bleu", "#319B71": "Vert", "#9775E8": "Violet", "#D69A42": "Ambre", "#D95484": "Rose" };

// Fonds du mode sombre.
export const SURFACES = {
  galet: { label: t("Galet de nuit"), background: "#17110F", surface: "#221A17", muted: "#2E231F", border: "#3A2D28", accent: "#33261F" },
  studio: { label: t("Studio"), background: "#18191B", surface: "#222327", muted: "#292A2E", border: "#303236", accent: "#2B2D31" },
  charcoal: { label: t("Charbon"), background: "#2B2B29", surface: "#31312F", muted: "#383835", border: "#42423E", accent: "#3D3D39" },
  black: { label: t("Noir"), background: "#0E0E0F", surface: "#161618", muted: "#1E1E21", border: "#2A2A2E", accent: "#232327" },
  slate: { label: t("Ardoise"), background: "#1A202B", surface: "#212936", muted: "#293241", border: "#354052", accent: "#2D3748" },
};

export const DEFAULT_THEME = { mode: "dark", surface: "galet", accent: ACCENTS[0] };
const STORAGE_KEY = "pokko-theme";
// Ancien bleu, trop peu contrasté : remplacé à la lecture.
const RENAMED = { "#3678D6": "#2F6BC4" };

export function sanitizeTheme(input) {
  const t = { ...DEFAULT_THEME, ...input };
  const accent = /^#[0-9a-fA-F]{6}$/.test(t.accent) ? (RENAMED[t.accent.toUpperCase()] ?? t.accent) : DEFAULT_THEME.accent;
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
    brand: { "--brand": theme.accent, "--ring": theme.accent, "--brand-foreground": readableOn(theme.accent) },
    dark: { "--background": s.background, "--surface": s.surface, "--muted": s.muted, "--border": s.border, "--input": s.border, "--accent": s.accent },
  };
}

export function applyTheme(input) {
  const vars = themeVars(input);
  const root = document.documentElement;
  const dark = isDark(vars);
  root.classList.toggle("dark", dark);
  for (const [k, v] of Object.entries(vars.brand)) root.style.setProperty(k, v);
  for (const [k, v] of Object.entries(vars.dark)) {
    if (dark) root.style.setProperty(k, v);
    else root.style.removeProperty(k);
  }
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(vars));
  } catch {}
}

// Exécuté avant le premier rendu (voir app/layout.js) : pas de flash de couleur.
export const THEME_SCRIPT = `(function(){try{var t=JSON.parse(localStorage.getItem("${STORAGE_KEY}"));if(!t)return;var r=document.documentElement,d=t.mode==="dark"||(t.mode==="system"&&matchMedia("(prefers-color-scheme: dark)").matches);r.classList.toggle("dark",d);var k;for(k in t.brand)r.style.setProperty(k,t.brand[k]);if(d)for(k in t.dark)r.style.setProperty(k,t.dark[k])}catch(e){}})()`;
