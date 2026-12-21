import { authed, fail } from "@/lib/server/api";
import { rememberOrigin } from "@/lib/server/google-accounts";
import { ApprovalError, decideApproval } from "@/lib/server/approvals";

export const POST = authed(async ({ request, user, body, params }) => {
  // Un lien donné par un Pok (comptes Google) doit s'ouvrir hors de l'app : on retient par où tu y viens.
  if (user.role === "admin") rememberOrigin(user.id, request.headers.get("origin"));
  try {
    await decideApproval(user, params.id, body.approve === true, body.args);
  } catch (error) {
    if (error instanceof ApprovalError) return fail(error.message, error.status);
    throw error;
  }
  return Response.json({ ok: true });
});
