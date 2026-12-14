import { currentUser, fail, sameOrigin } from "@/lib/server/api";
import { MAX_DOCUMENT_BYTES } from "@/lib/documents";
import { addFile, addPage, keepFile, listDocuments, saveDocument, searchPassages } from "@/lib/server/documents";

// Cherche dans tous ses documents (page « Documents »).
export async function GET(request: Request) {
  const user = await currentUser();
  if (!user) return fail("Non connecté.", 401);
  const query = new URL(request.url).searchParams.get("q")?.slice(0, 300) ?? "";
  return Response.json(searchPassages(listDocuments(user.id), query, 20).map((p) => ({ id: p.document.id, name: p.document.name, paged: p.document.paged, pages: p.document.pages, page: p.page, text: p.text })));
}

// Un fichier (le corps est son contenu, le reste dans l'adresse), ou en JSON une page web, une note, une pièce jointe du chat.
export async function POST(request: Request) {
  const user = await currentUser();
  if (!user) return fail("Non connecté.", 401);
  if (!sameOrigin(request)) return fail("Origine refusée.", 403);
  if (Number(request.headers.get("content-length") ?? 0) > MAX_DOCUMENT_BYTES) return fail("Ce fichier dépasse 30 Mo.", 413);
  try {
    if (request.headers.get("content-type")?.includes("application/json")) {
      const body = await request.json();
      const access = { agents: body.agents, everyone: body.everyone === true };
      if (body.fileId) return Response.json(keepFile(user.id, String(body.fileId), access));
      if (body.url) return Response.json(await addPage(user.id, String(body.url), access));
      const text = String(body.text ?? "").slice(0, 500_000);
      if (!text.trim()) return fail("Écris quelque chose.");
      return Response.json(saveDocument(user.id, { name: String(body.name ?? "") || "Note", kind: "note", pages: [text] }, access));
    }
    const params = new URL(request.url).searchParams;
    const bytes = Buffer.from(await request.arrayBuffer());
    return Response.json(await addFile(user.id, params.get("name") ?? "", bytes, { agents: params.getAll("agent"), everyone: params.has("everyone") }));
  } catch (error) {
    return fail(error.message);
  }
}
