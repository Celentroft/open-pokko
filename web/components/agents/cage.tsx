"use client";

import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { RotateCw, ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { readChanges, type Changes, type Values } from "@/lib/mini-apps";
import { cn } from "@/lib/utils";
import { t } from "@/lib/i18n";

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
export function Cage({ html, title, values, onSave, onFull, onTyping, id, className }: { html: string; title: string; values?: () => Values; onSave?: (changes: Changes) => void; onFull?: () => void; onTyping?: () => void; id?: string; className?: string }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [stopped, setStopped] = useState<keyof typeof STOPPED | null>(() => (values && !(window as any).trustedTypes ? "old" : id && stuck === id ? "frozen" : null));
  const latest = useRef({ html, values, onSave, onFull, onTyping });
  latest.current = { html, values, onSave, onFull, onTyping };

  useEffect(() => {
    if (stopped) return;
    let heard: number[] = []; // les derniers messages
    let starts: number[] = [];
    let gone: ReturnType<typeof setTimeout> | undefined;
    let alive: ReturnType<typeof setTimeout> | undefined;
    const started = () => sessionStorage.removeItem(STARTING);
    // Retirée sur-le-champ : dans Safari, l'app partage notre fil, et un flot de messages passerait devant la mise à jour de React.
    const halt = () => flushSync(() => setStopped("busy"));
    const listen = (e: MessageEvent) => {
      const cage = frame.current?.contentWindow;
      // Une page qui s'en va n'a déjà plus de fenêtre : c'est le seul message qu'on écoute alors, et il ne sait qu'arrêter l'app.
      if (!cage || e.origin !== "null" || (e.source !== cage && !(e.source === null && e.data === "leaving"))) return;
      const now = Date.now();
      heard = [...heard.filter((at) => now - at < 1000), now];
      if (heard.length > 60) return halt();
      const { html, values, onSave, onFull, onTyping } = latest.current;
      if (e.data === "ready") {
        // Vide et prête, au départ ou après un location.reload() : on lui donne l'app, avec ses données d'aujourd'hui.
        clearTimeout(gone);
        starts = [...starts.filter((at) => now - at < 10_000), now];
        if (starts.length > 10) return halt();
        if (id) {
          sessionStorage.setItem(STARTING, id);
          clearTimeout(alive);
          alive = setTimeout(started, 3000);
        }
        cage.postMessage({ html, data: values?.(), dark: document.documentElement.classList.contains("dark"), words: { ok: t("OK"), cancel: t("Annuler") } }, "*");
      } else if (e.data === "leaving") {
        clearTimeout(gone);
        gone = setTimeout(() => setStopped("left"), 2000);
      } else if (e.data === "full") onFull?.();
      else if (e.data === "typing") onTyping?.();
      else {
        const changes = readChanges(e.data?.save);
        if (changes) onSave?.(changes);
      }
    };
    window.addEventListener("message", listen);
    window.addEventListener("pagehide", started);
    // La cage a pu se charger avant qu'on écoute : on la relance.
    if (frame.current) frame.current.src = "/mini-app.html";
    return () => {
      clearTimeout(gone);
      clearTimeout(alive);
      started();
      window.removeEventListener("message", listen);
      window.removeEventListener("pagehide", started);
    };
  }, [stopped, id]);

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
  return <iframe ref={frame} title={title} sandbox="allow-scripts" referrerPolicy="no-referrer" className={className} />;
}
