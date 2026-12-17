"use client";

import { useEffect, useState } from "react";
import { BadgeCheck, ShieldAlert, Store, TriangleAlert } from "lucide-react";
import { AgentAvatar } from "@/components/agents/agent-avatar";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/feedback";
import { Modal, ModalHeader } from "@/components/ui/modal";
import { EmptyState } from "@/components/ui/empty-state";
import { Page } from "@/components/ui/page";
import { MarketHead } from "@/components/app/market-head";
import { api } from "@/lib/client";
import { cn } from "@/lib/utils";
import { fromServer, t } from "@/lib/i18n";

const CARD = "rounded-card border border-border";

// « Instructions : parle d'argent » : l'endroit, puis la raison.
const whyOf = (f: { why: string }) => f.why.split(" : ").map(fromServer).join(t(" : "));

function Bare({ title, subtitle, children }: { wide?: boolean; title: React.ReactNode; subtitle: React.ReactNode; children: React.ReactNode }) {
  return (
    <>
      <MarketHead title={title} subtitle={subtitle} />
      {children}
    </>
  );
}

// Le Shop : des Poks faits par d'autres, à installer en un clic. Ils arrivent en mode prudent.
export function Shop({ onInstalled, bare }: { onInstalled: (agentId: string) => Promise<void> | void; bare?: boolean }) {
  const [poks, setPoks] = useState<any[] | null>(null);
  const [error, setError] = useState("");
  const [open, setOpen] = useState<string | null>(null);

  useEffect(() => {
    api("shop").then((r) => setPoks(r.poks), (e) => setError(e.message));
  }, []);

  const Shell = bare ? Bare : Page;
  return (
    <Shell
      wide
      title={bare ? t("Poks") : t("Shop")}
      subtitle={<span className="block max-w-2xl">{t("Des Poks faits par d’autres. Chacun arrive en")} <strong className="font-medium text-foreground">{t("mode prudent")}</strong>{t(" : sans accès à tes services, à Internet ni à tes autres Poks, tant que tu ne lui fais pas confiance.")}</span>}
    >
        {error && <p role="alert" className="rounded-card border border-destructive/30 px-4 py-3 text-destructive">{error}</p>}
        {!poks && !error && <p className="text-muted-foreground">{t("Chargement…")}</p>}
        {poks && !poks.length && <EmptyState icon={Store} title={t("Le catalogue est vide pour l’instant.")} />}
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {poks?.map((p) => (
            <li key={p.id} className={cn(CARD, "flex flex-col gap-3 p-4 transition-colors hover:border-border-strong")}>
              <div className="flex items-center gap-3">
                {p.look ? <AgentAvatar agent={{ ...p.look, paused: false, offline: null }} size={44} /> : <span className="grid size-11 shrink-0 place-items-center rounded-control bg-muted text-ink-3"><Store size={20} /></span>}
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-title font-semibold">{p.name}</span>
                  <span className="block truncate text-caption text-muted-foreground">{t("par")} {p.author}</span>
                </span>
                {p.reviewed && (
                  <span className="flex shrink-0 items-center gap-1 text-caption text-muted-foreground" title={t("Relu par l’équipe Open-Pokko avant d’entrer au catalogue")}>
                    <BadgeCheck size={14} /> {t("Relu")}
                  </span>
                )}
              </div>
              <p className="flex-1 text-ui text-muted-foreground">{p.description}</p>
              {p.needs.length > 0 && <p className="text-caption text-muted-foreground">{t("Pour en profiter :")} {p.needs.join(", ")}</p>}
              <Button size="sm" className="self-start" onClick={() => setOpen(p.id)}>{t("Voir")}</Button>
            </li>
          ))}
        </ul>
      {open && <Detail id={open} onClose={() => setOpen(null)} onInstalled={async (id) => { setOpen(null); await onInstalled(id); }} />}
    </Shell>
  );
}

function Detail({ id, onClose, onInstalled }: { id: string; onClose: () => void; onInstalled: (agentId: string) => Promise<void> | void }) {
  const [info, setInfo] = useState<any>(null);
  const [error, setError] = useState("");
  const [chosen, setChosen] = useState<number[]>([]);
  const [busy, setBusy] = useState(false);
  const toast = useToast();

  useEffect(() => {
    api(`shop/${id}`).then(setInfo, (e) => setError(e.message));
  }, [id]);

  async function install() {
    setBusy(true);
    try {
      const done = await api(`shop/${id}`, "POST", { missions: chosen });
      toast(t("{0} est installé", done.name), { detail: done.missions ? t("{0} mission(s) programmée(s). Il est en mode prudent.", done.missions) : t("Il est en mode prudent.") });
      await onInstalled(done.id);
    } catch (e) {
      setError(e.message);
      setBusy(false);
    }
  }

  const blocks = info?.findings.filter((f) => f.level === "block") ?? [];
  const warns = info?.findings.filter((f) => f.level === "warn") ?? [];
  return (
    <Modal label={info?.entry.name ?? t("Pok du Shop")} onClose={onClose} dismissable={!busy} className="max-w-[620px]">
      <ModalHeader title={info?.entry.name ?? t("Pok du Shop")} onClose={busy ? undefined : onClose} />
      <div className="flex max-h-[calc(92dvh-72px)] flex-col gap-4 overflow-y-auto px-6 pb-6 pt-2 max-sm:px-4">
        {!info && !error && <p className="text-muted-foreground">{t("Vérification du fichier…")}</p>}
        {error && <p role="alert" className="text-destructive [overflow-wrap:anywhere]">{error}</p>}
        {info && (
          <>
            <div className="flex items-center gap-4">
              <AgentAvatar agent={{ ...info.look, paused: false, offline: null }} size={64} />
              <p className="text-muted-foreground">{info.entry.description}<span className="mt-1 block text-caption">{t("par")} {info.entry.author}{info.entry.reviewed ? t(" · relu par l’équipe Open-Pokko") : t(" · pas encore relu")}</span></p>
            </div>

            {blocks.length > 0 && (
              <div role="alert" className="rounded-card border border-destructive/30 p-4">
                <p className="flex items-center gap-2 font-semibold text-destructive"><ShieldAlert size={18} /> {t("Je ne l’installe pas")}</p>
                {blocks.map((f, i) => <p key={i} className="mt-2 text-ui"><strong>{whyOf(f)}</strong><span className="block text-caption text-muted-foreground [overflow-wrap:anywhere]">« {f.excerpt} »</span></p>)}
              </div>
            )}
            {warns.length > 0 && (
              <div className="rounded-card border border-warning/30 p-4">
                <p className="flex items-center gap-2 font-semibold text-warning"><TriangleAlert size={18} /> {t("À regarder avant d’installer")}</p>
                {warns.map((f, i) => <p key={i} className="mt-2 text-ui"><strong>{whyOf(f)}</strong><span className="block text-caption text-muted-foreground [overflow-wrap:anywhere]">« {f.excerpt} »</span></p>)}
              </div>
            )}

            <section>
              <h3 className="text-ui font-semibold">{t("Ce qu’on lui a dit (ses instructions)")}</h3>
              <p className="mt-1 max-h-48 overflow-y-auto whitespace-pre-wrap rounded-card border border-border p-3 text-ui [overflow-wrap:anywhere]">{info.prompt}</p>
            </section>

            {info.missions.length > 0 && (
              <section>
                <h3 className="text-ui font-semibold">{t("Missions proposées")}</h3>
                <p className="text-caption text-muted-foreground">{t("Coche celles que tu veux. Il les fera tout seul à l’heure dite.")}</p>
                <ul className="mt-2 flex flex-col gap-2">
                  {info.missions.map((m, i) => (
                    <li key={i}>
                      <label className="flex cursor-pointer items-start gap-3 rounded-card border border-border p-3 hover:bg-accent/40">
                        <input type="checkbox" className="mt-1" checked={chosen.includes(i)} onChange={(e) => setChosen((c) => (e.target.checked ? [...c, i] : c.filter((x) => x !== i)))} />
                        <span className="min-w-0 text-ui"><strong>{m.title}</strong> · {fromServer(m.when)}<span className="block text-caption text-muted-foreground [overflow-wrap:anywhere]">{m.task}</span></span>
                      </label>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            <p className="rounded-card bg-accent/50 px-4 py-3 text-caption text-muted-foreground">
              {t("Il arrive en")} <strong>{t("mode prudent")}</strong>{t(" : il ne voit ni tes connecteurs, ni Internet, ni tes autres Poks. Tu pourras lui faire confiance plus tard, dans ses réglages.")}
            </p>
            <div className="flex justify-end gap-3">
              <Button onClick={onClose} disabled={busy}>{t("Annuler")}</Button>
              <Button variant="primary" busy={busy} disabled={info.blocked} onClick={install}>{t("Installer")}</Button>
            </div>
          </>
        )}
      </div>
    </Modal>
  );
}
