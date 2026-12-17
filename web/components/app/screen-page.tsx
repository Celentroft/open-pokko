"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ClipboardPaste, Keyboard, Maximize, Minimize, Monitor } from "lucide-react";
import { LiveScreen, type ScreenState } from "@/components/app/live-screen";
import { Menu } from "@/components/ui/menu";
import { api } from "@/lib/client";
import { cn } from "@/lib/utils";
import { t } from "@/lib/i18n";

// Combinaisons que le navigateur garderait pour lui : on les envoie par un menu.
const COMBOS = [
  ["ctrl+alt+Delete", "Ctrl + Alt + Suppr"],
  ["alt+Tab", "Alt + Tab"],
  ["alt+F4", "Alt + F4"],
  ["ctrl+w", "Ctrl + W"],
  ["ctrl+t", "Ctrl + T"],
  ["ctrl+l", "Ctrl + L"],
  ["super", "Super"],
  ["Escape", "Échap"],
];

// « Prendre la main » : le bureau d'un terrier en grand, dans son propre onglet, pour se connecter
// à la main quelque part ou réparer ce qui coince. Souris, clavier, coller et glisser passent.
export function ScreenPage({ computer, onBack }: { computer: any; onBack: () => void }) {
  const [state, setState] = useState<ScreenState>({ live: false, fps: 0, error: "" });
  const [full, setFull] = useState(false);
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!computer) return;
    const before = document.title;
    document.title = `${computer.name} · ${t("Bureau")}`;
    return () => {
      document.title = before;
    };
  }, [computer]);
  useEffect(() => {
    const sync = () => setFull(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", sync);
    return () => document.removeEventListener("fullscreenchange", sync);
  }, []);

  if (!computer || !computer.burrow) {
    return (
      <main className="grid h-dvh place-items-center bg-background p-6 text-center text-foreground">
        <div>
          <Monitor size={28} className="mx-auto text-ink-3" />
          <p className="mt-3 text-muted-foreground">{t("Ce terrier n’existe plus ou n’est pas à toi.")}</p>
          <button onClick={onBack} className="mt-4 text-ui font-medium underline">{t("Retour aux ordinateurs")}</button>
        </div>
      </main>
    );
  }
  const usable = computer.online && !computer.paused;
  const send = (keys: string) => api(`computers/${computer.id}`, "POST", { kind: "key", keys }).catch(() => {});
  const paste = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text) await api(`computers/${computer.id}`, "POST", { kind: "type", text: text.slice(0, 4000) });
    } catch {}
  };
  const bar = "flex h-8 items-center gap-1.5 rounded-full px-3 text-caption font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground";

  return (
    <div ref={root} className="flex h-dvh flex-col bg-black text-foreground">
      <header className="flex h-12 shrink-0 items-center gap-2 border-b border-border bg-background px-3">
        <button onClick={onBack} aria-label={t("Retour")} className="grid size-8 place-items-center rounded-full text-muted-foreground hover:bg-accent hover:text-foreground"><ArrowLeft size={17} /></button>
        <span className="grid size-7 place-items-center rounded-[8px] bg-muted text-muted-foreground"><Monitor size={15} /></span>
        <span className="min-w-0 truncate text-ui font-semibold">{computer.name}</span>
        <span className="flex items-center gap-1.5 rounded-full bg-accent px-2 py-0.5 text-micro text-muted-foreground">
          <span className={cn("size-1.5 rounded-full", !usable ? "bg-border-strong" : state.live && state.stream ? "animate-pulse bg-success" : "bg-warning")} />
          {!usable ? t("Éteint") : !state.live ? t("Connexion…") : state.stream ? (state.fps > 1 ? t("En direct · {0} i/s", state.fps) : t("En direct")) : t("Mode secours · {0} i/s", state.fps)}
        </span>
        <div className="ml-auto flex items-center gap-1">
          <button onClick={paste} className={bar} title={t("Colle le texte de ton presse-papiers dans le terrier")}><ClipboardPaste size={15} /> <span className="max-sm:hidden">{t("Coller")}</span></button>
          <Menu
            label={t("Touches spéciales")}
            align="end"
            items={COMBOS.map(([keys, label]) => ({ label: t(label), onSelect: () => send(keys) }))}
            trigger={<button className={bar}><Keyboard size={15} /> <span className="max-sm:hidden">{t("Touches")}</span></button>}
          />
          <button onClick={() => (document.fullscreenElement ? document.exitFullscreen() : root.current?.requestFullscreen())} className={bar} aria-label={full ? t("Quitter le plein écran") : t("Plein écran")}>
            {full ? <Minimize size={15} /> : <Maximize size={15} />}
          </button>
        </div>
      </header>
      <div className="relative min-h-0 flex-1">
        {usable ? (
          <LiveScreen id={computer.id} name={computer.name} full onState={setState} />
        ) : (
          <p className="grid h-full place-items-center text-muted-foreground">{t("Le terrier est éteint ou en pause.")}</p>
        )}
      </div>
      <footer className="shrink-0 border-t border-border bg-background px-4 py-1.5 text-center text-micro text-ink-3">
        {t("Clique dans l’écran pour prendre la main : souris, clavier, glisser et Ctrl+V passent. Tes Poks voient ce que tu fais.")}
      </footer>
    </div>
  );
}
