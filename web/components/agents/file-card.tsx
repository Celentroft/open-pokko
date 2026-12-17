"use client";

import { useState } from "react";
import { Download, Eye, FileText, Play } from "lucide-react";
import { Markdown } from "@/components/beautiful-ui/streaming-text";
import { PageView } from "@/components/agents/page-view";
import { FileViewer, viewable } from "@/components/agents/file-viewer";
import { Segmented } from "@/components/ui/segmented";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/feedback";
import { Modal, ModalHeader } from "@/components/ui/modal";
import { language, t } from "@/lib/i18n";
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

export function FileCard({ file }: { file: { id: string; name: string; size: number } }) {
  const page = isPage(file.name);
  const [code, setCode] = useState(false);
  const [content, setContent] = useState<string | null>(null);
  const [reading, setReading] = useState(false);
  const readable = viewable(file.name);
  const toast = useToast();
  const url = `/api/files/${file.id}`;

  async function preview() {
    if (readable) return setReading(true);
    try {
      const response = await fetch(`${url}?text`);
      if (!response.ok) throw new Error(t("Ce fichier a été effacé."));
      setContent(await response.text());
    } catch (e) {
      toast(t("Impossible d’ouvrir le fichier"), { tone: "error", detail: e.message });
    }
  }

  return (
    <div className="mt-1.5 flex w-full max-w-md items-center gap-3 rounded-card border border-border bg-surface p-2.5" style={{ animation: "fade-up 260ms var(--ease-out) both" }}>
      <span className="grid size-10 shrink-0 place-items-center rounded-control bg-muted text-muted-foreground"><FileText size={19} /></span>
      <button type="button" onClick={preview} className="min-w-0 flex-1 text-left">
        <span className="block truncate text-ui font-medium hover:underline">{file.name}</span>
        <span className="block text-caption tabular-nums text-ink-3">{weight(file.size)}</span>
      </button>
      {page ? <Button size="sm" variant="primary" onClick={preview}><Play size={13} /> {t("Ouvrir")}</Button> : <Button variant="ghost" icon aria-label={t("Aperçu de {0}", file.name)} onClick={preview}><Eye size={17} /></Button>}
      <Button asChild icon><a href={url} download={file.name} aria-label={t("Télécharger {0}", file.name)}><Download size={17} /></a></Button>
      {reading && <FileViewer file={file} onClose={() => setReading(false)} />}
      {content !== null && (
        <Modal label={file.name} onClose={() => setContent(null)} className={cn(page ? "max-w-5xl" : "max-w-3xl", "max-sm:pt-[var(--safe-top)]")}>
          <ModalHeader title={file.name} onClose={() => setContent(null)}>
            {page && <Segmented size="sm" label={t("Affichage")} value={code} onChange={setCode} options={[{ id: false, label: t("Page") }, { id: true, label: t("Code") }]} />}
          </ModalHeader>
          <div className="max-h-[70dvh] overflow-y-auto px-6 pb-6 max-sm:px-4">
            {page && !code ? <PageView source={content} title={file.name} /> : <Markdown text={/\.md$/i.test(file.name) ? content : fenced(content, file.name)} />}
          </div>
        </Modal>
      )}
    </div>
  );
}
