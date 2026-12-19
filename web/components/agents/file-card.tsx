"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Copy, Download, Eye, FileCode, FileImage, FileSpreadsheet, FileText, Globe, Play } from "lucide-react";
import { Markdown } from "@/components/beautiful-ui/streaming-text";
import { Cage } from "@/components/agents/cage";
import { FileViewer, viewable } from "@/components/agents/file-viewer";
import { KeepStrip, useKeep } from "@/components/agents/mini-app-cards";
import { Segmented } from "@/components/ui/segmented";
import { Button } from "@/components/ui/button";
import { copyText, useToast } from "@/components/ui/feedback";
import { Modal, ModalHeader } from "@/components/ui/modal";
import { language, t } from "@/lib/i18n";
import { still } from "@/lib/mini-apps";
import { cn } from "@/lib/utils";

const weight = (bytes: number) => (bytes < 1024 ? t("{0} octets", bytes) : t("{0} Ko", (bytes / 1024).toLocaleString(language(), { maximumFractionDigits: 1 })));

// Un bloc de code que le contenu ne peut pas refermer : sa barrière est plus longue que les siennes.
function fenced(text: string, name: string) {
  const longest = Math.max(2, ...(text.match(/`+/g) ?? []).map((run) => run.length));
  const fence = "`".repeat(longest + 1);
  return `${fence}${name.split(".").at(-1)}\n${text.trimEnd()}\n${fence}`;
}

// Un fichier écrit par un Pok : à ouvrir ici, ou à télécharger.
const isPage = (name: string) => /\.(html?|svg)$/i.test(name);

// La miniature d'une page : ni script, ni requête vers l'extérieur.
const THUMB_POLICY = "default-src 'none'; style-src 'unsafe-inline'; img-src data: blob:; font-src data:";

// Le genre d'un fichier, d'après son nom : l'icône, la couleur et l'aperçu qui vont avec.
type Kind = "pdf" | "image" | "sheet" | "code" | "text" | "page" | "other";
function kindOf(name: string): Kind {
  const ext = name.split(".").at(-1)?.toLowerCase() ?? "";
  if (ext === "pdf") return "pdf";
  if (/^(png|jpe?g|webp|gif)$/.test(ext)) return "image";
  if (/^(csv|tsv)$/.test(ext)) return "sheet";
  if (/^(html?|svg)$/.test(ext)) return "page";
  if (/^(md|txt|log)$/.test(ext)) return "text";
  if (/^(js|mjs|ts|tsx|jsx|py|json|ya?ml|toml|sh|css|sql|rs|go|java|c|cpp|h|rb|php|xml|ini)$/.test(ext)) return "code";
  return "other";
}
const LOOK: Record<Kind, { icon: any; color: string; label: string }> = {
  pdf: { icon: FileText, color: "#EF4444", label: "PDF" },
  image: { icon: FileImage, color: "#22C55E", label: t("Image") },
  sheet: { icon: FileSpreadsheet, color: "#10B981", label: t("Tableau") },
  code: { icon: FileCode, color: "#8B5CF6", label: t("Code") },
  text: { icon: FileText, color: "#3B82F6", label: t("Texte") },
  page: { icon: Globe, color: "#F59E0B", label: t("Page web") },
  other: { icon: FileText, color: "#71717A", label: t("Fichier") },
};

// Le texte d'un petit fichier, pour l'aperçu (au-delà de 200 Ko, on ne le charge pas).
function useText(url: string, wanted: boolean) {
  const [text, setText] = useState<string | null>(null);
  useEffect(() => {
    if (!wanted) return;
    let gone = false;
    fetch(`${url}?text`).then((r) => (r.ok ? r.text() : null)).then((t) => !gone && setText(t), () => {});
    return () => {
      gone = true;
    };
  }, [url, wanted]);
  return text;
}

// La première page d'un PDF, dessinée en petit.
function PdfThumb({ url, onPages }: { url: string; onPages: (n: number) => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let gone = false;
    (async () => {
      try {
        const response = await fetch(url);
        if (!response.ok) return;
        const { getDocumentProxy } = await import("unpdf");
        const doc = await getDocumentProxy(new Uint8Array(await response.arrayBuffer()));
        if (gone) return;
        onPages(doc.numPages);
        const page = await doc.getPage(1);
        const base = page.getViewport({ scale: 1 });
        const viewport = page.getViewport({ scale: (220 / base.width) * Math.min(window.devicePixelRatio || 1, 2) });
        const el = canvas.current;
        if (!el || gone) return;
        el.width = Math.floor(viewport.width);
        el.height = Math.floor(viewport.height);
        await page.render({ canvasContext: el.getContext("2d"), viewport, canvas: el }).promise;
        if (!gone) setReady(true);
      } catch {}
    })();
    return () => {
      gone = true;
    };
  }, [url, onPages]);
  return <canvas ref={canvas} aria-hidden className={cn("mx-auto mt-3 w-[150px] rounded-[3px] bg-white shadow-raised transition-[opacity,transform] duration-500 group-hover:-translate-y-1 group-hover:rotate-[-1.5deg]", ready ? "opacity-100" : "opacity-0")} />;
}

// Quelques lignes d'un CSV, en mini-tableau.
function SheetThumb({ text }: { text: string }) {
  const lines = text.split(/\r?\n/).filter(Boolean).slice(0, 6);
  const sep = (lines[0]?.match(/;/g)?.length ?? 0) > (lines[0]?.match(/,/g)?.length ?? 0) ? ";" : lines[0]?.includes("\t") ? "\t" : ",";
  const rows = lines.map((l) => l.split(sep).slice(0, 5).map((c) => c.replace(/^"|"$/g, "")));
  return (
    <table className="w-full text-micro">
      <tbody>
        {rows.map((r, i) => (
          <tr key={i} className={cn("card-rise", i === 0 ? "font-semibold text-foreground" : "text-ink-2")} style={{ animationDelay: `${i * 40}ms` }}>
            {r.map((c, j) => <td key={j} className="max-w-[9rem] truncate border-b border-border px-2 py-1">{c}</td>)}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

// `agentId` : on est dans la conversation, où la carte propose de garder la page.
export function FileCard({ file, agentId }: { file: { id: string; name: string; size: number }; agentId?: string }) {
  const page = isPage(file.name);
  const keeping = useKeep(file, agentId);
  const kept = keeping?.kept;
  const [code, setCode] = useState(false);
  const [content, setContent] = useState<string | null>(null);
  const [reading, setReading] = useState(false);
  const [pages, setPages] = useState(0);
  const [done, setDone] = useState<"copy" | "download" | null>(null);
  const readable = viewable(file.name);
  const toast = useToast();
  const url = `/api/files/${file.id}`;
  const kind = kindOf(file.name);
  const look = LOOK[kind];
  const textual = (kind === "text" || kind === "code" || kind === "sheet" || kind === "page") && file.size < 200_000;
  const text = useText(url, textual);
  const lines = text?.split(/\r?\n/).length ?? 0;

  async function preview() {
    if (readable) return setReading(true);
    if (kept) return keeping!.open(kept.id);
    try {
      const response = await fetch(`${url}?text`);
      if (!response.ok) throw new Error(t("Ce fichier a été effacé."));
      setContent(await response.text());
    } catch (e) {
      toast(t("Impossible d’ouvrir le fichier"), { tone: "error", detail: e.message });
    }
  }
  const flash = (what: "copy" | "download") => {
    setDone(what);
    setTimeout(() => setDone(null), 1600);
  };
  const copy = async () => text !== null && (await copyText(text)) && (flash("copy"), toast(t("Copié"), { detail: file.name }));

  const Icon = look.icon;
  const meta = [kept ? t("Dans tes mini-apps") : look.label, weight(file.size), pages > 1 ? t("{0} pages", pages) : null, text !== null && kind !== "page" && lines > 1 ? t("{0} lignes", lines) : null].filter(Boolean).join(" · ");
  const thumbPdf = kind === "pdf" && file.size < 15_000_000;
  const hasPreview = kind === "image" || thumbPdf || (textual && text !== null);

  return (
    <div className="group mt-1.5 w-full max-w-md overflow-hidden rounded-card border border-border bg-surface transition-[border-color,transform,box-shadow] duration-200 hover:-translate-y-0.5 hover:border-border-strong hover:shadow-raised" style={{ animation: "fade-up 260ms var(--ease-out) both" }}>
      {hasPreview && (
        // L'aperçu : un clic l'ouvre en grand.
        <button type="button" onClick={preview} aria-label={t("Aperçu de {0}", file.name)} className="relative block h-40 w-full overflow-hidden border-b border-border text-left" style={{ background: `color-mix(in oklab, ${look.color} 7%, var(--muted))` }}>
          {kind === "image" && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={url} alt="" loading="lazy" className="size-full object-cover transition-transform duration-500 group-hover:scale-105" style={{ animation: "wx-fade 500ms var(--ease-out) both" }} />
          )}
          {thumbPdf && <PdfThumb url={url} onPages={setPages} />}
          {kind === "sheet" && text !== null && <div className="p-2"><SheetThumb text={text} /></div>}
          {(kind === "text" || kind === "code") && text !== null && (
            <pre className="whitespace-pre-wrap break-words p-3 font-mono text-[11px] leading-[1.55] text-ink-2" style={{ animation: "wx-fade 400ms var(--ease-out) both" }}>{text.split(/\r?\n/).slice(0, 12).join("\n")}</pre>
          )}
          {kind === "page" && text !== null && (
            // Une miniature de la page, sans script : rien ne s'y exécute.
            <iframe title={file.name} sandbox="" tabIndex={-1} srcDoc={`<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${THUMB_POLICY}">${still(text)}`} className="pointer-events-none absolute left-0 top-0 h-[400%] w-[400%] origin-top-left scale-[0.25] border-0 bg-white" />
          )}
          <span aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-surface to-transparent" />
          <span className="pointer-events-none absolute right-2 top-2 rounded-full bg-black/55 px-2 py-0.5 text-micro font-medium text-white backdrop-blur-sm transition-opacity mouse:opacity-0 mouse:group-hover:opacity-100">
            {page ? t("Ouvrir") : t("Aperçu")}
          </span>
        </button>
      )}
      <div className="flex items-center gap-3 p-2.5">
        <span className="grid size-10 shrink-0 place-items-center rounded-control transition-transform duration-200 group-hover:scale-105" style={{ color: look.color, background: `color-mix(in oklab, ${look.color} 15%, transparent)` }}><Icon size={19} /></span>
        <button type="button" onClick={preview} className="min-w-0 flex-1 text-left">
          <span className="block truncate text-ui font-medium hover:underline">{file.name}</span>
          <span className="block truncate text-caption tabular-nums text-ink-3">{meta}</span>
        </button>
        {page ? <Button size="sm" variant={keeping && agentId && !kept ? "secondary" : "primary"} onClick={preview}><Play size={13} /> {t("Ouvrir")}</Button> : !hasPreview && <Button variant="ghost" icon aria-label={t("Aperçu de {0}", file.name)} onClick={preview}><Eye size={17} /></Button>}
        {text !== null && kind !== "page" && (
          <Button variant="ghost" icon aria-label={t("Copier le contenu")} onClick={copy}>{done === "copy" ? <Check size={17} className="wx-in text-success" /> : <Copy size={16} />}</Button>
        )}
        <Button asChild icon>
          <a href={url} download={file.name} aria-label={t("Télécharger {0}", file.name)} onClick={() => flash("download")}>
            {done === "download" ? <Check size={17} className="wx-in" /> : <Download size={17} />}
          </a>
        </Button>
      </div>
      {keeping && agentId && text !== null && <KeepStrip keeping={keeping} />}
      {reading && <FileViewer file={file} onClose={() => setReading(false)} />}
      {content !== null && (
        <Modal label={file.name} onClose={() => setContent(null)} className={cn(page ? "max-w-5xl" : "max-w-3xl", "max-sm:pt-[var(--safe-top)]")}>
          <ModalHeader title={file.name} onClose={() => setContent(null)}>
            {page && <Segmented size="sm" label={t("Affichage")} value={code} onChange={setCode} options={[{ id: false, label: t("Page") }, { id: true, label: t("Code") }]} />}
          </ModalHeader>
          {keeping && !code && (
            <div className="flex items-center gap-3 px-6 pb-3 max-sm:px-4">
              <p className="min-w-0 flex-1 text-caption text-muted-foreground">{t("C’est un essai : ce que tu y écris s’efface en fermant.")}</p>
              <Button size="sm" variant="primary" busy={!!keeping.busy} onClick={async () => { const id = await keeping.keep(keeping.older); if (id) keeping.open(id); }}>{keeping.older ? t("Remplacer « {0} »", keeping.older.name) : t("Garder")}</Button>
            </div>
          )}
          <div className="max-h-[70dvh] overflow-y-auto px-6 pb-6 max-sm:px-4">
            {page && !code ? <Cage html={content} title={file.name} className="h-[calc(70dvh-1.5rem)] w-full rounded-card border border-border" /> : <Markdown text={/\.md$/i.test(file.name) ? content : fenced(content, file.name)} />}
          </div>
        </Modal>
      )}
    </div>
  );
}
