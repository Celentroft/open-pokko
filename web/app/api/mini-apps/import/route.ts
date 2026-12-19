import { authed, fail } from "@/lib/server/api";
import { importPokApp, previewPokApp } from "@/lib/server/pokapp-file";

// `preview` : dit ce que contient le .pokapp, sans rien garder.
export const POST = authed(({ user, body }) => {
  const bytes = Buffer.from(String(body.file ?? ""), "base64");
  try {
    return Response.json(body.preview ? previewPokApp(user.id, bytes) : importPokApp(user.id, bytes, { data: body.data === true, into: body.into ? String(body.into) : undefined }));
  } catch (error) {
    return fail(error.message, error.status);
  }
});
