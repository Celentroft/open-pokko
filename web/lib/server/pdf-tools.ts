import { randomUUID } from "node:crypto";
import { settings } from "./computer";
import { db } from "./db";
import { langOf } from "./lang";
import { PDF_KINDS, avatarPng, renderPdf, type PdfInput, type PdfItem } from "./pdf";

// Un PDF aux couleurs du Pok : facture, devis, reçu, récapitulatif d'un document reçu, ou document libre.
// Le modèle donne le contenu ; la mise en page et les calculs sont faits ici (voir pdf.ts).

const MAX_FILES_PER_POK = 200;
const string = (description: string) => ({ type: "string", description });
const object = (properties: object, required: string[] = []) => ({ type: "object", properties, required, additionalProperties: false });
const text = (value: unknown, max: number) => (typeof value === "string" || typeof value === "number" ? String(value).trim().slice(0, max) : "");

// « 12,50 », « 1 200,00 € », « 12.5 », 12.5 : un nombre. Sinon null.
export function readAmount(value: unknown): number | null {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  let s = String(value ?? "").replace(/[^\d,.\-]/g, "");
  if (!/\d/.test(s)) return null;
  // Le dernier séparateur est celui des décimales, s'il est suivi d'au plus deux chiffres.
  const last = Math.max(s.lastIndexOf(","), s.lastIndexOf("."));
  if (last >= 0 && s.length - last - 1 <= 2) s = `${s.slice(0, last).replace(/[,.]/g, "")}.${s.slice(last + 1)}`;
  else s = s.replace(/[,.]/g, "");
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

// Ce que les modèles écrivent souvent à la place du code.
const CURRENCY_WORDS: Record<string, string> = { "€": "EUR", EURO: "EUR", "$": "USD", DOLLAR: "USD", "£": "GBP", LIVRE: "GBP", POUND: "GBP" };

// Les arguments du modèle, nettoyés et vérifiés. Une erreur dit quoi corriger.
export function readPdfArgs(args: any): PdfInput {
  const kind = String(args.kind ?? "").trim().toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  if (!(PDF_KINDS as readonly string[]).includes(kind)) throw new Error(`kind doit être l'un de : ${PDF_KINDS.join(", ")}.`);
  const title = text(args.title, 160);
  if (!title) throw new Error("Il faut un titre (title), ex. « Facture EDF — novembre 2026 ».");

  const items: PdfItem[] = [];
  for (const [n, raw] of (Array.isArray(args.items) ? args.items : []).slice(0, 200).entries()) {
    const label = text(raw?.label ?? raw?.description, 300);
    const price = readAmount(raw?.price ?? raw?.amount);
    if (!label) throw new Error(`Ligne ${n + 1} : il manque label (ce qui est facturé).`);
    if (price === null) throw new Error(`Ligne ${n + 1} (« ${label} ») : price doit être un nombre, ex. 12.50.`);
    const quantity = raw?.quantity === undefined || raw?.quantity === null || raw?.quantity === "" ? undefined : readAmount(raw.quantity);
    if (quantity === null) throw new Error(`Ligne ${n + 1} (« ${label} ») : quantity doit être un nombre, ex. 3.`);
    items.push({ label, price, ...(quantity !== undefined && { quantity }) });
  }
  const sections = (Array.isArray(args.sections) ? args.sections : [])
    .slice(0, 30)
    .map((s: any) => ({ heading: text(s?.heading, 160), text: text(s?.text, 8000) }))
    .filter((s: any) => s.heading || s.text);
  const summary = text(args.summary, 3000);
  if (!items.length && !sections.length && !summary) throw new Error("Rien à mettre dans le PDF : donne items (lignes avec montants), sections (texte) ou summary.");

  const taxRate = args.tax_rate === undefined || args.tax_rate === null || args.tax_rate === "" ? undefined : readAmount(args.tax_rate);
  if (taxRate === null || (taxRate !== undefined && (taxRate < 0 || taxRate > 100))) throw new Error("tax_rate est un pourcentage entre 0 et 100, ex. 20.");
  const said = text(args.currency, 20).toUpperCase();
  const currency = CURRENCY_WORDS[said.replace(/S$/, "")] ?? (said || "EUR");
  if (!/^[A-Z]{3}$/.test(currency)) throw new Error("currency est un code à trois lettres, ex. EUR, USD, CHF.");

  return {
    kind: kind as PdfInput["kind"],
    title,
    number: text(args.number, 60) || undefined,
    date: text(args.date, 60) || undefined,
    due: text(args.due, 60) || undefined,
    from: text(args.from, 600) || undefined,
    to: text(args.to, 600) || undefined,
    summary: summary || undefined,
    items,
    taxRate: taxRate || undefined,
    currency,
    sections,
    notes: text(args.notes, 2000) || undefined,
    source: text(args.source, 160) || undefined,
  };
}

// Le nom du fichier : celui donné, sinon tiré du titre. Toujours en .pdf.
export function pdfName(name: unknown, title: string) {
  const base = (text(name, 80) || title)
    .replace(/\.pdf$/i, "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^\w.-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^[-.]+|[-.]+$/g, "")
    .slice(0, 70);
  return `${base || "document"}.pdf`;
}

export const PDF_TOOLS: Record<string, any> = {
  create_pdf: {
    label: "Créer un PDF",
    icon: "write",
    description:
      "Crée un vrai PDF propre, à tes couleurs et signé de ton nom, que l'utilisateur télécharge : facture, devis, reçu, récapitulatif d'une facture ou d'un document reçu, compte rendu, attestation, lettre. " +
      "Utilise TOUJOURS cet outil pour un PDF, jamais create_file ni du HTML. Tu donnes seulement le contenu : la mise en page, le logo, la date, les totaux, la TVA et les numéros de page sont faits pour toi. " +
      "Ne calcule PAS les totaux : donne chaque ligne (label, price, quantity) et tax_rate, l'outil additionne. " +
      "kind : facture, devis, recu, recapitulatif (le résumé d'un document reçu : mets son nom dans source) ou document (texte libre, avec sections). " +
      'Exemple : { "kind": "recapitulatif", "title": "Facture EDF — novembre 2026", "source": "facture-edf.pdf", "due": "2026-12-28", "items": [{ "label": "Consommation 412 kWh", "price": 103.42 }], "summary": "…" }.',
    parameters: object(
      {
        kind: { type: "string", enum: [...PDF_KINDS], description: "La sorte de document. recapitulatif = résumé d'une facture ou d'un document reçu" },
        title: string("Titre, ex. « Site vitrine — décembre 2026 » ou « Facture EDF — novembre 2026 »"),
        items: {
          type: "array",
          maxItems: 200,
          description: "Lignes avec un montant. L'outil calcule chaque ligne et le total",
          items: object(
            {
              label: string("Ce qui est facturé, ex. « Intégration (3 pages) »"),
              price: { type: "number", description: "Prix unitaire, ex. 220 ou 12.5" },
              quantity: { type: "number", description: "Quantité, 1 si absente" },
            },
            ["label", "price"],
          ),
        },
        tax_rate: { type: "number", description: "TVA en pourcentage, ex. 20. Absente : pas de TVA" },
        currency: string("Code de la monnaie, EUR par défaut, ex. USD"),
        from: string("Émetteur, une info par ligne (\\n) : nom, adresse, SIRET…"),
        to: string("Destinataire, une info par ligne (\\n)"),
        number: string("Numéro du document, ex. F-2026-042. Ne l'invente pas"),
        date: string("Date du document, AAAA-MM-JJ. Aujourd'hui si absente"),
        due: string("Échéance ou date limite, AAAA-MM-JJ"),
        summary: string("Un paragraphe d'introduction ou de résumé"),
        sections: {
          type: "array",
          maxItems: 30,
          description: "Paragraphes avec un intertitre, ex. « À faire », « Détails »",
          items: object({ heading: string("Intertitre"), text: string("Texte du paragraphe") }, ["text"]),
        },
        notes: string("Conditions de paiement, IBAN, mentions : en bas, dans un encadré"),
        source: string("Le document d'où viennent les informations, ex. facture-edf.pdf"),
        name: string("Nom du fichier, ex. facture-dupont.pdf. Tiré du titre si absent"),
      },
      ["kind", "title"],
    ),
    chip: (a: any) => pdfName(a.name, String(a.title ?? "")),
    async run(args: any, context: any) {
      const { user, row, group } = context;
      const input = readPdfArgs(args);
      if ((db().prepare("SELECT COUNT(*) AS n FROM files WHERE user_id = ? AND agent_id = ?").get(user.id, group ?? row.id) as any).n >= MAX_FILES_PER_POK)
        throw new Error("Trop de fichiers dans cette conversation : l'utilisateur doit l'effacer d'abord.");
      const config = settings(context);
      const name = pdfName(args.name, input.title);
      const { bytes, text: content, pages, total } = await renderPdf(input, {
        pok: config.name || "Pok",
        color: config.color,
        owner: user.name ?? "",
        avatar: await avatarPng(config),
        lang: langOf(user.id),
      });
      const id = randomUUID();
      // Le PDF se télécharge tel quel ; son texte se relit avec read_file.
      db().prepare("INSERT INTO files (id, user_id, agent_id, name, kind, mime, text, data, created_at) VALUES (?, ?, ?, ?, 'text', 'application/pdf', ?, ?, ?)").run(id, user.id, group ?? row.id, name, content, Buffer.from(bytes), Date.now());
      return {
        data: {
          status: "created",
          file: name,
          pages,
          ...(total && { total }),
          next: `L'utilisateur voit ${name} sous ta réponse, avec un bouton pour le télécharger. Dis en une phrase ce qu'il contient${total ? ` (total : ${total})` : ""}, sans recopier le document.`,
        },
        view: { file: { id, name, size: bytes.length } },
        lines: [total ? `${name} · ${total}` : name],
      };
    },
  },
};
