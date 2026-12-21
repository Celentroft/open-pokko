import { NextRequest } from "next/server";
import { fail, sameOrigin } from "@/lib/server/api";
import { finishLink, openLink } from "@/lib/server/google-accounts";
import { donePage, errorPage, mainOf, pastePage } from "@/lib/server/google-page";
import { inLang } from "@/lib/server/lang";

// Le lien d'un compte Google, donné par un Pok. Sans session : on l'ouvre souvent dans un autre navigateur.
// Le jeton est secret, ne sert qu'une fois, et ne branche que l'adresse pour laquelle il a été fait.
export async function GET(request: NextRequest) {
  const token = request.nextUrl.searchParams.get("t") ?? "";
  const link = openLink(token);
  if (!link) return errorPage("fr", "Ce lien a expiré ou a déjà servi. Redemande-en un à ton Pok.", 410);
  return link.direct ? new Response(null, { status: 302, headers: { Location: link.url, "Referrer-Policy": "no-referrer", "Cache-Control": "no-store" } }) : pastePage(link.lang, link.email, link.url, token);
}

// L'adresse recopiée, quand Google n'a pas pu revenir tout seul.
export async function POST(request: Request) {
  if (!sameOrigin(request)) return fail("Origine refusée.", 403);
  const body = await request.json().catch(() => ({}));
  const lang = openLink(body.state)?.lang ?? "fr";
  try {
    const done = await finishLink({ state: String(body.state ?? ""), address: String(body.address ?? "").slice(0, 4000) });
    return Response.json({ html: await mainOf(donePage(done.lang, done.email, done.services)) });
  } catch (error) {
    return fail(inLang(lang, error.message));
  }
}
