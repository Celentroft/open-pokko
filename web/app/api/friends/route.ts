import { authed, fail } from "@/lib/server/api";
import { isOwner } from "@/lib/server/discord";
import { dropTalk } from "@/lib/server/friend-talks";
import { addFriend, cancelInvite, cancelPlan, choosePlan, inviteFriend, removeFriend, searchPeople } from "@/lib/server/friends";

const ACTIONS = {
  // Ajouter quelqu'un : par son pseudo sur un serveur commun, ou par une invitation.
  search: async (userId, body) => ({ people: await searchPeople(userId, body.query) }),
  add: async (userId, body) => ({ name: await addFriend(userId, { agentId: body.agentId, discordId: body.discordId, name: body.name, isOwner }) }),
  invite: (userId, body) => inviteFriend(userId, body.agentId, body.name),
  uninvite: (userId, body) => cancelInvite(userId, body.id),
  remove: (userId, body) => removeFriend(userId, body.id),
  // Les dates : choisir le moment, annuler.
  choose: (userId, body) => choosePlan(userId, body.id, body.slot),
  drop: (userId, body) => cancelPlan(userId, body.id),
  // Les conversations : arrêter, ou ranger.
  endTalk: (userId, body) => dropTalk(userId, body.id),
};

export const POST = authed(async ({ user, body }) => {
  if (!Object.hasOwn(ACTIONS, body.action)) return fail("Action inconnue.");
  try {
    return Response.json({ ok: true, ...(await ACTIONS[body.action](user.id, body)) });
  } catch (error) {
    return fail(error.message);
  }
});
