"use client";

import { useEffect, useState } from "react";
import { Laptop, LogOut, Monitor, Moon, Search, Settings, SlidersHorizontal, Sun, UserRound, UsersRound } from "lucide-react";
import { Wordmark } from "@/components/brand/pok";
import { Menu } from "@/components/ui/menu";

export const THEME_MODES = [
  { id: "light", label: "Clair", icon: Sun },
  { id: "dark", label: "Sombre", icon: Moon },
  { id: "system", label: "Système", icon: Monitor },
];

const TABS = [
  { id: "overview", label: "La place" },
  { id: "agenda", label: "Agenda" },
  { id: "shop", label: "Shop" },
  { id: "connectors", label: "Connecteurs", admin: true },
  { id: "computers", label: "Ordis", computers: true },
];

// En-tête des pages : les onglets au centre, tout le reste derrière le bouton des réglages.
export function TopBar({ hasComputers, view, user, invitations, onGo, onSearch, onSettings, onTheme, onLogout }: { hasComputers?: boolean; view: string; user: any; invitations: number; onGo: (id: string) => void; onSearch: () => void; onSettings: (tab: string) => void; onTheme: (mode: string) => void; onLogout: () => void }) {
  // Vrai dans l'application de bureau.
  const [inNest, setInNest] = useState(false);
  useEffect(() => setInNest(!!(window as any).__POKKO_NEST__), []);
  return (
    <header className="relative z-10 grid shrink-0 grid-cols-[1fr_auto_1fr] items-center gap-3 px-4 py-5 sm:px-8">
      <button onClick={() => onGo("overview")} aria-label="Open-Pokko, la place" className="justify-self-start rounded-control">
        <Wordmark className="text-[24px] max-sm:hidden" />
        <span className="font-display text-[24px] font-bold text-brand sm:hidden">op</span>
      </button>
      <nav aria-label="Navigation principale" className="flex gap-1.5 rounded-full border-2 border-border bg-surface p-[5px]">
        {TABS.filter((t) => (!t.admin || user.role === "admin") && (!t.computers || hasComputers)).map((t) => (
          <button key={t.id} onClick={() => onGo(t.id)} aria-current={view === t.id ? "page" : undefined} className="nav-item whitespace-nowrap px-4 py-[11px] text-body font-semibold leading-5 text-muted-foreground hover:text-foreground max-sm:px-2.5 max-sm:text-ui sm:px-[22px]">
            {t.label}
          </button>
        ))}
      </nav>
      <div className="flex items-center gap-2 justify-self-end">
        {inNest && (
          // Pokko Nest intercepte cette adresse et montre les réglages de l'ordinateur.
          <a href="https://nest.pokko.invalid/settings" aria-label="Réglages de cet ordinateur" title="Réglages de cet ordinateur (Ctrl + ,)" className="grid size-[46px] place-items-center rounded-full border-2 border-border bg-surface text-muted-foreground hover:border-border-strong hover:text-foreground">
            <Laptop size={20} />
          </a>
        )}
        <Menu
          label="Menu"
          width={232}
          items={[
            { heading: user.email },
            { label: "Rechercher", icon: Search, onSelect: onSearch },
            { label: invitations ? `Équipe (${invitations})` : "Équipe", icon: UsersRound, onSelect: () => onGo("team") },
            { label: "Mes ordinateurs", icon: Laptop, onSelect: () => onGo("computers") },
            { label: "Réglages", icon: Settings, onSelect: () => onSettings("agents") },
            { label: "Mon compte", icon: UserRound, onSelect: () => onSettings("account") },
            "separator",
            { heading: "Thème" },
            ...THEME_MODES.map((m) => ({ label: m.label, icon: m.icon, checked: user.theme.mode === m.id, onSelect: () => onTheme(m.id) })),
            "separator",
            { label: "Se déconnecter", icon: LogOut, danger: true, onSelect: onLogout },
          ]}
          trigger={(props) => (
            <button {...props} aria-label="Menu" className="relative grid size-[46px] place-items-center rounded-full border-2 border-border bg-surface text-muted-foreground hover:border-border-strong hover:text-foreground">
              <SlidersHorizontal size={20} />
              {invitations > 0 && <span className="absolute -right-0.5 -top-0.5 grid size-5 place-items-center rounded-full bg-brand text-[11px] font-semibold text-brand-foreground">{invitations}</span>}
            </button>
          )}
        />
      </div>
    </header>
  );
}
