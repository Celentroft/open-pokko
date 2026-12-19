"use client";

import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import { Check, ChevronLeft, CloudOff, Ellipsis, History, LoaderCircle, ShieldAlert, WandSparkles } from "lucide-react";
import { Cage } from "@/components/agents/cage";
import { MiniAppIcon } from "@/components/agents/mini-app-cards";
import { AskApp, useManage } from "@/components/app/mini-apps";
import { Button, Spinner } from "@/components/ui/button";
import { useToast } from "@/components/ui/feedback";
import { Menu } from "@/components/ui/menu";
import { Modal, ModalHeader } from "@/components/ui/modal";
import { SwitchRow } from "@/components/ui/switch";
import { Tip } from "@/components/ui/tip";
import { api } from "@/lib/client";
import { ago } from "@/lib/format";
import type { AppData } from "@/lib/mini-apps";
import { connect, forget, watchLinks, type OpenApp } from "@/lib/mini-app-link";
import { cn } from "@/lib/utils";
import { fromServer, t } from "@/lib/i18n";

// Une mini-app ouverte : plein écran, sous notre barre, d'où l'on sort toujours. `app` vient de l'état du compte, relu toutes
// les cinq secondes : c'est lui qui dit qu'une nouvelle version, ou des données d'un autre appareil, sont arrivées.
export function MiniApp({ app, agents, onBack, onAsk, onChange }: { app: any; agents: any[]; onBack: () => void; onAsk: (agent: any, text: string) => void; onChange: () => Promise<void> }) {
  const [page, setPage] = useState<OpenApp | null>(null);
  const [link, setLink] = useState<AppData | null>(null);
  const [error, setError] = useState("");
  const [run, restart] = useReducer((n: number) => n + 1, 0);
  const [, redraw] = useReducer((n: number) => n + 1, 0);
  const [asking, setAsking] = useState(false);
  const [versions, setVersions] = useState(false);
  const typed = useRef(0);
  const asked = useRef(false); // la nouvelle version vient d’un clic : il a déjà sa réponse
  // Deux appareils ouverts sur une app qui écrit dès qu'elle s'ouvre se relanceraient l'un l'autre sans fin : après une relance,
  // on attend de plus en plus longtemps avant la suivante, et la personne peut la demander.
  const pause = useRef({ until: 0, next: 10_000 });
  const toast = useToast();
  const { items, remove, dialog } = useManage(onChange, onBack);
  const [accepted, accept] = useState(false); // retirée du catalogue pour danger, et ouverte quand même
  const [updating, setUpdating] = useState(false);
  // Sa mise à jour, depuis le catalogue. Changée ici, elle n'est jamais écrasée : la nouvelle arrive à côté.
  async function update() {
    setUpdating(true);
    try {
      live.current?.close();
      await api(`mini-apps/shop/${app.origin.id}`, "POST", app.release ? { into: app.id } : {});
      // Demandée : elle s'ouvre tout de suite, même si on vient d'écrire.
      if (app.release) (asked.current = true), (typed.current = 0);
      await onChange();
      toast(app.release ? t("« {0} » est à jour", app.name) : t("La nouvelle version est à côté, dans tes mini-apps"), { detail: app.release ? t("Tes données n’ont pas bougé. Tu peux revenir à la version d’avant.") : undefined });
    } catch (e) {
      toast(t("Mise à jour impossible"), { tone: "error", detail: e.message });
    }
    setUpdating(false);
  }

  const load = useCallback(async () => {
    try {
      const open = await connect(app.id);
      open.link.on.fresh = restart;
      setLink(open.link);
      setPage(open.app);
      setError("");
      return true;
    } catch (e) {
      setError(e.message);
      return false;
    }
  }, [app.id]);
  const live = useRef<AppData | null>(null);
  live.current = link;
  useEffect(() => {
    void load();
    const leave = () => document.hidden && live.current?.close();
    const closing = () => live.current?.close();
    const unwatch = watchLinks(redraw);
    document.addEventListener("visibilitychange", leave);
    window.addEventListener("pagehide", closing);
    return () => {
      document.removeEventListener("visibilitychange", leave);
      window.removeEventListener("pagehide", closing);
      unwatch();
      forget(app.id);
    };
  }, [app.id, load]);

  // Une nouvelle version, ou des données plus récentes : on relance l'app. Sauf si on est en train d'y taper, ou que ça vient d'arriver.
  const newer = !!page && app.version !== page.version;
  const stale = newer || (!!link?.idle && app.rev > link.rev);
  const wait = Date.now() - typed.current < 60_000 || (!newer && Date.now() < pause.current.until);
  const refresh = useCallback(async () => {
    typed.current = 0;
    pause.current = { until: Date.now() + pause.current.next, next: pause.current.next * 2 };
    const rev = live.current?.rev;
    if (!(await load())) return;
    const same = live.current?.rev === rev;
    if (asked.current) return void (asked.current = false);
    toast(newer ? t("Nouvelle version") : t("Données à jour"), { tone: "info", detail: !newer ? t("Elles viennent d’un autre appareil.") : same ? t("Tes données n’ont pas bougé.") : undefined });
  }, [load, newer, toast]);
  useEffect(() => {
    if (stale && !wait) void refresh();
  }, [stale, wait, refresh]);

  const full = useRef(0);
  const state = link?.state;
  const saved = state === "saved" && !!page && link!.rev > page.rev;
  return (
    <div className="animate-page flex h-full flex-col bg-background">
      <header className="flex h-13 shrink-0 items-center gap-1 border-b border-border pl-1.5 pr-2">
        <Button variant="ghost" onClick={onBack} aria-label={t("Retour aux mini-apps")} className="gap-0.5 pl-1.5 pr-2.5 text-foreground"><ChevronLeft size={20} /> <span className="max-sm:hidden">{t("Mini-apps")}</span></Button>
        <MiniAppIcon icon={app.icon} color={app.maker.color} size={28} />
        <h1 className="ml-1.5 min-w-0 truncate text-ui font-semibold">{app.name}</h1>
        <span role="status" className="ml-1.5 flex shrink-0 items-center gap-1 text-caption text-ink-3">
          {state === "saving" && <><LoaderCircle size={14} className="animate-spin" /> <span className="max-sm:sr-only">{t("Enregistrement…")}</span></>}
          {saved && <><Check size={14} className="text-success" /> <span className="max-sm:sr-only">{t("Enregistré")}</span></>}
          {(state === "offline" || state === "refused") && <><CloudOff size={14} className="text-warning" /> <span className="max-sm:sr-only">{t("Pas enregistré")}</span></>}
        </span>
        <span className="flex-1" />
        <Button size="sm" onClick={() => setAsking(true)}><WandSparkles size={14} /> {t("Modifier")}</Button>
        <Menu
          label={app.name}
          items={[{ label: t("Versions"), icon: History, hint: page ? `${page.version}` : undefined, disabled: !page, onSelect: () => setVersions(true) }, ...items(app)]}
          trigger={<Button variant="ghost" icon size="sm" aria-label={t("Options de {0}", app.name)}><Ellipsis size={18} /></Button>}
        />
      </header>

      {state === "offline" && <Strip tone="warning">{t("Pas encore enregistré, le serveur ne répond pas. C’est gardé sur cet appareil, et on réessaie tout seul.")}</Strip>}
      {state === "refused" && <Strip tone="danger">{t("Pas enregistré.")} {fromServer(link!.error)}</Strip>}
      {state === "clash" && (
        <Strip tone="warning" action={<><Button size="sm" onClick={() => link!.choose(false)}>{t("L’autre appareil")}</Button><Button size="sm" variant="primary" onClick={() => link!.choose(true)}>{t("Ce que j’ai ici")}</Button></>}>
          {t("Tu as changé la même chose sur un autre appareil. On garde quoi ?")}
        </Strip>
      )}
      {app.update && (!app.withdrawn || accepted) && (
        <Strip action={<Button size="sm" busy={updating} onClick={update}>{app.release ? t("Mettre à jour") : t("Installer à côté")}</Button>}>
          {app.release ? t("Une mise à jour est prête.") : t("Une nouvelle version est au catalogue. Tu as changé la tienne : elle ne bougera pas.")} {app.update.changes && <span className="font-normal">{app.update.changes}</span>}
        </Strip>
      )}
      {app.withdrawn && accepted && <Strip tone="danger">{t("Cette app a été retirée du catalogue :")} {app.withdrawn}</Strip>}
      {stale && wait && <Strip action={<Button size="sm" onClick={refresh}>{t("Actualiser")}</Button>}>{newer ? t("Une nouvelle version est prête.") : t("Un autre appareil a changé les données.")}</Strip>}

      {app.withdrawn && !accepted ? (
        <div className="grid flex-1 place-items-center overflow-y-auto p-6">
          <div role="alert" className="flex max-w-sm flex-col items-center text-center">
            <ShieldAlert size={30} strokeWidth={1.5} className="text-destructive" aria-hidden />
            <h2 className="mt-3 text-title font-semibold">{t("Cette app a été retirée du catalogue")}</h2>
            <p className="mt-1.5 text-ui">{app.withdrawn}</p>
            <p className="mt-3 text-caption text-muted-foreground">{t("Rien n’est effacé : l’app et tes données sont toujours là. C’est toi qui choisis.")}</p>
            <div className="mt-5 flex flex-wrap justify-center gap-2">
              {app.update && app.release && <Button variant="primary" busy={updating} onClick={update}>{t("Installer la version réparée")}</Button>}
              <Button onClick={() => accept(true)}>{t("L’ouvrir quand même")}</Button>
              <Button variant="danger" onClick={() => void remove(app)}>{t("Supprimer")}</Button>
            </div>
          </div>
        </div>
      ) : page && link ? (
        <Cage
          focus
          key={`${page.version}-${run}`}
          id={app.id}
          html={page.html}
          title={app.name}
          values={() => link.values}
          onSave={(changes) => {
            link.write(changes);
            if (document.hidden) link.close();
          }}
          onFull={() => {
            if (Date.now() - full.current > 10_000) toast(t("Cette app est pleine"), { tone: "error", detail: t("Efface des choses dedans : elle ne peut plus rien noter de nouveau.") });
            full.current = Date.now();
          }}
          onTyping={() => (typed.current = Date.now())}
          className="min-h-0 w-full flex-1"
        />
      ) : (
        <div className="grid flex-1 place-items-center p-6 text-center">
          {error ? (
            <div role="alert" className="flex max-w-xs flex-col items-center">
              <CloudOff size={26} strokeWidth={1.5} className="text-ink-3" aria-hidden />
              <p className="mt-3 text-ui text-muted-foreground">{error}</p>
              <Button className="mt-4" onClick={load}>{t("Réessayer")}</Button>
            </div>
          ) : (
            <Spinner size={22} />
          )}
        </div>
      )}
      {/* Sous la barre d'accueil de l'iPhone. */}
      <div aria-hidden className="h-[var(--safe-bottom)] shrink-0" />

      {asking && <AskApp app={app} agents={agents} onAsk={onAsk} onClose={() => setAsking(false)} />}
      {versions && page && <Versions page={page} onClose={() => setVersions(false)} onChange={onChange} />}
      {dialog}
    </div>
  );
}

function Strip({ tone, action, children }: { tone?: "warning" | "danger"; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div role={tone ? "alert" : "status"} className={cn("flex shrink-0 flex-wrap items-center gap-x-3 gap-y-2 border-b border-border px-4 py-2 text-caption", tone === "warning" ? "bg-warning-tint text-warning" : tone === "danger" ? "bg-destructive/10 text-destructive" : "bg-muted text-muted-foreground")}>
      <p className="min-w-0 flex-1 basis-52 font-medium">{children}</p>
      {action && <span className="flex gap-2 text-foreground">{action}</span>}
    </div>
  );
}

// Les versions gardées. Revenir à l'une d'elles en fait une nouvelle : on peut toujours changer d'avis.
function Versions({ page, onClose, onChange }: { page: OpenApp; onClose: () => void; onChange: () => Promise<void> }) {
  const [picked, setPicked] = useState<number | null>(null);
  const [withData, setWithData] = useState(false);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  async function restore() {
    setBusy(true);
    try {
      await api(`mini-apps/${page.id}`, "PATCH", { restore: picked, data: withData });
      await onChange();
      onClose();
    } catch (e) {
      toast(t("Impossible de revenir à cette version"), { tone: "error", detail: e.message });
      setBusy(false);
    }
  }
  return (
    <Modal label={t("Versions")} onClose={onClose} className="max-w-md max-sm:pt-[var(--safe-top)]">
      <ModalHeader title={t("Versions")} onClose={onClose} />
      <div className="flex flex-col gap-4 px-6 pb-6 max-sm:px-4">
        <p className="text-ui text-muted-foreground">{page.versions.length > 1 ? t("Choisis celle que tu préfères. Rien n’est perdu : tu pourras revenir à celle d’aujourd’hui.") : t("Il n’y en a qu’une pour l’instant. Chaque changement en ajoute une, et tu peux revenir en arrière.")}</p>
        <ul role="radiogroup" aria-label={t("Versions")} className="max-h-[40dvh] divide-y divide-border overflow-y-auto rounded-card border border-border">
          {page.versions.map((v) => {
            const now = v.n === page.version;
            return (
              <li key={v.n}>
                <button type="button" role="radio" aria-checked={picked === v.n} disabled={now} onClick={() => setPicked(v.n)} className="flex w-full items-center gap-3 px-3.5 py-3 text-left enabled:hover:bg-accent/60 aria-checked:bg-accent">
                  <span className={cn("grid size-5 shrink-0 place-items-center rounded-full border", picked === v.n ? "border-foreground bg-foreground text-background" : "border-border-strong")}>{picked === v.n && <Check size={12} strokeWidth={3} />}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-ui font-medium first-letter:uppercase [overflow-wrap:anywhere]">{v.note ? fromServer(v.note) : v.n === 1 ? t("Première version") : t("Nouvelle page")}</span>
                    <span className="block text-caption text-ink-3">{t("Version {0}", v.n)} · {ago(v.at)}</span>
                  </span>
                  {now && <span className="shrink-0 rounded-full bg-accent px-2 py-0.5 text-micro font-medium text-muted-foreground">{t("En ce moment")}</span>}
                </button>
              </li>
            );
          })}
        </ul>
        {picked !== null && (
          <>
            <SwitchRow title={t("Reprendre aussi les données de l’époque")} description={withData ? t("Ce que tu as noté depuis restera dans la version d’aujourd’hui.") : t("Tes données d’aujourd’hui restent.")} checked={withData} onChange={setWithData} />
            <div className="flex justify-end gap-2">
              <Button onClick={onClose}>{t("Annuler")}</Button>
              <Button variant="primary" busy={busy} onClick={restore}>{t("Revenir à cette version")}</Button>
            </div>
          </>
        )}
      </div>
    </Modal>
  );
}
