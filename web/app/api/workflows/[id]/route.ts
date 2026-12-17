import { authed, fail } from "@/lib/server/api";
import { decide, editWorkflow, removeWorkflow, startRun, stopRun } from "@/lib/server/workflows";

const attempt = async (act: () => any) => {
  try {
    return Response.json((await act()) ?? { ok: true });
  } catch (error) {
    return fail(error.message);
  }
};

export const PATCH = authed(({ user, body, params }) => attempt(() => editWorkflow(user.id, params.id, body)));
export const DELETE = authed(({ user, params }) => attempt(() => (removeWorkflow(user.id, params.id) ? null : Promise.reject(new Error("Workflow introuvable.")))));

// Lancer, répondre à une approbation, arrêter.
export const POST = authed(({ user, body, params }) =>
  attempt(() => {
    if (body.action === "run") return { run: startRun(user.id, params.id) };
    if (body.action === "approve" || body.action === "reject") return decide(user, String(body.run), String(body.step), body.action === "approve");
    if (body.action === "stop") return stopRun(user.id, String(body.run));
    throw new Error("Action inconnue.");
  }),
);
