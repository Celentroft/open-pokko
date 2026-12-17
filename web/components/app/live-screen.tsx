"use client";

import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/client";
import { readableOn } from "@/lib/theme";
import { cn } from "@/lib/utils";
import { t } from "@/lib/i18n";

// Noms des touches pour le terrier (ceux de xdotool).
const KEYS: Record<string, string> = {
  Enter: "Return", Backspace: "BackSpace", Tab: "Tab", Escape: "Escape", Delete: "Delete", Home: "Home", End: "End",
  ArrowLeft: "Left", ArrowRight: "Right", ArrowUp: "Up", ArrowDown: "Down", PageUp: "Prior", PageDown: "Next",
  F1: "F1", F2: "F2", F3: "F3", F4: "F4", F5: "F5", F6: "F6", F7: "F7", F8: "F8", F9: "F9", F10: "F10", F11: "F11", F12: "F12",
};
const WIDTH = 1280;
const HEIGHT = 800;

export type ScreenState = { live: boolean; fps: number; error: string; stream?: boolean };

// Le curseur d'un Pok qui agit sur le bureau (événements « cursor » du direct).
type Cursor = { name: string; color: string; x?: number; y?: number; x2?: number; y2?: number; kind: string; at: number };
const CURSOR_MS = 6000;

// Une flèche à sa couleur et une étiquette à son nom. Elle glisse d'une action à l'autre,
// fait une onde quand il clique, et s'efface quand il ne fait plus rien.
function PokCursor({ cursor, scale, left, top, now }: { cursor: Cursor; scale: number; left: number; top: number; now: number }) {
  const ink = readableOn(cursor.color);
  const idle = now - cursor.at > CURSOR_MS;
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute left-0 top-0 z-10 transition-[transform,opacity] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]"
      style={{ transform: `translate(${left + (cursor.x ?? 0) * scale}px, ${top + (cursor.y ?? 0) * scale}px)`, opacity: idle ? 0 : 1 }}
    >
      {cursor.kind === "click" && <span key={cursor.at} className="absolute -left-3 -top-3 size-6 rounded-full border-2" style={{ borderColor: cursor.color, animation: "ping 700ms ease-out both" }} />}
      <svg width="26" height="26" viewBox="0 0 22 22" className="-translate-x-[3px] -translate-y-[2px] drop-shadow-[0_1px_2px_rgba(0,0,0,0.45)]">
        <path d="M3 2.5v15.2l4.4-4.1 2.9 6.2 2.6-1.2-2.9-6.1h6.1z" fill={cursor.color} stroke="#fff" strokeWidth="1.4" strokeLinejoin="round" />
      </svg>
      <span
        className="absolute left-5 top-5 whitespace-nowrap rounded-full px-3 py-1.5 text-[13px] font-semibold leading-none shadow-[0_2px_6px_rgba(0,0,0,0.35)]"
        style={{ background: cursor.color, color: ink }}
      >
        {cursor.name}
        {(cursor.kind === "type" || cursor.kind === "key") && !idle && <span className="ml-1 opacity-70">⌨</span>}
      </span>
    </div>
  );
}

// Le bureau d'un terrier en direct. Les images arrivent en flux (le terrier les pousse quand l'écran
// change) ; un terrier d'avant le direct est interrogé à la place. Souris, clavier, coller et glisser
// partent vers le terrier. `full` : remplit la page (onglet « Prendre la main »).
export function LiveScreen({ id, name, control = true, full = false, onState }: { id: string; name: string; control?: boolean; full?: boolean; onState?: (state: ScreenState) => void }) {
  const [image, setImage] = useState("");
  const [error, setError] = useState("");
  const box = useRef<HTMLDivElement>(null);
  const picture = useRef<HTMLImageElement>(null);
  // Les gestes partent l'un après l'autre, pour arriver dans l'ordre.
  const queue = useRef(Promise.resolve());
  const typed = useRef({ text: "", timer: 0 });
  const wheel = useRef(0);
  const press = useRef<{ x: number; y: number; at: number } | null>(null);
  const frames = useRef<number[]>([]);
  const report = useRef(onState);
  report.current = onState;
  const [cursors, setCursors] = useState<Record<string, Cursor>>({});
  const [area, setArea] = useState({ width: 0, height: 0 });
  const [now, setNow] = useState(Date.now());

  // La taille de l'écran affiché, pour poser les curseurs au bon endroit (bandes noires comprises).
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => setArea({ width: entry.contentRect.width, height: entry.contentRect.height }));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  // Les curseurs inactifs s'effacent : il faut se redessiner de temps en temps.
  useEffect(() => {
    if (!Object.keys(cursors).length) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [cursors]);

  useEffect(() => {
    let open = true;
    let polling = false;
    const shown = (src: string) => {
      setImage(src);
      setError("");
      const now = Date.now();
      frames.current = [...frames.current.filter((at) => now - at < 2000), now];
    };
    // Repli : une capture toutes les demi-secondes, tant que le direct n'arrive pas.
    let streamed = 0;
    const poll = async () => {
      if (polling) return;
      polling = true;
      while (open && Date.now() - streamed > 4000) {
        let pause = 500;
        if (!document.hidden) {
          try {
            const { image } = await api(`computers/${id}`, "POST", { kind: "screen" });
            if (open && Date.now() - streamed > 4000) shown(`data:image/jpeg;base64,${image}`);
          } catch (e) {
            if (open) setError(e.message);
            pause = 3000;
          }
        }
        await new Promise((r) => setTimeout(r, pause));
      }
      polling = false;
    };
    // Le direct reste ouvert (le navigateur le reconnecte seul) : dès qu'une image arrive, le repli s'arrête.
    const source = new EventSource(`/api/computers/${id}/stream`);
    source.onmessage = (e) => {
      streamed = Date.now();
      if (open) shown(`data:image/jpeg;base64,${e.data}`);
    };
    // Un Pok vient d'agir. Un glisser part du point de départ puis file vers l'arrivée.
    source.addEventListener("cursor", (e) => {
      if (!open) return;
      const cursor: Cursor = JSON.parse((e as MessageEvent).data);
      if (cursor.x === undefined) return;
      setNow(Date.now());
      setCursors((all) => ({ ...all, [cursor.name]: cursor }));
      if (cursor.x2 !== undefined) setTimeout(() => open && setCursors((all) => ({ ...all, [cursor.name]: { ...cursor, x: cursor.x2, y: cursor.y2, kind: "move" } })), 350);
    });
    // Un écran immobile n'envoie une image que toutes les 3 s : sans nouvelles depuis 4 s, on passe aux captures.
    const watchdog = setInterval(() => {
      if (open && Date.now() - streamed > 4000) poll();
    }, 1000);
    const meter = setInterval(() => {
      const now = Date.now();
      const recent = frames.current.filter((at) => now - at < 2000);
      report.current?.({ live: !!recent.length || now - (frames.current.at(-1) ?? 0) < 5000, fps: Math.round(recent.length / 2), error: "", stream: now - streamed < 4000 });
    }, 1000);
    return () => {
      open = false;
      source.close();
      clearInterval(watchdog);
      clearInterval(meter);
    };
  }, [id]);

  const act = (body: Record<string, unknown>) => {
    queue.current = queue.current.then(() => api(`computers/${id}`, "POST", body).then(() => {}, (e) => setError(e.message)));
  };

  // Les lettres tapées vite partent ensemble.
  const flush = () => {
    window.clearTimeout(typed.current.timer);
    if (typed.current.text) act({ kind: "type", text: typed.current.text });
    typed.current.text = "";
  };
  const type = (text: string) => {
    typed.current.text += text;
    window.clearTimeout(typed.current.timer);
    typed.current.timer = window.setTimeout(flush, 120);
  };

  // Position dans l'écran du terrier, en tenant compte des bandes autour de l'image.
  const point = (e: { clientX: number; clientY: number }) => {
    const area = (picture.current ?? box.current)!.getBoundingClientRect();
    const scale = Math.min(area.width / WIDTH, area.height / HEIGHT);
    const left = area.left + (area.width - WIDTH * scale) / 2;
    const top = area.top + (area.height - HEIGHT * scale) / 2;
    const clamp = (n: number, max: number) => Math.min(max - 1, Math.max(0, Math.round(n)));
    return { x: clamp((e.clientX - left) / scale, WIDTH), y: clamp((e.clientY - top) / scale, HEIGHT) };
  };

  function onKeyDown(e: React.KeyboardEvent) {
    // Ctrl+V reste au navigateur : il déclenche « coller », qu'on retape dans le terrier.
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "v") return;
    const special = KEYS[e.key];
    const shortcut = (e.ctrlKey || e.altKey || e.metaKey) && /^[a-z0-9]$/i.test(e.key) && !e.getModifierState("AltGraph");
    if (!special && !shortcut && e.key.length !== 1) return;
    e.preventDefault();
    if (!special && !shortcut) return type(e.key);
    flush();
    const mods = [(e.ctrlKey || e.metaKey) && "ctrl", e.altKey && "alt", e.shiftKey && "shift"].filter(Boolean);
    act({ kind: "key", keys: [...mods, special ?? e.key.toLowerCase()].join("+") });
  }

  return (
    <div className={cn("flex flex-col gap-2", full && "h-full")}>
      <div
        ref={box}
        tabIndex={control ? 0 : undefined}
        role={control ? "application" : "img"}
        aria-label={t("Bureau de {0}", name)}
        className={cn(
          "relative w-full cursor-default overflow-hidden outline-none",
          full ? "min-h-0 flex-1 bg-black" : "aspect-[8/5] rounded-card border border-border bg-muted focus:border-ring",
          !control && "pointer-events-none",
        )}
        onMouseDown={(e) => {
          if (e.button !== 0) return;
          box.current!.focus();
          press.current = { ...point(e), at: Date.now() };
        }}
        onMouseUp={(e) => {
          if (e.button !== 0 || !press.current) return;
          const from = press.current;
          press.current = null;
          const to = point(e);
          flush();
          // Bouton tenu et souris déplacée : on glisse (sélection, fenêtre…).
          if (Math.hypot(to.x - from.x, to.y - from.y) > 6) act({ kind: "drag", x: from.x, y: from.y, x2: to.x, y2: to.y });
          else act({ kind: "click", ...to, double: e.detail === 2 });
        }}
        onContextMenu={(e) => {
          e.preventDefault();
          flush();
          act({ kind: "click", ...point(e), button: "right" });
        }}
        onWheel={(e) => {
          // Un envoi par geste, pas un par cran.
          if (Date.now() - wheel.current < 200) return;
          wheel.current = Date.now();
          act({ kind: "scroll", ...point(e), direction: e.deltaY < 0 ? "up" : "down" });
        }}
        onKeyDown={onKeyDown}
        onPaste={(e) => {
          e.preventDefault();
          flush();
          const text = e.clipboardData.getData("text");
          if (text) act({ kind: "type", text });
        }}
      >
        {image && area.width > 0 && (() => {
          const scale = Math.min(area.width / WIDTH, area.height / HEIGHT);
          const left = (area.width - WIDTH * scale) / 2;
          const top = (area.height - HEIGHT * scale) / 2;
          return Object.values(cursors).map((c) => <PokCursor key={c.name} cursor={c} scale={scale} left={left} top={top} now={now} />);
        })()}
        {image ? (
          <img ref={picture} src={image} alt={t("Écran de {0}", name)} draggable={false} className={cn("size-full select-none", full && "object-contain")} />
        ) : (
          <span className="grid size-full place-items-center text-ui text-muted-foreground">{t("Ouverture du bureau…")}</span>
        )}
      </div>
      {!full && <p className="text-caption text-muted-foreground" role="status">{error || (control && t("Clique dans l’écran pour prendre la main : souris, clavier et coller fonctionnent."))}</p>}
      {full && error && <p role="status" className="absolute bottom-4 left-1/2 -translate-x-1/2 rounded-full bg-background/90 px-3 py-1.5 text-caption text-destructive">{error}</p>}
    </div>
  );
}
