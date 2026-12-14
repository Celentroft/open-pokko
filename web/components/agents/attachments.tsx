"use client";

import { FileText, X } from "lucide-react";
import { MAX_FILE_BYTES, type Upload } from "@/lib/files";
import { t } from "@/lib/i18n";

const base64 = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1] ?? "");
    reader.onerror = () => reject(new Error("Fichier illisible."));
    reader.readAsDataURL(blob);
  });

// Une grande photo est réduite avant l'envoi : le modèle n'a pas besoin de plus, et c'est bien plus rapide.
async function shrink(file: File): Promise<Blob> {
  if (!/^image\/(png|jpeg|webp)$/.test(file.type)) return file;
  const image = await createImageBitmap(file);
  const scale = Math.min(1, 1600 / Math.max(image.width, image.height));
  if (scale === 1 && file.size < 1_000_000) return file;
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(image.width * scale);
  canvas.height = Math.round(image.height * scale);
  const context = canvas.getContext("2d");
  context.fillStyle = "#fff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve) => canvas.toBlob((blob) => resolve(blob ?? file), "image/jpeg", 0.85));
}

export async function toUpload(file: File): Promise<Upload> {
  const blob = await shrink(file).catch(() => file);
  if (blob.size > MAX_FILE_BYTES) throw new Error(t("« {0} » dépasse 8 Mo.", file.name));
  return { name: file.name || "image.jpg", type: blob.type, data: await base64(blob) };
}

// Les pièces jointes : vignettes pour les images, étiquettes pour les documents.
export function Attachments({ files, onRemove }: { files: { id?: string; name: string; type?: string; kind?: string; data?: string }[]; onRemove?: (index: number) => void }) {
  return (
    <ul className="flex flex-wrap gap-2">
      {files.map((f, i) => {
        const image = f.kind === "image" || f.type?.startsWith("image/");
        const src = f.id ? `/api/files/${f.id}` : `data:${f.type};base64,${f.data}`;
        return (
          <li key={i} className="flex max-w-full items-center gap-2 rounded-control border border-border bg-surface py-1.5 pl-1.5 pr-3 text-ui text-foreground">
            {image ? <img src={src} alt="" className="size-9 shrink-0 rounded-chip object-cover" /> : <span className="grid size-9 shrink-0 place-items-center rounded-chip bg-muted"><FileText size={18} /></span>}
            <span className="max-w-[200px] truncate font-medium">{f.name}</span>
            {onRemove && (
              <button type="button" aria-label={t("Retirer {0}", f.name)} onClick={() => onRemove(i)} className="grid size-6 shrink-0 place-items-center rounded-full text-ink-3 hover:bg-accent hover:text-foreground">
                <X size={14} />
              </button>
            )}
          </li>
        );
      })}
    </ul>
  );
}
