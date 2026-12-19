// Fabriquer, ouvrir, signer et vérifier : les .pokapp et leur catalogue, côté serveur.
// Ce fichier existe à l'identique dans github.com/open-pokko/mini-apps (shared/pokapp-node.ts). Le format : docs/pokapp.md.
import { createHash, createPrivateKey, createPublicKey, generateKeyPairSync, sign, verify } from "node:crypto";
import { gunzipSync, gzipSync } from "node:zlib";
import { appFault, MAX_CATALOG, MAX_FILE, MAX_UNPACKED, readCatalog, type Catalog, type PokApp } from "./pokapp.ts";

// `code` : « damaged », « heavy », ou ce que rend appFault (« version », le nom d'un champ…).
export class Refused extends Error {
  code: string;

  constructor(code: string) {
    super(code);
    this.code = code;
  }
}

export const digest = (bytes: Buffer | string) => createHash("sha256").update(bytes).digest("hex");

// Toujours le même ordre, et un en-tête gzip sans date ni système : deux fabrications donnent le même fichier.
const ORDER = ["format", "version", "id", "release", "name", "icon", "description", "author", "lang", "translations", "html", "data"];
export function pack(app: PokApp): Buffer {
  const fault = appFault(app);
  if (fault) throw new Refused(fault);
  const bytes = gzipSync(JSON.stringify(Object.fromEntries(ORDER.filter((key) => app[key] !== undefined).map((key) => [key, app[key]]))), { level: 9 });
  bytes[9] = 255;
  if (bytes.length > MAX_FILE) throw new Refused("heavy");
  return bytes;
}

// Le fichier vient peut-être d'un inconnu. Il est ouvert en mémoire, jamais au-delà de MAX_UNPACKED, et rien n'y est exécuté.
export function unpack(bytes: Buffer): PokApp {
  if (bytes.length > MAX_FILE) throw new Refused("heavy");
  let app: unknown;
  try {
    app = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(gunzipSync(bytes, { maxOutputLength: MAX_UNPACKED })));
  } catch (error) {
    throw new Refused(error.code === "ERR_BUFFER_TOO_LARGE" ? "heavy" : "damaged");
  }
  const fault = appFault(app);
  if (fault) throw new Refused(fault);
  return app as PokApp;
}

// ── Le catalogue signé ──
// { signed, signatures } : `signed` est le catalogue en texte, octet pour octet ce qui a été signé. Le lire avant d'avoir vérifié
// la signature n'aurait pas de sens. Plusieurs signatures : on change de clé sans couper ceux qui ne connaissent que l'ancienne.
// Les clés (Ed25519) s'écrivent en base64 : PKCS#8 pour la clé secrète, SPKI pour la clé publique.
export type Sealed = { signed: string; signatures: { key: string; sig: string }[] };

// Ce texte devant ce qu'on signe : la signature ne peut servir à rien d'autre.
const stamped = (signed: string) => Buffer.from(`pokapp-catalog\n${signed}`);
const publicKey = (key: string) => createPublicKey({ key: Buffer.from(key, "base64"), format: "der", type: "spki" });
// Le petit nom d'une clé publique, pour s'y retrouver. Il ne prouve rien.
export const keyName = (key: string) => digest(Buffer.from(key, "base64")).slice(0, 16);

export function newKeys() {
  const pair = generateKeyPairSync("ed25519");
  return { secret: pair.privateKey.export({ format: "der", type: "pkcs8" }).toString("base64"), public: pair.publicKey.export({ format: "der", type: "spki" }).toString("base64") };
}

export function seal(catalog: Catalog, secrets: string[]): string {
  if (!readCatalog(catalog)) throw new Refused("catalog");
  const signed = JSON.stringify(catalog);
  const signatures = secrets.map((secret) => {
    const key = createPrivateKey({ key: Buffer.from(secret, "base64"), format: "der", type: "pkcs8" });
    if (key.asymmetricKeyType !== "ed25519") throw new Refused("key");
    return { key: keyName(createPublicKey(key).export({ format: "der", type: "spki" }).toString("base64")), sig: sign(null, stamped(signed), key).toString("base64") };
  });
  return `${JSON.stringify({ signed, signatures } satisfies Sealed)}\n`;
}

export function readSealed(text: string): Sealed | null {
  if (text.length > MAX_CATALOG) return null;
  try {
    const { signed, signatures } = JSON.parse(text);
    return typeof signed === "string" && Array.isArray(signatures) && signatures.length <= 8 && signatures.every((s) => typeof s?.sig === "string") ? { signed, signatures } : null;
  } catch {
    return null;
  }
}

// La clé, parmi celles à qui on fait confiance, qui a vraiment signé ce texte.
export const signerOf = ({ signed, signatures }: Sealed, trusted: string[]) =>
  trusted.find((key) => {
    const known = publicKey(key);
    return known.asymmetricKeyType === "ed25519" && signatures.some(({ sig }) => verify(null, stamped(signed), known, Buffer.from(sig, "base64")));
  }) ?? null;

export function catalogOf({ signed }: Sealed): Catalog | null {
  try {
    return readCatalog(JSON.parse(signed));
  } catch {
    return null;
  }
}
