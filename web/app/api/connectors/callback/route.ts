import { admin, fail } from "@/lib/server/api";
import { finishLogin } from "@/lib/server/mcp";

// Retour d'un service après « Se connecter ». Le navigateur n'envoie pas la session quand on arrive d'un autre
// site (cookie « strict ») : cette petite page la retrouve en rappelant la même adresse, puis retourne à l'app.
const PAGE = `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Open-Pokko</title>
<style>:root{color-scheme:dark light}body{display:grid;place-items:center;min-height:100vh;margin:0}i{width:28px;height:28px;border-radius:50%;border:3px solid #8884;border-top-color:currentColor;animation:t 1s linear infinite}@keyframes t{to{transform:rotate(1turn)}}</style>
<i></i><script>
const q = new URLSearchParams(location.search);
fetch(location.pathname, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ state: q.get("state"), code: q.get("code"), error: q.get("error") }) })
  .then((r) => r.json(), () => ({ error: "Serveur injoignable. Vérifie qu’il tourne, puis réessaie." }))
  .then((result) => { sessionStorage.setItem("pokko-connected", JSON.stringify(result)); location.replace("/#/connectors"); });
</script>`;

export const GET = () => new Response(PAGE, { headers: { "Content-Type": "text/html; charset=utf-8", "Referrer-Policy": "no-referrer", "Cache-Control": "no-store" } });

export const POST = admin(async ({ user, body }) => {
  try {
    return Response.json({ id: await finishLogin(user.id, body) });
  } catch (error) {
    return fail(error.message);
  }
});
