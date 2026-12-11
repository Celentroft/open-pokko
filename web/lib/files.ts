// Limites des pièces jointes, partagées par le navigateur et le serveur.
export const MAX_FILES = 4;
export const MAX_FILE_BYTES = 8 * 1024 * 1024;

// Fichier prêt à partir : `data` est son contenu en base64.
export type Upload = { name: string; type: string; data: string };
export type FileRef = { id: string; name: string; kind: "text" | "image" };
