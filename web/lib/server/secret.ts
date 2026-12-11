import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

export const dataDir = () => process.env.POKKO_DATA_DIR || path.join(process.cwd(), "data");

// Clé de chiffrement : variable POKKO_SECRET, sinon fichier généré à côté de la base.
function key() {
  if (!globalThis.__pokkoKey) {
    let secret = process.env.POKKO_SECRET;
    if (!secret) {
      const file = path.join(dataDir(), "secret.key");
      if (!existsSync(file)) writeFileSync(file, randomBytes(32).toString("hex"), { mode: 0o600, flag: "wx" });
      secret = readFileSync(file, "utf8").trim();
    }
    globalThis.__pokkoKey = createHash("sha256").update(secret).digest();
  }
  return globalThis.__pokkoKey;
}

const PREFIX = "enc1:";

export function encrypt(text) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  const body = Buffer.concat([cipher.update(text, "utf8"), cipher.final()]);
  return PREFIX + Buffer.concat([iv, cipher.getAuthTag(), body]).toString("base64");
}

export function decrypt(value) {
  if (!value?.startsWith(PREFIX)) return value;
  const raw = Buffer.from(value.slice(PREFIX.length), "base64");
  const decipher = createDecipheriv("aes-256-gcm", key(), raw.subarray(0, 12));
  decipher.setAuthTag(raw.subarray(12, 28));
  return Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]).toString("utf8");
}
