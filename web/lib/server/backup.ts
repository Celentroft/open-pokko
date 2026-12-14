import { chmodSync, existsSync, mkdirSync, readdirSync, renameSync, rmSync, statSync } from "node:fs";
import path from "node:path";
import { db } from "./db";
import { dataDir } from "./secret";

// Une copie de la base par jour, à côté d'elle. Les clés y restent chiffrées : il faut aussi `secret.key` pour les relire.
const KEEP = 7;
const NAME = /^pokko-\d{4}-\d{2}-\d{2}\.db$/;
const folder = () => path.join(dataDir(), "backups");
const today = () => `pokko-${new Date().toLocaleDateString("sv")}.db`;

export const listBackups = () =>
  existsSync(folder())
    ? readdirSync(folder())
        .filter((name) => NAME.test(name))
        .sort()
        .reverse()
        .map((name) => {
          const { size, mtimeMs } = statSync(path.join(folder(), name));
          return { name, size, at: mtimeMs };
        })
    : [];

// Copie cohérente, même pendant qu'on écrit. Renvoie le chemin du fichier.
export function backup() {
  mkdirSync(folder(), { recursive: true, mode: 0o700 });
  const file = path.join(folder(), today());
  const draft = `${file}.tmp`;
  rmSync(draft, { force: true });
  db().prepare("VACUUM INTO ?").run(draft);
  chmodSync(draft, 0o600);
  renameSync(draft, file);
  for (const old of listBackups().slice(KEEP)) rmSync(path.join(folder(), old.name), { force: true });
  return file;
}

export function dailyBackup() {
  if (existsSync(path.join(folder(), today()))) return;
  try {
    backup();
  } catch (error) {
    console.warn("[pokko] sauvegarde :", error.message);
  }
}
