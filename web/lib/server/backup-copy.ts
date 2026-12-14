import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import path from "node:path";
import { listBackups } from "./backup";
import { getSetting, setSetting } from "./db";
import { listHosts } from "./mcp";
import { dataDir } from "./secret";
import { sendFiles, sshKey } from "./servers";

// Une copie de chaque sauvegarde sur un des serveurs de l'administrateur : si le disque lâche, elle reste.

const KEEP = 14;
const RETRY_MS = 3600_000; // un serveur éteint : on réessaie toutes les heures
const SETTING = "backupCopy";

// key : envoyer aussi la clé de chiffrement, pour pouvoir tout retrouver.
type Copy = { userId: number; server: string; key: boolean; sent?: string | null; at?: number | null; tried?: number; error?: string | null };
const read = (): Copy | null => getSetting(SETTING, null);
const keyFile = () => path.join(dataDir(), "secret.key");
const hasKey = () => !process.env.POKKO_SECRET && existsSync(keyFile());

// Chaque installation a son dossier : deux Open-Pokko ne s'effacent pas leurs copies.
const folder = (userId: number) => `open-pokko-backups/${createHash("sha256").update(sshKey(userId).public).digest("hex").slice(0, 8)}`;

export function copyState(userId: number) {
  const copy = read();
  const mine = copy?.userId === userId ? copy : null;
  return {
    servers: listHosts(userId).map((h) => h.name),
    hasKey: hasKey(),
    copy: copy && { server: copy.server, key: copy.key, at: copy.at ?? null, error: copy.error ?? null, folder: mine ? `~/${folder(userId)}` : null, mine: !!mine },
  };
}

export async function chooseCopy(userId: number, input: any) {
  if (!input?.server) return setSetting(SETTING, null);
  const host = listHosts(userId).find((h) => h.name === input.server);
  if (!host) throw new Error("Ce serveur n’existe plus.");
  setSetting(SETTING, { userId, server: host.name, key: input.key === true && hasKey() });
  await copyNow();
}

const going = () => ((globalThis as any).__pokkoCopy ??= { busy: false });

export async function copyNow() {
  const copy = read();
  const [last] = listBackups();
  if (!copy || !last || going().busy) return;
  going().busy = true;
  let result: Partial<Copy>;
  try {
    const host = listHosts(copy.userId).find((h) => h.name === copy.server);
    if (!host) throw new Error("Ce serveur n’existe plus.");
    const files = [{ from: path.join(dataDir(), "backups", last.name), name: last.name }, ...(copy.key && hasKey() ? [{ from: keyFile(), name: "secret.key" }] : [])];
    await sendFiles(copy.userId, host, folder(copy.userId), files, { pattern: /^pokko-\d{4}-\d{2}-\d{2}\.db$/, keep: KEEP, drop: copy.key ? [] : ["secret.key"] });
    result = { sent: last.name, at: Date.now(), error: null };
  } catch (error) {
    result = { error: String(error.message).slice(0, 300) };
  } finally {
    going().busy = false;
  }
  // Le réglage a pu changer pendant l'envoi.
  const now = read();
  if (now?.server === copy.server && now.userId === copy.userId) setSetting(SETTING, { ...now, ...result, tried: Date.now() });
}

// Appelé par le planificateur : envoie la dernière sauvegarde si elle n'est pas encore partie.
export function copyDue(now = Date.now()) {
  const copy = read();
  const [last] = listBackups();
  return !!copy && !!last && copy.sent !== last.name && now - (copy.tried ?? 0) > RETRY_MS;
}
