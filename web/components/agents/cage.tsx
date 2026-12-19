"use client";

import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { RotateCw, ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { readChanges, type Changes, type Values } from "@/lib/mini-apps";
import { cn } from "@/lib/utils";
import { language, t } from "@/lib/i18n";

// Pourquoi une app a été arrêtée.
const STOPPED = {
  busy: t("Cette app s’emballait : elle a été arrêtée."),
  left: t("Cette app a voulu ouvrir une autre page : elle a été arrêtée."),
  frozen: t("La dernière fois, cette app a bloqué la page."),
  old: t("Ce navigateur est trop ancien pour protéger tes données. Mets-le à jour pour ouvrir tes mini-apps."),
};

// L'app qui démarre. Encore notée au chargement suivant de la page : elle a bloqué l'onglet, on ne la relance pas toute seule.
const STARTING = "pokko-app-start";
let stuck: string | null = null;
try {
  stuck = sessionStorage.getItem(STARTING);
} catch {}

// Une page écrite par un Pok, vivante mais enfermée : sans accès à l'app, au compte ni à Internet. Son code est hostile, et
// public/mini-app.html décrit les murs. Le seul passage vers nous est ici : on n'écoute que ce cadre-là, et il ne peut
// demander qu'une chose, enregistrer ses propres données. Sans `values` (page ouverte dans le chat), rien n'est enregistré.
export function Cage({ html, title, values, onSave, onFull, onTyping, id, focus, className }: { focus?: boolean; html: string; title: string; values?: () => Values; onSave?: (changes: Changes) => void; onFull?: () => void; onTyping?: () => void; id?: string; className?: string }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [stopped, setStopped] = useState<keyof typeof STOPPED | null>(() => (values && !(window as any).trustedTypes ? "old" : id && stuck === id ? "frozen" : null));
  const latest = useRef({ html, values, onSave, onFull, onTyping });
  latest.current = { html, values, onSave, onFull, onTyping };

  useEffect(() => {
    if (stopped) return;
    let heard: { at: number; took: number }[] = []; // les derniers messages, et le temps passé à les lire
    let starts: number[] = [];
    let pipe: MessagePort | undefined;
    let gone: ReturnType<typeof setTimeout> | undefined;
    let alive: ReturnType<typeof setTimeout> | undefined;
    const started = () => sessionStorage.removeItem(STARTING);
    // Retirée sur-le-champ : dans Safari, l'app partage notre fil, et un flot de messages passerait devant la mise à jour de React.
    const halt = () => {
      pipe?.close();
      flushSync(() => setStopped("busy"));
    };
    // Trop de messages, ou trop lourds : le navigateur les déballe ici, quand on lit `data`.
    const read = (e: MessageEvent) => {
      const now = Date.now();
      const start = performance.now();
      const { data } = e;
      heard = [...heard.filter((m) => now - m.at < 1000), { at: now, took: performance.now() - start }];
      if (heard.length <= 60 && heard.reduce((ms, m) => ms + m.took, 0) < 300) return data;
      halt();
    };
    // Vide et prête, au départ ou après un location.reload() : on lui donne l'app, avec ses données d'aujourd'hui, et un tuyau
    // neuf. Le code de l'app ne voit pas ce tuyau, et personne d'autre ne l'a.
    const listen = (e: MessageEvent) => {
      const cage = frame.current?.contentWindow;
      if (!cage || e.source !== cage || e.origin !== "null" || read(e) !== "ready") return;
      clearTimeout(gone);
      const now = Date.now();
      starts = [...starts.filter((at) => now - at < 10_000), now];
      if (starts.length > 10) return halt();
      if (id) {
        sessionStorage.setItem(STARTING, id);
        clearTimeout(alive);
        alive = setTimeout(started, 3000);
      }
      const { port1, port2 } = new MessageChannel();
      pipe = port1;
      pipe.onmessage = obey;
      const { html, values } = latest.current;
      cage.postMessage({ html, data: values?.(), dark: document.documentElement.classList.contains("dark"), lang: language(), words: { ok: t("OK"), cancel: t("Annuler") } }, "*", [port2]);
      // Le clavier va à l'app sans cliquer dedans : seulement à l'ouverture, jamais pendant qu'on écrit ailleurs.
      if (focus && starts.length === 1) frame.current?.focus();
    };
    const obey = (e: MessageEvent) => {
      const data = read(e);
      const { onSave, onFull, onTyping } = latest.current;
      if (data === "leaving") {
        // Elle est déjà revenue (location.reload()) : c'est l'adieu de la page d'avant.
        if (e.target !== pipe) return;
        clearTimeout(gone);
        gone = setTimeout(() => setStopped("left"), 2000);
      } else if (data === "full") onFull?.();
      else if (data === "typing") onTyping?.();
      else {
        const changes = readChanges(data?.save);
        if (changes) onSave?.(changes);
      }
    };
    window.addEventListener("message", listen);
    window.addEventListener("pagehide", started);
    // La cage a pu se charger avant qu'on écoute : on la relance.
    if (frame.current) frame.current.src = "/mini-app.html";
    return () => {
      clearTimeout(alive);
      started();
      window.removeEventListener("message", listen);
      window.removeEventListener("pagehide", started);
      // Ce que l'app enregistre en partant arrive juste après.
      setTimeout(() => {
        clearTimeout(gone);
        pipe?.close();
      }, 1000);
    };
  }, [stopped, id, focus]);

  if (stopped) {
    return (
      <div className={cn("grid place-items-center p-6 text-center", className)}>
        <div role="alert" className="flex max-w-xs flex-col items-center">
          <ShieldAlert size={26} strokeWidth={1.5} className="text-ink-3" aria-hidden />
          <p className="mt-3 text-ui text-muted-foreground">{STOPPED[stopped]}</p>
          {stopped !== "old" && <Button className="mt-4" onClick={() => ((stuck = null), setStopped(null))}><RotateCw size={15} /> {t("Relancer")}</Button>}
        </div>
      </div>
    );
  }
  return <iframe ref={frame} title={title} sandbox="allow-scripts" referrerPolicy="no-referrer" className={cn("outline-none", className)} />;
}
