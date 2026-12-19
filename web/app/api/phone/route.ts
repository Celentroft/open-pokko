import { admin, authed, fail } from "@/lib/server/api";
import { closeSecure, openSecure, secureAddress, tailnet } from "@/lib/server/tailnet";

// L'adresse à ouvrir sur un téléphone. Un administrateur voit aussi où en est Tailscale, qui peut la fournir.
export const GET = authed(async ({ user }) => {
  const chosen = process.env.POKKO_PUBLIC_URL ?? "";
  const secure = await secureAddress();
  return Response.json({ address: chosen.startsWith("https://") ? chosen.replace(/\/+$/, "") : secure, secure, tailscale: user.role === "admin" ? await tailnet() : null });
});

const act = (work: () => Promise<unknown>) =>
  admin(async () => {
    try {
      await work();
      return Response.json({ ok: true });
    } catch (error) {
      return fail(error.message);
    }
  });

export const POST = act(openSecure);
export const DELETE = act(closeSecure);
