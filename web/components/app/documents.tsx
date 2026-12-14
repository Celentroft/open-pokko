"use client";

import { useEffect, useState } from "react";
import { ChevronDown, Ellipsis, ExternalLink, FileText, Globe, Library, NotebookPen, Pencil, Plus, RefreshCw, Search, Trash2, Users, UsersRound, X } from "lucide-react";
import { AgentAvatar } from "@/components/agents/agent-avatar";
import { AddDocuments, Uploads, useDocuments } from "@/components/app/document-upload";
import { Marked } from "@/components/app/document-viewer";
import { Button } from "@/components/ui/button";
import { Combobox } from "@/components/ui/combobox";
import { EmptyState } from "@/components/ui/empty-state";
import { useConfirm, useToast } from "@/components/ui/feedback";
import { Menu, type MenuItem } from "@/components/ui/menu";
import { Page } from "@/components/ui/page";
import { api } from "@/lib/client";
import { openDocument, placeIn } from "@/lib/documents";
import { plural, shortDate } from "@/lib/format";
import { t } from "@/lib/i18n";

export const KIND_ICONS = { file: FileText, page: Globe, note: NotebookPen };

export const lengthOf = (d: any) => (d.paged ? plural(d.pages, "page") : plural(Math.max(1, Math.round(d.chars / 6)), t("mot")));

// Qui peut lire ce document : toute la bande, ou seulement certains Poks.
function AccessMenu({ doc, agents, onEdit }: { doc: any; agents: any[]; onEdit: (changes: any) => void }) {
  const allowed = agents.filter((a) => doc.agents.includes(a.id));
  const items: MenuItem[] = [
    { heading: t("Qui peut s’en servir") },
    { label: t("Toute la bande"), icon: Users, checked: doc.everyone, keepOpen: true, onSelect: () => onEdit({ everyone: !doc.everyone }) },
    ...agents.map((a) => ({
      label: <span className="flex items-center gap-2"><AgentAvatar agent={a} size={18} /> <span className="truncate">{a.name}</span></span>,
      checked: doc.everyone || doc.agents.includes(a.id),
      disabled: doc.everyone,
      keepOpen: true,
      onSelect: () => onEdit({ agents: doc.agents.includes(a.id) ? doc.agents.filter((id) => id !== a.id) : [...doc.agents, a.id] }),
    })),
    "separator",
    { label: t("Et les invités (équipe, Discord)"), icon: UsersRound, checked: doc.guests, keepOpen: true, onSelect: () => onEdit({ guests: !doc.guests }) },
  ];
  const said = doc.everyone ? t("Toute la bande") : allowed.length ? allowed.map((a) => a.name).join(", ") : t("Aucun Pok");
  return (
    <Menu
      label={t("Qui peut s’en servir")}
      width={270}
      items={items}
      trigger={
        <button type="button" aria-label={t("Accès à {0} : {1}", doc.name, said)} className="flex h-8 max-w-40 shrink-0 items-center gap-1.5 rounded-full px-2.5 text-caption text-muted-foreground hover:bg-accent hover:text-foreground">
          {doc.everyone ? <Users size={15} /> : allowed.length ? <span className="flex -space-x-1.5">{allowed.slice(0, 3).map((a) => <AgentAvatar key={a.id} agent={a} size={18} />)}</span> : <span className="text-warning">{t("Aucun Pok")}</span>}
          {doc.everyone && <span className="max-sm:sr-only">{t("Toute la bande")}</span>}
          {!doc.everyone && allowed.length === 1 && <span className="truncate max-sm:sr-only">{allowed[0].name}</span>}
          {!doc.everyone && allowed.length > 3 && <span>+{allowed.length - 3}</span>}
          <ChevronDown size={13} className="shrink-0" />
        </button>
      }
    />
  );
}

function Row({ doc, agents, onChange }: { doc: any; agents: any[]; onChange: () => Promise<any> }) {
  const [name, setName] = useState<string | null>(null);
  // Coché tout de suite à l'écran, le serveur suit.
  const [local, setLocal] = useState<any>({});
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const confirm = useConfirm();
  const shown = { ...doc, ...local };
  const Icon = KIND_ICONS[doc.kind] ?? FileText;

  async function edit(changes: any, done?: string) {
    setLocal((l) => ({ ...l, ...changes }));
    setBusy(!!changes.refresh);
    try {
      await api(`documents/${doc.id}`, "PATCH", changes);
      if (done) toast(done);
    } catch (e) {
      toast(t("Impossible"), { tone: "error", detail: e.message });
    }
    await onChange();
    setLocal({});
    setBusy(false);
  }
  async function remove() {
    if (!(await confirm({ title: t("Supprimer « {0} » ?", doc.name), body: t("Tes Poks ne pourront plus s’y référer. Le fichier d’origine n’est pas touché."), action: "Supprimer", danger: true }))) return;
    try {
      await api(`documents/${doc.id}`, "DELETE");
      toast(t("Document supprimé"));
    } catch (e) {
      toast(t("Impossible"), { tone: "error", detail: e.message });
    }
    await onChange();
  }
  const rename = () => {
    if (name !== null && name.trim() && name.trim() !== doc.name) edit({ name: name.trim() });
    setName(null);
  };

  return (
    <li className="flex items-center gap-3 py-2 pl-3.5 pr-2">
      <Icon size={18} className="shrink-0 text-ink-3" aria-hidden />
      {name !== null ? (
        <input autoFocus className="field h-9 min-w-0 flex-1" aria-label={t("Nouveau nom")} value={name} maxLength={120} onChange={(e) => setName(e.target.value)} onBlur={rename} onKeyDown={(e) => (e.key === "Enter" ? rename() : e.key === "Escape" && setName(null))} />
      ) : (
        <button type="button" onClick={() => openDocument(doc.id)} className="min-w-0 flex-1 rounded-chip py-0.5 text-left">
          <span className="block truncate text-ui font-medium">{shown.name}</span>
          <span className="block truncate text-caption tabular-nums text-ink-3">{busy ? t("Relecture…") : `${lengthOf(doc)} · ${shortDate(doc.updatedAt)}${shown.guests ? ` · ${t("ouvert aux invités")}` : ""}`}</span>
        </button>
      )}
      <AccessMenu doc={shown} agents={agents} onEdit={edit} />
      <Menu
        label={doc.name}
        items={[
          { label: t("Renommer"), icon: Pencil, onSelect: () => setTimeout(() => setName(doc.name), 50) },
          ...(doc.url
            ? ([
                { label: t("Relire la page"), icon: RefreshCw, onSelect: () => edit({ refresh: true }, t("Page relue")) },
                { label: t("Ouvrir la page d’origine"), icon: ExternalLink, onSelect: () => window.open(doc.url, "_blank", "noreferrer") },
              ] as MenuItem[])
            : []),
          "separator",
          { label: t("Supprimer"), icon: Trash2, danger: true, onSelect: remove },
        ]}
        trigger={<Button size="sm" variant="ghost" icon aria-label={t("Plus d’options pour {0}", doc.name)}><Ellipsis size={16} /></Button>}
      />
    </li>
  );
}

// Les passages trouvés dans tous les documents, comme un Pok les trouverait.
function Results({ query }: { query: string }) {
  const [hits, setHits] = useState<any[] | null>(null);
  useEffect(() => {
    let gone = false;
    const timer = setTimeout(() => api(`documents?q=${encodeURIComponent(query)}`).then((h) => !gone && setHits(h), () => !gone && setHits([])), 200);
    return () => {
      gone = true;
      clearTimeout(timer);
    };
  }, [query]);
  if (!hits) return <p className="py-8 text-center text-caption text-ink-3" role="status">{t("Recherche…")}</p>;
  if (!hits.length) return <EmptyState compact icon={Search} title={t("Rien trouvé")}>{t("Essaie avec d’autres mots.")}</EmptyState>;
  return (
    <ul className="divide-y divide-border overflow-hidden rounded-card border border-border">
      {hits.map((h, i) => (
        <li key={i}>
          <button type="button" onClick={() => openDocument(h.id, h.page, query)} className="block w-full px-4 py-3 text-left hover:bg-accent/50">
            <span className="flex items-baseline gap-2">
              <span className="truncate text-ui font-medium">{h.name}</span>
              <span className="shrink-0 text-caption tabular-nums text-ink-3">{placeIn(h, h.page)}</span>
            </span>
            <span className="mt-0.5 line-clamp-3 text-caption text-muted-foreground"><Marked text={h.text} find={query} /></span>
          </button>
        </li>
      ))}
    </ul>
  );
}

// La bibliothèque : ce que tu confies à tes Poks, et qui peut s'en servir.
export function Documents({ documents, agents, onChange, onNewAgent }: { documents: any[]; agents: any[]; onChange: () => Promise<any>; onNewAgent: () => void }) {
  const [target, setTarget] = useState("");
  const [query, setQuery] = useState("");
  const pok = agents.find((a) => a.id === target);
  const access = pok ? { agents: [pok.id] } : { everyone: true };
  const { items, add, drop, dragging, dismiss } = useDocuments({ access, onChange });
  const adding = (variant: "primary" | "secondary") => <AddDocuments access={access} onFiles={add} onChange={onChange} trigger={<Button variant={variant}><Plus size={16} /> {t("Ajouter")}</Button>} />;
  const asked = query.trim();

  return (
    <div className="relative h-full" {...drop}>
      {dragging && (
        <div aria-hidden className="pointer-events-none absolute inset-2 z-20 grid place-items-center rounded-panel border border-dashed border-border-strong bg-background/85 text-title font-medium">
          {pok ? t("Dépose ici pour {0}", pok.name) : t("Dépose ici pour toute la bande")}
        </div>
      )}
      <Page title={t("Documents")} subtitle={t("Cours, contrats, notices, notes : tes Poks y cherchent leurs réponses et te citent la page.")}>
        {!agents.length ? (
          <EmptyState icon={Library} title={t("Il te faut d’abord un Pok")} action={<Button variant="primary" onClick={onNewAgent}><Plus size={16} /> {t("Nouveau Pok")}</Button>}>
            {t("C’est à lui que tu confieras tes documents.")}
          </EmptyState>
        ) : (
          <div className="flex flex-col gap-3">
            <div className="flex items-center gap-2 max-sm:flex-wrap">
              {documents.length > 0 && (
                <label className="relative min-w-0 flex-1 max-sm:basis-full">
                  <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-3" aria-hidden />
                  <input type="search" className="field w-full pl-9 pr-9 [&::-webkit-search-cancel-button]:hidden" aria-label={t("Chercher dans tes documents")} placeholder={t("Chercher dans tes documents")} value={query} onChange={(e) => setQuery(e.target.value)} />
                  {query && <button type="button" aria-label={t("Effacer la recherche")} onClick={() => setQuery("")} className="absolute right-1.5 top-1/2 grid size-7 -translate-y-1/2 place-items-center rounded-full text-ink-3 hover:bg-accent hover:text-foreground"><X size={14} /></button>}
                </label>
              )}
              {documents.length > 0 && (
                <>
                  <Combobox className="w-48 max-sm:w-auto max-sm:flex-1" value={target} onChange={setTarget} searchLabel={t("Chercher un Pok")} options={[{ value: "", label: t("Pour toute la bande") }, ...agents.map((a) => ({ value: a.id, label: t("Pour {0}", a.name) }))]} />
                  {adding("primary")}
                </>
              )}
            </div>
            <Uploads items={items} onDismiss={dismiss} />
            {asked ? (
              <Results key={asked} query={asked} />
            ) : documents.length ? (
              <ul className="divide-y divide-border rounded-card border border-border">
                {documents.map((d) => <Row key={d.id} doc={d} agents={agents} onChange={onChange} />)}
              </ul>
            ) : (
              <div className="rounded-panel border border-dashed border-border-strong">
                <EmptyState icon={Library} title={t("Dépose tes fichiers ou un dossier ici")} action={adding("primary")}>
                  {t("PDF, Word, PowerPoint, texte, ou l’adresse d’une page web. Demande ensuite « que dit le contrat sur le préavis ? » à un Pok.")}
                </EmptyState>
              </div>
            )}
            <p className="text-caption text-ink-3">{t("Seul le texte est gardé, sur ton serveur : conserve tes originaux. Les passages utiles à une question partent chez ton fournisseur d’IA, comme tes messages.")}</p>
          </div>
        )}
      </Page>
    </div>
  );
}
