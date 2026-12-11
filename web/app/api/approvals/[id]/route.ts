import { authed, fail } from "@/lib/server/api";
import { ApprovalError, decideApproval } from "@/lib/server/approvals";

export const POST = authed(async ({ user, body, params }) => {
  try {
    await decideApproval(user, params.id, body.approve === true, body.args);
  } catch (error) {
    if (error instanceof ApprovalError) return fail(error.message, error.status);
    throw error;
  }
  return Response.json({ ok: true });
});
