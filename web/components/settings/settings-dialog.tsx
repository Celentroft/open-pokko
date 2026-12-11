"use client";

import { useState } from "react";
import { AudioLines, BellRing, Bot, ChartColumn, ChevronLeft, ChevronRight, Database, LogOut, Palette, RefreshCw, Server, Sparkles, UserRound, Users, Languages } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { AccountPanel } from "@/components/settings/account-panel";
import { AgentsPanel } from "@/components/settings/agents-panel";
import { AppearancePanel } from "@/components/settings/appearance-panel";
import { LanguagePanel } from "@/components/settings/language-panel";
import { ApplicationsPanel } from "@/components/settings/applications-panel";
import { InstancePanel } from "@/components/settings/instance-panel";
import { ProvidersPanel } from "@/components/settings/providers-panel";
import { StoragePanel } from "@/components/settings/storage-panel";
import { UpdatePanel } from "@/components/settings/update-panel";
import { VoicePanel } from "@/components/settings/voice-panel";
import { UsagePanel } from "@/components/settings/usage-panel";
import { UserBadges } from "@/components/settings/user-badges";
import { UsersPanel } from "@/components/settings/users-panel";
import { UserAvatar } from "@/components/settings/user-avatar";
import { copyText, useConfirm, useToast } from "@/components/ui/feedback";
import { Modal, ModalHeader } from "@/components/ui/modal";
import { Tip } from "@/components/ui/tip";
import { cn } from "@/lib/utils";
import { t } from "@/lib/i18n";

const GROUPS = [
  { title: t("Compte"), tabs: [{ id: "account", label: t("Mon compte"), icon: UserRound, Panel: AccountPanel }] },
  {
    title: t("Application"),
    tabs: [
      { id: "agents", label: t("Poks"), icon: Bot, Panel: AgentsPanel },
      { id: "appearance", label: t("Apparence"), icon: Palette, Panel: AppearancePanel },
      { id: "language", label: t("Langue"), icon: Languages, Panel: LanguagePanel },
      { id: "applications", label: t("Services"), short: "Services", icon: BellRing, Panel: ApplicationsPanel },
      { id: "usage", label: t("Consommation"), icon: ChartColumn, Panel: UsagePanel },
      { id: "storage", label: t("Données"), icon: Database, Panel: StoragePanel },
    ],
  },
  {
    title: t("Administration"),
    adminOnly: true,
    tabs: [
      { id: "users", label: t("Utilisateurs"), icon: Users, Panel: UsersPanel },
      { id: "providers", label: t("Fournisseurs IA"), icon: Sparkles, Panel: ProvidersPanel },
      { id: "voice", label: t("Voix"), icon: AudioLines, Panel: VoicePanel },
      { id: "instance", label: t("Instance"), icon: Server, Panel: InstancePanel },
      { id: "updates", label: t("Mises à jour"), icon: RefreshCw, Panel: UpdatePanel },
    ],
  },
];

// `tab === "menu"` : sur mobile, on montre la liste des onglets avant le détail.
export function SettingsDialog({ tab, onTab, onClose, onLogout, data, ...panelProps }: { tab?: any; onTab?: (...args: any[]) => any; onClose?: (...args: any[]) => any; onLogout?: (...args: any[]) => any; data?: any; [key: string]: any }) {
  const [version] = useState(process.env.NEXT_PUBLIC_COMMIT || "dev");
  const [dirty, setDirty] = useState(false);
  const confirm = useConfirm();
  const toast = useToast();
  const groups = GROUPS.filter((g) => !g.adminOnly || data.user.role === "admin");
  const tabs = groups.flatMap((g) => g.tabs);
  const menu = tab === "menu";
  const active = tabs.find((t) => t.id === tab) ?? tabs.find((t) => t.id === "agents");

  async function guard(action) {
    if (dirty && !(await confirm({ title: t("Abandonner les modifications ?"), body: t("Certains changements ne sont pas enregistrés."), action: "Abandonner", danger: true }))) return;
    setDirty(false);
    action();
  }

  const nav = (
    <>
      {groups.map((group) => (
        <div key={group.title} className="flex flex-col gap-0.5">
          <div className="section-title px-2.5 pb-1.5 pt-4 max-sm:px-1">{group.title}</div>
          {group.tabs.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              onClick={() => guard(() => onTab(id))}
              aria-current={!menu && active.id === id ? "page" : undefined}
              className={cn(
                "nav-item nav-row flex h-10 shrink-0 items-center gap-2.5 whitespace-nowrap px-3 text-ui text-muted-foreground transition-colors duration-120 hover:bg-accent hover:text-foreground",
                "max-sm:h-12 max-sm:rounded-none max-sm:border-b max-sm:border-border max-sm:px-1 max-sm:text-body max-sm:text-foreground max-sm:hover:bg-transparent",
              )}
            >
              <Icon size={16} className="shrink-0" />
              <span className="flex-1 text-left">{label}</span>
              <ChevronRight size={16} className="text-ink-3 sm:hidden" />
            </button>
          ))}
        </div>
      ))}
    </>
  );

  const account = (
    <div className="flex items-center gap-2.5 px-1">
      <UserAvatar user={data.user} size={28} />
      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 items-center gap-1.5">
          <span className="truncate text-ui font-medium">{data.user.name}</span>
          <UserBadges ids={data.user.badges} size={13} max={3} />
        </div>
        <div className="truncate text-micro text-ink-3">{data.user.email}</div>
      </div>
      <Tip label={t("Se déconnecter")}>
        <button onClick={onLogout} aria-label={t("Se déconnecter")} className="btn btn-ghost btn-icon text-muted-foreground hover:text-destructive">
          <LogOut size={16} />
        </button>
      </Tip>
    </div>
  );

  return (
    <Modal label={t("Réglages")} onClose={() => guard(onClose)} className="h-[min(760px,92dvh)] max-w-5xl">
      <div className="flex h-full">
        <nav aria-label={t("Sections des réglages")} className="hidden w-60 shrink-0 flex-col border-r-2 border-border bg-surface p-3 sm:flex">
          <div className="px-2 pb-1 pt-1.5"><Logo size={24} /></div>
          <div className="min-h-0 flex-1 overflow-y-auto">{nav}</div>
          <div className="border-t border-border pt-3">
            {account}
            <button
              onClick={async () => (await copyText(`Open-Pokko ${version}`)) && toast(t("Version copiée"), { detail: version })}
              className="mt-2 rounded-[4px] px-1 font-mono text-micro text-ink-3 hover:text-foreground"
            >
              {t("Version")} {version}
            </button>
          </div>
        </nav>

        {/* Mobile : liste des sections. */}
        {menu && (
          <div className="flex min-w-0 flex-1 flex-col sm:hidden">
            <ModalHeader title={t("Réglages")} onClose={() => guard(onClose)} className="border-b border-border pb-4" />
            <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-[calc(24px+var(--safe-bottom))]">
              <nav aria-label={t("Sections des réglages")}>{nav}</nav>
              <div className="mt-6 border-t border-border pt-4">{account}</div>
              <p className="mt-4 px-1 font-mono text-micro text-ink-3">{t("Version")} {version}</p>
            </div>
          </div>
        )}

        <div className={cn("min-h-0 min-w-0 flex-1 flex-col", menu ? "hidden sm:flex" : "flex")}>
          <header className="flex items-center gap-2 border-b border-border px-6 py-4 max-sm:px-3">
            <button onClick={() => guard(() => onTab("menu"))} aria-label={t("Retour aux réglages")} className="btn btn-ghost btn-icon sm:hidden">
              <ChevronLeft size={20} />
            </button>
            <ModalHeader title={active.label} onClose={() => guard(onClose)} className="flex-1 p-0 max-sm:p-0" />
          </header>
          <div data-autofocus={menu ? undefined : true} tabIndex={-1} className="min-h-0 flex-1 overflow-y-auto px-6 pb-10 pt-6 outline-none max-sm:px-4 max-sm:pb-[calc(32px+var(--safe-bottom))]">
            <active.Panel key={active.id} data={data} onTab={(id) => guard(() => onTab(id))} onDirty={setDirty} {...panelProps} />
          </div>
        </div>
      </div>
    </Modal>
  );
}
