"use client";

import { useEffect, useState } from "react";
import { Check, ChevronRight, Ellipsis, House, Laptop, LogOut, Pin, Plus, Server, Settings, Smartphone, UsersRound } from "lucide-react";
import { LogoMark } from "@/components/brand/logo";
import { QUICK, THEME_MODES } from "@/components/app/roster";
import { UserAvatar } from "@/components/settings/user-avatar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Tip } from "@/components/ui/tip";
import { store } from "@/lib/hooks";
import { DEFAULT_PINS, FIRST_SEEN, withNewPages } from "@/lib/pins";
import { cn } from "@/lib/utils";
import { t } from "@/lib/i18n";

// La barre d'icônes du bureau, tout à gauche. L'accueil, puis les pages épinglées ; « ⋯ » les montre
// toutes, chacune avec son épingle. En bas : les réglages et ton profil.
// Les conversations restent dans la colonne d'à côté (roster.tsx).

function usePinnedPages(): [string[], (id: string) => void] {
  const [pins, setPins] = useState<string[]>(DEFAULT_PINS);
  useEffect(() => {
    const saved = store.get("pokko-rail", null);
    const all = withNewPages(saved, store.get("pokko-rail-seen", FIRST_SEEN));
    if (saved) store.set("pokko-rail", all);
    store.set("pokko-rail-seen", DEFAULT_PINS);
    setPins(all);
  }, []);
  const toggle = (id: string) =>
    setPins((p) => {
      const next = p.includes(id) ? p.filter((x) => x !== id) : [...p, id];
      store.set("pokko-rail", next);
      return next;
    });
  return [pins, toggle];
}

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

const ITEM = "flex w-full items-center gap-2.5 rounded-[8px] px-2.5 py-1.5 text-left text-ui hover:bg-accent";

export function Rail({ data, view, onGo, onSettings, settingsOpen, onTheme, onLogout, handsFreeSlot, className }: { data: any; view: string; onGo: (id: string) => void; onSettings: (tab?: string) => void; settingsOpen?: boolean; onTheme: (mode: string) => void; onLogout: () => void; handsFreeSlot: (el: HTMLElement | null) => void; className?: string }) {
  const { user } = data;
  const admin = user.role === "admin";
  const [inNest, setInNest] = useState(false);
  useEffect(() => setInNest(!!(window as any).__POKKO_NEST__), []);
  const [pins, togglePin] = usePinnedPages();
  const [more, setMore] = useState(false);
  const [profile, setProfile] = useState(false);
  const pages = [...QUICK.filter((p) => !p.admin || admin), { id: "team", label: t("Équipe"), icon: UsersRound }];
  const reminders = data.agenda.reminders.filter((r) => new Date(r.at).toDateString() === new Date().toDateString()).length;
  const badge = (id: string) => (id === "agenda" ? reminders : id === "team" ? data.team.invitations.length : 0);
  const go = (id: string) => {
    setMore(false);
    setProfile(false);
    onGo(id);
  };
  return (
    <nav aria-label={t("Pages")} className={cn("flex w-[60px] shrink-0 flex-col items-center gap-1.5 bg-sidebar pb-3 pt-[calc(12px+var(--safe-top))]", className)}>
      <button type="button" onClick={() => onGo("overview")} aria-label={t("Open-Pokko, accueil")} className="mb-2 grid size-9 place-items-center rounded-[10px] hover:bg-accent">
        <LogoMark size={28} />
      </button>
      <RailButton label={t("Accueil")} active={!settingsOpen && (view === "overview" || view === "band")} onClick={() => onGo("overview")}><House size={19} strokeWidth={1.75} /></RailButton>
      {pages.filter((p) => pins.includes(p.id)).map((p) => (
        <RailButton key={p.id} label={p.label} active={!settingsOpen && view === p.id} badge={badge(p.id)} onClick={() => onGo(p.id)}><p.icon size={19} strokeWidth={1.75} /></RailButton>
      ))}
      <Popover open={more} onOpenChange={setMore}>
        <Tip label={t("Toutes les pages")} side="right">
          <PopoverTrigger asChild>
            <button type="button" aria-label={t("Toutes les pages")} className="grid size-9 place-items-center rounded-[10px] text-ink-2 hover:bg-accent hover:text-foreground data-[state=open]:bg-accent"><Ellipsis size={19} strokeWidth={1.75} /></button>
          </PopoverTrigger>
        </Tip>
        <PopoverContent side="right" align="start" className="w-60 p-1.5">
          {pages.map((p) => (
            <div key={p.id} className="group flex items-center">
              <button type="button" onClick={() => go(p.id)} className={cn(ITEM, "flex-1")}>
                <p.icon size={16} strokeWidth={1.75} className="text-ink-2" />
                <span className="flex-1">{p.label}</span>
              </button>
              <Tip label={pins.includes(p.id) ? t("Retirer de la barre") : t("Épingler dans la barre")} side="right">
                <button type="button" onClick={() => togglePin(p.id)} aria-pressed={pins.includes(p.id)} aria-label={pins.includes(p.id) ? t("Retirer {0} de la barre", p.label) : t("Épingler {0} dans la barre", p.label)} className="grid size-8 place-items-center rounded-[8px] text-ink-3 hover:bg-accent hover:text-foreground aria-pressed:text-foreground">
                  {pins.includes(p.id) ? <Pin size={14} className="fill-current" /> : <Pin size={14} className="opacity-0 group-hover:opacity-100" />}
                </button>
              </Tip>
            </div>
          ))}
        </PopoverContent>
      </Popover>
      <span className="flex-1" />
      <span ref={handsFreeSlot} className="contents" />
      {inNest && (
        // Pokko Nest intercepte cette adresse et montre les réglages de l'ordinateur.
        <Tip label={t("Réglages de cet ordinateur (Ctrl + ,)")} side="right">
          <a href="https://nest.pokko.invalid/settings" aria-label={t("Réglages de cet ordinateur")} className="grid size-9 place-items-center rounded-[10px] text-ink-2 hover:bg-accent hover:text-foreground"><Laptop size={19} strokeWidth={1.75} /></a>
        </Tip>
      )}
      <RailButton label={t("Réglages")} active={settingsOpen} onClick={() => onSettings()}><Settings size={19} strokeWidth={1.75} /></RailButton>
      <Popover open={profile} onOpenChange={setProfile}>
        <PopoverTrigger asChild>
          <button type="button" aria-label={t("Menu de {0}", user.name)} className="relative mt-1 rounded-full ring-offset-2 ring-offset-sidebar hover:ring-2 hover:ring-border-strong data-[state=open]:ring-2 data-[state=open]:ring-border-strong">
            <UserAvatar user={user} size={32} />
            {data.team.invitations.length > 0 && <span className="absolute -right-0.5 -top-0.5 size-2.5 rounded-full bg-brand ring-2 ring-sidebar" aria-hidden />}
          </button>
        </PopoverTrigger>
        <PopoverContent side="right" align="end" className="w-[290px] p-1.5">
          {/* Le compte, en carte. */}
          <div className="flex items-center gap-3 rounded-[12px] bg-accent/60 p-3">
            <UserAvatar user={user} size={38} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-ui font-semibold">{user.name}</p>
              <p className="truncate text-caption text-ink-3">{user.email}</p>
            </div>
            <span className="shrink-0 rounded-full border border-border-strong px-2 py-0.5 text-micro font-medium text-ink-2">{admin ? t("Admin") : t("Membre")}</span>
          </div>
          {/* L'instance, comme un serveur, et ses ordinateurs. */}
          <p className="px-2.5 pb-1 pt-3 text-micro font-medium text-ink-3">{t("Instance")}</p>
          {/* Pour l'administrateur, elle mène à la maison : ce qui tourne, et si ça marche. */}
          <button type="button" disabled={!admin} onClick={() => go("house")} className={cn(ITEM, "disabled:hover:bg-transparent")}>
            <span className="grid size-5 place-items-center rounded-full bg-foreground text-background"><Check size={12} strokeWidth={3} /></span>
            <LogoMark size={20} />
            <span className="min-w-0 flex-1 truncate font-medium">{data.instance.name}</span>
            {admin && <ChevronRight size={14} className="text-ink-3" />}
          </button>
          {data.computers.slice(0, 5).map((c) => (
            <button key={c.id} type="button" onClick={() => go("computers")} className={ITEM}>
              <span className={cn("ml-1.5 mr-1 size-2 shrink-0 rounded-full", c.online ? "bg-success" : "bg-ink-3/50")} aria-label={c.online ? t("En ligne") : t("Hors ligne")} />
              {c.burrow ? <Server size={16} strokeWidth={1.75} className="text-ink-2" /> : <Laptop size={16} strokeWidth={1.75} className="text-ink-2" />}
              <span className="min-w-0 flex-1 truncate">{c.name}</span>
              <ChevronRight size={14} className="text-ink-3" />
            </button>
          ))}
          <button type="button" onClick={() => go("computers")} className={cn(ITEM, "text-ink-2")}>
            <Plus size={16} className="ml-1" />
            <span>{t("Ajouter un ordinateur")}</span>
          </button>
          <div className="my-1.5 h-px bg-border" />
          {admin && (
            <button type="button" onClick={() => (setProfile(false), onSettings("instance"))} className={ITEM}>
              <Server size={16} strokeWidth={1.75} className="text-ink-2" />
              <span>{t("Réglages de l’instance")}</span>
            </button>
          )}
          <button type="button" onClick={() => (setProfile(false), onSettings("phone"))} className={ITEM}>
            <Smartphone size={16} strokeWidth={1.75} className="text-ink-2" />
            <span>{t("Mettre sur mon téléphone")}</span>
          </button>
          <button type="button" onClick={() => (setProfile(false), onSettings("general"))} className={ITEM}>
            <Settings size={16} strokeWidth={1.75} className="text-ink-2" />
            <span>{t("Réglages")}</span>
          </button>
          <button type="button" onClick={() => go("team")} className={ITEM}>
            <UsersRound size={16} strokeWidth={1.75} className="text-ink-2" />
            <span className="flex-1">{t("Équipe")}</span>
            {data.team.invitations.length > 0 && <span className="text-caption tabular-nums text-ink-3">{data.team.invitations.length}</span>}
          </button>
          <div className="my-1.5 h-px bg-border" />
          <div className="flex items-center gap-2.5 px-2.5 py-1">
            <span className="flex-1 text-ui">{t("Thème")}</span>
            <span className="flex gap-0.5 rounded-full bg-accent p-0.5">
              {THEME_MODES.map((m) => (
                <Tip key={m.id} label={m.label}>
                  <button type="button" onClick={() => onTheme(m.id)} aria-label={m.label} aria-pressed={user.theme.mode === m.id} className="grid size-7 place-items-center rounded-full text-ink-2 aria-pressed:bg-foreground aria-pressed:text-background">
                    <m.icon size={14} />
                  </button>
                </Tip>
              ))}
            </span>
          </div>
          <div className="my-1.5 h-px bg-border" />
          <button type="button" onClick={() => (setProfile(false), onLogout())} className={cn(ITEM, "text-destructive")}>
            <LogOut size={16} strokeWidth={1.75} />
            <span>{t("Se déconnecter")}</span>
          </button>
        </PopoverContent>
      </Popover>
    </nav>
  );
}

