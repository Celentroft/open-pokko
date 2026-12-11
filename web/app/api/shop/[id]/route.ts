import { authed, fail } from "@/lib/server/api";
import { inspect, install } from "@/lib/server/shop";

// Ce que le Pok contient et ce que le contrôle en pense, avant d'installer.
export const GET = authed(async ({ params }) => {
  try {
    const { entry, config, missions, findings, blocked } = await inspect(params.id);
    return Response.json({ entry, prompt: config.prompt, type: config.type, look: { name: config.name, color: config.color, shape: config.shape, eyes: config.eyes, mouth: config.mouth, pattern: config.pattern, accessory: config.accessory, banner: config.banner }, missions: missions.map(({ title, task, when }) => ({ title, task, when })), findings, blocked });
  } catch (error) {
    return fail(error.message, 502);
  }
});

export const POST = authed(async ({ user, params, body }) => {
  try {
    const chosen = Array.isArray(body.missions) ? body.missions.map(Number).filter(Number.isInteger) : [];
    return Response.json(await install(user.id, params.id, chosen));
  } catch (error) {
    return fail(error.message, 400);
  }
});
