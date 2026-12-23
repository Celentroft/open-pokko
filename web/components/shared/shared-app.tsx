"use client";

import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import { Check, CloudOff, Link2Off, LoaderCircle } from "lucide-react";
import { Cage } from "@/components/agents/cage";
import { MiniAppIcon } from "@/components/agents/mini-app-cards";
import { Button, Spinner } from "@/components/ui/button";
import { api } from "@/lib/client";
import { AppData, type Values } from "@/lib/mini-apps";
import { fromServer, t } from "@/lib/i18n";
import { cn } from "@/lib/utils";

// Une mini-app ouverte par son lien de partage, par quelqu'un qui n'a pas de compte. Même cage et même enregistrement que chez
// son propriétaire (components/app/mini-app.tsx), sans rien d'autre : ni le compte, ni les Poks, ni les versions.
// Ce que l'autre écrit arrive en regardant toutes les cinq secondes le compteur de l'app (api/shared/[token]?peek).

type Shared = { name: string; icon: string; color: string; html: string; version: number; rev: number; data: Values };
const KEY = "pokko-shared-";
const LOOK_EVERY = 5000;

const draftOf = (token: string) => {
  try {
    return JSON.parse(localStorage.getItem(KEY + token) ?? "null");
  } catch {
    return null;
  }
};

export function SharedApp() {
  const [token] = useState(() => decodeURIComponent(location.pathname.split("/").filter(Boolean)[1] ?? ""));
  const [page, setPage] = useState<Shared | null>(null);
  const [link, setLink] = useState<AppData | null>(null);
  const [error, setError] = useState<{ message: string; gone: boolean } | null>(null);
  const [run, restart] = useReducer((n: number) => n + 1, 0);
  const [, redraw] = useReducer((n: number) => n + 1, 0);
  const [seen, setSeen] = useState<{ version: number; rev: number } | null>(null);
  const typed = useRef(0);
  // Deux personnes dans une app qui écrit dès qu'elle s'ouvre se relanceraient l'une l'autre sans fin (voir mini-app.tsx).
  const pause = useRef({ until: 0, next: 10_000 });
  const live = useRef<AppData | null>(null);
  live.current = link;

  const load = useCallback(async () => {
    try {
      const app: Shared = await api(`shared/${encodeURIComponent(token)}`);
      let next = live.current;
      if (next) next.take(app.rev, app.data);
      else {
        next = new AppData(
          app.rev,
          app.data,
          {
            send: (base, changes, closing) => api(`shared/${encodeURIComponent(token)}`, "POST", { base, changes }, { closing }),
            draft: (draft) => {
              try {
                if (draft) localStorage.setItem(KEY + token, JSON.stringify(draft));
                else localStorage.removeItem(KEY + token);
              } catch {}
            },
            changed: redraw,
            fresh: restart,
          },
          draftOf(token),
        );
      }
      document.title = app.name;
      setLink(next);
      setPage(app);
      setSeen({ version: app.version, rev: app.rev });
      setError(null);
      return true;
    } catch (e) {
      setError({ message: e.message, gone: e.status === 404 });
      return false;
    }
  }, [token]);

  useEffect(() => {
    void load();
    const leave = () => document.hidden && live.current?.close();
    const closing = () => live.current?.close();
    document.addEventListener("visibilitychange", leave);
    window.addEventListener("pagehide", closing);
    return () => {
      document.removeEventListener("visibilitychange", leave);
      window.removeEventListener("pagehide", closing);
    };
  }, [load]);

  // Ce que l'autre a écrit, ou une nouvelle version de l'app : on regarde le compteur tant que la page est visible.
  useEffect(() => {
    if (!page) return;
    const look = async () => {
      if (document.hidden) return;
      try {
        const response = await fetch(`/api/shared/${encodeURIComponent(token)}?peek`, { cache: "no-cache" });
        if (response.status === 404) return setError({ message: t("Ce lien ne marche plus. Demande-en un nouveau à la personne qui te l’a envoyé."), gone: true });
        if (response.ok) setSeen(await response.json());
      } catch {} // hors ligne : on regardera la prochaine fois
    };
    const timer = setInterval(look, LOOK_EVERY);
    document.addEventListener("visibilitychange", look);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", look);
    };
  }, [page, token]);

  const newer = !!page && !!seen && seen.version !== page.version;
  const stale = newer || (!!link?.idle && !!seen && seen.rev > link.rev);
  const wait = Date.now() - typed.current < 60_000 || (!newer && Date.now() < pause.current.until);
  const refresh = useCallback(async () => {
    typed.current = 0;
    pause.current = { until: Date.now() + pause.current.next, next: pause.current.next * 2 };
    await load();
  }, [load]);
  useEffect(() => {
    if (stale && !wait) void refresh();
  }, [stale, wait, refresh]);

  const state = link?.state;
  const saved = state === "saved" && !!page && link!.rev > page.rev;

  if (error?.gone)
    return (
      <Center>
        <Link2Off size={28} strokeWidth={1.5} className="text-ink-3" aria-hidden />
        <p className="mt-3 text-ui text-muted-foreground">{t("Ce lien ne marche plus. Demande-en un nouveau à la personne qui te l’a envoyé.")}</p>
      </Center>
    );

  return (
    <div className="flex h-dvh flex-col bg-background">
      <header className="flex h-13 shrink-0 items-center gap-2 border-b border-border px-3 pt-[var(--safe-top)]">
        {page && <MiniAppIcon icon={page.icon} color={page.color || undefined} size={28} />}
        <h1 className="min-w-0 truncate text-ui font-semibold">{page?.name}</h1>
        <span role="status" className="ml-1 flex shrink-0 items-center gap-1 text-caption text-ink-3">
          {state === "saving" && <><LoaderCircle size={14} className="animate-spin" /> <span className="max-sm:sr-only">{t("Enregistrement…")}</span></>}
          {saved && <><Check size={14} className="text-success" /> <span className="max-sm:sr-only">{t("Enregistré")}</span></>}
          {(state === "offline" || state === "refused") && <><CloudOff size={14} className="text-warning" /> <span className="max-sm:sr-only">{t("Pas enregistré")}</span></>}
        </span>
      </header>

      {state === "offline" && <Strip tone="warning">{t("Pas encore enregistré, le serveur ne répond pas. C’est gardé sur cet appareil, et on réessaie tout seul.")}</Strip>}
      {state === "refused" && <Strip tone="danger">{t("Pas enregistré.")} {fromServer(link!.error)}</Strip>}
      {state === "clash" && (
        <Strip tone="warning" action={<><Button size="sm" onClick={() => link!.choose(false)}>{t("La sienne")}</Button><Button size="sm" variant="primary" onClick={() => link!.choose(true)}>{t("La mienne")}</Button></>}>
          {t("Quelqu’un d’autre a changé la même chose en même temps. On garde quelle version ?")}
        </Strip>
      )}
      {stale && wait && <Strip action={<Button size="sm" onClick={refresh}>{t("Actualiser")}</Button>}>{newer ? t("Une nouvelle version est prête.") : t("Quelqu’un d’autre a changé les données.")}</Strip>}

      {page && link ? (
        <Cage
          focus
          key={`${page.version}-${run}`}
          id={`shared-${token}`}
          html={page.html}
          title={page.name}
          values={() => link.values}
          onSave={(changes) => {
            link.write(changes);
            if (document.hidden) link.close();
          }}
          onTyping={() => (typed.current = Date.now())}
          className="min-h-0 w-full flex-1"
        />
      ) : (
        <div className="grid flex-1 place-items-center p-6 text-center">
          {error ? (
            <div role="alert" className="flex max-w-xs flex-col items-center">
              <CloudOff size={26} strokeWidth={1.5} className="text-ink-3" aria-hidden />
              <p className="mt-3 text-ui text-muted-foreground">{error.message}</p>
              <Button className="mt-4" onClick={load}>{t("Réessayer")}</Button>
            </div>
          ) : (
            <Spinner size={22} />
          )}
        </div>
      )}
      <div aria-hidden className="h-[var(--safe-bottom)] shrink-0" />
    </div>
  );
}

function Center({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid h-dvh place-items-center bg-background p-6 text-center">
      <div role="alert" className="flex max-w-xs flex-col items-center">{children}</div>
    </div>
  );
}

function Strip({ tone, action, children }: { tone?: "warning" | "danger"; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div role={tone ? "alert" : "status"} className={cn("flex shrink-0 flex-wrap items-center gap-x-3 gap-y-2 border-b border-border px-4 py-2 text-caption", tone === "warning" ? "bg-warning-tint text-warning" : tone === "danger" ? "bg-destructive/10 text-destructive" : "bg-muted text-muted-foreground")}>
      <p className="min-w-0 flex-1 basis-52 font-medium">{children}</p>
      {action && <div className="flex shrink-0 gap-2">{action}</div>}
    </div>
  );
}
