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
        <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {poks?.map((p, i) => {
            const tint = p.look?.color ?? "var(--muted)";
            return (
              <li key={p.id} className="animate-page" style={{ animationDelay: `${i * 40}ms` }}>
                <button type="button" onClick={() => setOpen(p.id)} className="group flex h-full w-full flex-col overflow-hidden rounded-[18px] bg-surface text-left ring-1 ring-border transition-[box-shadow,transform] duration-200 hover:-translate-y-0.5 hover:ring-border-strong">
                  <span className="relative flex h-24 items-end px-4 pb-0" style={{ background: `radial-gradient(120% 140% at 20% 0%, color-mix(in oklab, ${tint} 38%, transparent), color-mix(in oklab, ${tint} 10%, transparent))` }}>
                    {p.reviewed && (
                      <span className="absolute right-3 top-3 flex items-center gap-1 rounded-full bg-background/70 px-2 py-0.5 text-micro font-medium backdrop-blur" title={t("Relu par l’équipe Open-Pokko avant d’entrer au catalogue")}>
                        <BadgeCheck size={12} /> {t("Relu")}
                      </span>
                    )}
                    <span className="translate-y-1/3 transition-transform duration-300 ease-[var(--ease-out)] group-hover:translate-y-[24%]">
                      {p.look ? <AgentAvatar agent={{ ...p.look, id: p.id, paused: false, offline: null }} size={64} /> : <span className="grid size-16 place-items-center rounded-[18px] bg-muted text-ink-3"><Store size={26} /></span>}
                    </span>
                  </span>
                  <span className="flex flex-1 flex-col gap-2 px-4 pb-4 pt-7">
                    <span className="flex items-baseline gap-2">
                      <span className="truncate text-title font-semibold">{p.name}</span>
                      <span className="truncate text-caption text-ink-3">{t("par")} {p.author}</span>
                    </span>
                    <span className="line-clamp-3 flex-1 text-ui text-muted-foreground">{p.description}</span>
                    {(p.tags?.length > 0 || p.needs.length > 0) && (
                      <span className="mt-1 flex flex-wrap gap-1.5">
                        {p.tags?.map((tag) => <span key={tag} className="rounded-full bg-accent px-2 py-0.5 text-micro text-muted-foreground">{tag}</span>)}
                        {p.needs.map((need) => <span key={need} className="rounded-full px-2 py-0.5 text-micro text-muted-foreground ring-1 ring-border" title={t("Pour en profiter :")}>{need}</span>)}
                      </span>
                    )}
                  </span>
                </button>
              </li>
            );
          })}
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
            <div className="flex items-center gap-4 rounded-[18px] p-4" style={{ background: `radial-gradient(120% 160% at 0% 0%, color-mix(in oklab, ${info.look.color} 34%, transparent), color-mix(in oklab, ${info.look.color} 8%, transparent))` }}>
              <AgentAvatar agent={{ ...info.look, id: info.entry.id, paused: false, offline: null }} size={72} />
              <p className="text-ui">{info.entry.description}<span className="mt-1 block text-caption text-muted-foreground">{t("par")} {info.entry.author}{info.entry.reviewed ? t(" · relu par l’équipe Open-Pokko") : t(" · pas encore relu")}</span></p>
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
