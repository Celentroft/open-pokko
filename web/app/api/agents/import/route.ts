import { authed, fail } from "@/lib/server/api";
import { importPok, openPok } from "@/lib/server/pok-file";

const MAX_BYTES = 50 * 1024 * 1024;

// `preview` : dit ce que contient le fichier, sans rien créer.
export const POST = authed(({ user, body }) => {
  const bytes = Buffer.from(String(body.data ?? ""), "base64");
  if (!bytes.length) return fail("Fichier vide.");
  if (bytes.length > MAX_BYTES) return fail("Ce fichier dépasse 50 Mo.");
  try {
    if (!body.preview) return Response.json(importPok(user.id, bytes));
    const { config, memories, reminders, activity, files, documents } = openPok(bytes);
    return Response.json({ config, memories: memories.length, reminders: reminders.length, messages: activity.length, files: files.length + documents.length });
  } catch (error) {
    return fail(error.message);
  }
});
