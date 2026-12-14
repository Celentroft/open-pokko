#!/usr/bin/env node
// Copie le catalogue du Shop dans l'app, pour qu'il reste ouvert sans GitHub.
// Usage : node scripts/shop-snapshot.mjs ../../shop   (le dépôt open-pokko/shop)
import fs from "node:fs";
import path from "node:path";

const shop = path.resolve(process.argv[2] ?? "../../shop");
const index = JSON.parse(fs.readFileSync(path.join(shop, "index.json"), "utf8"));
const files = Object.fromEntries(index.poks.flatMap((p) => [p.file, p.en?.file].filter(Boolean).map((f) => [f, fs.readFileSync(path.join(shop, f)).toString("base64")])));
const out = path.resolve(import.meta.dirname, "../lib/server/shop-snapshot.json");
fs.writeFileSync(out, `${JSON.stringify({ index, files }, null, 1)}\n`);
console.log(`${index.poks.length} Poks copiés dans ${out}`);
