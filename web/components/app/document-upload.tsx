"use client";

import { useRef, useState } from "react";
import { Check, FilePlus2, FileText, FolderPlus, Globe, NotebookPen, TriangleAlert, X } from "lucide-react";
import { Button, Spinner } from "@/components/ui/button";
import { useToast } from "@/components/ui/feedback";
import { Field } from "@/components/ui/field";
import { Menu } from "@/components/ui/menu";
import { Modal, ModalHeader } from "@/components/ui/modal";
import { api } from "@/lib/client";
import { MAX_DOCUMENT_BYTES } from "@/lib/documents";
import { filesFrom, readable } from "@/lib/drop";
import { plural } from "@/lib/format";
import { cn } from "@/lib/utils";
import { fromServer, t } from "@/lib/i18n";

type Item = { key: number; name: string; state: "waiting" | "reading" | "done" | "failed"; detail?: string };
export type Access = { agents?: string[]; everyone?: boolean };

export const KIND_ICONS = { file: FileText, page: Globe, note: NotebookPen };
export const lengthOf = (d: any) => (d.paged ? plural(d.pages, "page") : plural(Math.max(1, Math.round(d.chars / 6)), t("mot")));

const MAX_AT_ONCE = 200;
let keys = 0;

async function upload(file: File, { agents = [], everyone }: Access) {
  if (file.size > MAX_DOCUMENT_BYTES) throw new Error(t("Plus de 30 Mo."));
  const query = new URLSearchParams([["name", file.name], ...agents.map((id) => ["agent", id]), ...(everyone ? [["everyone", "1"]] : [])]);
  const response = await fetch(`/api/documents?${query}`, { method: "POST", headers: { "Content-Type": "application/octet-stream" }, body: file });
  const json = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(fromServer(json.error || "Action impossible. Vérifie que le serveur tourne, puis réessaie."));
  return json;
}

// Envoie les fichiers l'un après l'autre : le serveur lit et indexe chacun avant le suivant.
export function useDocuments({ access, onChange }: { access: Access; onChange: () => Promise<any> }) {
  const [items, setItems] = useState<Item[]>([]);
  const [dragging, setDragging] = useState(false);
  const queue = useRef<Promise<any>>(Promise.resolve());
  const toast = useToast();
  const set = (key: number, changes: Partial<Item>) => setItems((all) => all.map((i) => (i.key === key ? { ...i, ...changes } : i)));

  function add(files: File[]) {
    if (files.length > MAX_AT_ONCE) toast(t("{0} fichiers à la fois au maximum", MAX_AT_ONCE), { tone: "info" });
    const added = files.slice(0, MAX_AT_ONCE).map((file) => ({ file, key: ++keys }));
    if (!added.length) return void toast(t("Rien à lire ici"), { tone: "info", detail: t("PDF, Word, PowerPoint, OpenDocument et texte sont acceptés.") });
    setItems((all) => [...all.filter((i) => i.state !== "done"), ...added.map(({ file, key }) => ({ key, name: file.name, state: "waiting" as const }))]);
    queue.current = queue.current.then(async () => {
      for (const { file, key } of added) {
        set(key, { state: "reading" });
        try {
          const doc = await upload(file, access);
          set(key, { state: "done", detail: doc.updated ? t("mis à jour") : doc.paged ? plural(doc.pages, "page") : undefined });
          await onChange();
        } catch (e) {
          set(key, { state: "failed", detail: e.message });
        }
      }
      // Ce qui a marché s'efface tout seul ; ce qui a échoué attend d'être lu.
      setTimeout(() => setItems((all) => all.filter((i) => !(i.state === "done" && added.some((a) => a.key === i.key)))), 2500);
    });
  }

  const drop = {
    onDragOver: (e: React.DragEvent) => {
      if (!e.dataTransfer.types.includes("Files")) return;
      e.preventDefault();
      setDragging(true);
    },
    onDragLeave: (e: React.DragEvent) => !e.currentTarget.contains(e.relatedTarget as Node) && setDragging(false),
    onDrop: (e: React.DragEvent) => {
      if (!e.dataTransfer.types.includes("Files")) return;
      e.preventDefault();
      e.stopPropagation();
      setDragging(false);
      const folder = Array.from(e.dataTransfer.items).some((i) => i.webkitGetAsEntry?.()?.isDirectory);
      filesFrom(e.dataTransfer).then((files) => add(folder ? readable(files) : files), () => toast(t("Dossier illisible"), { tone: "error" }));
    },
  };
  return { items, add, drop, dragging, dismiss: (key: number) => setItems((all) => all.filter((i) => i.key !== key)) };
}

// Ce qui est en train d'être lu.
export function Uploads({ items, onDismiss }: { items: Item[]; onDismiss: (key: number) => void }) {
  if (!items.length) return null;
  return (
    <ul role="status" className="flex max-h-56 flex-col gap-0.5 overflow-y-auto rounded-card border border-border p-1.5">
      {items.map((i) => (
        <li key={i.key} className="flex min-h-7 items-center gap-2 px-2 text-caption">
          <span className="grid size-4 shrink-0 place-items-center">
            {i.state === "reading" ? <Spinner size={13} /> : i.state === "done" ? <Check size={14} className="text-success" /> : i.state === "failed" ? <TriangleAlert size={13} className="text-destructive" /> : <span className="size-1.5 rounded-full bg-border-strong" />}
          </span>
          <span className={cn("min-w-0 flex-1", i.state === "failed" ? "py-1 [overflow-wrap:anywhere]" : "truncate", i.state === "waiting" && "text-ink-3")}>{i.state === "failed" ? i.detail : i.name}</span>
          {i.state === "failed" ? (
            <button type="button" aria-label={t("Masquer")} onClick={() => onDismiss(i.key)} className="grid size-6 shrink-0 place-items-center rounded-full text-ink-3 hover:bg-accent hover:text-foreground"><X size={13} /></button>
          ) : (
            <span className="shrink-0 tabular-nums text-ink-3">{i.state === "reading" ? t("lecture…") : i.detail}</span>
          )}
        </li>
      ))}
    </ul>
  );
}

// Une page web ou un texte écrit sur place.
function Compose({ kind, access, onChange, onClose }: { kind: "page" | "note"; access: Access; onChange: () => Promise<any>; onClose: () => void }) {
  const [url, setUrl] = useState("");
  const [name, setName] = useState("");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const toast = useToast();
  const page = kind === "page";
  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const doc = await api("documents", "POST", { ...(page ? { url: url.trim() } : { name: name.trim(), text }), ...access });
      await onChange();
      toast(doc.updated ? t("« {0} » mis à jour", doc.name) : t("« {0} » ajouté", doc.name));
      onClose();
    } catch (e) {
      setError(e.message);
      setBusy(false);
    }
  }
  return (
    <Modal label={page ? t("Ajouter une page web") : t("Écrire une note")} onClose={onClose} dismissable={!text} className={page ? "max-w-[480px]" : "max-w-[620px]"}>
      <ModalHeader title={page ? t("Ajouter une page web") : t("Écrire une note")} onClose={onClose} />
      <form onSubmit={save} className="flex flex-col gap-4 px-6 pb-6 pt-2 max-sm:px-4">
        {page ? (
          <Field label={t("Adresse")} hint={t("Le texte de la page est gardé tel qu’il est aujourd’hui. Tu pourras la faire relire.")}>
            {(p) => <input {...p} data-autofocus className="field" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://…" inputMode="url" spellCheck={false} />}
          </Field>
        ) : (
          <>
            <Field label={t("Titre")}>{(p) => <input {...p} data-autofocus className="field" value={name} maxLength={120} onChange={(e) => setName(e.target.value)} placeholder={t("Horaires du club, recettes, règles de la maison…")} />}</Field>
            <Field label={t("Texte")}>{(p) => <textarea {...p} className="field min-h-52 resize-y py-2.5" value={text} onChange={(e) => setText(e.target.value)} />}</Field>
          </>
        )}
        {error && <p role="alert" className="text-caption text-destructive">{error}</p>}
        <div className="flex justify-end gap-2">
          <Button type="button" onClick={onClose}>{t("Annuler")}</Button>
          <Button type="submit" variant="primary" busy={busy} disabled={page ? !url.trim() : !text.trim()}>{t("Ajouter")}</Button>
        </div>
      </form>
    </Modal>
  );
}

export function AddDocuments({ access, onFiles, onChange, trigger }: { access: Access; onFiles: (files: File[]) => void; onChange: () => Promise<any>; trigger: React.ReactNode }) {
  const files = useRef<HTMLInputElement>(null);
  const folder = useRef<HTMLInputElement>(null);
  const [compose, setCompose] = useState<"page" | "note" | null>(null);
  const picked = (filter: (files: File[]) => File[]) => (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files?.length) onFiles(filter(Array.from(e.target.files)));
    e.target.value = "";
  };
  return (
    <>
      <Menu
        label={t("Ajouter des documents")}
        trigger={trigger}
        items={[
          { label: t("Des fichiers"), icon: FilePlus2, onSelect: () => files.current?.click() },
          { label: t("Un dossier"), icon: FolderPlus, onSelect: () => folder.current?.click() },
          { label: t("Une page web"), icon: Globe, onSelect: () => setCompose("page") },
          { label: t("Une note"), icon: NotebookPen, onSelect: () => setCompose("note") },
        ]}
      />
      <input ref={files} type="file" multiple hidden aria-label={t("Des fichiers")} onChange={picked((f) => f)} />
      <input ref={folder} type="file" multiple hidden aria-label={t("Un dossier")} onChange={picked(readable)} {...({ webkitdirectory: "" } as any)} />
      {compose && <Compose kind={compose} access={access} onChange={onChange} onClose={() => setCompose(null)} />}
    </>
  );
}
