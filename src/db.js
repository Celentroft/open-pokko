import { mkdirSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

export function openDb(file) {
  if (!file) {
    const dir = process.env.POKKO_DATA_DIR || path.join(homedir(), ".open-pokko");
    mkdirSync(dir, { recursive: true, mode: 0o700 });
    file = path.join(dir, "pokko.db");
  }
  const db = new DatabaseSync(file);
  db.exec(`
    CREATE TABLE IF NOT EXISTS messages (id INTEGER PRIMARY KEY, pok TEXT NOT NULL, role TEXT NOT NULL, content TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS memories (id INTEGER PRIMARY KEY, pok TEXT NOT NULL, text TEXT NOT NULL);
  `);
  return db;
}
