import { authed, fail } from "@/lib/server/api";
import { finishTeaching, startTeaching, stopTeaching, teachingNow } from "@/lib/server/teach";

// Enseigner une tâche : commencer, terminer (on reçoit les étapes), puis enregistrer l'outil.
export const GET = authed(({ user }) => Response.json({ teaching: teachingNow(user.id) }));

export const POST = authed(async ({ user, body }) => {
  try {
    if (body.step === "start") return Response.json(await startTeaching(user.id, body.url, body.computerId));
    if (body.step === "stop") return Response.json(await stopTeaching(user.id));
    if (body.step === "cancel") return Response.json({ ok: !!(teachingNow(user.id) && (await stopTeaching(user.id, false), true)) });
    if (body.step === "finish") return Response.json({ message: finishTeaching(user.id, body) });
    return fail("Demande invalide.");
  } catch (error) {
    return fail(error.message);
  }
});
