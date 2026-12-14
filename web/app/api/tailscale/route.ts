import { admin, fail } from "@/lib/server/api";
import { joinTailnet, leaveTailnet, tailnet } from "@/lib/server/tailnet";

export const GET = admin(async () => Response.json(await tailnet()));

const act = (work: () => Promise<unknown>) =>
  admin(async () => {
    try {
      await work();
      return Response.json(await tailnet());
    } catch (error) {
      return fail(error.message);
    }
  });

export const POST = act(joinTailnet);
export const DELETE = act(leaveTailnet);
