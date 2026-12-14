"use client";

import { useEffect, useState } from "react";
import { ArrowLeft, ArrowRight, ExternalLink } from "lucide-react";
import { Button, Spinner } from "@/components/ui/button";
import { Modal, ModalHeader } from "@/components/ui/modal";
import { api } from "@/lib/client";
import { t } from "@/lib/i18n";

const plain = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

// Les mots cherchés, surlignés sans tenir compte des accents ni de la fin des mots.
export function Marked({ text, find }: { text: string; find?: string }) {
  const terms = (plain(find ?? "").match(/[\p{L}\p{N}]{3,}/gu) ?? []).map((w) => (w.length > 5 ? w.slice(0, -2) : w));
  if (!terms.length) return <>{text}</>;
  return <>{text.split(/([\p{L}\p{N}]+)/u).map((word, i) => (i % 2 && terms.some((x) => plain(word).startsWith(x)) ? <mark key={i}>{word}</mark> : word))}</>;
}

// Le passage d'un document, ouvert par openDocument() : une source citée, un résultat de recherche.
export function DocumentViewer() {
  const [at, setAt] = useState<{ id: string; page: number; find?: string } | null>(null);
  const [doc, setDoc] = useState<any>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    const open = (e: Event) => {
      setDoc(null);
      setAt((e as CustomEvent).detail);
    };
    window.addEventListener("pokko-document", open);
    return () => window.removeEventListener("pokko-document", open);
  }, []);

  useEffect(() => {
    if (!at) return;
    let gone = false;
    setError("");
    api(`documents/${at.id}?page=${at.page}`).then(
      (d) => !gone && setDoc(d),
      (e) => !gone && setError(e.message),
    );
    return () => void (gone = true);
  }, [at]);

  if (!at) return null;
  const go = (page: number) => setAt({ ...at, page });
  const turn = (e: React.KeyboardEvent) => {
    if (!doc) return;
    if (e.key === "ArrowLeft" && doc.page > 1) go(doc.page - 1);
    if (e.key === "ArrowRight" && doc.page < doc.pages) go(doc.page + 1);
  };
  return (
    <Modal label={doc?.name ?? t("Document")} onClose={() => setAt(null)} className="max-w-3xl">
      <div onKeyDown={turn} className="contents">
        <ModalHeader title={doc?.name ?? t("Document")} onClose={() => setAt(null)}>
          {doc?.url && <Button asChild size="sm" variant="ghost" icon><a href={doc.url} target="_blank" rel="noreferrer" aria-label={t("Ouvrir la page d’origine")}><ExternalLink size={15} /></a></Button>}
        </ModalHeader>
        <div key={doc?.page} tabIndex={0} data-autofocus className="h-[62dvh] overflow-y-auto px-6 pb-6 pt-2 outline-none max-sm:px-4">
          {error ? (
            <p role="alert" className="py-16 text-center text-ui text-muted-foreground">{error}</p>
          ) : !doc ? (
            <div className="grid h-full place-items-center"><Spinner /></div>
          ) : (
            <p className="document-text">{doc.text ? <Marked text={doc.text} find={at.find} /> : <span className="text-ink-3">{t("Pas de texte sur cette page.")}</span>}</p>
          )}
        </div>
        {doc?.pages > 1 && (
          <footer className="flex items-center justify-between gap-3 border-t border-border px-4 py-3">
            <Button size="sm" variant="ghost" disabled={doc.page <= 1} onClick={() => go(doc.page - 1)}><ArrowLeft size={15} /> {t("Précédente")}</Button>
            <span role="status" className="text-caption tabular-nums text-muted-foreground">{doc.paged ? t("Page {0} sur {1}", doc.page, doc.pages) : t("Partie {0} sur {1}", doc.page, doc.pages)}</span>
            <Button size="sm" variant="ghost" disabled={doc.page >= doc.pages} onClick={() => go(doc.page + 1)}>{t("Suivante")} <ArrowRight size={15} /></Button>
          </footer>
        )}
      </div>
    </Modal>
  );
}
