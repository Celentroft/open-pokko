import { authed, fail } from "@/lib/server/api";
import { editDocument, findDocument, pageText, readableDocument, removeDocument } from "@/lib/server/documents";

// Le texte d'une page, pour vérifier une source.
export const GET = authed(({ user, request, params }) => {
  const doc = readableDocument(user.id, params.id);
  if (!doc) return fail("Ce document a été supprimé.", 404);
  const page = Math.min(doc.pages, Math.max(1, Number(new URL(request.url).searchParams.get("page")) || 1));
  return Response.json({ id: doc.id, name: doc.name, kind: doc.kind, url: doc.url, paged: !!doc.paged, pages: doc.pages, page, text: pageText(doc.id, page) });
});

export const PATCH = authed(async ({ user, body, params }) => {
  if (!findDocument(user.id, params.id)) return fail("Ce document a été supprimé.", 404);
  try {
    await editDocument(user.id, params.id, body);
    return Response.json({ ok: true });
  } catch (error) {
    return fail(error.message);
  }
});

export const DELETE = authed(({ user, params }) => (removeDocument(user.id, params.id) ? Response.json({ ok: true }) : fail("Ce document a été supprimé.", 404)));
