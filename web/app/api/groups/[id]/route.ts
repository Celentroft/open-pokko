import { authed, fail } from "@/lib/server/api";
import { clearGroup, editGroup, findGroup, leaveGroup, olderGroupMessages, ownGroup, removeGroup, setPeople } from "@/lib/server/groups";

// `owner` : réservé au propriétaire du groupe ; sinon, il suffit d'en faire partie (invité).
async function inGroup(context, owner: boolean, act) {
  const group = (owner ? ownGroup : findGroup)(context.user.id, context.params.id);
  if (!group) return fail("Groupe introuvable.", 404);
  try {
    return Response.json((await act(group)) ?? { ok: true });
  } catch (error) {
    return fail(error.message);
  }
}

// Les messages d'avant `before`.
export const GET = authed((context) => inGroup(context, false, (group) => olderGroupMessages(group, Number(new URL(context.request.url).searchParams.get("before")) || 0)));

// `leave: true` : un invité quitte le groupe. `people` : qui est invité. Le reste est au propriétaire.
export const PATCH = authed(({ body, ...context }) => {
  if (body.leave === true) return inGroup(context, false, (group) => leaveGroup(group, context.user.id));
  return inGroup(context, true, (group) => (Array.isArray(body.people) ? setPeople(group, body.people) : body.clearMessages === true ? clearGroup(group) : editGroup(group, body)));
});

export const DELETE = authed((context) => inGroup(context, true, (group) => removeGroup(group)));
