import { findAgent } from "./agents";
import { db } from "./db";
import { recordDeed } from "./deeds";
import { extraTools } from "./extra-tools";
import { TOOLS } from "./tools";

export class ApprovalError extends Error {
  status: number;

  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

// Réponses en pause, dans l'attente d'une décision : id de la demande → données pour le modèle.
const waiting = (): Map<string, unknown> => ((globalThis as any).__pokkoApprovals ??= new Map());

// Attend que l'utilisateur décide et que l'action soit faite. `null` si on arrête d'attendre.
export async function awaitDecision(id: string, stopped: () => boolean, beat: () => void) {
  waiting().set(id, undefined);
  try {
    for (let i = 1; !stopped(); i++) {
      const approval = db().prepare("SELECT status, result FROM approvals WHERE id = ?").get(id);
      if (!approval) return null;
      if (approval.status === "rejected") return { status: "rejected", result: null };
      // Acceptée mais sans résultat : l'action est encore en cours.
      if (approval.status !== "pending" && approval.result !== null) {
        return { status: String(approval.status), result: waiting().get(id) ?? approval.result };
      }
      // Un signe de vie toutes les 15 s, pour que la connexion ne soit pas coupée.
      if (i % 30 === 0) beat();
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
    return null;
  } finally {
    waiting().delete(id);
  }
}

// Qui suit une action validée pendant qu'elle travaille (la conversation qui l'attend) : l'outil y montre ses étapes.
const followers = new Map<string, (view: any) => void>();
export function follow(id: string, progress: (view: any) => void) {
  followers.set(id, progress);
  return () => followers.delete(id);
}

// Accepte ou refuse une demande, depuis l'app ou depuis Discord.
// `edits` : arguments modifiés par l'utilisateur avant validation.
export async function decideApproval(user, id, approve, edits?) {
  const approval = db().prepare("SELECT * FROM approvals WHERE id = ? AND user_id = ?").get(id, user.id);
  if (!approval) throw new ApprovalError("Demande introuvable.", 404);
  if (approval.status !== "pending") throw new ApprovalError("Cette demande a déjà été traitée.", 409);
  const row = findAgent(user.id, approval.agent_id);
  const tool = TOOLS[approval.tool] ?? (row ? extraTools(user.id, row)[approval.tool] : undefined);
  if (approve && !tool) throw new ApprovalError("Ce Pok n’a plus l’outil nécessaire à cette action.", 409);

  // Arguments modifiés : on les revalide comme ceux du modèle.
  let prepared = JSON.parse(approval.args);
  if (approve && edits && typeof edits === "object") {
    if (!row) throw new ApprovalError("Pok introuvable.", 404);
    try {
      const input = { ...prepared.input, ...edits };
      prepared = { ...(await tool.prepare(input, { user, row, config: JSON.parse(row.config) })), input };
    } catch (error) {
      throw new ApprovalError(error.message);
    }
  }

  // Le passage hors de « pending » est atomique : une action ne s'exécute qu'une fois.
  const { changes } = db()
    .prepare("UPDATE approvals SET status = ?, args = ? WHERE id = ? AND status = 'pending'")
    .run(approve ? "approved" : "rejected", JSON.stringify(prepared), approval.id);
  if (!changes) throw new ApprovalError("Cette demande a déjà été traitée.", 409);
  if (!approve) return;

  const finish = (status, result) => db().prepare("UPDATE approvals SET status = ?, result = ? WHERE id = ?").run(status, result, approval.id);
  // Ce que tu as validé et qui est fait entre au journal. Se connecter soi-même n'est pas une action du Pok, défaire non plus.
  const note = ({ did, undo }: any) => {
    if (["computer_web_help", "undo_last"].includes(approval.tool) || !findAgent(user.id, row.id)) return;
    recordDeed({ userId: user.id, agentId: row.id, tool: approval.tool, label: tool.label, text: did ?? prepared.title, undo, approvalId: approval.id });
  };
  const act = async () => {
    try {
      if (!row) throw new Error("Pok introuvable.");
      // Un outil peut séparer ce qu'on affiche (`text`) de ce que le modèle reçoit (`data`).
      const done = await tool.execute(prepared.args, { user, row, progress: (view) => followers.get(approval.id)?.(view) });
      const shaped = !!done && typeof done === "object" && "text" in done;
      const detailed = shaped && "data" in done;
      note(shaped ? done : {});
      if (detailed && waiting().has(approval.id)) waiting().set(approval.id, done.data);
      finish("approved", String((shaped ? done.text : done) ?? ""));
    } catch (error) {
      // Une commande arrêtée en route a pu changer des fichiers : c'est là qu'on veut revenir en arrière.
      if (error.undo) note(error);
      finish("failed", error.message);
    }
  };
  // Une action longue continue seule : la réponse du Pok attend son résultat, pas le bouton.
  if (tool.background) void act();
  else await act();
}
