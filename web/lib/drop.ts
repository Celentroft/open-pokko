import { READABLE } from "@/lib/documents";

// Les fichiers déposés, dossiers compris. Les entrées se lisent tout de suite : le navigateur les efface après l'évènement.
export async function filesFrom(data: DataTransfer): Promise<File[]> {
  const entries = Array.from(data.items).map((i) => i.webkitGetAsEntry?.()).filter(Boolean);
  if (!entries.some((e) => e.isDirectory)) return Array.from(data.files);
  return (await Promise.all(entries.map((e) => walk(e)))).flat();
}

async function walk(entry: any): Promise<File[]> {
  if (entry.name.startsWith(".")) return [];
  if (entry.isFile) return [await new Promise<File>((resolve, reject) => entry.file(resolve, reject))];
  const reader = entry.createReader();
  const children: any[] = [];
  // Un dossier se lit par paquets de cent.
  for (;;) {
    const batch: any[] = await new Promise((resolve, reject) => reader.readEntries(resolve, reject));
    if (!batch.length) break;
    children.push(...batch);
  }
  return (await Promise.all(children.map(walk))).flat();
}

// D'un dossier entier, on ne garde que ce qui se lit.
export const readable = (files: File[]) => files.filter((f) => READABLE.test(f.name) && !f.name.startsWith("."));
