"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AudioLines, BellRing, Plug, Bot, ChevronLeft, ChevronRight, CircleArrowDown, Database, LogOut, Palette, Search, Server, Settings2, Smartphone, Sparkles, UserRound, Users, X, Zap } from "lucide-react";
import { AccountPanel } from "@/components/settings/account-panel";
import { GeneralPanel } from "@/components/settings/general-panel";
import { AgentsPanel } from "@/components/settings/agents-panel";
import { AppearancePanel } from "@/components/settings/appearance-panel";
import { ApplicationsPanel } from "@/components/settings/applications-panel";
import { InstancePanel } from "@/components/settings/instance-panel";
import { NotificationsPanel } from "@/components/settings/notifications-panel";
import { PhonePanel } from "@/components/settings/phone-panel";
import { ProvidersPanel } from "@/components/settings/providers-panel";
import { ShortcutsPanel } from "@/components/settings/shortcuts-panel";
import { StoragePanel } from "@/components/settings/storage-panel";
import { UpdatePanel } from "@/components/settings/update-panel";
import { UsersPanel } from "@/components/settings/users-panel";
import { VoicePanel } from "@/components/settings/voice-panel";
import { sectionSummary, usePush } from "@/components/settings/settings-preview";
import { Button } from "@/components/ui/button";
import { copyText, useConfirm, useToast } from "@/components/ui/feedback";
import { Modal, ModalHeader } from "@/components/ui/modal";
import { useMedia } from "@/lib/hooks";
import { cn } from "@/lib/utils";
import { t } from "@/lib/i18n";

// Une page par section, rangées en groupes comme dans la colonne de gauche. L'identifiant d'un panneau sert
// aussi d'adresse pour y aller directement (« providers », « agents »…). `words` aide la recherche.
const SECTIONS = [
  { id: "general", group: "", label: t("Général"), icon: Settings2, words: t("envoi entrée raccourci étapes outils langue"), panels: [{ id: "general", Panel: GeneralPanel }] },
  { id: "appearance", group: "", label: t("Apparence"), icon: Palette, words: t("thème sombre clair couleur accent fond charbon"), panels: [{ id: "appearance", Panel: AppearancePanel }] },
  { id: "notifications", group: "", label: t("Notifications"), icon: BellRing, words: t("alertes prévenir push"), panels: [{ id: "notifications", Panel: NotificationsPanel }] },
  { id: "phone", group: "", label: t("Téléphone"), icon: Smartphone, words: t("iphone android mobile installer app https qr partager tailscale"), panels: [{ id: "phone", Panel: PhonePanel }] },
  { id: "account", group: t("Compte"), label: t("Profil"), icon: UserRound, words: t("nom photo mot de passe e-mail sessions badges activité tokens"), panels: [{ id: "account", Panel: AccountPanel }] },
  { id: "storage", group: t("Compte"), label: t("Données"), icon: Database, words: t("sauvegarde export copie stockage"), panels: [{ id: "storage", Panel: StoragePanel }] },
  { id: "agents", group: t("Tes Poks"), label: t("Poks"), icon: Bot, words: t("personnalité modèle outils discord telegram"), panels: [{ id: "agents", Panel: AgentsPanel }] },
  { id: "shortcuts", group: t("Tes Poks"), label: t("Raccourcis"), icon: Zap, words: t("commandes slash"), panels: [{ id: "shortcuts", Panel: ShortcutsPanel }] },
  { id: "applications", group: t("Tes Poks"), label: t("Services"), icon: Plug, words: t("discord telegram whatsapp"), panels: [{ id: "applications", Panel: ApplicationsPanel }] },
  { id: "providers", group: t("Instance"), label: t("Fournisseurs IA"), icon: Sparkles, adminOnly: true, words: t("clé api modèle nvidia openai"), panels: [{ id: "providers", Panel: ProvidersPanel }] },
  { id: "voice", group: t("Instance"), label: t("Voix"), icon: AudioLines, adminOnly: true, words: t("dictée micro lecture voix"), panels: [{ id: "voice", Panel: VoicePanel }] },
  { id: "users", group: t("Instance"), label: t("Utilisateurs"), icon: Users, adminOnly: true, words: t("comptes membres inscription mot de passe"), panels: [{ id: "users", Panel: UsersPanel }] },
  { id: "instance", group: t("Instance"), label: t("Instance"), icon: Server, adminOnly: true, words: t("nom serveur"), panels: [{ id: "instance", Panel: InstancePanel }] },
  { id: "updates", group: t("Instance"), label: t("Mises à jour"), icon: CircleArrowDown, adminOnly: true, words: t("version"), panels: [{ id: "updates", Panel: UpdatePanel }] },
];
// Les anciennes adresses mènent toujours quelque part.
const ALIASES = { language: "general", usage: "account", activity: "account" };
const fold = (text: string) => text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

// La section qui contient un panneau (« updates » → « instance », « pok-<id> » → « agents »).
const sectionOf = (panel: string) => (panel.startsWith("pok-") ? "agents" : ALIASES[panel] ?? SECTIONS.find((s) => s.panels.some((p) => p.id === panel))?.id ?? panel);

export function SettingsDialog({ tab, onClose, onLogout, data, initialId, ...panelProps }: { tab?: string; onClose: () => void; onLogout: () => void; data: any; initialId?: string; [key: string]: any }) {
  const [version] = useState(process.env.NEXT_PUBLIC_COMMIT || "dev");
  const [dirty, setDirty] = useState(false);
  const sections = SECTIONS.filter((s) => !s.adminOnly || data.user.role === "admin");
  const confirm = useConfirm();
  const toast = useToast();

  async function close() {
    if (dirty && !(await confirm({ title: t("Abandonner les modifications ?"), body: t("Certains changements ne sont pas enregistrés."), action: t("Abandonner"), danger: true }))) return;
    onClose();
  }

  // Sur téléphone : la liste des sections, puis une section à la fois, comme les réglages d'un téléphone.
  const wide = useMedia("(min-width: 768px)");
  const [page, setPage] = useState<string | null>(() => (initialId ? "agents" : tab && tab !== "account" ? sectionOf(tab) : null));
  const [pageTarget, setPageTarget] = useState<string | null>(() => (initialId ? `pok-${initialId}` : tab && tab !== "account" && sectionOf(tab) !== tab ? tab : null));
  const openPanel = useCallback((id: string) => {
    setPage(sectionOf(id));
    setPageTarget(sectionOf(id) === id ? null : id);
  }, []);
  const pageBox = useRef<HTMLDivElement>(null);
  const push = usePush();
  useEffect(() => {
    if (wide || !page) return;
    const box = pageBox.current;
    if (!box) return;
    const target = pageTarget ? box.querySelector(`#settings-${CSS.escape(pageTarget)}`) : null;
    if (target) target.scrollIntoView({ block: "start" });
    else box.scrollTop = 0;
  }, [wide, page, pageTarget]);

  if (!wide) {
    const current = sections.find((s) => s.id === page);
    const groups = [...new Set(sections.map((s) => s.group))];
    return (
      <Modal label={t("Réglages")} onClose={close} className="h-[min(760px,92dvh)] max-w-[900px]">
        <div className="flex h-full flex-col max-sm:pt-[var(--safe-top)]">
          {current ? (
            <header className="grid shrink-0 grid-cols-[1fr_auto_1fr] items-center border-b border-border px-2 py-2.5">
              <button type="button" onClick={() => setPage(null)} className="flex items-center gap-0.5 justify-self-start rounded-control px-1.5 py-1.5 text-ui text-muted-foreground hover:text-foreground">
                <ChevronLeft size={19} /> {t("Réglages")}
              </button>
              <h2 className="text-ui font-semibold">{current.label}</h2>
              <span />
            </header>
          ) : (
            <ModalHeader title={t("Réglages")} onClose={close} className="px-4 pb-2 pt-4" />
          )}
          {current ? (
            <div ref={pageBox} key={current.id} data-autofocus tabIndex={-1} className="settings-page min-h-0 flex-1 overflow-y-auto px-4 pb-[calc(32px+var(--safe-bottom))] pt-5 outline-none">
              {current.panels.map(({ id: panel, title, Panel }: { id: string; title?: string; Panel: any }, i) => (
                <div key={panel} id={`settings-${panel}`} className={cn(i > 0 && "mt-8")}>
                  {i > 0 && <h3 className="section-title mb-2">{title}</h3>}
                  <Panel data={data} initialId={initialId} onTab={openPanel} {...(panel === "agents" ? { onDirty: setDirty } : {})} {...panelProps} />
                </div>
              ))}
              {current.id === "account" && (
                <Button variant="ghost" size="sm" onClick={onLogout} className="-ml-3 mt-3 text-muted-foreground hover:text-destructive"><LogOut size={15} /> {t("Se déconnecter")}</Button>
              )}
            </div>
          ) : (
            <div data-autofocus tabIndex={-1} className="settings-list min-h-0 flex-1 overflow-y-auto px-4 pb-[calc(24px+var(--safe-bottom))] outline-none">
              {groups.map((group) => (
                <section key={group || "main"} className="mt-4">
                  {group && <h3 className="mb-1.5 px-1 text-micro font-medium uppercase tracking-wide text-ink-3">{group}</h3>}
                  <ul className="overflow-hidden rounded-[16px] bg-surface ring-1 ring-border">
                    {sections.filter((s) => s.group === group).map(({ id, label }) => {
                      const summary = sectionSummary(id, data, version, push);
                      return (
                        <li key={id} className="not-first:border-t not-first:border-border">
                          <button type="button" onClick={() => openPanel(id)} className="flex w-full items-center gap-3 px-4 py-3 text-left active:bg-accent">
                            <span className="min-w-0 flex-1">
                              <span className="block text-body font-medium">{label}</span>
                              <span className="block truncate text-caption text-muted-foreground">{summary.text}</span>
                            </span>
                            {summary.visual && <span className="flex shrink-0 items-center">{summary.visual}</span>}
                            <ChevronRight size={17} className="shrink-0 text-ink-3" />
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              ))}
              <Button variant="ghost" size="sm" onClick={onLogout} className="mt-5 w-full justify-center text-destructive"><LogOut size={15} /> {t("Se déconnecter")}</Button>
              <div className="mt-4 flex items-center justify-center gap-3 font-mono text-micro text-ink-3">
                <button type="button" onClick={async () => (await copyText(`Open-Pokko ${version}`)) && toast(t("Version copiée"), { detail: version })}>{t("Version")} {version}</button>
                <a href="https://x.com/openpokko" target="_blank" rel="noreferrer">@openpokko</a>
              </div>
            </div>
          )}
        </div>
      </Modal>
    );
  }

  return <SettingsPage sections={sections} tab={tab} initialId={initialId} data={data} version={version} onClose={close} onLogout={onLogout} onDirty={setDirty} panelProps={panelProps} />;
}

// Sur grand écran : une page entière, la colonne « Tes réglages » à gauche (recherche, groupes),
// une section à la fois à droite, comme les réglages d'une application de bureau.
function SettingsPage({ sections, tab, initialId, data, version, onClose, onLogout, onDirty, panelProps }: { sections: typeof SECTIONS; tab?: string; initialId?: string; data: any; version: string; onClose: () => void; onLogout: () => void; onDirty: (dirty: boolean) => void; panelProps: any }) {
  const first = initialId ? "agents" : tab ? sectionOf(tab) : "general";
  const [page, setPage] = useState(sections.some((s) => s.id === first) ? first : "general");
  const [query, setQuery] = useState("");
  const body = useRef<HTMLDivElement>(null);
  const toast = useToast();
  const admin = data.user.role === "admin";

  // Échap ferme, ⌘F / Ctrl F cherche.
  const search = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !document.querySelector("[role=dialog]")) onClose();
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "f") {
        e.preventDefault();
        search.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  // Un panneau précis demandé (« updates », « pok-<id> ») : on y descend une fois la page affichée.
  useEffect(() => {
    const target = initialId ? `pok-${initialId}` : tab && sectionOf(tab) !== tab ? tab : null;
    if (!target) return;
    const timer = setTimeout(() => body.current?.querySelector(`#settings-${CSS.escape(target)}`)?.scrollIntoView({ block: "start" }), 80);
    return () => clearTimeout(timer);
  }, [tab, initialId]);

  const go = useCallback((id: string) => {
    const section = sectionOf(id);
    setPage(section);
    setQuery("");
    requestAnimationFrame(() => {
      const target = section !== id ? body.current?.querySelector(`#settings-${CSS.escape(id)}`) : null;
      if (target) target.scrollIntoView({ block: "start" });
      else body.current?.scrollTo({ top: 0 });
    });
  }, []);

  const words = fold(query).split(/\s+/).filter(Boolean);
  const shown = sections.filter((s) => words.every((w) => fold(`${s.label} ${s.group} ${s.words}`).includes(w)));
  const groups = [...new Set(shown.map((s) => s.group))];
  const current = sections.find((s) => s.id === page) ?? sections[0];

  return (
    <div role="dialog" aria-modal="true" aria-label={t("Réglages")} className="animate-page fixed inset-y-0 left-[60px] right-0 z-40 flex bg-background max-md:left-0">
      <nav aria-label={t("Sections des réglages")} className="flex w-64 shrink-0 flex-col border-r border-border bg-sidebar pt-[calc(12px+var(--safe-top))]">
        <h2 className="px-5 pb-3 pt-3 text-title font-semibold">{t("Tes réglages")}</h2>
        <label className="relative mx-3 mb-3">
          <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-3" aria-hidden />
          <input
            ref={search}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && shown[0] && go(shown[0].id)}
            placeholder={t("Rechercher dans les réglages…")}
            aria-label={t("Rechercher dans les réglages")}
            className="h-9 w-full rounded-full border border-border bg-background pl-9 pr-3 text-caption outline-none transition-colors placeholder:text-ink-3 focus:border-border-strong [&::-webkit-search-cancel-button]:hidden"
          />
        </label>
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-3 pb-3">
          {groups.map((group) => (
            <div key={group || "main"} className={cn(group && "mt-4")}>
              {group && <p className="px-2.5 pb-1 text-caption font-medium text-ink-3">{group}</p>}
              {shown.filter((s) => s.group === group).map(({ id, label, icon: Icon }) => (
                <button key={id} type="button" onClick={() => go(id)} aria-current={current.id === id ? "page" : undefined} className="flex h-9 w-full items-center gap-2.5 rounded-[10px] px-2.5 text-left text-ui text-muted-foreground transition-colors hover:bg-accent/60 hover:text-foreground aria-[current=page]:bg-accent aria-[current=page]:font-medium aria-[current=page]:text-foreground">
                  <Icon size={16} className="shrink-0" strokeWidth={1.75} />
                  {label}
                </button>
              ))}
            </div>
          ))}
          {!shown.length && <p className="px-2.5 py-6 text-center text-caption text-ink-3">{t("Aucun réglage trouvé")}</p>}
        </div>
        <div className="border-t border-border p-3">
          {admin ? (
            <button type="button" onClick={() => go("instance")} className="flex h-10 w-full items-center gap-2.5 rounded-[10px] px-2.5 text-left text-caption hover:bg-accent">
              <span className="grid size-6 shrink-0 place-items-center rounded-full bg-brand text-brand-foreground"><Server size={12} /></span>
              <span className="min-w-0 flex-1 truncate font-medium">{t("Réglages de {0}", data.instance?.name ?? "Open-Pokko")}</span>
              <ChevronRight size={15} className="shrink-0 text-ink-3" />
            </button>
          ) : null}
          <div className="mt-1 flex items-center gap-3 px-2.5 font-mono text-micro text-ink-3">
            <button type="button" className="hover:text-foreground" onClick={async () => (await copyText(`Open-Pokko ${version}`)) && toast(t("Version copiée"), { detail: version })}>{t("Version")} {version}</button>
            <a href="https://x.com/openpokko" target="_blank" rel="noreferrer" className="hover:text-foreground">@openpokko</a>
          </div>
        </div>
      </nav>

      <div ref={body} className="relative min-w-0 flex-1 overflow-y-auto">
        <button type="button" onClick={onClose} aria-label={t("Fermer les réglages")} className="fixed right-4 top-[calc(12px+var(--safe-top))] z-10 grid size-9 place-items-center rounded-full text-ink-3 transition-colors hover:bg-accent hover:text-foreground">
          <X size={18} />
        </button>
        <div key={current.id} className="animate-page mx-auto w-full max-w-[820px] px-10 pb-16 pt-12 max-lg:px-6">
          <h1 className="mb-7 text-page font-semibold">{current.label}</h1>
          {current.panels.map(({ id: panel, title, Panel }: { id: string; title?: string; Panel: any }, i) => (
            <div key={panel} id={`settings-${panel}`} className={cn("scroll-mt-8", i > 0 && "mt-10")}>
              {i > 0 && <h3 className="mb-3 text-ui font-semibold">{title}</h3>}
              <Panel data={data} initialId={initialId} onTab={go} {...(panel === "agents" ? { onDirty } : {})} {...panelProps} />
            </div>
          ))}
          {current.id === "account" && (
            <Button variant="ghost" size="sm" onClick={onLogout} className="-ml-3 mt-2 text-muted-foreground hover:text-destructive"><LogOut size={15} /> {t("Se déconnecter")}</Button>
          )}
        </div>
      </div>
    </div>
  );
}
