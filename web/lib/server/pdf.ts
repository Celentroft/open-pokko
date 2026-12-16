import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFImage, type PDFPage } from "pdf-lib";
import { avatarMarkup } from "@/lib/avatar";
import { readableOn } from "@/lib/theme";

// Le modèle de PDF des Poks : une facture, un devis, un reçu, le récapitulatif d'un document reçu, ou un document libre.
// Le Pok donne le contenu ; ici on fait la mise en page, aux couleurs du Pok, et tous les calculs (jamais le modèle).

export const PDF_KINDS = ["facture", "devis", "recu", "recapitulatif", "document"] as const;
export type PdfKind = (typeof PDF_KINDS)[number];

export type PdfItem = { label: string; quantity?: number; price: number };
export type PdfInput = {
  kind: PdfKind;
  title: string;
  number?: string;
  date?: string;
  due?: string;
  from?: string;
  to?: string;
  summary?: string;
  items?: PdfItem[];
  taxRate?: number;
  currency?: string;
  sections?: { heading?: string; text: string }[];
  notes?: string;
  source?: string;
};
// Qui a fait le document : le Pok, ses couleurs, son avatar, et la personne pour qui il travaille.
export type PdfAuthor = { pok: string; color: string; owner: string; avatar?: Uint8Array | null; lang?: string; at?: Date };

const LABELS = {
  fr: {
    kind: { facture: "Facture", devis: "Devis", recu: "Reçu", recapitulatif: "Récapitulatif", document: "Document" },
    number: "N°", date: "Date", due: "Échéance", from: "De", to: "Pour", source: "D'après",
    description: "Description", quantity: "Qté", unit: "Prix unitaire", amount: "Montant",
    subtotal: "Sous-total", tax: "TVA {0} %", total: "Total", notes: "Notes",
    pokOf: "Pok de {0}", madeBy: "Préparé par {0} pour {1} le {2}", page: "Page {0} / {1}",
    recap: "Résumé préparé par {0}{1}. Ce n'est pas le document d'origine.", after: " d'après « {0} »",
  },
  en: {
    kind: { facture: "Invoice", devis: "Quote", recu: "Receipt", recapitulatif: "Summary", document: "Document" },
    number: "No.", date: "Date", due: "Due", from: "From", to: "To", source: "Based on",
    description: "Description", quantity: "Qty", unit: "Unit price", amount: "Amount",
    subtotal: "Subtotal", tax: "VAT {0}%", total: "Total", notes: "Notes",
    pokOf: "{0}'s Pok", madeBy: "Prepared by {0} for {1} on {2}", page: "Page {0} of {1}",
    recap: "Summary prepared by {0}{1}. This is not the original document.", after: " from “{0}”",
  },
};
const fill = (text: string, ...values: (string | number)[]) => values.reduce<string>((s, v, i) => s.replace(`{${i}}`, String(v)), text);

// L'avatar du Pok en PNG, pour l'en-tête. Sans lui, un rond à sa couleur.
export async function avatarPng(config: any): Promise<Uint8Array | null> {
  try {
    const { default: sharp } = await import("sharp");
    return await sharp(Buffer.from(avatarMarkup(config, readableOn(config.color), { size: 256 }))).png().toBuffer();
  } catch {
    return null;
  }
}

// ── Couleurs ─────────────────────────────────────────────

type Rgb = [number, number, number];
const fromHex = (hex: string): Rgb => {
  const h = /^#[0-9a-f]{6}$/i.test(hex) ? hex.slice(1) : "FF6B4A";
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) as Rgb;
};
const mix = (c: Rgb, other: Rgb, amount: number): Rgb => c.map((v, i) => v + (other[i] - v) * amount) as Rgb;
const luminance = (c: Rgb) => {
  const [r, g, b] = c.map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: Rgb, b: Rgb) => (Math.max(luminance(a), luminance(b)) + 0.05) / (Math.min(luminance(a), luminance(b)) + 0.05);
const WHITE: Rgb = [1, 1, 1];
const DARK: Rgb = [0.086, 0.071, 0.063];
// La couleur du Pok, assombrie jusqu'à se lire sur du blanc (un jaune ou un lime ne se lirait pas).
export function inkOf(hex: string): Rgb {
  let c = fromHex(hex);
  for (let i = 0; i < 20 && contrast(c, WHITE) < 4.5; i++) c = mix(c, [0, 0, 0], 0.1);
  return c;
}
const paint = (c: Rgb) => rgb(c[0], c[1], c[2]);

// ── Texte ────────────────────────────────────────────────

// Helvetica ne connaît que l'alphabet latin (Windows-1252) : le reste devient sa lettre de base, ou disparaît.
function cleaner(font: PDFFont) {
  const known = new Set(font.getCharacterSet());
  return (text: string) =>
    Array.from(String(text ?? "").replace(/[    \t]/g, " ").replace(/\r\n?/g, "\n"))
      .map((ch) => {
        if (ch === "\n" || known.has(ch.codePointAt(0)!)) return ch;
        const base = ch.normalize("NFKD").replace(/[̀-ͯ]/g, "");
        return Array.from(base).every((b) => known.has(b.codePointAt(0)!)) ? base : "";
      })
      .join("");
}

// Coupe un texte en lignes qui tiennent dans `width`.
export function wrap(text: string, font: PDFFont, size: number, width: number): string[] {
  const lines: string[] = [];
  for (const paragraph of text.split("\n")) {
    let line = "";
    for (const word of paragraph.split(/ +/)) {
      const tried = line ? `${line} ${word}` : word;
      if (font.widthOfTextAtSize(tried, size) <= width) {
        line = tried;
        continue;
      }
      if (line) lines.push(line);
      // Un mot plus long que la ligne (une adresse, un IBAN) est coupé.
      line = "";
      for (const ch of word) {
        if (font.widthOfTextAtSize(line + ch, size) > width && line) {
          lines.push(line);
          line = "";
        }
        line += ch;
      }
    }
    lines.push(line);
  }
  return lines;
}

// ── Montants ─────────────────────────────────────────────

const cents = (n: number) => Math.round(n * 100) / 100;
export function totals(items: PdfItem[], taxRate?: number) {
  const lines = items.map((i) => cents((i.quantity ?? 1) * i.price));
  const subtotal = cents(lines.reduce((a, b) => a + b, 0));
  const tax = taxRate ? cents((subtotal * taxRate) / 100) : 0;
  return { lines, subtotal, tax, total: cents(subtotal + tax) };
}
export function money(lang: string, currency = "EUR") {
  const locale = lang === "en" ? "en-GB" : "fr-FR";
  let format: Intl.NumberFormat;
  try {
    format = new Intl.NumberFormat(locale, { style: "currency", currency: currency.toUpperCase() });
  } catch {
    format = new Intl.NumberFormat(locale, { style: "currency", currency: "EUR" });
  }
  // Espaces ordinaires : le texte relu (read_file) et le modèle n'ont pas à gérer les espaces insécables.
  return (n: number) => format.format(n).replace(/[\u00a0\u202f]/g, " ");
}
const plainNumber = (lang: string, n: number) => n.toLocaleString(lang === "en" ? "en-GB" : "fr-FR", { maximumFractionDigits: 3 });

// Une date AAAA-MM-JJ s'écrit en toutes lettres ; une date déjà écrite reste telle quelle.
export function longDate(value: string | Date, lang: string) {
  const d = value instanceof Date ? value : /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T12:00:00`) : null;
  return d && !Number.isNaN(d.getTime()) ? d.toLocaleDateString(lang === "en" ? "en-GB" : "fr-FR", { day: "numeric", month: "long", year: "numeric" }) : String(value);
}

// ── Mise en page ─────────────────────────────────────────

const W = 595.28;
const H = 841.89;
const M = 48;
const CW = W - 2 * M;
const FOOT = 64;
const GREY: Rgb = [0.42, 0.42, 0.45];
const LINE: Rgb = [0.88, 0.88, 0.9];
const ZEBRA: Rgb = [0.972, 0.972, 0.978];

export async function renderPdf(input: PdfInput, author: PdfAuthor): Promise<{ bytes: Uint8Array; text: string; pages: number; total: string | null }> {
  const lang = author.lang === "en" ? "en" : "fr";
  const L = LABELS[lang];
  const at = author.at ?? new Date();
  const doc = await PDFDocument.create();
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const italic = await doc.embedFont(StandardFonts.HelveticaOblique);
  const clean = cleaner(regular);
  const brand = fromHex(author.color);
  const ink = inkOf(author.color);
  const onBrand = contrast(brand, WHITE) >= contrast(brand, DARK) ? WHITE : DARK;
  const tint = (amount: number) => paint(mix(brand, WHITE, 1 - amount));
  let avatar: PDFImage | null = null;
  try {
    if (author.avatar) avatar = await doc.embedPng(author.avatar);
  } catch {}

  const pok = clean(author.pok) || "Pok";
  const owner = clean(author.owner);
  const kindLabel = L.kind[input.kind];
  const format = money(lang, input.currency);
  // Ce que read_file lira : le même contenu, en texte.
  const plain: string[] = [];

  let page: PDFPage;
  let y: number;
  const text = (s: string, x: number, top: number, size: number, font = regular, color: Rgb = DARK) =>
    page.drawText(s, { x, y: top - size * 0.8, size, font, color: paint(color) });
  const right = (s: string, xEnd: number, top: number, size: number, font = regular, color: Rgb = DARK) => text(s, xEnd - font.widthOfTextAtSize(s, size), top, size, font, color);
  const block = (lines: string[], x: number, size: number, font = regular, color: Rgb = DARK, gap = 1.42) => {
    for (const line of lines) {
      ensure(size * gap);
      text(line, x, y, size, font, color);
      y -= size * gap;
    }
  };

  // Les pages suivantes reprennent seulement un bandeau fin et le nom du Pok.
  function newPage(first = false) {
    page = doc.addPage([W, H]);
    page.drawRectangle({ x: 0, y: H - 6, width: W, height: 6, color: paint(brand) });
    y = H - M;
    if (!first) {
      text(`${kindLabel} · ${clean(input.title)}`.slice(0, 90), M, y, 8.5, regular, GREY);
      right(pok, W - M, y, 8.5, bold, ink);
      y -= 28;
    }
  }
  function ensure(height: number) {
    if (y - height < FOOT + 12) newPage();
  }

  // ── En-tête : le Pok à gauche, la sorte de document à droite.
  newPage(true);
  const top = y;
  const face = 46;
  if (avatar) page!.drawImage(avatar, { x: M, y: top - face, width: face, height: face });
  else page!.drawCircle({ x: M + face / 2, y: top - face / 2, size: face / 2, color: paint(brand) });
  text(pok, M + face + 12, top - 9, 13, bold);
  text(fill(L.pokOf, owner), M + face + 12, top - 27, 9, regular, GREY);

  right(kindLabel.toUpperCase(), W - M, top, 22, bold, ink);
  const meta: [string, string][] = [];
  if (input.number) meta.push([L.number, clean(input.number)]);
  meta.push([L.date, clean(longDate(input.date || at, lang))]);
  if (input.due) meta.push([L.due, clean(longDate(input.due, lang))]);
  let metaY = top - 30;
  for (const [label, value] of meta) {
    const valueWidth = bold.widthOfTextAtSize(value, 9);
    right(value, W - M, metaY, 9, bold);
    right(`${label}  `, W - M - valueWidth, metaY, 9, regular, GREY);
    metaY -= 13;
  }
  plain.push(`${kindLabel}${input.number ? ` ${L.number} ${input.number}` : ""} · ${pok}`, ...meta.map(([l, v]) => `${l} : ${v}`));
  y = Math.min(top - face, metaY) - 18;
  page!.drawLine({ start: { x: M, y }, end: { x: W - M, y }, thickness: 0.8, color: paint(LINE) });
  y -= 22;

  // ── Titre, et pour un récapitulatif, l'avertissement : ce n'est pas l'original.
  const title = clean(input.title);
  block(wrap(title, bold, 17, CW), M, 17, bold, DARK, 1.25);
  plain.push("", title);
  if (input.kind === "recapitulatif") {
    const note = fill(L.recap, pok, input.source ? fill(L.after, clean(input.source)) : "");
    y -= 2;
    block(wrap(note, italic, 8.5, CW), M, 8.5, italic, GREY);
    plain.push(note);
  } else if (input.source) {
    const note = `${L.source} : ${clean(input.source)}`;
    block(wrap(note, regular, 8.5, CW), M, 8.5, regular, GREY);
    plain.push(note);
  }
  y -= 14;

  // ── De / Pour : deux encadrés côte à côte.
  const parties = ([[L.from, input.from], [L.to, input.to]] as [string, string | undefined][]).filter(([, v]) => v?.trim());
  if (parties.length) {
    const gap = 14;
    const boxW = (CW - gap * (parties.length - 1)) / parties.length;
    const wrapped = parties.map(([label, v]) => [label, wrap(clean(v!.trim()), regular, 10, boxW - 26)] as const);
    const height = Math.max(...wrapped.map(([, lines]) => lines.length)) * 14 + 34;
    ensure(height);
    wrapped.forEach(([label, lines], i) => {
      const x = M + i * (boxW + gap);
      page.drawRectangle({ x, y: y - height, width: boxW, height, color: tint(0.07) });
      page.drawRectangle({ x, y: y - height, width: 2.5, height, color: paint(brand) });
      text(label.toUpperCase(), x + 14, y - 12, 7.5, bold, ink);
      lines.forEach((line, n) => text(line, x + 14, y - 27 - n * 14, 10));
      plain.push(`${label} : ${lines.join(", ")}`);
    });
    y -= height + 22;
  }

  // ── Résumé.
  if (input.summary?.trim()) {
    const summary = clean(input.summary.trim());
    block(wrap(summary, regular, 10.5, CW), M, 10.5, regular, [0.22, 0.22, 0.24]);
    plain.push("", summary);
    y -= 16;
  }

  // ── Lignes et montants.
  let total: string | null = null;
  const items = input.items ?? [];
  if (items.length) {
    const sums = totals(items, input.taxRate);
    const detailed = items.some((i) => i.quantity !== undefined && i.quantity !== 1);
    const amountW = 92;
    const unitW = detailed ? 88 : 0;
    const qtyW = detailed ? 46 : 0;
    const descW = CW - amountW - unitW - qtyW - 20;
    const head = () => {
      ensure(24 + 20);
      page.drawRectangle({ x: M, y: y - 22, width: CW, height: 22, color: tint(0.14) });
      text(L.description.toUpperCase(), M + 10, y - 8, 7.5, bold, ink);
      if (detailed) {
        right(L.quantity.toUpperCase(), M + 10 + descW + qtyW, y - 8, 7.5, bold, ink);
        right(L.unit.toUpperCase(), M + 10 + descW + qtyW + unitW, y - 8, 7.5, bold, ink);
      }
      right(L.amount.toUpperCase(), W - M - 10, y - 8, 7.5, bold, ink);
      y -= 22;
    };
    head();
    plain.push("");
    items.forEach((item, n) => {
      const label = clean(item.label);
      const lines = wrap(label, regular, 10, descW - 8);
      const height = lines.length * 13 + 12;
      if (y - height < FOOT + 12) {
        newPage();
        head();
      }
      if (n % 2) page.drawRectangle({ x: M, y: y - height, width: CW, height, color: paint(ZEBRA) });
      lines.forEach((line, i) => text(line, M + 10, y - 7 - i * 13, 10));
      if (detailed) {
        right(clean(plainNumber(lang, item.quantity ?? 1)), M + 10 + descW + qtyW, y - 7, 10, regular, GREY);
        right(clean(format(item.price)), M + 10 + descW + qtyW + unitW, y - 7, 10, regular, GREY);
      }
      right(clean(format(sums.lines[n])), W - M - 10, y - 7, 10, bold);
      y -= height;
      plain.push(detailed ? `- ${label} : ${plainNumber(lang, item.quantity ?? 1)} × ${format(item.price)} = ${format(sums.lines[n])}` : `- ${label} : ${format(sums.lines[n])}`);
    });
    page!.drawLine({ start: { x: M, y }, end: { x: W - M, y }, thickness: 0.8, color: paint(LINE) });
    y -= 12;

    // Le total dans un bandeau à la couleur du Pok, sous-total et TVA au-dessus.
    const boxW = 230;
    const x = W - M - boxW;
    const rows: [string, number][] = input.taxRate ? [[L.subtotal, sums.subtotal], [fill(L.tax, plainNumber(lang, input.taxRate)), sums.tax]] : [];
    ensure(rows.length * 18 + 40);
    for (const [label, value] of rows) {
      text(clean(label), x + 12, y - 4, 10, regular, GREY);
      right(clean(format(value)), W - M - 10, y - 4, 10);
      y -= 18;
      plain.push(`${label} : ${format(value)}`);
    }
    page!.drawRectangle({ x, y: y - 30, width: boxW, height: 30, color: paint(brand) });
    text(L.total.toUpperCase(), x + 12, y - 10, 10, bold, onBrand);
    total = format(sums.total);
    right(clean(total), W - M - 10, y - 8.5, 13, bold, onBrand);
    plain.push(`${L.total} : ${total}`);
    y -= 30 + 26;
  }

  // ── Sections de texte libre.
  for (const section of input.sections ?? []) {
    const heading = clean(section.heading ?? "").trim();
    const body = clean(section.text ?? "").trim();
    if (!heading && !body) continue;
    plain.push("");
    if (heading) {
      ensure(40);
      page!.drawRectangle({ x: M, y: y - 10, width: 3, height: 10, color: paint(brand) });
      text(heading, M + 10, y - 0.5, 11.5, bold);
      y -= 20;
      plain.push(heading);
    }
    block(wrap(body, regular, 10, CW), M, 10);
    plain.push(body);
    y -= 14;
  }

  // ── Notes (paiement, conditions…) dans un encadré.
  if (input.notes?.trim()) {
    const lines = wrap(clean(input.notes.trim()), regular, 9.5, CW - 28);
    const height = lines.length * 13.5 + 32;
    if (y - height < FOOT + 12) newPage();
    page!.drawRectangle({ x: M, y: y - height, width: CW, height, borderColor: paint(LINE), borderWidth: 0.8 });
    text(L.notes.toUpperCase(), M + 14, y - 12, 7.5, bold, ink);
    lines.forEach((line, i) => text(line, M + 14, y - 26 - i * 13.5, 9.5, regular, [0.22, 0.22, 0.24]));
    y -= height;
    plain.push("", `${L.notes} : ${lines.join(" ")}`);
  }

  // ── Pied de page sur chaque page : qui a fait le document, et le numéro de page.
  const when = `${longDate(at, lang)}, ${at.toLocaleTimeString(lang === "en" ? "en-GB" : "fr-FR", { hour: "2-digit", minute: "2-digit" })}`;
  const madeBy = clean(fill(L.madeBy, pok, owner, when));
  const pages = doc.getPages();
  pages.forEach((p, i) => {
    page = p;
    p.drawLine({ start: { x: M, y: 46 }, end: { x: W - M, y: 46 }, thickness: 0.6, color: paint(LINE) });
    p.drawCircle({ x: M + 3, y: 32, size: 3, color: paint(brand) });
    text(madeBy, M + 12, 35.5, 8, regular, GREY);
    right(fill(L.page, i + 1, pages.length), W - M, 35.5, 8, regular, GREY);
  });
  plain.push("", madeBy);

  doc.setTitle(title);
  doc.setSubject(kindLabel);
  doc.setAuthor(pok);
  doc.setCreator("Open-Pokko");
  doc.setProducer("Open-Pokko");
  doc.setLanguage(lang === "en" ? "en" : "fr-FR");
  doc.setCreationDate(at);
  return { bytes: await doc.save(), text: plain.join("\n"), pages: pages.length, total };
}
