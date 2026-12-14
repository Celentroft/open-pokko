import { authed, fail } from "@/lib/server/api";
import { clearGroup, editGroup, findGroup, olderGroupMessages, removeGroup } from "@/lib/server/groups";

const withGroup = (act) =>
  authed(async (context) => {
    const group = findGroup(context.user.id, context.params.id);
    if (!group) return fail("Groupe introuvable.", 404);
    try {
      return Response.json((await act(group, context)) ?? { ok: true });
    } catch (error) {
      return fail(error.message);
    }
  });

// Les messages d'avant `before`.
export const GET = withGroup((group, { request }) => olderGroupMessages(group, Number(new URL(request.url).searchParams.get("before")) || 0));
export const PATCH = withGroup((group, { body }) => (body.clearMessages === true ? clearGroup(group) : editGroup(group, body)));
export const DELETE = withGroup((group) => removeGroup(group));
