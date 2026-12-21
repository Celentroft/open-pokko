import { didText, safeNames } from "@/lib/trial";
import { db } from "./db";
import { listComputers, send } from "./devices";
import { nextRun } from "./missions";

// Le journal : ce que les Poks ont vraiment fait (un rappel, un souvenir, une mission, un mail parti…), et de
// quoi le défaire quand c'est possible. C'est l'outil qui dit comment revenir en arrière (`undo`) ; le modèle
// n'y est pour rien. Gardé 7 jours : au-delà, un souvenir « oublié » doit l'être pour de bon.

type Table = "memories" | "reminders" | "todos" | "missions" | "meetings";
export type Undo =
  | { do: "drop"; from: Table; row: any } // retirer ce qui a été créé
  | { do: "put"; into: Table; row: any } // remettre ce qui a été retiré
  | { do: "check"; id: number; doneAt: number | null } // une chose à faire, cochée
  | { do: "pok"; id: string; was: any; now: any } // les réglages d'un Pok
  // Des fichiers du PC : c'est Pokko Nest qui a gardé l'état d'avant, sous ce numéro. `whole` : rien ne lui a échappé, pour ce qu'il en sait.
  | { do: "files"; computer: string; id: number; whole: boolean }
  | { do: "ask"; id: string }; // une question à un ami, tant qu'il n'a pas répondu

const KEEP_MS = 7 * 86_400_000;
const SHOWN = 40;
const KEY: Record<Table, string> = { memories: "id", reminders: "id", todos: "id", missions: "id", meetings: "agent_id" };
// Ce qui bouge tout seul : pas une modification de l'utilisateur.
const MOVING = ["next_at", "last_at", "last_day", "done_at"];

const rowOf = (table: Table, userId: number, key: any): any => db().prepare(`SELECT * FROM ${table} WHERE ${KEY[table]} = ? AND user_id = ?`).get(key, userId);
const copy = (table: Table, userId: number, key: any) => {
  const row = rowOf(table, userId, key);
  return row && { ...row };
};

// Juste après avoir créé, juste avant de retirer.
export const created = (table: Table, userId: number, key: any): Undo[] => [copy(table, userId, key)].filter(Boolean).map((row) => ({ do: "drop", from: table, row }));
export const removed = (table: Table, userId: number, key: any): Undo[] => [copy(table, userId, key)].filter(Boolean).map((row) => ({ do: "put", into: table, row }));

// Ce que Pokko Nest dit avoir gardé après une action, prêt pour le journal : de quoi la défaire, et ce qu'elle a fait.
export function keptFiles(computer: string, kept: any): { undo?: Undo[]; did?: string } {
  if (!Number.isSafeInteger(kept?.id) || kept.id <= 0) return {};
  return { undo: [{ do: "files", computer, id: kept.id, whole: kept.whole === true }], did: didText(kept.did) || undefined };
}
const PARTLY = "Ne défait que les fichiers vus pendant l’essai : il y a peut-être eu autre chose.";

export function recordDeed(d: { userId: number; agentId: string; tool: string; label: string; text: string; undo?: Undo[]; approvalId?: string }) {
  const { lastInsertRowid } = db()
    .prepare("INSERT INTO deeds (user_id, agent_id, tool, label, text, undo, approval_id, created_at, note) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)")
    .run(d.userId, d.agentId, d.tool, d.label, d.text.slice(0, 300), d.undo?.length ? JSON.stringify(d.undo) : null, d.approvalId ?? null, Date.now(), d.undo?.some((u) => u.do === "files" && !u.whole) ? PARTLY : null);
  return Number(lastInsertRowid);
}

export const forgetDeeds = (userId: number, agentId?: string) =>
  db().prepare(`DELETE FROM deeds WHERE user_id = ? ${agentId ? "AND agent_id = ?" : ""}`).run(userId, ...(agentId ? [agentId] : []));
// Appelé par le planificateur.
export const pruneDeeds = (now = Date.now()) => db().prepare("DELETE FROM deeds WHERE created_at < ?").run(now - KEEP_MS);

export const listDeeds = (userId: number) =>
  (db().prepare("SELECT * FROM deeds WHERE user_id = ? AND created_at > ? ORDER BY id DESC LIMIT ?").all(userId, Date.now() - KEEP_MS, SHOWN) as any[]).map((d) => ({
    id: d.id, agentId: d.agent_id, label: d.label, text: d.text, approvalId: d.approval_id, time: d.created_at, undoable: !!d.undo, undone: !!d.undone_at, note: d.note, files: d.tool.startsWith("computer_"),
  }));

const nameOf = (agentId: string) => (db().prepare("SELECT config FROM agents WHERE id = ?").get(agentId) as any)?.config ?? '{"name":""}';
const CHANGED = "Ça a changé depuis : défais-le à la main pour ne rien perdre.";
const same = (a: any, b: any) => Object.keys(a).every((k) => MOVING.includes(k) || a[k] === b[k]);

function apply(userId: number, step: Undo) {
  if (step.do === "drop") {
    const now = rowOf(step.from, userId, step.row[KEY[step.from]]);
    if (!now) throw new Error("Il n'y a plus rien à défaire : ce n'est plus là.");
    if (!same(step.row, now)) throw new Error(CHANGED);
    db().prepare(`DELETE FROM ${step.from} WHERE ${KEY[step.from]} = ? AND user_id = ?`).run(now[KEY[step.from]], userId);
  } else if (step.do === "put") {
    const row = { ...step.row };
    if (rowOf(step.into, userId, row[KEY[step.into]])) throw new Error(CHANGED);
    if (step.into === "reminders" && row.due_at <= Date.now()) throw new Error("L'heure de ce rappel est passée.");
    // Une mission remise ne part pas aussitôt pour rattraper son retard.
    if (step.into === "missions" && row.next_at <= Date.now()) row.next_at = nextRun(JSON.parse(row.schedule));
    const names = Object.keys(row);
    db().prepare(`INSERT INTO ${step.into} (${names.join(", ")}) VALUES (${names.map(() => "?").join(", ")})`).run(...(Object.values(row) as any[]));
  } else if (step.do === "check") {
    if (!db().prepare("UPDATE todos SET done_at = ? WHERE id = ? AND user_id = ?").run(step.doneAt, step.id, userId).changes) throw new Error("Il n'y a plus rien à défaire : ce n'est plus là.");
  }
}

async function restorePok(userId: number, step: Extract<Undo, { do: "pok" }>) {
  const row: any = db().prepare("SELECT * FROM agents WHERE id = ? AND user_id = ?").get(step.id, userId);
  if (!row) throw new Error("Ce Pok n'existe plus.");
  const config = JSON.parse(row.config);
  if (Object.keys(step.now).some((k) => JSON.stringify(config[k]) !== JSON.stringify(step.now[k]))) throw new Error(CHANGED);
  const taken = step.was.name && step.was.name !== config.name && db().prepare("SELECT 1 FROM agents WHERE user_id = ? AND id != ? AND lower(json_extract(config, '$.name')) = lower(?)").get(userId, row.id, step.was.name);
  if (taken) throw new Error(`Un autre Pok s'appelle maintenant ${step.was.name}.`);
  // Chargé ici : Discord dépend des outils, qui dépendent de ce fichier.
  const { saveConfig } = await import("./agent-ops");
  await saveConfig(row, step.was);
}

// Les fichiers du PC : Pokko Nest les remet, sauf ceux modifiés depuis. Renvoie ce qu'il a laissé tel quel.
// `approved` : c'est l'utilisateur qui l'a demandé (le bouton, « annule ça », ou la carte). Le mode Plan refuse quand même.
async function restoreFiles(userId: number, step: Extract<Undo, { do: "files" }>, by: string): Promise<string | null> {
  const computer = listComputers(userId).find((c) => c.id === step.computer);
  if (!computer) throw new Error("Cet ordinateur n'est plus relié à Open-Pokko.");
  if (computer.online && computer.mode === "plan") throw new Error("Pokko Nest est en mode Plan : rien ne change sur cet ordinateur. Défais-le depuis Pokko Nest, ou change de mode.");
  const result = await send(computer.id, { kind: "undo", args: { id: step.id }, approved: true, by }, 100_000);
  if (result.error) throw new Error(String(result.error));
  const left = safeNames(result.left);
  return left.length ? `Modifié depuis, donc laissé tel quel : ${left.join(", ")}${Number(result.more) > 0 ? "…" : ""}` : null;
}

// Défait une action, une seule fois. Tout ou rien, sauf des fichiers du PC : `note` dit alors ce qui reste.
export async function undoDeed(userId: number, id: number) {
  const deed: any = db().prepare("SELECT * FROM deeds WHERE id = ? AND user_id = ?").get(id, userId);
  if (!deed) throw new Error("Cette action n'est plus dans le journal.");
  if (deed.undone_at) throw new Error("C'est déjà défait.");
  if (!deed.undo) throw new Error("Cette action ne peut pas être défaite.");
  const steps: Undo[] = JSON.parse(deed.undo);
  db().exec("BEGIN");
  try {
    for (const step of steps) apply(userId, step);
    db().prepare("UPDATE deeds SET undone_at = ?, undo = NULL, note = NULL WHERE id = ?").run(Date.now(), id);
    db().exec("COMMIT");
  } catch (error) {
    db().exec("ROLLBACK");
    throw error;
  }
  let note: string | null = null;
  for (const step of steps) {
    try {
      if (step.do === "pok") await restorePok(userId, step);
      else if (step.do === "files") note = await restoreFiles(userId, step, JSON.parse(nameOf(deed.agent_id)).name);
      else if (step.do === "ask") (await (await import("./friend-talks")).undoTalk(userId, step.id)) || (await (await import("./friends")).undoPlan(userId, step.id));
    } catch (error) {
      db().prepare("UPDATE deeds SET undone_at = NULL, undo = ?, note = ? WHERE id = ?").run(deed.undo, deed.note, id);
      throw error;
    }
  }
  if (note) db().prepare("UPDATE deeds SET note = ? WHERE id = ?").run(note, id);
  return { label: deed.label as string, text: deed.text as string, note };
}

// ── L'outil : « annule », « non, enlève ça » ──
const lastOf = (userId: number, agentId: string): any =>
  db().prepare("SELECT * FROM deeds WHERE user_id = ? AND agent_id = ? AND undo IS NOT NULL AND created_at > ? ORDER BY id DESC LIMIT 1").get(userId, agentId, Date.now() - 86_400_000);
export const canUndo = (userId: number, agentId: string) => !!lastOf(userId, agentId);

// Ce qu'il a fait depuis le dernier message de l'utilisateur : ce que « ça » veut dire dans « annule ça ».
const justDone = (userId: number, agentId: string): any[] =>
  db()
    .prepare("SELECT * FROM deeds WHERE user_id = ? AND agent_id = ? AND undo IS NOT NULL AND created_at >= (SELECT COALESCE(MAX(created_at), 0) FROM activity WHERE user_id = ? AND agent_id = ? AND kind = 'message') ORDER BY id DESC")
    .all(userId, agentId, userId, agentId);

// « Annule ça », « non, enlève », « undo that please » : rien d'autre dans le message, donc aucun doute.
const JUST_UNDO = /^\W*(?:(?:non|oups|ah|euh|finalement|no|oops|wait|actually)[\s,!.]+)*(?:(?:tu\s+peux|peux-tu|can\s+you|please|stp)\s+)?(?:annule[rz]?|d[ée]fai(?:s|re|tes)|enl[èe]ve[rz]?|retire[rz]?|reviens\s+en\s+arri[èe]re|undo|cancel|revert|remove)(?:[- ](?:l[ea]s?|tout))?(?:\s+(?:[çc]a|cela|tout(?:\s+[çc]a)?|ce\s+que\s+tu\s+viens\s+de\s+faire|(?:la|ta)\s+derni[èe]re\s+action|that|this|it|what\s+you\s+just\s+did|the\s+last\s+(?:one|action)))?(?:[\s,]+(?:stp|svp|s['’]il\s+te\s+pla[îi]t|merci|please|thanks))?\W*$/iu;
export const asksUndo = (userId: number, agentId: string, text: string) => text.length < 120 && JUST_UNDO.test(text) && justDone(userId, agentId).length > 0;

// Les outils déjà utilisés ne sont pas dans l'historique du modèle : sans ça, il croit n'avoir rien fait.
export function deedsPrompt(userId: number, agentId: string) {
  const done = justDone(userId, agentId);
  return done.length ? `\nFait pour de vrai avec tes outils, au message précédent : ${done.slice(0, 5).map((d) => d.text).join(" ; ")}. Pour l'annuler : undo_last. Si l'utilisateur corrige (« plutôt 19 h », « je voulais dire… ») : undo_last d'abord, puis refais-le avec la correction, sinon il y en aurait deux.` : "";
}

const filesOf = (deed: any) => (JSON.parse(deed?.undo ?? "[]") as Undo[]).find((u) => u.do === "files");

async function undoFor(user: any, row: any, deed: number) {
  const { text, note } = await undoDeed(user.id, deed);
  // Deux rappels créés d'un coup : « annule ça » parle sans doute des deux.
  const [other] = justDone(user.id, row.id);
  const more = other ? ` Il reste aussi « ${other.text} », fait au même moment : si l'utilisateur voulait tout annuler, rappelle undo_last.` : "";
  // Les noms de ses fichiers sont pour lui, pas pour le modèle.
  const part = note ? " Des fichiers modifiés depuis ont été laissés tels quels : dis-le aussi, l'utilisateur voit lesquels." : "";
  return { data: { status: note ? "partly_undone" : "undone", what: text, next: `C'est défait. Dis-le en une phrase, sans refaire l'action.${part}${more}` }, lines: [`Défait : ${text}`, ...(note ? [note] : [])] };
}

export const DEED_TOOLS: Record<string, any> = {
  undo_last: {
    label: "Défaire",
    icon: "write",
    description:
      "Défait la dernière chose que TU as faite pour l'utilisateur : rappel, souvenir, chose à faire, mission, réunion, réglage d'un Pok, question envoyée à un ami, fichiers supprimés, déplacés, modifiés ou créés sur son PC (jamais avec une autre commande). Utilise-le TOUJOURS quand il dit « annule », « enlève ça », « non, pas comme ça », « reviens en arrière » juste après. Aucun argument : le serveur retrouve l'action. Pour défaire aussi celle d'avant, rappelle-le.",
    parameters: { type: "object", properties: {}, additionalProperties: false },
    chip: () => "",
    // Sur le PC, c'est Pokko Nest qui dit s'il faut demander. L'utilisateur vient de l'écrire lui-même (`asked`) : c'est déjà oui.
    async approval(args: any, { user, row, asked }: any) {
      // Jamais choisi par le modèle.
      delete args.deed;
      const last = lastOf(user.id, row.id);
      const files = filesOf(last);
      if (!files || asked) return false;
      const answer = await send(files.computer, { kind: "undo", args: { id: files.id }, check: true, by: JSON.parse(row.config).name }, 15_000);
      if (answer.error) throw new Error(String(answer.error));
      args.deed = last.id;
      return answer.verdict !== "allow";
    },
    prepare(args: any, { user }: any) {
      const deed: any = db().prepare("SELECT id, text FROM deeds WHERE id = ? AND user_id = ?").get(Number(args.deed), user.id);
      if (!deed) throw new Error("Cette action n'est plus dans le journal.");
      return { args: { deed: deed.id }, title: "Défaire cette action", action: "Défaire", details: [["Action", deed.text]] };
    },
    async run(_: any, { user, row }: any) {
      const last = lastOf(user.id, row.id);
      if (!last) throw new Error("Il n'y a rien à défaire depuis hier. Dis-le à l'utilisateur.");
      return undoFor(user, row, last.id);
    },
    async execute(args: any, { user, row }: any) {
      const { data, lines } = await undoFor(user, row, args.deed);
      return { text: lines.join(" · "), data };
    },
  },
};
