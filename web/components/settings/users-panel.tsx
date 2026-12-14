"use client";

import { useMemo, useState } from "react";
import { Copy, MoreHorizontal, Search, ShieldCheck, ShieldOff, Users } from "lucide-react";
import { BadgeIcon, UserBadges } from "@/components/settings/user-badges";
import { UserAvatar } from "@/components/settings/user-avatar";
import { EmptyState } from "@/components/ui/empty-state";
import { copyText, useConfirm, useToast } from "@/components/ui/feedback";
import { Button } from "@/components/ui/button";
import { ContextMenu, type MenuItem } from "@/components/ui/menu";
import { SectionTitle } from "@/components/ui/page";
import { api } from "@/lib/client";
import { BADGES, MANUAL_BADGES } from "@/lib/badges";
import { ago, longDate, plural } from "@/lib/format";
import { cn } from "@/lib/utils";
import { t } from "@/lib/i18n";

// Réglages → Utilisateurs (admin) : comptes de l'instance, rôle et badges au clic droit.
export function UsersPanel({ data, onChange }: { data?: any; onChange?: (...args: any[]) => any }) {
  const [query, setQuery] = useState("");
  const [menu, setMenu] = useState(null);
  const [users, setUsers] = useState(data.instance.users);
  const confirm = useConfirm();
  const toast = useToast();
  const me = data.user.id;

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? users.filter((u) => `${u.name} ${u.email}`.toLowerCase().includes(q)) : users;
  }, [users, query]);
  const admins = users.filter((u) => u.role === "admin").length;

  async function patch(user, body, message?) {
    try {
      const { user: fresh } = await api(`users/${user.id}`, "PATCH", body);
      setUsers((list) => list.map((u) => (u.id === fresh.id ? fresh : u)));
      if (message) toast(message);
      onChange();
      return fresh;
    } catch (e) {
      toast(t("Modification impossible"), { tone: "error", detail: e.message });
    }
  }

  async function setRole(user, role) {
    if (role === "admin") {
      const ok = await confirm({
        title: t("Nommer {0} admin ?", user.name),
        body: t("Un admin gère les fournisseurs IA, les inscriptions, les utilisateurs et les mises à jour de l’instance."),
        action: "Nommer admin",
      });
      if (ok) patch(user, { role }, t("{0} est admin", user.name));
    } else {
      const ok = await confirm({ title: t("Retirer l’admin à {0} ?", user.name), body: t("Son compte redevient un compte membre."), action: "Retirer", danger: true });
      if (ok) patch(user, { role }, t("{0} n’est plus admin", user.name));
    }
  }

  function menuItems(user): MenuItem[] {
    const self = user.id === me;
    const awarded = new Set(user.awarded);
    return [
      { heading: user.name },
      user.role === "admin"
        ? {
            label: t("Retirer l’admin"),
            icon: ShieldOff,
            danger: true,
            disabled: self || admins <= 1,
            hint: self ? t("Toi") : admins <= 1 ? t("Dernier admin") : undefined,
            onSelect: () => setRole(user, "user"),
          }
        : { label: t("Nommer admin"), icon: ShieldCheck, onSelect: () => setRole(user, "admin") },
      "separator",
      { heading: t("Badges décernés") },
      ...MANUAL_BADGES.map((id) => ({
        label: BADGES[id].label,
        icon: () => <BadgeIcon id={id} size={16} />,
        checked: awarded.has(id),
        toggle: true,
        keepOpen: true,
        onSelect: async () => {
          const next = awarded.has(id) ? user.awarded.filter((b) => b !== id) : [...user.awarded, id];
          const fresh = await patch(user, { badges: next });
          if (fresh) setMenu((m) => m && { ...m, user: fresh });
        },
      })),
      "separator",
      { label: t("Copier l’e-mail"), icon: Copy, onSelect: () => copyText(user.email).then(() => toast(t("E-mail copié"))) },
    ];
  }

  const open = (user, x, y, el) => setMenu({ user, x, y, returnFocus: el });

  return (
    <div className="flex flex-col gap-4">
      <p className="text-ui text-muted-foreground">
        {t("Fais un clic droit sur un compte (ou utilise")} <MoreHorizontal size={14} className="inline align-[-2px]" />{t(") pour le nommer admin ou lui décerner un badge.")}
      </p>
      <label className="relative block">
        <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-3" />
        <input className="field pl-9" placeholder={t("Rechercher un nom ou un e-mail")} value={query} onChange={(e) => setQuery(e.target.value)} aria-label={t("Rechercher un utilisateur")} />
      </label>
      <section>
        <SectionTitle>
          {plural(users.length, "compte")} · {plural(admins, "admin")}
        </SectionTitle>
        {shown.length ? (
          <ul className="divide-y divide-border border-y border-border">
            {shown.map((u) => (
              <li
                key={u.id}
                tabIndex={0}
                onContextMenu={(e) => {
                  e.preventDefault();
                  open(u, e.clientX, e.clientY, e.currentTarget);
                }}
                onKeyDown={(e) => {
                  if (e.key === "ContextMenu" || (e.shiftKey && e.key === "F10")) {
                    e.preventDefault();
                    const r = e.currentTarget.getBoundingClientRect();
                    open(u, r.left + 48, r.bottom - 8, e.currentTarget);
                  }
                }}
                aria-label={`${u.name}, ${u.role === "admin" ? "admin" : "membre"}`}
                className={cn(
                  "group flex cursor-context-menu items-center gap-3 rounded-chip px-1 py-3 outline-none transition-colors hover:bg-hover focus-visible:bg-hover",
                  menu?.user.id === u.id && "bg-hover",
                )}
              >
                <UserAvatar user={u} size={36} />
                <span className="min-w-0 flex-1">
                  <span className="flex min-w-0 items-center gap-2">
                    <span className="truncate text-ui font-medium">{u.name}</span>
                    {u.id === me && <span className="text-micro text-ink-3">{t("toi")}</span>}
                    <UserBadges ids={u.badges} size={15} max={6} />
                  </span>
                  <span className="block truncate text-caption text-muted-foreground">
                    {u.email} · {plural(u.poks, "Pok")} · {u.lastActive ? t("actif {0}", ago(u.lastActive)) : t("inscrit le {0}", longDate(u.createdAt))}
                  </span>
                </span>
                <span className={u.role === "admin" ? "badge border-brand/40 text-brand-text" : "badge"}>{u.role === "admin" ? t("Admin") : t("Membre")}</span>
                <Button
                  variant="ghost"
                  icon
                  size="sm"
                  aria-label={t("Actions pour {0}", u.name)}
                  aria-haspopup="menu"
                  className="opacity-60 group-hover:opacity-100"
                  onClick={(e) => {
                    const r = e.currentTarget.getBoundingClientRect();
                    open(u, r.left - 200, r.bottom + 4, e.currentTarget);
                  }}
                >
                  <MoreHorizontal size={16} />
                </Button>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState icon={Users} title={t("Aucun compte trouvé")} compact>{t("Essaie un autre nom ou une autre adresse.")}</EmptyState>
        )}
      </section>
      <ContextMenu point={menu} label={menu ? t("Actions pour {0}", menu.user.name) : undefined} items={menu ? menuItems(menu.user) : []} onClose={() => setMenu(null)} />
    </div>
  );
}
