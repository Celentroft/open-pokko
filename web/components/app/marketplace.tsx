"use client";

import { useEffect, useState } from "react";
import { LayoutGrid, Plug, Server, Store, Zap } from "lucide-react";
import { ConnectorLogo } from "@/components/app/connector-logo";
import { Connectors } from "@/components/app/connectors";
import { MiniAppShop } from "@/components/app/mini-app-shop";
import { Shop } from "@/components/app/shop";
import { api } from "@/lib/client";
import { cn } from "@/lib/utils";
import { t } from "@/lib/i18n";

// Le Marketplace : à gauche les rayons (Apps, Poks, Mini-apps, Serveurs, Déclencheurs) et tes apps branchées,
// à droite le rayon choisi. Les apps sont réservées à l'admin de l'instance.
export function Marketplace({ admin, start, agents, computers, email, onAsk, onAllow, onInstalled, miniApps, onOpenApp, onChange }: { admin: boolean; start: "apps" | "poks" | "mini-apps"; agents: any[]; miniApps: any[]; onOpenApp: (id: string) => void; onChange: () => Promise<void>; computers: any[]; email?: string; onAsk: (agent: any, text: string) => void; onAllow: (agent: any) => Promise<void>; onInstalled: (agentId: string) => Promise<void> | void }) {
  const [shelf, setShelf] = useState<string>(admin || start !== "apps" ? start : "poks");
  const [mine, setMine] = useState<any[]>([]);
  const [openId, setOpenId] = useState<string | null>(null);
  const SHELVES = [
    ...(admin ? [{ id: "apps", label: t("Apps"), icon: Plug }] : []),
    { id: "poks", label: t("Poks"), icon: Store },
    { id: "mini-apps", label: t("Mini-apps"), icon: LayoutGrid },
    ...(admin
      ? [
          { id: "servers", label: t("Serveurs"), icon: Server },
          { id: "hooks", label: t("Déclencheurs"), icon: Zap },
        ]
      : []),
  ];
  // Tes apps branchées, connues même quand on regarde les Poks.
  useEffect(() => {
    if (admin) api("connectors").then((r) => setMine(r.connectors), () => {});
  }, [admin]);
  const tab = shelf === "apps" ? "services" : shelf;

  return (
    <div className="flex h-full">
      <aside className="flex w-60 shrink-0 flex-col gap-0.5 overflow-y-auto border-r border-border p-3 max-md:hidden">
        <h2 className="px-2.5 pb-2 pt-1 text-ui font-semibold">{t("Marketplace")}</h2>
        {SHELVES.map((s) => (
          <button key={s.id} onClick={() => setShelf(s.id)} className={cn("flex h-9 w-full items-center gap-2.5 rounded-[10px] px-2.5 text-left text-caption transition-colors", shelf === s.id ? "bg-accent font-medium text-foreground" : "text-muted-foreground hover:bg-accent/60 hover:text-foreground")}>
            <s.icon size={15} /> {s.label}
          </button>
        ))}
        {admin && mine.length > 0 && (
          <>
            <p className="px-2.5 pb-1 pt-5 text-micro font-medium uppercase tracking-wide text-ink-3">{t("Tes apps")}</p>
            {mine.map((c) => (
              <button key={c.id} onClick={() => { setShelf("apps"); setOpenId(c.id); }} className="flex h-9 w-full items-center gap-2.5 rounded-[10px] px-2.5 text-left text-caption text-muted-foreground transition-colors hover:bg-accent/60 hover:text-foreground">
                <ConnectorLogo id={c.catalog} size={20} />
                <span className="min-w-0 flex-1 truncate">{t(c.name)}</span>
                {c.expired && <span className="size-1.5 rounded-full bg-warning" aria-label={t("Accès expiré : reconnecte-toi.")} />}
              </button>
            ))}
          </>
        )}
      </aside>

      <div className="min-w-0 flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-[960px] px-8 pb-12 pt-10 max-sm:px-4 max-sm:pt-5">
          {SHELVES.length > 1 && (
            <div className="mb-5 flex gap-1.5 overflow-x-auto md:hidden">
              {SHELVES.map((s) => (
                <button key={s.id} onClick={() => setShelf(s.id)} className={cn("flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3 text-caption font-medium", shelf === s.id ? "bg-foreground text-background" : "bg-accent text-muted-foreground")}>
                  <s.icon size={14} /> {s.label}
                </button>
              ))}
            </div>
          )}
          {shelf === "poks" ? (
            <Shop bare onInstalled={onInstalled} />
          ) : shelf === "mini-apps" ? (
            <MiniAppShop mine={miniApps} onOpen={onOpenApp} onChange={onChange} />
          ) : (
            <Connectors agents={agents} computers={computers} email={email} onAsk={onAsk} onAllow={onAllow} market={{ tab, openId, onOpen: setOpenId, onList: setMine, onTab: (id) => setShelf(id === "services" ? "apps" : id) }} />
          )}
        </div>
      </div>
    </div>
  );
}
