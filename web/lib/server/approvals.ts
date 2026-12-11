import { findAgent } from "./agents";
import { db } from "./db";
import { extraTools } from "./extra-tools";
import { TOOLS } from "./tools";

export class ApprovalError extends Error {
  status: number;

  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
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
  try {
    if (!row) throw new Error("Pok introuvable.");
    finish("approved", await tool.execute(prepared.args, { user, row }));
  } catch (error) {
    finish("failed", error.message);
  }
}
