"use client";

import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/client";
import { cn } from "@/lib/utils";
import { t } from "@/lib/i18n";

// Noms des touches pour le terrier (ceux de xdotool).
const KEYS: Record<string, string> = {
  Enter: "Return", Backspace: "BackSpace", Tab: "Tab", Escape: "Escape", Delete: "Delete", Home: "Home", End: "End",
  ArrowLeft: "Left", ArrowRight: "Right", ArrowUp: "Up", ArrowDown: "Down", PageUp: "Prior", PageDown: "Next",
};

// Le bureau d'un terrier en direct : une image rafraîchie en continu, sur laquelle on clique et on tape.
// `control` : souris et clavier partent vers le terrier ; sinon, on regarde seulement.
export function LiveScreen({ id, name, control = true }: { id: string; name: string; control?: boolean }) {
  const [image, setImage] = useState("");
  const [error, setError] = useState("");
  const box = useRef<HTMLDivElement>(null);
  // Les gestes partent l'un après l'autre, pour arriver dans l'ordre.
  const queue = useRef(Promise.resolve());
  const typed = useRef({ text: "", timer: 0 });
  const wheel = useRef(0);

  useEffect(() => {
    let open = true;
    (async () => {
      while (open) {
        let pause = 500;
        // Onglet caché : on ne demande rien.
        if (!document.hidden) {
          try {
            const { image } = await api(`computers/${id}`, "POST", { kind: "screen" });
            if (!open) return;
            setImage(`data:image/jpeg;base64,${image}`);
            setError("");
          } catch (e) {
            if (!open) return;
            setError(e.message);
            pause = 3000;
          }
        }
        await new Promise((r) => setTimeout(r, pause));
      }
    })();
    return () => {
      open = false;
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
    typed.current.timer = window.setTimeout(flush, 150);
  };

  const point = (e: React.MouseEvent) => {
    const area = box.current!.getBoundingClientRect();
    const clamp = (n: number, max: number) => Math.min(max - 1, Math.max(0, Math.round(n * max)));
    return { x: clamp((e.clientX - area.left) / area.width, 1280), y: clamp((e.clientY - area.top) / area.height, 800) };
  };

  function onKeyDown(e: React.KeyboardEvent) {
    // Ctrl+V reste au navigateur : il déclenche « coller », qu'on retape dans le terrier.
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "v") return;
    const special = KEYS[e.key];
    const shortcut = (e.ctrlKey || e.altKey) && /^[a-z0-9]$/i.test(e.key) && !e.getModifierState("AltGraph");
    if (!special && !shortcut && e.key.length !== 1) return;
    e.preventDefault();
    if (!special && !shortcut) return type(e.key);
    flush();
    const mods = [e.ctrlKey && "ctrl", e.altKey && "alt", e.shiftKey && "shift"].filter(Boolean);
    act({ kind: "key", keys: [...mods, special ?? e.key.toLowerCase()].join("+") });
  }

  return (
    <div className="flex flex-col gap-2">
      <div
        ref={box}
        tabIndex={control ? 0 : undefined}
        role={control ? "application" : "img"}
        aria-label={t("Bureau de {0}", name)}
        className={cn("relative aspect-[8/5] w-full cursor-default overflow-hidden rounded-card border border-border bg-muted outline-none focus:border-ring", !control && "pointer-events-none")}
        onClick={(e) => {
          box.current!.focus();
          flush();
          act({ kind: "click", ...point(e), double: e.detail === 2 });
        }}
        onContextMenu={(e) => {
          e.preventDefault();
          act({ kind: "click", ...point(e), button: "right" });
        }}
        onWheel={(e) => {
          // Un envoi par geste, pas un par cran.
          if (Date.now() - wheel.current < 250) return;
          wheel.current = Date.now();
          act({ kind: "scroll", ...point(e), direction: e.deltaY < 0 ? "up" : "down" });
        }}
        onKeyDown={onKeyDown}
        onPaste={(e) => {
          e.preventDefault();
          const text = e.clipboardData.getData("text");
          if (text) act({ kind: "type", text });
        }}
      >
        {image ? (
          <img src={image} alt={t("Écran de {0}", name)} draggable={false} className="size-full select-none" />
        ) : (
          <span className="grid size-full place-items-center text-ui text-muted-foreground">{t("Ouverture du bureau…")}</span>
        )}
      </div>
      <p className="text-caption text-muted-foreground" role="status">{error || (control && t("Clique dans l’écran pour prendre la main : souris, clavier et coller fonctionnent."))}</p>
    </div>
  );
}
