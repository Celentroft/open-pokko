import { admin, fail } from "@/lib/server/api";
import { removeConnector, updateConnector } from "@/lib/server/mcp";

const missing = () => fail("Connecteur introuvable.", 404);

export const PATCH = admin(({ user, body, params }) => (updateConnector(user.id, params.id, body) ? Response.json({ ok: true }) : missing()));

export const DELETE = admin(async ({ user, params }) => ((await removeConnector(user.id, params.id)) ? Response.json({ ok: true }) : missing()));
