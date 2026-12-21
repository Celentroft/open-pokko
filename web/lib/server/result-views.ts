import { extractCode } from "./mail-code";

// Ce que montrent d'eux-mêmes les outils qui lisent les mails ou l'agenda : une carte rangée, faite par le
// serveur. Le Pok n'a rien à mettre en forme, il résume en une phrase ce qui compte.

export type MailGroup = "todo" | "codes" | "bills" | "news";
export type MailItem = { id: string; from: string; address: string; subject: string; date: number; preview: string; group: MailGroup; unread?: boolean; attachments?: number; code?: string; amount?: string; account?: string };

// « Marie Lefèvre <marie@ecole.fr> » → le nom et l'adresse ; sans nom, le début de l'adresse.
export function sender(from: string) {
  const text = String(from ?? "").trim();
  const address = (text.match(/<([^>]+)>/)?.[1] ?? (text.includes("@") ? text : "")).trim();
  const name = text.replace(/<[^>]*>/, "").replace(/^["'\s]+|["'\s]+$/g, "").trim();
  return { name: (name && name !== address ? name : address.split("@")[0]) || text || "?", address };
}

// L'aperçu d'un mail sans le bandeau d'Outlook (« You don't often get email from… ») ni les adresses de liens.
export function cleanPreview(text: string) {
  return String(text ?? "")
    .replace(/\s+/g, " ")
    .replace(/you don['’]t often get email from \S+\.?/gi, "")
    .replace(/vous ne recevez pas souvent (de )?(courriers?|e-?mails?) (de|from) \S+\.?/gi, "")
    .replace(/(learn why this is important|d[ée]couvrez pourquoi (ceci|cela) est important|pourquoi (ceci|cela|c['’]est) (est )?important)/gi, "")
    .replace(/<https?:\/\/[^>\s]*>|\[https?:\/\/[^\]\s]*\]|\(https?:\/\/[^)\s]*\)/g, "")
    .replace(/https?:\/\/\S+/g, "")
    .replace(/\s+/g, " ")
    .replace(/^[\s.:,;-]+/, "")
    .trim();
}

const AMOUNT = /(?:(\d{1,3}(?:[  .]\d{3})*,\d{2}|\d+[.,]\d{2}|\d+)\s?(€|EUR\b)|(€|\$|£)\s?(\d+(?:[.,]\d{2})?))/i;
const BILL = /factur|invoice|re[çc]u\b|receipt|commande|order|livraison|livr[ée]|colis|exp[ée]di|paiement|payment|pr[ée]l[èe]vement|abonnement|subscription|remboursement|refund|ticket de caisse/i;
const BULK = /no-?reply|newsletter|news(letter)?@|marketing|promo|mailing|notifications?@|digest|info@|hello@|bonjour@/i;

// Le rangement d'un mail, sans IA : un code de connexion, une facture ou une commande, une newsletter, ou à traiter.
export function sortMail(mail: { from?: string; subject?: string; preview?: string; bulk?: boolean }): { group: MailGroup; code?: string; amount?: string } {
  const subject = String(mail.subject ?? "");
  const preview = String(mail.preview ?? "");
  const { code } = extractCode(subject, preview);
  if (code) return { group: "codes", code };
  const money = `${subject}\n${preview}`.match(AMOUNT);
  const amount = money ? (money[1] ? `${money[1].replace(/[  .](?=\d{3}\b)/g, " ")} €` : `${money[4]} ${money[3]}`) : undefined;
  if (BILL.test(subject) || (amount && BILL.test(preview))) return { group: "bills", ...(amount ? { amount } : {}) };
  if (mail.bulk || BULK.test(String(mail.from ?? ""))) return { group: "news" };
  return { group: "todo" };
}

export function mailView(mails: any[], { query, total }: { query?: string; total?: number }) {
  const items: MailItem[] = mails.slice(0, 30).map((m) => {
    const who = sender(m.from);
    const sorted = sortMail(m);
    return {
      id: String(m.id ?? ""),
      from: who.name.slice(0, 80),
      address: who.address.slice(0, 120),
      subject: String(m.subject ?? "").slice(0, 200) || "(sans objet)",
      date: Number(m.date) > 1e12 ? Number(m.date) : Number(m.date) * 1000,
      preview: cleanPreview(m.preview).slice(0, 220),
      ...sorted,
      ...(typeof m.unread === "boolean" ? { unread: m.unread } : {}),
      // De quelle boîte il vient, quand il y en a plusieurs.
      ...(m.account ? { account: String(m.account).slice(0, 120) } : {}),
      ...(m.attachments ? { attachments: Number(m.attachments) } : {}),
    };
  });
  return { mails: { query: String(query ?? ""), total: Number(total ?? items.length), items } };
}

export type AgendaEvent = { title: string; start: string; end?: string; allDay?: boolean; location?: string };

// Une date d'agenda lisible par la carte : un jour seul (« 2026-12-18 ») ou un instant ISO.
const stamp = (value: unknown) => {
  const text = String(value ?? "").trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return text;
  if (/^\d{8}$/.test(text)) return `${text.slice(0, 4)}-${text.slice(4, 6)}-${text.slice(6)}`;
  const date = new Date(text);
  return /^\d{4}-\d{2}-\d{2}T/.test(text) && !Number.isNaN(date.getTime()) ? date.toISOString() : "";
};

// Le résultat d'un outil d'agenda (iCal, Google, un serveur MCP…) devient une frise, s'il ressemble à une liste d'événements.
export function agendaView(tool: string, result: string) {
  if (!/event|calendar|agenda|calendrier|schedule/i.test(tool)) return null;
  let list: any;
  try {
    list = JSON.parse(result);
  } catch {
    // Résultat coupé à la taille maximale : on garde les événements entiers.
    const cut = result.lastIndexOf("},");
    if (!result.trimStart().startsWith("[") || cut < 0) return null;
    try {
      list = JSON.parse(`${result.slice(0, cut + 1)}]`);
    } catch {
      return null;
    }
  }
  if (!Array.isArray(list)) list = list?.events ?? list?.items ?? list?.value;
  if (!Array.isArray(list)) return null;
  const events: AgendaEvent[] = [];
  for (const e of list) {
    if (!e || typeof e !== "object") continue;
    const from = e.startsAt ?? e.start?.dateTime ?? e.start?.date ?? e.start;
    const start = stamp(from);
    if (!start) continue;
    const end = stamp(e.endsAt ?? e.end?.dateTime ?? e.end?.date ?? e.end);
    events.push({
      title: String(e.title ?? e.summary ?? e.subject ?? e.name ?? "(sans titre)").slice(0, 120),
      start,
      ...(end ? { end } : {}),
      ...(e.allDay || start.length === 10 ? { allDay: true } : {}),
      ...(e.location ? { location: String(typeof e.location === "object" ? (e.location.displayName ?? "") : e.location).slice(0, 120) } : {}),
    });
  }
  if (!events.length) return null;
  events.sort((a, b) => a.start.localeCompare(b.start));
  return { agenda: { events: events.slice(0, 60) } };
}
