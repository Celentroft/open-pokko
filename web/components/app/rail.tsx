"use client";

import { useEffect, useState } from "react";
import { CalendarClock, Laptop, Library, LogOut, MessageCircle, Moon, Plug, Settings, Store, Sun, UsersRound } from "lucide-react";
import { LogoMark } from "@/components/brand/logo";
import { THEME_MODES } from "@/components/app/roster";
import { UserAvatar } from "@/components/settings/user-avatar";
import { Menu } from "@/components/ui/menu";
import { Tip } from "@/components/ui/tip";
import { isDark } from "@/lib/theme";
import { cn } from "@/lib/utils";
import { t } from "@/lib/i18n";

// La barre d'icônes du bureau, tout à gauche : les pages de l'app, puis le compte.
// Les conversations restent dans la colonne d'à côté (roster.tsx).

const PAGES = [
  { id: "agenda", label: t("Agenda"), icon: CalendarClock },
  { id: "documents", label: t("Documents"), icon: Library },
  { id: "shop", label: t("Shop"), icon: Store },
  { id: "connectors", label: t("Connecteurs"), icon: Plug, admin: true },
  { id: "computers", label: t("Ordinateurs"), icon: Laptop },
  { id: "team", label: t("Équipe"), icon: UsersRound },
];

function RailButton({ label, active, badge, onClick, children }: { label: string; active?: boolean; badge?: number; onClick?: () => void; children: React.ReactNode }) {
  return (
    <Tip label={label} side="right">
      <button
        type="button"
        onClick={onClick}
        aria-label={label}
        aria-current={active ? "page" : undefined}
        className="relative grid size-9 place-items-center rounded-[10px] text-ink-2 transition-colors duration-100 hover:bg-accent hover:text-foreground aria-[current=page]:bg-accent aria-[current=page]:text-foreground"
      >
        {children}
        {!!badge && <span className="absolute -right-1 -top-1 grid h-4 min-w-4 place-items-center rounded-full bg-brand px-1 text-[10px] font-bold tabular-nums text-brand-foreground">{badge}</span>}
      </button>
    </Tip>
  );
}

export function Rail({ data, view, onGo, onSettings, onTheme, onLogout, handsFreeSlot, className }: { data: any; view: string; onGo: (id: string) => void; onSettings: (tab: string) => void; onTheme: (mode: string) => void; onLogout: () => void; handsFreeSlot: (el: HTMLElement | null) => void; className?: string }) {
  const { user } = data;
  const [inNest, setInNest] = useState(false);
  useEffect(() => setInNest(!!(window as any).__POKKO_NEST__), []);
  const talking = !PAGES.some((p) => p.id === view);
  const reminders = data.agenda.reminders.filter((r) => new Date(r.at).toDateString() === new Date().toDateString()).length;
  const badge = (id: string) => (id === "agenda" ? reminders : id === "team" ? data.team.invitations.length : 0);
  const dark = isDark(user.theme);
  return (
    <nav aria-label={t("Pages")} className={cn("flex w-[60px] shrink-0 flex-col items-center gap-1.5 bg-sidebar pb-3 pt-[calc(12px+var(--safe-top))]", className)}>
      <button type="button" onClick={() => onGo("overview")} aria-label={t("Open-Pokko, accueil")} className="mb-2 grid size-9 place-items-center rounded-[10px] hover:bg-accent">
        <LogoMark size={24} />
      </button>
      <RailButton label={t("Conversations")} active={talking} onClick={() => onGo("overview")}><MessageCircle size={19} strokeWidth={1.75} /></RailButton>
      {PAGES.filter((p) => !p.admin || user.role === "admin").map((p) => (
        <RailButton key={p.id} label={p.label} active={view === p.id} badge={badge(p.id)} onClick={() => onGo(p.id)}><p.icon size={19} strokeWidth={1.75} /></RailButton>
      ))}
      <span className="flex-1" />
      <span ref={handsFreeSlot} className="contents" />
      {inNest && (
        // Pokko Nest intercepte cette adresse et montre les réglages de l'ordinateur.
        <Tip label={t("Réglages de cet ordinateur (Ctrl + ,)")} side="right">
          <a href="https://nest.pokko.invalid/settings" aria-label={t("Réglages de cet ordinateur")} className="grid size-9 place-items-center rounded-[10px] text-ink-2 hover:bg-accent hover:text-foreground"><Laptop size={19} strokeWidth={1.75} /></a>
        </Tip>
      )}
      <RailButton label={dark ? t("Passer en clair") : t("Passer en sombre")} onClick={() => onTheme(dark ? "light" : "dark")}>
        {dark ? <Sun size={19} strokeWidth={1.75} /> : <Moon size={19} strokeWidth={1.75} />}
      </RailButton>
      <RailButton label={t("Réglages")} onClick={() => onSettings("account")}><Settings size={19} strokeWidth={1.75} /></RailButton>
      <Menu
        label={t("Menu de {0}", user.name)}
        side="right"
        align="end"
        width={232}
        items={[
          { heading: user.email },
          { label: t("Réglages"), icon: Settings, onSelect: () => onSettings("account") },
          { label: t("Équipe"), icon: UsersRound, hint: data.team.invitations.length || undefined, onSelect: () => onGo("team") },
          "separator",
          { heading: t("Thème") },
          ...THEME_MODES.map((m) => ({ label: m.label, icon: m.icon, checked: user.theme.mode === m.id, onSelect: () => onTheme(m.id) })),
          "separator",
          { label: t("Se déconnecter"), icon: LogOut, danger: true, onSelect: onLogout },
        ]}
        trigger={
          <button type="button" aria-label={t("Menu de {0}", user.name)} className="mt-1 rounded-full ring-offset-2 ring-offset-sidebar hover:ring-2 hover:ring-border-strong">
            <UserAvatar user={user} size={32} />
          </button>
        }
      />
    </nav>
  );
}
