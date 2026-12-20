"use client";

import { useCallback, useEffect, useState } from "react";
import { BadgeCheck, CloudOff, LayoutGrid, Play, Search, ShieldAlert, Upload } from "lucide-react";
import { MiniAppIcon } from "@/components/agents/mini-app-cards";
import { MarketHead } from "@/components/app/market-head";
import { Findings, TryApp, useImport, weight } from "@/components/app/pokapp";
import { Button, Spinner } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { useToast } from "@/components/ui/feedback";
import { Modal, ModalHeader } from "@/components/ui/modal";
import { api } from "@/lib/client";
import { ago } from "@/lib/format";
import { glyphOf } from "@/lib/mini-apps";
import { CATEGORIES } from "@/lib/pokapp";
import { cn } from "@/lib/utils";
import { t } from "@/lib/i18n";

const CATEGORY: Record<string, string> = { health: t("Santé"), focus: t("Travail"), home: t("Maison"), money: t("Argent"), learning: t("Apprendre"), games: t("Jeux"), tools: t("Outils") };
const fold = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
const tint = (icon: string) => glyphOf(icon)?.color ?? "var(--muted-foreground)";

// Les copies de cette app qu'on a déjà, venues de ce catalogue. Celle qui n'a pas été changée ici se met à jour sur place.
const copiesOf = (id: string, shop: string, mine: any[]) => mine.filter((a) => a.origin?.from === "shop" && a.origin.shop === shop && a.origin.id === id);

// Le rayon « Mini-apps » du Marketplace. Une app du catalogue tourne dans la même cage que les autres : en venir ne donne aucun droit.
export function MiniAppShop({ mine, onOpen, onChange }: { mine: any[]; onOpen: (id: string) => void; onChange: () => Promise<void> }) {
  const [list, setList] = useState<any>(null);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const added = useCallback(async (id: string) => { await onChange(); onOpen(id); }, [onChange, onOpen]);
  const { drop, dialogs, pick } = useImport(added);

  const load = useCallback(() => {
    setError("");
    api("mini-apps/shop").then(setList, (e) => setError(e.message));
  }, []);
  useEffect(load, [load]);

  const words = fold(query).split(/\s+/).filter(Boolean);
  const shown = list?.apps.filter((a) => (!category || a.category === category) && words.every((w) => fold(`${a.name} ${a.description} ${a.author} ${CATEGORY[a.category]}`).includes(w))) ?? [];
  const there = CATEGORIES.filter((c) => list?.apps.some((a) => a.category === c));
  return (
    <div {...drop} className="min-h-[60dvh]">
      <MarketHead
        title={t("Mini-apps")}
        subtitle={t("Des petites apps faites par d’autres. Chacune tourne enfermée : sans Internet, sans accès à ton compte ni à tes autres apps.")}
        action={<Button onClick={pick} className="max-sm:hidden"><Upload size={15} /> {t("Importer un .pokapp")}</Button>}
      />
      {error && <EmptyState icon={CloudOff} title={error} action={<span className="flex flex-wrap justify-center gap-2"><Button onClick={load}>{t("Réessayer")}</Button><Button onClick={pick}><Upload size={15} /> {t("Importer un .pokapp")}</Button></span>} />}
      {!list && !error && <div className="grid h-40 place-items-center"><Spinner size={22} /></div>}
      {list && !error && (
        <>
          {list.signer !== "official" && (
            <p className="mb-5 flex gap-2.5 rounded-card border border-warning/30 px-4 py-3 text-ui">
              <ShieldAlert size={18} className="mt-0.5 shrink-0 text-warning" />
              <span><strong>{t("Ce n’est pas le catalogue d’Open-Pokko.")}</strong> {list.signer ? t("Il vient de {0}, choisi et signé par l’administrateur de ce serveur.", list.host) : t("Il vient de {0}, choisi par l’administrateur de ce serveur. Rien ne prouve qui l’a publié.", list.host)}</span>
            </p>
          )}
          {list.offline && <p role="status" className="mb-5 flex items-center gap-2.5 text-caption text-warning"><CloudOff size={15} /> {t("Catalogue injoignable. Celui-ci a été reçu {0}. Tes apps installées marchent toujours.", ago(list.at))}</p>}
          {list.apps.length > 0 && (
            <div className="mb-6 flex flex-col gap-3">
              <label className="relative">
                <Search size={16} aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-3" />
                <input type="search" className="field w-full pl-9" aria-label={t("Chercher une mini-app")} placeholder={t("Chercher une mini-app")} value={query} onChange={(e) => setQuery(e.target.value)} />
              </label>
              <div role="group" aria-label={t("Catégories")} className="flex gap-1.5 overflow-x-auto pb-1 [scrollbar-width:none]">
                {["", ...there].map((c) => (
                  <button key={c} type="button" aria-pressed={category === c} onClick={() => setCategory(c)} className={cn("h-8 shrink-0 rounded-full px-3 text-caption font-medium transition-colors pointer-coarse:h-9", category === c ? "bg-foreground text-background" : "bg-accent text-muted-foreground hover:text-foreground")}>{c ? CATEGORY[c] : t("Tout")}</button>
                ))}
              </div>
            </div>
          )}
          {!shown.length && <EmptyState icon={LayoutGrid} title={list.apps.length ? t("Aucune app trouvée") : t("Le catalogue est vide pour l’instant.")} />}
          <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {shown.map((app, i) => <Card key={app.id} app={app} at={i} copies={copiesOf(app.id, list.shop, mine)} onClick={() => setOpen(app.id)} />)}
          </ul>
        </>
      )}
      {open && <Detail key={open} id={open} copies={copiesOf(open, list.shop, mine)} official={list.signer === "official"} onOpen={onOpen} onChange={onChange} onClose={() => setOpen(null)} />}
      {dialogs}
    </div>
  );
}

const Reviewed = () => <span className="flex shrink-0 items-center gap-1 text-micro font-medium text-muted-foreground" title={t("Un humain de l’équipe Open-Pokko a lu son code")}><BadgeCheck size={13} /> {t("Relue")}</span>;

// La capture dans le thème de l'écran : la première en clair, la seconde en sombre.
function Shot({ app, className }: { app: any; className?: string }) {
  const shot = (n: number, when: string) => app.shots[n] !== undefined && <img src={`/api/mini-apps/shop/${app.id}/shot/${app.shots[n]}`} alt="" loading="lazy" className={cn(className, when)} />;
  return <>{shot(0, app.shots.length > 1 ? "dark:hidden" : "")}{shot(1, "hidden dark:block")}</>;
}

function Card({ app, at, copies, onClick }: { app: any; at: number; copies: any[]; onClick: () => void }) {
  const update = copies.some((a) => a.release && a.release < app.release);
  return (
    <li className="animate-page" style={{ animationDelay: `${at * 40}ms` }}>
      <button type="button" onClick={onClick} className="group flex h-full w-full flex-col overflow-hidden rounded-[20px] bg-surface text-left ring-1 ring-border transition-[box-shadow,transform] duration-200 hover:-translate-y-0.5 hover:ring-border-strong active:scale-[0.99]">
        <span aria-hidden className="flex h-44 w-full justify-center overflow-hidden pt-6" style={{ background: `color-mix(in oklab, ${tint(app.icon)} 16%, var(--muted))` }}>
          <Shot app={app} className="h-fit w-[58%] rounded-t-[18px] shadow-raised transition-transform duration-300 ease-[var(--ease-out)] group-hover:-translate-y-1.5" />
        </span>
        <span className="flex w-full flex-1 gap-3 p-4">
          <MiniAppIcon icon={app.icon} size={44} />
          <span className="min-w-0 flex-1">
            <span className="flex items-baseline gap-2"><span className="min-w-0 flex-1 truncate text-title font-semibold">{app.name}</span>{update ? <span className="shrink-0 text-micro font-medium text-success">{t("Mise à jour")}</span> : copies.length > 0 ? <span className="shrink-0 text-micro text-ink-3">{t("Installée")}</span> : app.reviewed && <Reviewed />}</span>
            <span className="mt-0.5 line-clamp-2 text-caption text-muted-foreground">{app.description}</span>
          </span>
        </span>
      </button>
    </li>
  );
}

function Detail({ id, copies, official, onOpen, onChange, onClose }: { id: string; copies: any[]; official: boolean; onOpen: (id: string) => void; onChange: () => Promise<void>; onClose: () => void }) {
  const [app, setApp] = useState<any>(null);
  const [error, setError] = useState("");
  const [trying, setTrying] = useState(false);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  useEffect(() => {
    api(`mini-apps/shop/${id}`).then(setApp, (e) => setError(e.message));
  }, [id]);

  // Celle qu'on peut mettre à jour sur place ; sinon celle qu'on a déjà.
  const old = app && copies.find((a) => a.release && a.release < app.release);
  const have = copies.find((a) => a.release) ?? copies[0];
  const changed = !old && have && !have.release && app && app.release > have.origin.release;
  async function install(into?: any) {
    setBusy(true);
    try {
      const done = await api(`mini-apps/shop/${id}`, "POST", { into: into?.id });
      await onChange();
      toast(into ? t("« {0} » est à jour", into.name) : t("« {0} » est dans tes mini-apps", app.name), { detail: into ? t("Tes données n’ont pas bougé. Tu peux revenir à la version d’avant.") : undefined });
      onOpen(done.id);
    } catch (e) {
      setTrying(false);
      setError(e.message);
      setBusy(false);
    }
  }
  const main = !app ? null : old ? (
    <Button variant="primary" busy={busy} onClick={() => install(old)}>{t("Mettre à jour")}</Button>
  ) : have && !changed ? (
    <Button variant="primary" onClick={() => onOpen(have.id)}><Play size={14} /> {t("Ouvrir")}</Button>
  ) : (
    <Button variant="primary" busy={busy} disabled={app.blocked} onClick={() => install()}>{changed ? t("Installer à côté") : t("Installer")}</Button>
  );
  const facts = app && [
    [t("Auteur"), app.author || t("sans auteur")],
    [t("Version"), app.release],
    [t("Taille"), weight(app.bytes)],
    [t("Catégorie"), CATEGORY[app.category]],
  ];
  return (
    <Modal label={app?.name ?? t("Mini-app")} onClose={onClose} dismissable={!busy} className="max-w-[640px] max-sm:pt-[var(--safe-top)]">
      <ModalHeader title="" onClose={busy ? undefined : onClose} className="absolute right-0 top-0 z-10 max-sm:top-[var(--safe-top)]" />
      <div className="max-h-[92dvh] overflow-y-auto p-6 max-sm:max-h-full max-sm:p-4">
        {!app && !error && <div className="grid h-60 place-items-center"><Spinner size={22} /></div>}
        {error && <p role="alert" className={cn("flex gap-2.5 pr-10 text-destructive", app && "mb-4")}><ShieldAlert size={18} className="mt-0.5 shrink-0" /> {error}</p>}
        {app && (
          <div className="flex flex-col gap-5">
            <div className="flex items-center gap-4 pr-10">
              <MiniAppIcon icon={app.icon} size={76} />
              <div className="min-w-0">
                <h2 className="text-page font-semibold [overflow-wrap:anywhere]">{app.name}</h2>
                <p className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-caption text-ink-3">{app.author && <span>{t("par {0}", app.author)}</span>}{app.reviewed ? <Reviewed /> : <span>{official ? t("Pas encore relue") : t("Catalogue non officiel")}</span>}</p>
              </div>
            </div>
            <p className="text-ui [overflow-wrap:anywhere]">{app.description}</p>
            <div className="flex flex-wrap items-center gap-2">{main}{!app.blocked && <Button onClick={() => setTrying(true)}>{t("Essayer")}</Button>}<span className="text-caption text-ink-3">{old ? t("Tes données restent.") : changed ? t("Tu as changé la tienne : elle ne bouge pas.") : ""}</span></div>
            <Findings findings={app.findings} blocked={app.blocked} />
            {app.changes && (old || changed) && <p className="rounded-card bg-muted px-4 py-3 text-ui"><strong className="block text-caption text-muted-foreground">{t("Ce qui change")}</strong>{app.changes}</p>}
            {app.shots.length > 0 && (
              <div className="flex justify-center overflow-hidden rounded-[20px] px-4 pt-8 max-sm:pt-6" style={{ background: `color-mix(in oklab, ${tint(app.icon)} 16%, var(--muted))` }}>
                <Shot app={app} className="-mb-24 h-fit w-[min(300px,78%)] rounded-t-[26px] shadow-raised" />
              </div>
            )}
            <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-card border border-border bg-border sm:grid-cols-4">
              {facts.map(([name, value]) => <div key={name} className="bg-background px-3.5 py-2.5"><dt className="text-micro text-ink-3">{name}</dt><dd className="truncate text-ui font-medium">{value}</dd></div>)}
            </dl>
          </div>
        )}
      </div>
      {trying && <TryApp app={app} action={main} onClose={() => setTrying(false)} />}
    </Modal>
  );
}
