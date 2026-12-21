import { GMAIL, googleGet } from "./google";
import { readableMail } from "./mcp";

// Les boîtes Gmail branchées avec Google, lues par l'API : aucune fenêtre, aucun Thunderbird.
// Même forme que les mails d'un terrier (mailbox.ts), pour que mail_search les lise tous ensemble.

const LIST = 15;
const PREFIX = /^gmail-([0-9a-f]{4,8})-([\w-]+)$/i;

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
const plain = (text: unknown) =>
  String(text ?? "").replace(/&(#x[\da-f]+|#\d+|[a-z]+);/gi, (all, code: string) => {
    if (code[0] !== "#") return ENTITIES[code.toLowerCase()] ?? all;
    const point = /^#x/i.test(code) ? parseInt(code.slice(2), 16) : Number(code.slice(1));
    return point > 0 && point <= 0x10ffff ? String.fromCodePoint(point) : all;
  });
// Un mail sans version texte : ses mots et l'adresse de ses liens, pour retrouver un lien de connexion.
const fromHtml = (html: string) =>
  plain(
    html
      .replace(/<(style|script|head)\b[\s\S]*?<\/\1>/gi, "")
      .replace(/<a\b[^>]*?href="(https?:[^"]+)"[^>]*>([\s\S]*?)<\/a>/gi, "$2 ($1)")
      .replace(/<(br|\/p|\/div|\/tr|\/li|\/h\d)\b[^>]*>/gi, "\n")
      .replace(/<[^>]+>/g, " "),
  ).replace(/[ \t\u00a0\u200c]+/g, " ").replace(/\s*\n\s*(\n\s*)*/g, "\n").trim();

const header = (mail: any, name: string) => plain(mail.payload?.headers?.find((h: any) => h.name.toLowerCase() === name)?.value);
const parts = (part: any): any[] => (part ? [part, ...(part.parts ?? []).flatMap(parts)] : []);
const decode = (part: any) => (part?.body?.data ? Buffer.from(part.body.data, "base64url").toString("utf8") : "");
const messages = `${GMAIL}/gmail/v1/users/me/messages`;

// « INBOX », « Sent », « all »… : les mêmes mots que pour Thunderbird, en recherche Gmail.
function folderQuery(folder: string, query: string) {
  const name = folder.trim().toLowerCase();
  if (!name) return query ? "" : "in:inbox";
  if (name === "inbox") return "in:inbox";
  if (/^(sent|envoy|éléments envoy)/.test(name)) return "in:sent";
  if (/^(all|tous|toutes)$/.test(name)) return "in:anywhere";
  if (/^(spam|junk|ind[ée]sirable)/.test(name)) return "in:spam";
  if (/^(trash|corbeille)/.test(name)) return "in:trash";
  if (/^(draft|brouillon)/.test(name)) return "in:drafts";
  return `label:"${name.replace(/"/g, "")}"`;
}

function boxOf(row: any, email: string) {
  const get = googleGet(row);
  const short = row.id.slice(0, 4);
  const idOf = (id: string) => encodeURIComponent(PREFIX.exec(id)?.[2] ?? id);
  const files = (mail: any) => parts(mail.payload).filter((p) => p.filename && (p.body?.attachmentId || p.body?.data));
  return {
    name: email || `Gmail (${short})`,
    gmail: true,
    owns: (id: string) => PREFIX.exec(id)?.[1].toLowerCase() === short,
    async list({ query = "", since = 0, folder = "", limit = LIST }: { query?: string; since?: number; folder?: string; limit?: number }) {
      const q = [folderQuery(folder, query), query, since ? `after:${since}` : ""].filter(Boolean).join(" ");
      const found = await get(`${messages}?${new URLSearchParams({ maxResults: String(Math.min(limit, LIST)), q })}`);
      const mails = await Promise.all(
        (found.messages ?? []).map(async (m: any) => {
          const mail = await get(`${messages}/${m.id}?format=metadata&metadataHeaders=From&metadataHeaders=Subject&metadataHeaders=List-Unsubscribe`);
          return {
            id: `gmail-${short}-${m.id}`,
            from: header(mail, "from"),
            subject: header(mail, "subject"),
            date: Math.floor(Number(mail.internalDate ?? 0) / 1000),
            preview: plain(mail.snippet),
            unread: (mail.labelIds ?? []).includes("UNREAD"),
            bulk: !!header(mail, "list-unsubscribe") || (mail.labelIds ?? []).includes("CATEGORY_PROMOTIONS"),
          };
        }),
      );
      return { mails, total: Math.max(mails.length, found.nextPageToken ? Number(found.resultSizeEstimate ?? 0) : 0) };
    },
    async read(id: string) {
      const mail = await get(`${messages}/${idOf(id)}?format=full`);
      const all = parts(mail.payload);
      const body = (type: string) => all.filter((p) => p.mimeType === type && !p.filename).map(decode).join("\n").trim();
      return {
        id: `gmail-${short}-${mail.id}`,
        from: header(mail, "from"),
        to: header(mail, "to"),
        subject: header(mail, "subject"),
        date: Math.floor(Number(mail.internalDate ?? 0) / 1000),
        text: body("text/plain") || fromHtml(body("text/html")) || plain(mail.snippet),
        attachments: files(mail).map((p, index) => ({ index, name: p.filename, type: p.mimeType, size: Number(p.body.size ?? 0) })),
      };
    },
    async attachment(id: string, index: number) {
      const mail = await get(`${messages}/${idOf(id)}?format=full`);
      const part = files(mail)[index];
      if (!part) throw new Error("Pièce jointe introuvable : appelle mail_read pour voir les pièces jointes et leur index.");
      if (Number(part.body.size) > 8 * 1024 * 1024) throw new Error(`« ${part.filename} » dépasse 8 Mo : trop gros pour la conversation.`);
      const data = part.body.data ?? (await get(`${messages}/${idOf(id)}/attachments/${part.body.attachmentId}`)).data;
      const bytes = Buffer.from(data, "base64url");
      return { name: part.filename as string, type: part.mimeType as string, size: bytes.length, base64: bytes.toString("base64") };
    },
  };
}

export const gmailBoxes = (userId: number, agentId: string) => readableMail(userId, agentId).map(({ row, email }) => boxOf(row, email));
