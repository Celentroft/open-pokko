"use client";

import { useEffect, useRef, useState } from "react";
import { Download, LoaderCircle, Minus, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Modal, ModalHeader } from "@/components/ui/modal";
import { t } from "@/lib/i18n";

// Lire un fichier sans quitter l'app : un PDF page par page (un scan aussi), une image.
// Plein écran sur téléphone (le dialogue l'est déjà), pincer ou +/− pour zoomer.

export const viewable = (name: string) => /\.(pdf|png|jpe?g|webp|gif)$/i.test(name);

const ZOOMS = [0.5, 0.75, 1, 1.25, 1.5, 2, 3];

// Une page dessinée seulement quand elle approche de l'écran : un PDF de 80 pages reste léger.
function Page({ doc, number, width }: { doc: any; number: number; width: number }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [ratio, setRatio] = useState(1.414);
  const [seen, setSeen] = useState(number <= 2);

  useEffect(() => {
    const el = canvas.current;
    if (!el || seen) return;
    const watch = new IntersectionObserver(([entry]) => entry.isIntersecting && setSeen(true), { rootMargin: "800px" });
    watch.observe(el);
    return () => watch.disconnect();
  }, [seen]);

  useEffect(() => {
    if (!seen || !width) return;
    let task: any;
    let gone = false;
    (async () => {
      const page = await doc.getPage(number);
      const base = page.getViewport({ scale: 1 });
      setRatio(base.height / base.width);
      const scale = (width / base.width) * Math.min(window.devicePixelRatio || 1, 2);
      const viewport = page.getViewport({ scale });
      const el = canvas.current;
      if (!el || gone) return;
      el.width = Math.floor(viewport.width);
      el.height = Math.floor(viewport.height);
      task = page.render({ canvasContext: el.getContext("2d"), viewport, canvas: el });
      await task.promise.catch(() => {});
    })();
    return () => {
      gone = true;
      task?.cancel?.();
    };
  }, [doc, number, width, seen]);

  return (
    <canvas
      ref={canvas}
      aria-label={t("Page {0}", number)}
      className="mx-auto block rounded-[4px] bg-white shadow-raised"
      style={{ width, height: width * ratio }}
    />
  );
}

function Pdf({ url, zoom, onPages }: { url: string; zoom: number; onPages: (n: number) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const [doc, setDoc] = useState<any>(null);
  const [error, setError] = useState("");
  const [fit, setFit] = useState(0);

  useEffect(() => {
    let gone = false;
    (async () => {
      try {
        const response = await fetch(url);
        if (!response.ok) throw new Error(t("Ce fichier a été effacé."));
        const { getDocumentProxy } = await import("unpdf");
        const loaded = await getDocumentProxy(new Uint8Array(await response.arrayBuffer()));
        if (gone) return;
        setDoc(loaded);
        onPages(loaded.numPages);
      } catch (e) {
        if (!gone) setError(e.message);
      }
    })();
    return () => {
      gone = true;
    };
  }, [url, onPages]);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = new ResizeObserver(() => setFit(Math.min(el.clientWidth - 24, 760)));
    measure.observe(el);
    return () => measure.disconnect();
  }, []);

  return (
    <div ref={box} className="min-h-0 flex-1 overflow-auto bg-muted/40 px-3 py-4">
      {error ? (
        <p className="py-10 text-center text-ui text-ink-3">{error}</p>
      ) : !doc ? (
        <p className="flex items-center justify-center gap-2 py-10 text-ui text-ink-3"><LoaderCircle size={16} className="animate-spin" /> {t("Ouverture…")}</p>
      ) : (
        <div className="flex w-max min-w-full flex-col items-center gap-3">
          {Array.from({ length: doc.numPages }, (_, i) => <Page key={i} doc={doc} number={i + 1} width={Math.round(fit * zoom)} />)}
        </div>
      )}
    </div>
  );
}

export function FileViewer({ file, onClose }: { file: { id: string; name: string }; onClose: () => void }) {
  const url = `/api/files/${file.id}`;
  const pdf = /\.pdf$/i.test(file.name);
  const [zoom, setZoom] = useState(2);
  const [pages, setPages] = useState(0);
  const step = (by: number) => setZoom((z) => Math.min(ZOOMS.length - 1, Math.max(0, z + by)));
  return (
    <Modal label={file.name} onClose={onClose} className="flex flex-col max-sm:pt-[var(--safe-top)] sm:h-[92dvh] sm:max-w-4xl">
      <ModalHeader title={file.name} onClose={onClose} className="border-b border-border pb-3">
        {pages > 0 && <span className="text-caption tabular-nums text-ink-3 max-sm:hidden">{pages > 1 ? t("{0} pages", pages) : t("1 page")}</span>}
        <span className="flex items-center rounded-control border border-border">
          <Button variant="ghost" icon size="sm" onClick={() => step(-1)} disabled={zoom === 0} aria-label={t("Dézoomer")}><Minus size={15} /></Button>
          <span className="w-11 text-center text-caption tabular-nums">{Math.round(ZOOMS[zoom] * 100)} %</span>
          <Button variant="ghost" icon size="sm" onClick={() => step(1)} disabled={zoom === ZOOMS.length - 1} aria-label={t("Zoomer")}><Plus size={15} /></Button>
        </span>
        <Button asChild variant="ghost" icon><a href={url} download={file.name} aria-label={t("Télécharger {0}", file.name)}><Download size={17} /></a></Button>
      </ModalHeader>
      {pdf ? (
        <Pdf url={url} zoom={ZOOMS[zoom]} onPages={setPages} />
      ) : (
        <div className="grid min-h-0 flex-1 place-items-center overflow-auto bg-muted/40 p-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={url} alt={file.name} className="max-w-none rounded-[4px]" style={{ width: `${ZOOMS[zoom] * 100}%`, maxWidth: ZOOMS[zoom] <= 1 ? "100%" : undefined }} />
        </div>
      )}
    </Modal>
  );
}
