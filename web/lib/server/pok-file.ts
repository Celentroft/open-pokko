import { randomUUID } from "node:crypto";
import { gunzipSync, gzipSync } from "node:zlib";
import { sanitizeConfig } from "@/lib/agents";
import { findAgent, insertAgent } from "./agents";
import { db, logActivity } from "./db";
import { pageText, saveDocument } from "./documents";
import { MAX_FILE_BYTES } from "@/lib/files";
import { documentType, imageType } from "./files";

// Un fichier .pok : un Pok entier, compressé, pour le déménager ou le partager.
// « complet » emporte tout ce qu'il sait de toi ; sinon seulement qui il est.
// Les clés, tokens de bots et connecteurs n'en font jamais partie.

const VERSION = 1;
const MAX_UNPACKED = 150 * 1024 * 1024;

export function exportPok(userId: number, agentId: string, full: boolean) {
  const row: any = findAgent(userId, agentId);
  if (!row) return null;
  const config = JSON.parse(row.config);
  const mine = (sql: string): any[] => db().prepare(sql).all(userId, agentId);
  const pok = {
    format: "pok",
    version: VERSION,
    exportedAt: Date.now(),
    full,
    config,
    ...(full
      ? {
          memories: mine("SELECT text, created_at FROM memories WHERE user_id = ? AND agent_id = ? ORDER BY id"),
          reminders: mine("SELECT text, due_at, created_at FROM reminders WHERE user_id = ? AND agent_id = ? ORDER BY id"),
          meeting: mine("SELECT time, topic FROM meetings WHERE user_id = ? AND agent_id = ?")[0] ?? null,
          chatter: mine("SELECT per_day FROM chatter WHERE user_id = ? AND agent_id = ?")[0] ?? null,
          activity: mine("SELECT kind, data, created_at FROM activity WHERE user_id = ? AND agent_id = ? AND kind IN ('message', 'reply') ORDER BY id")
            .map((a) => ({ kind: a.kind, data: JSON.parse(a.data), at: a.created_at }))
            // Les échanges avec des invités Discord restent ici : ce ne sont pas les tiens.
            .filter((a) => a.data.outsider === undefined),
          // Les documents confiés à lui seul ou à quelques-uns, page par page.
          documents: mine("SELECT d.* FROM documents d JOIN document_agents l ON l.document_id = d.id WHERE d.user_id = ? AND l.agent_id = ? ORDER BY d.rowid").map((d) => ({
            name: d.name,
            kind: d.kind,
            url: d.url,
            paged: !!d.paged,
            pages: Array.from({ length: d.pages }, (_, i) => pageText(d.id, i + 1)),
          })),
          files: mine("SELECT id, name, kind, mime, text, data, created_at FROM files WHERE user_id = ? AND agent_id = ?").map((f) => ({
            ...f,
            data: f.data ? Buffer.from(f.data).toString("base64") : null,
          })),
        }
      : {}),
  };
  return { name: config.name, bytes: gzipSync(JSON.stringify(pok)) };
}

const text = (value: unknown, max: number) => String(value ?? "").slice(0, max);
const list = (value: unknown, max: number): any[] => (Array.isArray(value) ? value.slice(0, max).filter((v) => v && typeof v === "object") : []);
const time = (value: unknown) => (Number.isFinite(value) ? (value as number) : Date.now());

// Le fichier vient peut-être d'un inconnu : on ne garde que ce qu'on attend.
export function openPok(bytes: Buffer) {
  let pok: any;
  try {
    pok = JSON.parse(gunzipSync(bytes, { maxOutputLength: MAX_UNPACKED }).toString("utf8"));
  } catch {
    throw new Error("Ce fichier n’est pas un .pok lisible.");
  }
  if (pok?.format !== "pok" || !pok.config) throw new Error("Ce fichier n’est pas un .pok.");
  if (pok.version > VERSION) throw new Error("Ce .pok vient d’une version plus récente : mets Open-Pokko à jour.");
  // Le navigateur et l'ordinateur s'activent à la main, et un Pok reçu commence en mode prudent.
  const config = sanitizeConfig({ ...pok.config, paused: false, browser: false, computer: false, computerId: "", wake: "", untrusted: true });
  if (!config.name) throw new Error("Ce Pok n’a pas de nom.");
  return {
    config,
    memories: list(pok.memories, 2000),
    reminders: list(pok.reminders, 500).filter((r) => r.due_at > Date.now()),
    meeting: pok.meeting && /^\d{2}:\d{2}$/.test(pok.meeting.time) ? pok.meeting : null,
    chatter: pok.chatter?.per_day > 0 ? pok.chatter : null,
    activity: list(pok.activity, 5000).filter((a) => ["message", "reply"].includes(a.kind) && a.data),
    files: list(pok.files, 500),
    documents: list(pok.documents, 300).filter((d) => Array.isArray(d.pages)),
  };
}

function cleanMessage(kind: string, data: any, files: Map<string, any>) {
  const base = { from: kind === "message" ? "user" : "agent", text: text(data.text, 16_000), ...(data.via ? { via: text(data.via, 20) } : {}) };
  if (kind === "message") {
    const joined = list(data.files, 4).map((f) => files.get(f.id)).filter(Boolean);
    return {
      ...base,
      ...(data.agent ? { agent: text(data.agent, 32), said: text(data.said, 4000) } : {}),
      ...(joined.length ? { files: joined } : {}),
    };
  }
  const tools = list(data.tools, 40).map((t) => ({
    name: text(t.name, 80),
    label: text(t.label, 120),
    icon: text(t.icon, 10),
    chip: text(t.chip, 80),
    ok: !!t.ok,
    lines: Array.isArray(t.lines) ? t.lines.slice(0, 10).map((l) => text(l, 300)) : [],
    ...(t.discussion
      ? { discussion: { topic: text(t.discussion.topic, 300), messages: list(t.discussion.messages, 40).map((m) => ({ name: text(m.name, 32), text: text(m.text, 4000) })) } }
      : {}),
  }));
  return { ...base, reasoning: text(data.reasoning, 8000), model: text(data.model, 200), ms: Number(data.ms) || 0, tools, approvals: [] };
}

// Crée le Pok à partir du fichier. Tout ou rien.
export function importPok(userId: number, bytes: Buffer) {
  const pok = openPok(bytes);
  const taken = new Set(db().prepare("SELECT config FROM agents WHERE user_id = ?").all(userId).map((r: any) => JSON.parse(r.config).name.toLowerCase()));
  const wanted = pok.config.name;
  for (let n = 2; taken.has(pok.config.name.toLowerCase()); n++) pok.config.name = `${wanted.slice(0, 28)} ${n}`;

  db().exec("BEGIN");
  try {
    const id = insertAgent(userId, pok.config);
    const memory = db().prepare("INSERT INTO memories (user_id, agent_id, text, created_at) VALUES (?, ?, ?, ?)");
    for (const m of pok.memories) memory.run(userId, id, text(m.text, 2000), time(m.created_at));
    const reminder = db().prepare("INSERT INTO reminders (user_id, agent_id, text, due_at, created_at) VALUES (?, ?, ?, ?, ?)");
    for (const r of pok.reminders) reminder.run(userId, id, text(r.text, 500), time(r.due_at), time(r.created_at));
    if (pok.meeting) db().prepare("INSERT INTO meetings (agent_id, user_id, time, topic, last_day) VALUES (?, ?, ?, ?, NULL)").run(id, userId, pok.meeting.time, text(pok.meeting.topic, 500));
    if (pok.chatter) db().prepare("INSERT INTO chatter (agent_id, user_id, per_day, next_at) VALUES (?, ?, ?, ?)").run(id, userId, Math.min(24, Math.round(pok.chatter.per_day)), Date.now() + 3_600_000);

    const files = new Map<string, any>();
    const file = db().prepare("INSERT INTO files (id, user_id, agent_id, name, kind, mime, text, data, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)");
    for (const f of pok.files) {
      const name = text(f.name, 120);
      const bytes = f.data ? Buffer.from(String(f.data), "base64").subarray(0, MAX_FILE_BYTES) : null;
      // Une image, ou le PDF d'origine d'un document (son texte reste ce qu'en lit le Pok).
      const mime = f.kind === "image" ? bytes && imageType(bytes) : (bytes && documentType(name, bytes)) || "text/plain";
      if (!mime) continue;
      const data = f.kind === "image" || mime !== "text/plain" ? bytes : null;
      const ref = { id: randomUUID(), name, kind: f.kind === "image" ? "image" : "text" };
      file.run(ref.id, userId, id, ref.name, ref.kind, mime, f.kind === "image" ? null : text(f.text, 400_000), data, time(f.created_at));
      files.set(f.id, ref);
    }
    const activity = db().prepare("INSERT INTO activity (user_id, agent_id, kind, data, created_at) VALUES (?, ?, ?, ?, ?)");
    for (const a of pok.activity) activity.run(userId, id, a.kind, JSON.stringify(cleanMessage(a.kind, a.data, files)), time(a.at));
    logActivity(userId, id, "agent");
    db().exec("COMMIT");
    for (const d of pok.documents) {
      const kind = ["file", "page", "note"].includes(d.kind) ? d.kind : "file";
      const url = kind === "page" && /^https?:\/\//.test(d.url) ? text(d.url, 2000) : null;
      try {
        saveDocument(userId, { name: text(d.name, 120), kind: url ? kind : kind === "page" ? "note" : kind, url, paged: !!d.paged, pages: d.pages.slice(0, 5000).map((p) => text(p, 400_000)) }, { agents: [id] }, true);
      } catch {
        // Un document de trop ou vide ne bloque pas le Pok.
      }
    }
    return { id, name: pok.config.name };
  } catch (error) {
    db().exec("ROLLBACK");
    throw error;
  }
}
