import { NextRequest } from "next/server";
import { finishLink, openLink } from "@/lib/server/google-accounts";
import { donePage, errorPage } from "@/lib/server/google-page";

// Google renvoie ici la personne qui a ouvert un lien.
export async function GET(request: NextRequest) {
  const q = request.nextUrl.searchParams;
  const lang = openLink(q.get("state"))?.lang ?? "fr";
  try {
    const done = await finishLink({ state: q.get("state"), code: q.get("code"), error: q.get("error") });
    return donePage(done.lang, done.email, done.services);
  } catch (error) {
    return errorPage(lang, error.message);
  }
}
