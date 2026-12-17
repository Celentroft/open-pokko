import { authed, fail } from "@/lib/server/api";
import { decide, duplicateWorkflow, editWorkflow, removeWorkflow, resumeRun, skipWait, startRun, stopRun } from "@/lib/server/workflows";

const attempt = async (act: () => any) => {
  try {
    return Response.json((await act()) ?? { ok: true });
  } catch (error) {
    return fail(error.message);
  }
};

export const PATCH = authed(({ user, body, params }) => attempt(() => editWorkflow(user.id, params.id, body)));
export const DELETE = authed(({ user, params }) => attempt(() => (removeWorkflow(user.id, params.id) ? null : Promise.reject(new Error("Workflow introuvable.")))));

// Lancer, répondre à une approbation, passer une attente, arrêter, reprendre, dupliquer.
export const POST = authed(({ user, body, params }) =>
  attempt(() => {
    if (body.action === "run") return { run: startRun(user.id, params.id, { input: typeof body.input === "string" ? body.input : "" }) };
    if (body.action === "approve" || body.action === "reject") return decide(user, String(body.run), String(body.step), body.action === "approve");
    if (body.action === "skip") return skipWait(user.id, String(body.run), String(body.step));
    if (body.action === "stop") return stopRun(user.id, String(body.run));
    if (body.action === "resume") return resumeRun(user.id, String(body.run));
    if (body.action === "duplicate") return { id: duplicateWorkflow(user.id, params.id) };
    throw new Error("Action inconnue.");
  }),
);
