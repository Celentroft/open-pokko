// Fixe les images que « La maison » installe : lit l'empreinte publiée pour un commit, et l'écrit dans
// lib/server/house-images.json. À lancer par un mainteneur, puis relire le changement et le commiter.
//   node scripts/pin-house.mjs notes <commit de den>      node scripts/pin-house.mjs voice <commit de chirp>
// Sans compte : si le registre refuse ici, il refusera aussi chez les utilisateurs (image privée ou absente).
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";

const FILE = new URL("../lib/server/house-images.json", import.meta.url);
const images = JSON.parse(readFileSync(FILE, "utf8"));
const [service, commit] = process.argv.slice(2);
const stop = (text) => (console.error(text), process.exit(1));
if (!Object.hasOwn(images, service) || !/^[0-9a-f]{40}$/.test(commit ?? "")) stop("Usage : node scripts/pin-house.mjs <voice|notes> <commit entier, 40 caractères>");

const repository = images[service].image.replace("ghcr.io/", "");
const auth = await fetch(`https://ghcr.io/token?scope=repository:${repository}:pull`);
if (!auth.ok) stop(`ghcr.io/${repository} n'est pas publique. GitHub → Packages → ${repository.split("/")[1]} → Package settings → Change visibility → Public.`);
const headers = { authorization: `Bearer ${(await auth.json()).token}`, accept: "application/vnd.oci.image.index.v1+json, application/vnd.oci.image.manifest.v1+json, application/vnd.docker.distribution.manifest.v2+json" };
const manifest = async (reference) => {
  const response = await fetch(`https://ghcr.io/v2/${repository}/manifests/${reference}`, { headers });
  if (!response.ok) stop(`${repository}:${reference} n'est pas publiée (${response.status}).`);
  const body = Buffer.from(await response.arrayBuffer());
  return { digest: `sha256:${createHash("sha256").update(body).digest("hex")}`, json: JSON.parse(body) };
};
const { digest, json } = await manifest(commit);
const arch = (json.manifests ?? []).map((m) => m.platform).filter((p) => p?.os === "linux").map((p) => ({ amd64: "x64", arm64: "arm64" })[p.architecture]).filter(Boolean);
images[service] = { ...images[service], commit, digest, arch: arch.length ? arch : ["x64"] };
writeFileSync(FILE, `{\n${Object.entries(images).map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v).replace(/^\{/, "{ ").replace(/\}$/, " }").replace(/":/g, '": ').replace(/,"/g, ', "')}`).join(",\n")}\n}\n`);
console.log(`${service} : ${images[service].image}@${digest} (${images[service].arch.join(", ")})`);
