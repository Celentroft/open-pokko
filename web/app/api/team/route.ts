import { authed, fail } from "@/lib/server/api";
import { acceptInvite, cancelInvite, createInviteLink, declineInvite, discordInvite, inviteByEmail, previewInvite, removeMember } from "@/lib/server/team";

const ACTIONS = {
  invite: (user, body) => ({ name: inviteByEmail(user, body.email) }),
  link: (user) => ({ token: createInviteLink(user) }),
  preview: (user, body) => ({ from: previewInvite(user, body.token) }),
  accept: (user, body) => acceptInvite(user, body),
  decline: (user, body) => declineInvite(user, body.id),
  cancel: (user, body) => cancelInvite(user, body.id),
  // Retirer un membre de son équipe, ou quitter celle d'un autre.
  remove: (user, body) => removeMember(user.id, body.userId),
  leave: (user, body) => removeMember(body.userId, user.id),
  discord: async (user, body) => ({ url: await discordInvite(user, body.userId) }),
};

export const POST = authed(async ({ user, body }) => {
  if (!Object.hasOwn(ACTIONS, body.action)) return fail("Action inconnue.");
  try {
    return Response.json({ ok: true, ...(await ACTIONS[body.action](user, body)) });
  } catch (error) {
    return fail(error.message);
  }
});
