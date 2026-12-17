"use client";

import { useCallback, useEffect, useState } from "react";
import { Camera, Check, Globe, Laptop, Lightbulb, Monitor, MousePointerClick, Pencil, Plug, Plus, Share2, Trash2, X, ExternalLink } from "lucide-react";
import { BrowserView } from "@/components/agents/browser-view";
import { FileCard } from "@/components/agents/file-card";
import { CreateDesk, useBurrows } from "@/components/app/desk";
import { AddDocuments, Uploads, useDocuments } from "@/components/app/document-upload";
import { KIND_ICONS, lengthOf } from "@/components/app/documents";
import { LiveScreen } from "@/components/app/live-screen";
import { openScreen } from "@/components/app/computers";
import { TaskRows } from "@/components/beautiful-ui/task-rows";
import { toolState } from "@/components/beautiful-ui/tool-chips";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/feedback";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { SwitchRow } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { AGENT_TYPES, offlineReason } from "@/lib/agents";
import { api } from "@/lib/client";
import { openDocument } from "@/lib/documents";
import { clock, dayLabel, of, seconds, shortDate } from "@/lib/format";
import { store, useMedia } from "@/lib/hooks";
import { cn } from "@/lib/utils";
import { t } from "@/lib/i18n";

export type InspectorTab = "notes" | "screen";
const KEY = "pokko-inspector";
const WIDE = "(min-width: 1024px)";

// L'onglet ouvert, retenu sur grand écran. Sur petit écran, le panneau couvre la conversation : il reste fermé tant qu'on ne le demande pas.
export function useInspector(): [InspectorTab | null, (tab: InspectorTab | null) => void] {
  const [tab, setTab] = useState<InspectorTab | null>(() => {
    if (typeof window === "undefined" || !window.matchMedia(WIDE).matches) return null;
    return store.get(KEY, window.innerWidth >= 1280 ? "notes" : null);
  });
  const change = useCallback((next: InspectorTab | null) => {
    setTab(next);
    if (window.matchMedia(WIDE).matches) store.set(KEY, next);
  }, []);
  return [tab, change];
}

function Section({ title, action, children }: { title: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section>
      <div className="mb-1.5 flex min-h-6 items-center justify-between">
        <h3 className="section-title">{title}</h3>
        {action}
      </div>
      {children}
    </section>
  );
}

const LIST = "divide-y divide-border overflow-hidden rounded-card border border-border";
const Nothing = ({ children }) => <p className="text-caption text-ink-3">{children}</p>;

// Un souvenir : on le corrige ou on l'efface sur place.
function Memory({ memory, onChange }: { memory: any; onChange: () => Promise<any> }) {
  const [draft, setDraft] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const toast = useToast();

  async function save(method: "PATCH" | "DELETE") {
    setBusy(true);
    try {
      await api(`memories/${memory.id}`, method, method === "PATCH" ? { text: draft } : undefined);
      await onChange();
      setDraft(null);
    } catch (e) {
      toast(method === "PATCH" ? t("Souvenir non modifié") : t("Souvenir non effacé"), { tone: "error", detail: e.message });
    }
    setBusy(false);
  }

  if (draft !== null)
    return (
      <li className="p-2">
        <textarea
          autoFocus
          rows={3}
          maxLength={240}
          className="field resize-none"
          aria-label={t("Modifier ce souvenir")}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              e.stopPropagation();
              setDraft(null);
            }
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              if (draft.trim()) save("PATCH");
            }
          }}
        />
        <div className="mt-2 flex justify-end gap-1.5">
          <Button size="sm" variant="ghost" onClick={() => setDraft(null)}>{t("Annuler")}</Button>
          <Button size="sm" variant="primary" busy={busy} disabled={!draft.trim()} onClick={() => save("PATCH")}>{t("Enregistrer")}</Button>
        </div>
      </li>
    );
  return (
    <li className="group flex items-start gap-1 py-2 pl-3.5 pr-1.5 text-ui">
      <span className="min-w-0 flex-1 py-0.5 [overflow-wrap:anywhere]">{memory.text}</span>
      <span className="flex shrink-0 transition-opacity focus-within:opacity-100 group-hover:opacity-100 [@media(hover:hover)]:opacity-0">
        <button type="button" aria-label={t("Modifier ce souvenir")} onClick={() => setDraft(memory.text)} className="grid size-7 place-items-center rounded-chip text-ink-3 hover:bg-accent hover:text-foreground"><Pencil size={13} /></button>
        <button type="button" aria-label={t("Effacer ce souvenir")} disabled={busy} onClick={() => save("DELETE")} className="grid size-7 place-items-center rounded-chip text-ink-3 hover:bg-accent hover:text-destructive"><Trash2 size={13} /></button>
      </span>
    </li>
  );
}

// Les services branchés, à ouvrir ou fermer pour ce Pok (réservé à l'administrateur).
function ConnectorSwitches({ agent, crew }: { agent: any; crew: any[] }) {
  const [list, setList] = useState<any[] | null>(null);
  const toast = useToast();
  const load = useCallback(() => api("connectors").then((r) => setList(r.connectors), () => setList([])), []);
  useEffect(() => {
    load();
  }, [load]);

  async function toggle(connector: any) {
    const allowed: string[] = connector.agents ?? crew.map((a) => a.id);
    const next = allowed.includes(agent.id) ? allowed.filter((id) => id !== agent.id) : [...allowed, agent.id];
    // Toute la bande cochée : les futurs Poks l'auront aussi.
    const agents = crew.every((a) => next.includes(a.id)) ? null : next;
    setList((all) => all.map((c) => (c.id === connector.id ? { ...c, agents } : c)));
    try {
      await api(`connectors/${connector.id}`, "PATCH", { agents });
    } catch (e) {
      toast(t("Réglage non enregistré"), { tone: "error", detail: e.message });
      load();
    }
  }

  return (list ?? []).map((c) => (
    <SwitchRow key={c.id} plain icon={<Plug size={16} className="shrink-0 text-ink-3" />} title={t(c.name)} checked={!c.agents || c.agents.includes(agent.id)} onChange={() => toggle(c)} />
  ));
}

type Props = {
  agent: any;
  messages: any[];
  approvals: any[];
  live?: boolean;
  memories: any[];
  reminders: any[];
  routines?: { key: string; title: string; detail: string }[];
  documents?: any[];
  onDocuments?: () => void;
  computers: any[];
  crew: any[];
  isAdmin?: boolean;
  onChange: () => Promise<any>;
  onAgenda: () => void;
  onExport: () => void;
  onBrowser?: () => void;
  onInitiative?: () => void;
  onComputer?: () => void;
  onPickComputer?: (id: string) => void;
};

// Les fichiers écrits dans la conversation, le dernier d'abord. Un nom réutilisé : seule la dernière version compte.
const filesOf = (messages: any[]) => [...new Map<string, any>(messages.flatMap((m) => m.tools ?? []).filter((x) => x.file).map((x) => [x.file.name, x.file])).values()].reverse();

// Ce qu'on lui a confié : il s'y réfère et cite la page.
function Papers({ agent, documents, onChange, onAll }: { agent: any; documents: any[]; onChange: () => Promise<any>; onAll?: () => void }) {
  const access = { agents: [agent.id] };
  const { items, add, drop, dragging, dismiss } = useDocuments({ access, onChange });
  const toast = useToast();
  const [all, setAll] = useState(false);
  async function take(doc: any) {
    try {
      await api(`documents/${doc.id}`, "PATCH", { agents: doc.agents.filter((id) => id !== agent.id) });
      toast(t("{0} n’a plus accès à « {1} »", agent.name, doc.name));
    } catch (e) {
      toast(t("Impossible"), { tone: "error", detail: e.message });
    }
    await onChange();
  }
  return (
    <div {...drop} className={cn("rounded-card", dragging && "outline-2 outline-dashed outline-offset-4 outline-border-strong")}>
      <Section title={t("Ses documents")} action={documents.length > 0 && <button type="button" onClick={onAll} className="rounded-chip text-caption text-ink-3 hover:text-foreground">{t("Tout gérer")}</button>}>
        {documents.length > 0 && (
          <ul className={LIST}>
            {documents.slice(0, all ? undefined : 6).map((d) => {
              const Icon = KIND_ICONS[d.kind] ?? KIND_ICONS.file;
              return (
                <li key={d.id} className="group flex items-center gap-2.5 py-1.5 pl-3 pr-1.5">
                  <Icon size={16} className="shrink-0 text-ink-3" aria-hidden />
                  <button type="button" onClick={() => openDocument(d.id)} className="min-w-0 flex-1 rounded-chip py-0.5 text-left">
                    <span className="block truncate text-ui">{d.name}</span>
                    <span className="block truncate text-caption tabular-nums text-ink-3">{lengthOf(d)}{d.everyone ? t(" · toute la bande") : ""}</span>
                  </button>
                  {!d.everyone && <Button size="sm" variant="ghost" icon aria-label={t("Retirer {0}", d.name)} onClick={() => take(d)} className="text-ink-3 focus-visible:opacity-100 group-hover:opacity-100 [@media(hover:hover)]:opacity-0"><X size={14} /></Button>}
                </li>
              );
            })}
          </ul>
        )}
        {documents.length > 6 && !all && <Button size="sm" variant="ghost" className="mt-1.5" onClick={() => setAll(true)}>{t("Tout voir ({0})", documents.length)}</Button>}
        {!documents.length && !items.length && <Nothing>{t("Confie-lui un cours, un contrat ou une notice : il répondra en citant la page.")}</Nothing>}
        <div className="mt-2 flex flex-col items-start gap-2">
          <Uploads items={items} onDismiss={dismiss} />
          <AddDocuments access={access} onFiles={add} onChange={onChange} trigger={<Button size="sm"><Plus size={14} /> {t("Ajouter")}</Button>} />
        </div>
      </Section>
    </div>
  );
}

// Ce que le Pok retient des échanges anciens : le modèle les résume dès que la conversation s'allonge.
function Summary({ agent, last }: { agent: any; last?: number }) {
  const [text, setText] = useState("");
  // Le résumé se fait après la réponse : on relit un peu plus tard.
  useEffect(() => {
    let alive = true;
    const read = () => api(`agents/${agent.id}/summary`).then((r) => alive && setText(r.text ?? ""), () => {});
    read();
    const later = setTimeout(read, 6000);
    return () => {
      alive = false;
      clearTimeout(later);
    };
  }, [agent.id, last]);
  if (!text) return null;
  return (
    <Section title={t("Résumé de la conversation")} action={<button type="button" onClick={() => api(`agents/${agent.id}/summary`, "DELETE").then(() => setText(""), () => {})} className="rounded-chip text-caption text-ink-3 hover:text-foreground">{t("Effacer")}</button>}>
      <p className="rounded-card border border-border px-3.5 py-2.5 text-caption text-muted-foreground [overflow-wrap:anywhere]">{text}</p>
      <p className="mt-1.5 text-caption text-ink-3">{t("Les échanges plus anciens que les derniers messages : le Pok les relit sous cette forme.")}</p>
    </Section>
  );
}

function Notes({ messages, agent, memories, reminders, routines = [], documents = [], onDocuments, computers, crew, isAdmin, onChange, onAgenda, onExport, onBrowser, onInitiative, onComputer, onPickComputer }: Props) {
  const burrows = useBurrows();
  // Il a déjà un terrier à lui : pas besoin d'en proposer un autre.
  const ownDesk = agent.computer && computers?.some((c) => c.burrow && c.id === agent.computerId);
  const tools = AGENT_TYPES[agent.type]?.tools !== "none";
  const [all, setAll] = useState(false);
  const files = filesOf(messages);
  const can = [t("Chercher sur le web"), t("Lire une page web"), t("Retenir"), t("Te rappeler"), t("Tenir ta liste"), t("Créer des fichiers"), t("Tracer un graphique"), t("Calculer"), t("Météo et devises"), t("Créer d’autres Poks"), t("Réunir la bande")];
  return (
    <div className="flex flex-col gap-6">
      {!agent.shared && (
        <>
          <Section title={t("Ce qu’il sait")}>
            {memories.length ? (
              <ul className={LIST}>
                {memories.slice(0, all ? undefined : 6).map((m) => <Memory key={m.id} memory={m} onChange={onChange} />)}
              </ul>
            ) : (
              <Nothing>{tools ? t("Rien pour l’instant. Dis-lui « retiens que… »") : t("Il ne prend pas de notes.")}</Nothing>
            )}
            {memories.length > 6 && !all && <Button size="sm" variant="ghost" className="mt-1.5" onClick={() => setAll(true)}>{t("Tout voir ({0})", memories.length)}</Button>}
          </Section>
          <Summary agent={agent} last={messages.at(-1)?.id} />
          <Papers agent={agent} documents={documents} onChange={onChange} onAll={onDocuments} />
          <Section title={t("Rappels et routines")} action={<button type="button" onClick={onAgenda} className="rounded-chip text-caption text-ink-3 hover:text-foreground">{t("Agenda")}</button>}>
            {reminders.length || routines.length ? (
              <ul className={LIST}>
                {routines.map((r) => (
                  <li key={r.key} className="px-3.5 py-2.5">
                    <p className="text-ui">{r.title}</p>
                    <p className="text-caption text-ink-3">{r.detail}</p>
                  </li>
                ))}
                {reminders.slice(0, 6).map((r) => (
                  <li key={r.id} className="px-3.5 py-2.5">
                    <p className="text-ui [overflow-wrap:anywhere]">{r.text}</p>
                    <p className="text-caption tabular-nums text-ink-3">{dayLabel(r.at) === t("Aujourd’hui") ? t("Aujourd’hui") : shortDate(r.at)} · {clock(r.at)}</p>
                  </li>
                ))}
              </ul>
            ) : (
              <Nothing>{t("Rien de prévu.")}</Nothing>
            )}
          </Section>
        </>
      )}
      {files.length > 0 && (
        <Section title={t("Fichiers")}>
          <div className="flex flex-col">{files.slice(0, 10).map((f) => <FileCard key={f.id} file={f} />)}</div>
        </Section>
      )}
      <Section title={t("Ce qu’il peut faire")}>
        {tools && !agent.shared && (
          <div className={cn(LIST, "mb-2.5")}>
            <SwitchRow plain icon={<Globe size={16} className="shrink-0 text-ink-3" />} title={t("Navigateur")} checked={agent.browser} onChange={onBrowser} />
            {onInitiative && <SwitchRow plain icon={<Lightbulb size={16} className="shrink-0 text-ink-3" />} title={t("Initiative")} description={t("Regarde ce qui arrive et propose son aide")} checked={!!agent.initiative} onChange={onInitiative} />}
            {onComputer && <SwitchRow plain icon={<Laptop size={16} className="shrink-0 text-ink-3" />} title={t("Ordinateur")} checked={agent.computer} onChange={onComputer} />}
            {onComputer && agent.computer && computers.length > 1 && (
              <div className="p-2">
                <select className="field" aria-label={t("Quel ordinateur ?")} value={agent.computerId ?? ""} onChange={(e) => onPickComputer(e.target.value)}>
                  <option value="">{t("Tous les ordinateurs")}</option>
                  {computers.map((c) => <option key={c.id} value={c.id}>{c.name}{c.burrow ? t(" (terrier)") : ""}</option>)}
                </select>
              </div>
            )}
            {isAdmin && <ConnectorSwitches agent={agent} crew={crew} />}
          </div>
        )}
        {tools && !agent.shared && burrows && !ownDesk && <CreateDesk agentId={agent.id} onDone={onChange} className="mb-2.5 w-full" />}
        <p className="text-caption text-muted-foreground">{(tools ? can : [t("Discuter")]).join(" · ")}</p>
      </Section>
      {!agent.shared && (
        <Section title={t("Partager")}>
          <Button className="w-full" onClick={onExport}><Share2 size={15} /> {t("Exporter en .pok")}</Button>
        </Section>
      )}
    </div>
  );
}

const MODES = { plan: t("Plan"), ask: t("Demander"), auto: t("Auto"), bypass: t("Sans limite") };

// Un ordinateur du Pok : le bureau d'un terrier en direct, ou l'état d'un ordinateur relié par Pokko Nest.
function Computer({ computer: c }: { computer: any }) {
  const [control, setControl] = useState(false);
  const [shot, setShot] = useState("");
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const usable = c.online && !c.paused;

  async function look() {
    setBusy(true);
    try {
      setShot(`data:image/png;base64,${(await api(`computers/${c.id}`, "POST", { kind: "screen" })).image}`);
    } catch (e) {
      toast(t("Pas de capture"), { tone: "error", detail: e.message });
    }
    setBusy(false);
  }

  return (
    <section className="flex flex-col gap-2.5">
      <div className="flex items-center gap-2.5">
        <Monitor size={17} className="shrink-0 text-ink-3" />
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-ui font-medium">{c.name}</h3>
          <p className="flex items-center gap-1.5 text-micro text-ink-3">
            <span className={cn("size-1.5 rounded-full", usable ? "bg-success" : "bg-ink-3")} />
            {c.burrow ? t("Terrier") : "Pokko Nest"} · {!c.online ? t("Éteint") : c.paused ? t("En pause") : MODES[c.mode] ?? c.mode}
          </p>
        </div>
        {usable && (c.burrow ? (
          <span className="flex gap-1">
            <Button size="sm" variant={control ? "primary" : "secondary"} aria-pressed={control} onClick={() => setControl(!control)}>
              {control ? <><Check size={14} /> {t("Rendre la main")}</> : <><MousePointerClick size={14} /> {t("Prendre la main")}</>}
            </Button>
            <Button size="sm" variant="ghost" icon aria-label={t("Ouvrir dans un nouvel onglet")} title={t("Ouvrir dans un nouvel onglet")} onClick={() => openScreen(c.id)}><ExternalLink size={14} /></Button>
          </span>
        ) : (
          <Button size="sm" busy={busy} onClick={look}><Camera size={14} /> {t("Voir l’écran")}</Button>
        ))}
      </div>
      {usable && c.burrow && <LiveScreen id={c.id} name={c.name} control={control} />}
      {shot && <img src={shot} alt={t("Écran de {0}", c.name)} className="w-full rounded-card border border-border" />}
    </section>
  );
}

function Screen({ agent, messages, approvals, live, computers }: Props) {
  const lastRun = messages.findLast((m) => m.tools?.length);
  const seen = messages.findLast((m) => m.tools?.some((x) => x.browser));
  const offline = offlineReason(agent);
  const reachable = agent.computer ? computers.filter((c) => !agent.computerId || c.id === agent.computerId) : [];
  if (offline) return <Nothing>{t("Rien à afficher.")} {offline}</Nothing>;
  return (
    <div className="flex flex-col gap-6">
      {/* Les terriers d'abord : ce sont eux qu'on regarde travailler. */}
      {reachable.toSorted((a, b) => Number(b.burrow) - Number(a.burrow)).map((c) => <Computer key={c.id} computer={c} />)}
      {seen && (
        <Section title={t("Navigateur")}>
          <BrowserView key={seen.id} agent={agent} steps={seen.tools.filter((x) => x.browser).map((x) => x.browser)} live={live && seen === messages.at(-1)} />
        </Section>
      )}
      {lastRun && (
        <Section title={t("Dernière exécution")}>
          <TaskRows
            key={lastRun.id}
            rows={lastRun.tools.map((x, i) => ({ key: i, label: t(x.label), amount: x.pending ? null : seconds(x.ms ?? 0), status: toolState(x, approvals), details: x.lines }))}
          />
        </Section>
      )}
      {!reachable.length && !seen && !lastRun && (
        <div className="flex flex-col items-center gap-2 px-6 py-16 text-center">
          <Monitor size={26} strokeWidth={1.5} className="text-ink-3" />
          <p className="text-ui font-medium">{t("Son écran est vide")}</p>
          <p className="text-caption text-muted-foreground">{t("Quand {0} navigue ou travaille sur un ordinateur, tu le vois ici.", agent.name)}</p>
        </div>
      )}
    </div>
  );
}

// Le panneau de droite : le carnet du Pok et son écran. À côté de la conversation sur grand écran, par-dessus ailleurs.
export function Inspector({ tab, onTab, ...props }: Props & { tab: InspectorTab | null; onTab: (tab: InspectorTab | null) => void }) {
  const wide = useMedia(WIDE);
  const { agent } = props;
  if (!tab) return null;
  const shown = agent.shared ? "notes" : tab;
  const title = shown === "notes" ? t("Carnet {0}", of(agent.name)) : t("Écran {0}", of(agent.name));
  const content = (
    <Tabs value={shown} onValueChange={(v) => onTab(v as InspectorTab)} className="min-h-0 flex-1 gap-0">
      <header className="flex h-14 shrink-0 items-center gap-2 border-b border-border pl-4 pr-2.5">
        {agent.shared ? (
          <h2 className="min-w-0 flex-1 truncate text-[15px] font-semibold">{title}</h2>
        ) : (
          <>
            <TabsList className="h-8">
              <TabsTrigger value="notes">{t("Carnet")}</TabsTrigger>
              <TabsTrigger value="screen">{t("Écran")}</TabsTrigger>
            </TabsList>
            <span className="flex-1" />
          </>
        )}
        <Button variant="ghost" icon aria-label={t("Fermer le panneau")} onClick={() => onTab(null)}><X size={18} /></Button>
      </header>
      <TabsContent value="notes" className="min-h-0 overflow-y-auto p-4 pb-[calc(24px+var(--safe-bottom))]"><Notes {...props} /></TabsContent>
      <TabsContent value="screen" className="min-h-0 overflow-y-auto p-4 pb-[calc(24px+var(--safe-bottom))]"><Screen {...props} /></TabsContent>
    </Tabs>
  );
  if (wide) return <aside aria-label={title} className="flex w-[360px] shrink-0 flex-col border-l border-border bg-sidebar xl:w-[380px]">{content}</aside>;
  return (
    <Sheet open onOpenChange={(open) => !open && onTab(null)}>
      <SheetContent aria-describedby={undefined} onOpenAutoFocus={(e) => e.preventDefault()}>
        <SheetTitle className="sr-only">{title}</SheetTitle>
        {content}
      </SheetContent>
    </Sheet>
  );
}
