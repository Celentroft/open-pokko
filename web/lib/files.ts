// Limites des pièces jointes, partagées par le navigateur et le serveur.
export const MAX_FILES = 4;
export const MAX_FILE_BYTES = 8 * 1024 * 1024;
// Un message plus long n'est jamais coupé en silence : il est refusé, avec ce conseil.
export const MAX_MESSAGE = 50_000;
export const TOO_LONG = "Message trop long (50 000 caractères au maximum). Enregistre-le dans un fichier et joins-le.";

// Fichier prêt à partir : `data` est son contenu en base64.
export type Upload = { name: string; type: string; data: string };
export type FileRef = { id: string; name: string; kind: "text" | "image" };
