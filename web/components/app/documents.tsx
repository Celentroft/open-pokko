"use client";

import { useEffect, useState } from "react";
import { ChevronDown, Clock3, Ellipsis, LayoutGrid, List, ExternalLink, FileText, Globe, Library, NotebookPen, Pencil, Plus, RefreshCw, Search, Trash2, Users, UsersRound, X } from "lucide-react";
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
import { store } from "@/lib/hooks";
import { cn } from "@/lib/utils";
import { t } from "@/lib/i18n";

export const KIND_ICONS = { file: FileText, page: Globe, note: NotebookPen };

const EXT = {
  docs: /^(pdf|docx?|odt|rtf|txt|md|pptx?|odp|epub)$/,
  sheets: /^(xlsx?|ods|csv|tsv)$/,
  code: /^(js|ts|tsx|jsx|py|rs|go|c|h|cpp|java|json|ya?ml|toml|html?|css|sh|sql)$/,
};
const extOf = (d: any) => (d.kind === "page" ? "web" : d.kind === "note" ? "note" : (/\.([a-z0-9]{1,5})$/i.exec(d.name)?.[1] ?? "doc").toLowerCase());
export function typeOf(d: any) {
  if (d.kind === "page") return "pages";
  if (d.kind === "note") return "notes";
  const ext = extOf(d);
  return EXT.docs.test(ext) ? "docs" : EXT.sheets.test(ext) ? "sheets" : EXT.code.test(ext) ? "code" : d.kind === "file" ? "docs" : "other";
}
const TYPE_TINT = { docs: "#FFB4A2", sheets: "#9FE0B4", code: "#B9C4FF", pages: "#9ED8F0", notes: "#F7D774", other: "#D4D4D8" };
const DAY = 86_400_000;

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

function Row({ doc, agents, onChange, card }: { doc: any; agents: any[]; onChange: () => Promise<any>; card?: boolean }) {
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

  const menu = (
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
  );
  const naming = name !== null && (
    <input autoFocus className="field h-9 min-w-0 flex-1" aria-label={t("Nouveau nom")} value={name} maxLength={120} onChange={(e) => setName(e.target.value)} onBlur={rename} onKeyDown={(e) => (e.key === "Enter" ? rename() : e.key === "Escape" && setName(null))} />
  );
  const meta = busy ? t("Relecture…") : `${lengthOf(doc)} · ${shortDate(doc.updatedAt)}${shown.guests ? ` · ${t("ouvert aux invités")}` : ""}`;

  if (card) {
    const type = typeOf(doc);
    return (
      <li className="group relative flex flex-col overflow-hidden rounded-card border border-border bg-surface transition-colors hover:border-border-strong">
        <button type="button" onClick={() => openDocument(doc.id)} className="relative grid h-28 place-items-center bg-accent/50 max-sm:h-20" aria-label={t("Ouvrir {0}", doc.name)}>
          <Icon size={30} strokeWidth={1.5} className="text-ink-3" aria-hidden />
          <span className="absolute bottom-2 left-2 rounded-[6px] px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide" style={{ background: TYPE_TINT[type], color: "#161210" }}>{extOf(doc)}</span>
        </button>
        <div className="flex items-start gap-1 p-2.5 pr-1">
          {naming || (
            <button type="button" onClick={() => openDocument(doc.id)} className="min-w-0 flex-1 text-left">
              <span className="block truncate text-caption font-medium">{shown.name}</span>
              <span className="block truncate text-micro tabular-nums text-ink-3">{meta}</span>
            </button>
          )}
          {menu}
        </div>
        <div className="flex items-center border-t border-border px-1 py-0.5">
          <AccessMenu doc={shown} agents={agents} onEdit={edit} />
        </div>
      </li>
    );
  }

  return (
    <li className="flex items-center gap-3 py-2 pl-3.5 pr-2">
      <Icon size={18} className="shrink-0 text-ink-3" aria-hidden />
      {naming || (
        <button type="button" onClick={() => openDocument(doc.id)} className="min-w-0 flex-1 rounded-chip py-0.5 text-left">
          <span className="block truncate text-ui font-medium">{shown.name}</span>
          <span className="block truncate text-caption tabular-nums text-ink-3">{meta}</span>
        </button>
      )}
      <AccessMenu doc={shown} agents={agents} onEdit={edit} />
      {menu}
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

// La bibliothèque : à gauche les rayons (tout, récents, chaque Pok), à droite les fichiers en grille,
// rangés par type. Ce que tu confies à tes Poks, et qui peut s'en servir.
export function Documents({ documents, agents, onChange, onNewAgent }: { documents: any[]; agents: any[]; onChange: () => Promise<any>; onNewAgent: () => void }) {
  const [shelf, setShelf] = useState("all");
  const [type, setType] = useState("all");
  const [query, setQuery] = useState("");
  const [grid, setGrid] = useState(() => store.get("pokko-library-grid", true));
  const pok = agents.find((a) => `pok:${a.id}` === shelf);
  const access = pok ? { agents: [pok.id] } : { everyone: true };
  const { items, add, drop, dragging, dismiss } = useDocuments({ access, onChange });
  const adding = (variant: "primary" | "secondary") => <AddDocuments access={access} onFiles={add} onChange={onChange} trigger={<Button variant={variant} size="sm"><Plus size={15} /> {t("Ajouter")}</Button>} />;
  const asked = query.trim();
  const now = Date.now();

  const onShelf = (d: any) => (shelf === "recent" ? now - d.updatedAt < 7 * DAY : shelf === "band" ? d.everyone : shelf === "guests" ? d.guests : pok ? d.everyone || d.agents.includes(pok.id) : true);
  const shelved = documents.filter(onShelf).sort((a, b) => b.updatedAt - a.updatedAt);
  const shown = shelved.filter((d) => type === "all" || typeOf(d) === type);
  const count = (fn: (d: any) => boolean) => documents.filter(fn).length;
  const TYPES = [
    ["all", t("Tous")],
    ["docs", t("Documents")],
    ["sheets", t("Feuilles de calcul")],
    ["pages", t("Pages web")],
    ["notes", t("Notes")],
    ["code", t("Code")],
    ["other", t("Autres")],
  ].filter(([id]) => id === "all" || id === type || shelved.some((d) => typeOf(d) === id));
  const shelfButton = (id: string, label: React.ReactNode, icon: React.ReactNode, n: number) => (
    <button key={id} onClick={() => { setShelf(id); setType("all"); }} className={cn("flex h-9 w-full items-center gap-2.5 rounded-[10px] px-2.5 text-left text-caption transition-colors", shelf === id ? "bg-accent font-medium text-foreground" : "text-muted-foreground hover:bg-accent/60 hover:text-foreground")}>
      {icon}
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {n > 0 && <span className="text-micro tabular-nums text-ink-3">{n}</span>}
    </button>
  );

  if (!agents.length)
    return (
      <Page title={t("Bibliothèque")}>
        <EmptyState icon={Library} title={t("Il te faut d’abord un Pok")} action={<Button variant="primary" onClick={onNewAgent}><Plus size={16} /> {t("Nouveau Pok")}</Button>}>
          {t("C’est à lui que tu confieras tes documents.")}
        </EmptyState>
      </Page>
    );

  return (
    <div className="relative flex h-full" {...drop}>
      {dragging && (
        <div aria-hidden className="pointer-events-none absolute inset-2 z-20 grid place-items-center rounded-panel border border-dashed border-border-strong bg-background/85 text-title font-medium">
          {pok ? t("Dépose ici pour {0}", pok.name) : t("Dépose ici pour toute la bande")}
        </div>
      )}
      <aside className="flex w-60 shrink-0 flex-col gap-0.5 overflow-y-auto border-r border-border p-3 max-md:hidden">
        <h2 className="px-2.5 pb-2 pt-1 text-ui font-semibold">{t("Bibliothèque")}</h2>
        {shelfButton("all", t("Tous les fichiers"), <Library size={15} />, documents.length)}
        {shelfButton("recent", t("Récents"), <Clock3 size={15} />, count((d) => now - d.updatedAt < 7 * DAY))}
        {shelfButton("band", t("Toute la bande"), <Users size={15} />, count((d) => d.everyone))}
        {count((d) => d.guests) > 0 && shelfButton("guests", t("Ouverts aux invités"), <UsersRound size={15} />, count((d) => d.guests))}
        <p className="px-2.5 pb-1 pt-4 text-micro font-medium uppercase tracking-wide text-ink-3">{t("Par Pok")}</p>
        {agents.map((a) => shelfButton(`pok:${a.id}`, a.name, <AgentAvatar agent={a} size={18} />, count((d) => d.everyone || d.agents.includes(a.id))))}
      </aside>

      <div className="min-w-0 flex-1 overflow-y-auto">
        <div className="mx-auto flex w-full max-w-[1100px] flex-col gap-4 px-6 py-6 max-sm:px-4">
          <header className="flex items-center gap-2">
            <div className="min-w-0 flex-1 max-md:hidden">
              <h1 className="truncate text-title font-semibold">{pok ? pok.name : shelf === "recent" ? t("Récents") : shelf === "band" ? t("Toute la bande") : shelf === "guests" ? t("Ouverts aux invités") : t("Tous les fichiers")}</h1>
              <p className="truncate text-caption text-muted-foreground">{t("Cours, contrats, notices, notes : tes Poks y cherchent leurs réponses et te citent la page.")}</p>
            </div>
            <Combobox className="min-w-0 flex-1 md:hidden" value={shelf} onChange={(v) => { setShelf(v); setType("all"); }} searchLabel={t("Chercher un Pok")} options={[{ value: "all", label: t("Tous les fichiers") }, { value: "recent", label: t("Récents") }, ...agents.map((a) => ({ value: `pok:${a.id}`, label: a.name }))]} />
            {adding("primary")}
          </header>

          <div className="flex items-center gap-2 max-sm:flex-wrap">
            <label className="relative min-w-0 flex-1 max-sm:basis-full">
              <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-3" aria-hidden />
              <input type="search" className="field w-full pl-9 pr-9 [&::-webkit-search-cancel-button]:hidden" aria-label={t("Chercher dans tes documents")} placeholder={t("Chercher dans tes documents")} value={query} onChange={(e) => setQuery(e.target.value)} />
              {query && <button type="button" aria-label={t("Effacer la recherche")} onClick={() => setQuery("")} className="absolute right-1.5 top-1/2 grid size-7 -translate-y-1/2 place-items-center rounded-full text-ink-3 hover:bg-accent hover:text-foreground"><X size={14} /></button>}
            </label>
            <div className="flex rounded-full bg-accent p-0.5">
              {[[true, LayoutGrid, t("Grille")], [false, List, t("Liste")]].map(([value, Icon, label]: any) => (
                <button key={label} aria-label={label} aria-pressed={grid === value} onClick={() => { setGrid(value); store.set("pokko-library-grid", value); }} className={cn("grid size-8 place-items-center rounded-full transition-colors", grid === value ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground")}>
                  <Icon size={15} />
                </button>
              ))}
            </div>
          </div>

          {!asked && TYPES.length > 1 && (
            <div role="tablist" className="flex gap-1 overflow-x-auto border-b border-border">
              {TYPES.map(([id, label]) => (
                <button key={id} role="tab" aria-selected={type === id} onClick={() => setType(id)} className={cn("-mb-px shrink-0 border-b-2 px-3 pb-2 text-caption font-medium transition-colors", type === id ? "border-foreground text-foreground" : "border-transparent text-muted-foreground hover:text-foreground")}>
                  {label}
                </button>
              ))}
            </div>
          )}

          <Uploads items={items} onDismiss={dismiss} />
          {asked ? (
            <Results key={asked} query={asked} />
          ) : shown.length ? (
            grid ? (
              <ul className="grid grid-cols-[repeat(auto-fill,minmax(190px,1fr))] max-sm:grid-cols-2 max-sm:gap-2 gap-3">
                {shown.map((d) => <Row key={d.id} card doc={d} agents={agents} onChange={onChange} />)}
              </ul>
            ) : (
              <ul className="divide-y divide-border rounded-card border border-border">
                {shown.map((d) => <Row key={d.id} doc={d} agents={agents} onChange={onChange} />)}
              </ul>
            )
          ) : (
            <div className="rounded-panel border border-dashed border-border-strong">
              <EmptyState icon={Library} title={documents.length ? t("Rien sur cette étagère") : t("Dépose tes fichiers ou un dossier ici")} action={adding("primary")}>
                {t("PDF, Word, PowerPoint, texte, ou l’adresse d’une page web. Demande ensuite « que dit le contrat sur le préavis ? » à un Pok.")}
              </EmptyState>
            </div>
          )}
          <p className="text-caption text-ink-3">{t("Seul le texte est gardé, sur ton serveur : conserve tes originaux. Les passages utiles à une question partent chez ton fournisseur d’IA, comme tes messages.")}</p>
        </div>
      </div>
    </div>
  );
}
