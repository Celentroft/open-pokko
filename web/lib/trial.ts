// L'essai : Pokko Nest lance d'abord la commande à l'écart des fichiers, et dit ce qu'elle changerait
// (nest/src-tauri/src/trial.rs). Des noms et des nombres pour l'utilisateur, jamais donnés au modèle.
// Ce n'est jamais une promesse : une commande peut voir qu'on l'essaie, ou trouver d'autres fichiers plus tard.
export type Part<Name> = { count: number; names: Name[] };
export type Trial = { finished: boolean; deleted: Part<string>; changed: Part<string>; moved: Part<[string, string]>; created: Part<string>; outside: string[]; tried: boolean; undoable: boolean };

const MAX_NAMES = 5;
// Pokko Nest arrête de compter là.
export const MANY = 100_000;

// Un nom de fichier peut mentir : retour à la ligne, texte qui s'écrit à l'envers (« gpj.exe » lu « exe.jpg »),
// fin cachée loin derrière des espaces. Ce qui ne se voit pas se montre « � », et le milieu saute plutôt que la fin.
export function safeName(value: unknown) {
  const text = String(value ?? "").replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}\p{Cs}\p{Co}\u115f\u1160\u3164\uffa0]+/gu, "\ufffd").replace(/\s{2,}/g, " \ufffd ");
  const letters = [...text];
  return letters.length > 140 ? `${letters.slice(0, 60).join("")} … ${letters.slice(-75).join("")}` : text;
}
export const safeNames = (value: unknown): string[] => (Array.isArray(value) ? value : []).slice(0, MAX_NAMES).map(safeName);

const amount = (value: unknown) => Math.min(MANY, Math.max(0, Math.floor(Number(value)) || 0));

// Vérifie ce que l'ordinateur a envoyé. `null` : pas d'essai (un vieux Nest, un autre système, trop long).
export function readTrial(raw: any): Trial | null {
  if (!raw || typeof raw !== "object") return null;
  const part = (p: any): Part<string> => ({ count: amount(p?.count), names: safeNames(p?.names) });
  return {
    finished: raw.finished === true,
    deleted: part(raw.deleted),
    changed: part(raw.changed),
    moved: { count: amount(raw.moved?.count), names: (Array.isArray(raw.moved?.names) ? raw.moved.names : []).slice(0, MAX_NAMES).map((m: any): [string, string] => [safeName(m?.[0]), safeName(m?.[1])]) },
    created: part(raw.created),
    outside: safeNames(raw.outside),
    tried: raw.tried === true,
    undoable: raw.undoable === true,
  };
}

export const untouched = (trial: Trial) => !trial.deleted.count && !trial.changed.count && !trial.moved.count && !trial.created.count;

// Un déplacement en court : « ~/Images/plage.jpg » vers « ~/Images/Mer/plage.jpg » se lit « ~/Images/plage.jpg → Mer/ ».
// L'arrivée s'écrit en entier dès qu'elle sort du dossier de départ.
export function shortMove([from, to]: [string, string]): [string, string] {
  const cut = (path: string) => path.lastIndexOf("/") + 1;
  const [folder, file] = [from.slice(0, cut(from)), from.slice(cut(from))];
  const near = folder && to.startsWith(folder) ? to.slice(folder.length) : to;
  return [from, near.endsWith(`/${file}`) ? near.slice(0, -file.length) : near];
}

// Ce que l'essai ne dit pas, et si on pourra revenir en arrière. Les mêmes phrases partout.
export const UNSEEN = "L’essai n’a pas pu tout voir : pour de vrai, elle peut en faire plus.";
export const NOT_SURE = "Vu pendant un essai sans Internet. Rien n’a encore bougé, et pour de vrai le résultat peut être différent.";
export const CAN_UNDO = "Tu pourras défaire ces changements de fichiers pendant 7 jours.";
export const CAN_UNDO_PART = "Tu pourras défaire ce que l’essai a vu, pas le reste.";
export const CANNOT_UNDO = "Tu ne pourras pas le défaire : c’est trop gros pour être gardé, ou illisible.";
export const undoWords = (trial: Trial) => (untouched(trial) ? null : !trial.undoable ? CANNOT_UNDO : trial.finished && !trial.outside.length ? CAN_UNDO : CAN_UNDO_PART);

// Une langue qui s'écrit de droite à gauche ne doit pas mélanger la ligne : chaque nom reste dans son coin.
const apart = (name: string) => (/[\u0590-\u08ff\ufb1d-\ufefc]/.test(name) ? `\u2068${name}\u2069` : name);

// Le même essai en phrases, pour Discord, Telegram, Slack et Teams. En français : elles sont traduites à l'envoi.
export function trialLines(trial: Trial): string[] {
  const line = (p: Part<string | [string, string]>, one: string, many: string) => {
    if (!p.count) return [];
    // « [a](b) » serait un lien sur Discord.
    const names = p.names.map((n) => (Array.isArray(n) ? shortMove(n).map(apart).join(" → ") : apart(n))).join(", ").replaceAll("](", "] (");
    return [`${p.count === 1 ? one : many.replace("{0}", p.count >= MANY ? "plus de 100 000" : String(p.count))}${names ? ` : ${names}` : ""}`];
  };
  const said = [
    ...line(trial.deleted, "Supprime 1 fichier", "Supprime {0} fichiers"),
    ...line(trial.moved, "Déplace 1 élément", "Déplace {0} éléments"),
    ...line(trial.changed, "Modifie 1 fichier", "Modifie {0} fichiers"),
    ...line(trial.created, "Crée 1 fichier", "Crée {0} fichiers"),
  ];
  if (!trial.finished) said.push(UNSEEN);
  else if (!said.length && trial.tried) said.push("L’essai n’a changé aucun fichier");
  if (trial.outside.length) said.push(`Touche aussi à un endroit que l’essai ne voit pas : ${trial.outside.map(apart).join(", ")}`);
  const undo = undoWords(trial);
  return [...said, ...(trial.tried ? [NOT_SURE] : []), ...(undo ? [undo] : [])];
}

// Ce qui a changé pour de vrai, en une ligne pour le journal : « Fichiers : 2 supprimés, 7 déplacés ».
const DONE = { deleted: "supprimé", moved: "déplacé", changed: "modifié", created: "créé" };
export function didText(did: any): string {
  const parts = Object.entries(DONE).map(([key, word]) => [amount(did?.[key]), word] as const).filter(([n]) => n);
  return parts.length ? `Fichiers : ${parts.map(([n, word]) => `${n} ${word}${n > 1 ? "s" : ""}`).join(", ")}` : "";
}
