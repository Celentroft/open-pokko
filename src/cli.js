#!/usr/bin/env node
import { createInterface } from "node:readline/promises";
import { reply } from "./conversation.js";
import { openDb } from "./db.js";
import { providerFromEnv } from "./provider.js";

const pok = {
  name: process.argv[2] || "Pip",
  personality: "You are curious, warm and a bit cheeky. Keep it short.",
};

let provider;
try {
  provider = providerFromEnv();
} catch (error) {
  console.error(error.message);
  process.exit(1);
}
const db = openDb();
const rl = createInterface({ input: process.stdin, output: process.stdout });
rl.on("close", () => process.exit(0));
console.log(`Chatting with ${pok.name} (${provider.model}). Ctrl+C to quit.`);

for (;;) {
  const text = (await rl.question("\nyou > ")).trim();
  if (!text) continue;
  process.stdout.write(`${pok.name} > `);
  try {
    await reply({
      db, provider, pok, text,
      onText: (chunk) => process.stdout.write(chunk),
      onTool: (name) => process.stdout.write(`\n  [${name}]\n`),
      approve: async (name, args) => /^y(es)?$/i.test((await rl.question(`  Allow ${name} ${JSON.stringify(args)}? [y/N] `)).trim()),
    });
    process.stdout.write("\n");
  } catch (error) {
    console.error(`\nError: ${error.message}`);
  }
}
