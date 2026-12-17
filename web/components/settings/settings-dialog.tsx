"use client";

import { Fragment, useCallback, useEffect, useRef, useState } from "react";
import { AudioLines, BellRing, Plug, Bot, ChartColumn, ChevronLeft, ChevronRight, Database, LogOut, Palette, Server, Sparkles, UserRound, Users, Zap } from "lucide-react";
import { AccountPanel, ActivityPanel } from "@/components/settings/account-panel";
import { AgentsPanel } from "@/components/settings/agents-panel";
import { AppearancePanel } from "@/components/settings/appearance-panel";
import { ApplicationsPanel } from "@/components/settings/applications-panel";
import { InstancePanel } from "@/components/settings/instance-panel";
import { LanguagePanel } from "@/components/settings/language-panel";
import { NotificationsPanel } from "@/components/settings/notifications-panel";
import { ProvidersPanel } from "@/components/settings/providers-panel";
import { ShortcutsPanel } from "@/components/settings/shortcuts-panel";
import { StoragePanel } from "@/components/settings/storage-panel";
import { UpdatePanel } from "@/components/settings/update-panel";
import { UsagePanel } from "@/components/settings/usage-panel";
import { UsersPanel } from "@/components/settings/users-panel";
import { VoicePanel } from "@/components/settings/voice-panel";
import { sectionSummary, usePush } from "@/components/settings/settings-preview";
import { Button } from "@/components/ui/button";
import { copyText, useConfirm, useToast } from "@/components/ui/feedback";
import { Modal, ModalHeader } from "@/components/ui/modal";
import { useMedia } from "@/lib/hooks";
import { cn } from "@/lib/utils";
import { t } from "@/lib/i18n";

// Tout tient sur une seule page qui défile. Une section regroupe un ou plusieurs panneaux ; l'identifiant
// d'un panneau sert aussi d'adresse pour y aller directement (« providers », « agents »…).
const SECTIONS = [
  { id: "account", group: t("Toi"), color: "#64748B", label: t("Compte"), icon: UserRound, panels: [{ id: "account", Panel: AccountPanel }] },
  { id: "appearance", group: t("Toi"), color: "#EC4899", label: t("Apparence"), icon: Palette, panels: [{ id: "appearance", Panel: AppearancePanel }, { id: "language", title: t("Langue"), Panel: LanguagePanel }] },
  { id: "notifications", group: t("Toi"), color: "#EF4444", label: t("Notifications"), icon: BellRing, panels: [{ id: "notifications", Panel: NotificationsPanel }] },
  { id: "agents", group: t("Tes Poks"), color: "#FF6B4A", label: t("Poks"), icon: Bot, panels: [{ id: "agents", Panel: AgentsPanel }] },
  { id: "shortcuts", group: t("Tes Poks"), color: "#F59E0B", label: t("Raccourcis"), icon: Zap, panels: [{ id: "shortcuts", Panel: ShortcutsPanel }] },
  { id: "applications", group: t("Tes Poks"), color: "#8B5CF6", label: t("Services"), icon: Plug, panels: [{ id: "applications", Panel: ApplicationsPanel }] },
  { id: "providers", group: t("Serveur"), color: "#0EA5E9", label: t("Fournisseurs IA"), icon: Sparkles, adminOnly: true, panels: [{ id: "providers", Panel: ProvidersPanel }] },
  { id: "voice", group: t("Serveur"), color: "#14B8A6", label: t("Voix"), icon: AudioLines, adminOnly: true, panels: [{ id: "voice", Panel: VoicePanel }] },
  { id: "users", group: t("Serveur"), color: "#3B82F6", label: t("Utilisateurs"), icon: Users, adminOnly: true, panels: [{ id: "users", Panel: UsersPanel }] },
  { id: "instance", group: t("Serveur"), color: "#6366F1", label: t("Instance"), icon: Server, adminOnly: true, panels: [{ id: "instance", Panel: InstancePanel }, { id: "updates", title: t("Mises à jour"), Panel: UpdatePanel }] },
  { id: "storage", group: t("Données"), color: "#22C55E", label: t("Données"), icon: Database, panels: [{ id: "storage", Panel: StoragePanel }] },
  { id: "usage", group: t("Données"), color: "#A855F7", label: t("Activité"), icon: ChartColumn, panels: [{ id: "usage", Panel: UsagePanel }, { id: "activity", title: t("Depuis le début"), Panel: ActivityPanel }] },
];

// La section qui contient un panneau (« updates » → « instance », « pok-<id> » → « agents »).
const sectionOf = (panel: string) => (panel.startsWith("pok-") ? "agents" : SECTIONS.find((s) => s.panels.some((p) => p.id === panel))?.id ?? panel);

export function SettingsDialog({ tab, onClose, onLogout, data, initialId, ...panelProps }: { tab?: string; onClose: () => void; onLogout: () => void; data: any; initialId?: string; [key: string]: any }) {
  const [version] = useState(process.env.NEXT_PUBLIC_COMMIT || "dev");
  const [dirty, setDirty] = useState(false);
  const sections = SECTIONS.filter((s) => !s.adminOnly || data.user.role === "admin");
  const [active, setActive] = useState(sections[0].id);
  const scroller = useRef<HTMLDivElement>(null);
  // Le contenu du dialogue arrive après le premier rendu : on attend qu'il soit là pour y défiler.
  const [ready, setReady] = useState(false);
  const attach = useCallback((el: HTMLDivElement | null) => {
    scroller.current = el;
    setReady(!!el);
  }, []);
  // La section demandée reste allumée pendant le défilement qui y mène.
  const heading = useRef<string | null>(null);
  const confirm = useConfirm();
  const toast = useToast();

  async function close() {
    if (dirty && !(await confirm({ title: t("Abandonner les modifications ?"), body: t("Certains changements ne sont pas enregistrés."), action: t("Abandonner"), danger: true }))) return;
    onClose();
  }

  const goTo = useCallback((id: string, smooth = true) => {
    const target = scroller.current?.querySelector(`#settings-${CSS.escape(id)}`);
    if (!target) return;
    const section = target.closest("section[data-section]")?.getAttribute("data-section");
    if (section) {
      heading.current = section;
      setActive(section);
    }
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    target.scrollIntoView({ block: "start", behavior: smooth && !calm ? "smooth" : "instant" });
  }, []);

  useEffect(() => {
    if (!ready) return;
    if (initialId) goTo(`pok-${initialId}`, false);
    else if (tab && tab !== "account") goTo(tab, false);
  }, [ready, tab, initialId, goTo]);

  // Sur mobile, la pastille de la section en cours reste visible.
  useEffect(() => {
    const pill = document.getElementById(`settings-nav-${active}`);
    const row = pill?.parentElement;
    if (row && row.scrollWidth > row.clientWidth) row.scrollTo({ left: pill.offsetLeft - 16, behavior: "smooth" });
  }, [active]);

  function onScroll() {
    const box = scroller.current;
    if (!box || heading.current) return;
    const top = box.getBoundingClientRect().top + 96;
    const all = [...box.querySelectorAll<HTMLElement>("section[data-section]")];
    const end = box.scrollTop + box.clientHeight >= box.scrollHeight - 4;
    const here = end ? all.at(-1) : all.findLast((s) => s.getBoundingClientRect().top <= top);
    setActive((here ?? all[0]).dataset.section);
  }
  const release = () => (heading.current = null);

  // Sur téléphone : la liste des sections, puis une section à la fois, comme les réglages d'un téléphone.
  const wide = useMedia("(min-width: 640px)");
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
                <div key={panel} id={`settings-${panel}`} className={cn(i > 0 && "mt-10")}>
                  {i > 0 && <h3 className="mb-4 text-ui font-semibold">{title}</h3>}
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
                <section key={group} className="mt-4">
                  <h3 className="mb-1.5 px-1 text-micro font-medium uppercase tracking-wide text-ink-3">{group}</h3>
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

  return (
    <Modal label={t("Réglages")} onClose={close} className="h-[min(760px,92dvh)] max-w-[900px]">
      <div className="flex h-full flex-col">
        <ModalHeader title={t("Réglages")} onClose={close} className="border-b border-border px-6 py-4 max-sm:border-0 max-sm:px-4 max-sm:pb-2" />
        <div className="flex min-h-0 flex-1 max-sm:flex-col">
          <nav aria-label={t("Sections des réglages")} className="flex w-52 shrink-0 flex-col border-r border-border bg-sidebar p-3 max-sm:w-full max-sm:border-b max-sm:border-r-0 max-sm:bg-transparent max-sm:p-0">
            <div className="relative flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto max-sm:flex-row max-sm:gap-1.5 max-sm:overflow-x-auto max-sm:px-4 max-sm:pb-3 max-sm:[scrollbar-width:none]">
              {sections.map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  id={`settings-nav-${id}`}
                  type="button"
                  onClick={() => goTo(id)}
                  aria-current={active === id ? "true" : undefined}
                  className="flex h-9 shrink-0 items-center gap-2.5 whitespace-nowrap rounded-control px-2.5 text-ui text-muted-foreground transition-colors duration-120 hover:bg-accent hover:text-foreground aria-[current=true]:bg-active aria-[current=true]:text-foreground max-sm:rounded-full max-sm:border max-sm:border-border max-sm:px-3.5"
                >
                  <Icon size={16} className="shrink-0 max-sm:hidden" />
                  {label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={async () => (await copyText(`Open-Pokko ${version}`)) && toast(t("Version copiée"), { detail: version })}
              className="mt-2 self-start rounded-[4px] px-2.5 font-mono text-micro text-ink-3 hover:text-foreground max-sm:hidden"
            >
              {t("Version")} {version}
            </button>
            <a
              href="https://x.com/openpokko"
              target="_blank"
              rel="noreferrer"
              className="flex items-center gap-1.5 self-start rounded-[4px] px-2.5 font-mono text-micro text-ink-3 hover:text-foreground max-sm:hidden"
            >
              <svg viewBox="0 0 24 24" width="11" height="11" fill="currentColor" aria-hidden="true">
                <path d="M18.9 2H22l-6.8 7.8L23 22h-6.2l-4.8-6.3L6.4 22H3.3l7.3-8.3L1 2h6.3l4.4 5.8L18.9 2Zm-1.1 18h1.7L6.3 3.9H4.5L17.8 20Z" />
              </svg>
              @openpokko
            </a>
          </nav>

          <div
            ref={attach}
            data-autofocus
            tabIndex={-1}
            onScroll={onScroll}
            onWheel={release}
            onTouchMove={release}
            onPointerDown={release}
            onKeyDown={release}
            className="min-h-0 min-w-0 flex-1 overflow-y-auto px-8 pb-12 outline-none max-sm:px-4 max-sm:pb-[calc(32px+var(--safe-bottom))]"
          >
            {sections.map(({ id, label, panels }) => (
              <section key={id} data-section={id} aria-labelledby={`settings-title-${id}`} className="border-border py-8 not-first:border-t">
                {panels.map(({ id: panel, title, Panel }: { id: string; title?: string; Panel: any }, i) => (
                  <Fragment key={panel}>
                    {i > 0 && <div className="h-10" />}
                    <div id={`settings-${panel}`} className={i ? "scroll-mt-6" : "scroll-mt-8"}>
                      <h3 id={i ? undefined : `settings-title-${id}`} className={cn("mb-4 font-semibold", i ? "text-ui" : "text-title")}>{title ?? label}</h3>
                      <Panel data={data} initialId={initialId} onTab={goTo} {...(panel === "agents" ? { onDirty: setDirty } : {})} {...panelProps} />
                    </div>
                  </Fragment>
                ))}
                {id === "account" && (
                  <Button variant="ghost" size="sm" onClick={onLogout} className="-ml-3 mt-3 text-muted-foreground hover:text-destructive"><LogOut size={15} /> {t("Se déconnecter")}</Button>
                )}
              </section>
            ))}
          </div>
        </div>
      </div>
    </Modal>
  );
}
