"use client";

import { useCallback, useContext, useMemo, useState, useSyncExternalStore } from "react";
import { CloudOff, Ellipsis, FileUp, Link2, Pencil, Play, Plus, Share, ShieldAlert, Store, Trash2, Upload } from "lucide-react";
import { AgentAvatar } from "@/components/agents/agent-avatar";
import { MiniAppIcon, MiniAppsContext } from "@/components/agents/mini-app-cards";
import { WhichPok, canWork } from "@/components/app/agenda-editors";
import { pickPok } from "@/components/app/place";
import { ExportApp, ProposeApp, useImport } from "@/components/app/pokapp";
import { ShareApp } from "@/components/app/share-app";
import { Button } from "@/components/ui/button";
import { useConfirm, useToast } from "@/components/ui/feedback";
import { Field } from "@/components/ui/field";
import { Menu, type MenuItem } from "@/components/ui/menu";
import { Modal, ModalHeader } from "@/components/ui/modal";
import { Page, SectionTitle } from "@/components/ui/page";
import { api } from "@/lib/client";
import { glyphOf, ICONS } from "@/lib/mini-apps";
import { forget, lateState, watchLinks } from "@/lib/mini-app-link";
import { cn } from "@/lib/utils";
import { t } from "@/lib/i18n";

// De quoi démarrer : un clic remplit la demande, qu'on peut encore changer.
const IDEAS = [
  { icon: "🏋️", color: "#F97316", label: t("Séances de sport"), prompt: t("suivre mes séances de sport. Je note la date, les exercices, les séries et les poids, et je vois mes progrès sur un graphique.") },
  { icon: "💰", color: "#22C55E", label: t("Budget"), prompt: t("suivre mon budget. Je note mes dépenses par catégorie et je vois ce qu’il me reste ce mois-ci.") },
  { icon: "✅", color: "#3B82F6", label: t("Habitudes"), prompt: t("cocher mes habitudes chaque jour et voir depuis combien de jours je tiens.") },
  { icon: "🛒", color: "#EAB308", label: t("Courses"), prompt: t("ma liste de courses, rangée par rayon, avec ce que j’achète souvent à portée de doigt.") },
  { icon: "🪴", color: "#10B981", label: t("Plantes"), prompt: t("savoir quand arroser chaque plante. J’ajoute mes plantes et je coche quand c’est fait.") },
  { icon: "🍅", color: "#EF4444", label: t("Concentration"), prompt: t("un minuteur Pomodoro qui compte mes sessions de la journée et de la semaine.") },
];
type Idea = (typeof IDEAS)[number];

// Demander une app à un Pok, ou un changement dans une app : ça part dans sa conversation.
export function AskApp({ app, start = "", agents, onAsk, onClose }: { app?: any; start?: string; agents: any[]; onAsk: (agent: any, text: string) => void; onClose: () => void }) {
  const able = agents.filter(canWork);
  const [text, setText] = useState(start);
  const [who, setWho] = useState<string>(() => (able.find((a) => a.id === app?.agentId) ?? pickPok("", able))?.id ?? "");
  const target = able.find((a) => a.id === who);
  const title = app ? t("Modifier « {0} »", app.name) : t("Une nouvelle mini-app");
  const send = () => target && text.trim() && onAsk(target, app ? t("Change ma mini-app « {0} » : {1}", app.name, text.trim()) : t("Fais-moi une mini-app pour : {0}", text.trim()));
  return (
    <Modal label={title} onClose={onClose} className="max-w-lg max-sm:pt-[var(--safe-top)]">
      <ModalHeader title={title} onClose={onClose} />
      <form className="flex flex-col gap-4 px-6 pb-6 max-sm:px-4" onSubmit={(e) => { e.preventDefault(); send(); }}>
        <Field label={app ? t("Qu’est-ce qu’on change ?") : t("À quoi elle sert ?")} hint={app ? t("Tes données restent, et tu peux revenir à la version d’avant.") : t("Le Pok te montre la page dans la conversation. Si elle te plaît, garde-la.")}>
          {(p) => <textarea {...p} data-autofocus rows={4} className="field" value={text} placeholder={app ? t("Ajoute un graphique par semaine") : t("Suivre mes séances de sport, avec un graphique de mes progrès")} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === "Enter" && (e.metaKey || e.ctrlKey) && send()} />}
        </Field>
        {able.length > 1 && <WhichPok label={t("Qui s’en occupe ?")} agents={able} value={who} onChange={setWho} />}
        {!able.length && <p role="alert" className="text-caption text-destructive">{t("Aucun Pok n’est disponible pour l’instant.")}</p>}
        <div className="flex justify-end gap-2">
          <Button onClick={onClose}>{t("Annuler")}</Button>
          <Button type="submit" variant="primary" disabled={!target || !text.trim()}>{t("Demander")}</Button>
        </div>
      </form>
    </Modal>
  );
}

// Renommer, changer d'icône, exporter, proposer, supprimer : les mêmes gestes sur la tuile et dans l'app.
export function useManage(onChange: () => Promise<void>, onGone: () => void = () => {}) {
  const [doing, setDoing] = useState<{ what: "edit" | "export" | "propose" | "share"; app: any } | null>(null);
  const me = useContext(MiniAppsContext)?.me ?? "";
  const toast = useToast();
  const confirm = useConfirm();
  const remove = async (app: any) => {
    if (!(await confirm({ title: t("Supprimer « {0} » ?", app.name), body: t("Tout ce que tu y as noté sera effacé, sur tous tes appareils."), action: "Supprimer", danger: true }))) return;
    try {
      await api(`mini-apps/${app.id}`, "DELETE");
      forget(app.id, true);
      onGone();
      toast(t("« {0} » est supprimée", app.name));
    } catch (e) {
      toast(t("Suppression impossible"), { tone: "error", detail: e.message });
    }
    await onChange();
  };
  const items = (app: any): MenuItem[] => [
    { label: t("Nom et icône"), icon: Pencil, onSelect: () => setDoing({ what: "edit", app }) },
    { label: app.shared ? t("Lien de partage") : t("Partager par lien"), icon: Link2, onSelect: () => setDoing({ what: "share", app }) },
    { label: t("Exporter"), icon: Share, onSelect: () => setDoing({ what: "export", app }) },
    // Une app du catalogue y est déjà, sauf si on l'a changée.
    ...(app.origin && app.release ? [] : [{ label: t("Proposer au catalogue"), icon: FileUp, onSelect: () => setDoing({ what: "propose", app }) }]),
    "separator",
    { label: t("Supprimer"), icon: Trash2, danger: true, onSelect: () => void remove(app) },
  ];
  const close = () => setDoing(null);
  return { items, remove, dialog: doing && (doing.what === "share" ? <ShareApp app={doing.app} onClose={close} onChange={onChange} /> : doing.what === "edit" ? <EditApp app={doing.app} onClose={close} onChange={onChange} /> : doing.what === "export" ? <ExportApp app={doing.app} author={me} onClose={close} /> : <ProposeApp app={doing.app} onClose={close} />) };
}

function EditApp({ app, onClose, onChange }: { app: any; onClose: () => void; onChange: () => Promise<void> }) {
  const [name, setName] = useState<string>(app.name);
  const [icon, setIcon] = useState<string>(app.icon);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await api(`mini-apps/${app.id}`, "PATCH", { name, icon });
      await onChange();
      onClose();
    } catch (error) {
      toast(t("Modification impossible"), { tone: "error", detail: error.message });
      setBusy(false);
    }
  }
  return (
    <Modal label={t("Nom et icône")} onClose={onClose} className="max-w-md max-sm:pt-[var(--safe-top)]">
      <ModalHeader title={t("Nom et icône")} onClose={onClose} />
      <form className="flex flex-col gap-4 px-6 pb-6 max-sm:px-4" onSubmit={save}>
        <div className="flex items-center gap-4">
          <MiniAppIcon icon={icon} color={app.maker.color} size={64} />
          <Field label={t("Nom")} className="min-w-0 flex-1">{(p) => <input {...p} data-autofocus className="field" maxLength={40} value={name} onChange={(e) => setName(e.target.value)} />}</Field>
        </div>
        <div role="radiogroup" aria-label={t("Icône")} className="grid grid-cols-[repeat(auto-fill,minmax(40px,1fr))] gap-1">
          {/* Le dessin d'une app du catalogue reste proposé, à côté des émojis. */}
          {[...new Set([app.icon, ...ICONS])].map((i) => (
            <button key={i} type="button" role="radio" aria-checked={icon === i} aria-label={glyphOf(i) ? t("Son dessin") : i} onClick={() => setIcon(i)} className="grid h-10 place-items-center rounded-control text-[20px] hover:bg-accent aria-checked:bg-accent aria-checked:ring-2 aria-checked:ring-foreground">{glyphOf(i) ? <MiniAppIcon icon={i} size={26} /> : i}</button>
          ))}
        </div>
        <div className="flex justify-end gap-2">
          <Button onClick={onClose}>{t("Annuler")}</Button>
          <Button type="submit" variant="primary" busy={busy} disabled={!name.trim()}>{t("Enregistrer")}</Button>
        </div>
      </form>
    </Modal>
  );
}

function Tile({ app, agent, items, onOpen }: { app: any; agent?: any; items: MenuItem[]; onOpen: () => void }) {
  const late = useSyncExternalStore(watchLinks, () => lateState(app.id), () => null);
  const face = { ...(agent ?? app.maker), id: app.agentId, paused: false, offline: null };
  // Le nom écrit dans un fichier reçu ne prouve rien : on ne l'affiche pas.
  const by = !app.origin ? face.name : app.origin.from === "shop" && app.origin.author;
  return (
    <li className="group relative">
      <button type="button" onClick={onOpen} className="flex w-full flex-col items-center rounded-[20px] px-2 pb-3 pt-4 transition-colors duration-100 hover:bg-accent/60 active:scale-[0.98]">
        <span className="relative transition-transform duration-200 ease-[var(--ease-out)] group-hover:-translate-y-0.5">
          <MiniAppIcon icon={app.icon} color={face.color} size={76} className="shadow-hairline" />
          {!app.origin && <span className="absolute -bottom-1.5 -right-1.5 grid size-8 place-items-center rounded-full bg-background" title={t("Faite par {0}", face.name)}><AgentAvatar agent={face} size={24} /></span>}
          {app.update && !app.withdrawn && <span className="absolute -right-1 -top-1 size-3.5 rounded-full bg-success ring-[3px] ring-background" />}
        </span>
        <span className="mt-3.5 line-clamp-2 w-full text-center text-ui font-medium leading-snug [overflow-wrap:anywhere]">{app.name}</span>
        {late ? (
          <span className="mt-0.5 flex items-center gap-1 text-micro font-medium text-warning"><CloudOff size={12} /> {t("Pas enregistrée")}</span>
        ) : app.withdrawn ? (
          <span className="mt-0.5 flex items-center gap-1 text-micro font-medium text-destructive"><ShieldAlert size={12} /> {t("Retirée")}</span>
        ) : (
          <span className="mt-0.5 w-full truncate text-center text-micro text-ink-3">{app.update ? t("Mise à jour prête") : by ? t("par {0}", by) : t("reçue par fichier")}</span>
        )}
      </button>
      {/* Au doigt, ces gestes sont dans l'app ouverte, en haut à droite. */}
      <span className="absolute right-1 top-1 transition-opacity touch:hidden mouse:opacity-0 mouse:group-focus-within:opacity-100 mouse:group-hover:opacity-100 mouse:has-data-[state=open]:opacity-100">
        <Menu label={app.name} width={200} items={items} trigger={<Button variant="ghost" icon size="sm" aria-label={t("Options de {0}", app.name)}><Ellipsis size={17} /></Button>} />
      </span>
    </li>
  );
}

function Ideas({ onPick, apps = [] }: { onPick: (idea: Idea) => void; apps?: any[] }) {
  return (
    <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
      {IDEAS.filter((idea) => !apps.some((a) => a.icon === idea.icon || a.name === idea.label)).map((idea) => (
        <li key={idea.label}>
          <button type="button" onClick={() => onPick(idea)} className="flex w-full items-center gap-3 rounded-card bg-surface p-3 text-left ring-1 ring-border transition-[box-shadow,transform] duration-200 hover:-translate-y-0.5 hover:ring-border-strong active:scale-[0.99]">
            <MiniAppIcon icon={idea.icon} color={idea.color} size={44} />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-ui font-medium">{idea.label}</span>
              <span className="line-clamp-2 text-caption text-muted-foreground first-letter:uppercase">{idea.prompt}</span>
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}

// L'écran « Mini-apps » : les pages des Poks qu'on a gardées, comme l'écran d'accueil d'un téléphone.
export function MiniApps({ apps, agents, onOpen, onAsk, onChange, onNewAgent, onShop }: { onShop: () => void; apps: any[]; agents: any[]; onOpen: (id: string) => void; onAsk: (agent: any, text: string) => void; onChange: () => Promise<void>; onNewAgent: () => void }) {
  const [asking, setAsking] = useState<string | null>(null);
  const { items, dialog } = useManage(onChange);
  const byId = useMemo(() => new Map(agents.map((a) => [a.id, a])), [agents]);
  const start = (text = "") => (agents.length ? setAsking(text) : onNewAgent());
  const ask = (idea: Idea) => start(idea.prompt);
  const added = useCallback(async (id: string) => { await onChange(); onOpen(id); }, [onChange, onOpen]);
  const { drop, dialogs, pick } = useImport(added);
  const more: MenuItem[] = [{ label: t("Voir le catalogue"), icon: Store, onSelect: onShop }, { label: t("Importer un .pokapp"), icon: Upload, onSelect: pick }];

  return (
    <div {...drop} className="relative h-full">
      <Page
        wide
        title={t("Mini-apps")}
        subtitle={apps.length ? t("Tes petites apps, faites par tes Poks. Elles gardent ce que tu y notes, sur tous tes appareils.") : undefined}
        action={
          apps.length > 0 && (
            <span className="flex items-center gap-1.5">
              <Menu label={t("Autres façons d’en avoir")} items={more} trigger={<Button variant="ghost" icon aria-label={t("Autres façons d’en avoir")}><Ellipsis size={18} /></Button>} />
              <Button variant="primary" onClick={() => start()}><Plus size={15} /> {t("Nouvelle")}</Button>
            </span>
          )
        }
      >
        {apps.length ? (
          <>
            <ul className="grid grid-cols-[repeat(auto-fill,minmax(104px,1fr))] gap-x-2 gap-y-3 sm:grid-cols-[repeat(auto-fill,minmax(136px,1fr))]">
              {apps.map((app) => <Tile key={app.id} app={app} agent={byId.get(app.agentId)} items={[{ label: t("Ouvrir"), icon: Play, onSelect: () => onOpen(app.id) }, ...items(app)]} onOpen={() => onOpen(app.id)} />)}
            </ul>
            {apps.length < 4 && (
              <section className="mt-12">
                <SectionTitle>{t("D’autres idées")}</SectionTitle>
                <Ideas onPick={ask} apps={apps} />
              </section>
            )}
          </>
        ) : (
          <div className="flex flex-col items-center">
            {/* Les idées, en éventail. */}
            <div aria-hidden className="flex h-36 items-start justify-center pt-4">
              {[1, 2, 0, 4, 3].map((n, i) => (
                <span key={n} className={cn("-mx-1.5", i === 2 && "z-10")} style={{ transform: `translateY(${Math.abs(i - 2) * 12}px) rotate(${(i - 2) * 9}deg)` }}>
                  <span className="card-rise block" style={{ animationDelay: `${Math.abs(i - 2) * 70}ms` }}><MiniAppIcon icon={IDEAS[n].icon} color={IDEAS[n].color} size={i === 2 ? 92 : 72} className="shadow-raised" /></span>
                </span>
              ))}
            </div>
            <h2 className="mt-9 text-balance text-center text-page font-semibold">{t("Une app pour chaque petite chose")}</h2>
            <p className="mt-2 max-w-md text-balance text-center text-muted-foreground">{t("Décris ce que tu veux suivre, un Pok te la fait. Tu la gardes ici, et tu la retrouves sur ton téléphone avec tout ce que tu y as noté.")}</p>
            <div className="mt-6 flex flex-wrap justify-center gap-2">
              <Button variant="primary" size="lg" onClick={() => start()}><Plus size={17} /> {t("Faire une mini-app")}</Button>
              <Button size="lg" onClick={onShop}><Store size={16} /> {t("Voir le catalogue")}</Button>
            </div>
            <Button variant="ghost" size="sm" className="mt-2" onClick={pick}><Upload size={14} /> {t("J’ai un fichier .pokapp")}</Button>
            <div className="mt-12 w-full">
              <SectionTitle>{t("Pour commencer")}</SectionTitle>
              <Ideas onPick={ask} />
            </div>
          </div>
        )}
        {asking !== null && <AskApp start={asking} agents={agents} onAsk={onAsk} onClose={() => setAsking(null)} />}
        {dialog}
      </Page>
      {dialogs}
    </div>
  );
}
