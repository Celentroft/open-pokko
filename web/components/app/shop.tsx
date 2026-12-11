"use client";

import { useEffect, useState } from "react";
import { BadgeCheck, ShieldAlert, TriangleAlert } from "lucide-react";
import { AgentAvatar } from "@/components/agents/agent-avatar";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/feedback";
import { Modal, ModalHeader } from "@/components/ui/modal";
import { api } from "@/lib/client";
import { cn } from "@/lib/utils";
import { t } from "@/lib/i18n";

const CARD = "rounded-[26px] border-2 border-border bg-surface shadow-[0_6px_0_var(--edge)]";

// Le Shop : des Poks faits par d'autres, à installer en un clic. Ils arrivent en mode prudent.
export function Shop({ onInstalled }: { onInstalled: (agentId: string) => Promise<void> | void }) {
  const [poks, setPoks] = useState<any[] | null>(null);
  const [error, setError] = useState("");
  const [open, setOpen] = useState<string | null>(null);

  useEffect(() => {
    api("shop").then((r) => setPoks(r.poks), (e) => setError(e.message));
  }, []);

  return (
    <div className="animate-page h-full overflow-y-auto">
      <div className="mx-auto flex max-w-[960px] flex-col gap-5 px-4 pb-10 pt-4 sm:px-6">
        <div>
          <h1 className="text-[30px] font-bold leading-tight sm:text-[36px]">{t("Le Shop")}</h1>
          <p className="mt-1 text-muted-foreground">{t("Des Poks faits par d’autres. Chacun arrive en")} <strong>{t("mode prudent")}</strong> {t(": sans accès à tes services, à Internet ni à tes autres Poks, tant que tu ne lui fais pas confiance.")}</p>
        </div>
        {error && <p role="alert" className="rounded-card border-2 border-destructive/40 px-4 py-3 text-destructive">{error}</p>}
        {!poks && !error && <p className="text-muted-foreground">{t("Chargement…")}</p>}
        {poks && !poks.length && <p className="text-muted-foreground">{t("Le catalogue est vide pour l’instant.")}</p>}
        <ul className="grid gap-4 sm:grid-cols-2">
          {poks?.map((p) => (
            <li key={p.id} className={cn(CARD, "flex flex-col gap-3 p-5")}>
              <div className="flex items-start justify-between gap-3">
                <span className="min-w-0">
                  <span className="block truncate text-[19px] font-semibold leading-6">{p.name}</span>
                  <span className="block truncate text-caption text-muted-foreground">{t("par")} {p.author}</span>
                </span>
                {p.reviewed && (
                  <span className="flex shrink-0 items-center gap-1 rounded-full bg-[#5FD6A0]/15 px-2.5 py-1 text-caption font-semibold text-[#5FD6A0]" title={t("Relu par l’équipe Open-Pokko avant d’entrer au catalogue")}>
                    <BadgeCheck size={14} /> {t("Relu")}
                  </span>
                )}
              </div>
              <p className="flex-1 text-ui text-muted-foreground">{p.description}</p>
              {p.needs.length > 0 && <p className="text-caption text-muted-foreground">{t("Pour en profiter :")} {p.needs.join(", ")}</p>}
              <Button onClick={() => setOpen(p.id)}>{t("Voir")}</Button>
            </li>
          ))}
        </ul>
      </div>
      {open && <Detail id={open} onClose={() => setOpen(null)} onInstalled={async (id) => { setOpen(null); await onInstalled(id); }} />}
    </div>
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
              <div role="alert" className="rounded-card border-2 border-destructive/50 bg-destructive/10 p-4">
                <p className="flex items-center gap-2 font-semibold text-destructive"><ShieldAlert size={18} /> {t("Je ne l’installe pas")}</p>
                {blocks.map((f, i) => <p key={i} className="mt-2 text-ui"><strong>{f.why}</strong><span className="block text-caption text-muted-foreground [overflow-wrap:anywhere]">« {f.excerpt} »</span></p>)}
              </div>
            )}
            {warns.length > 0 && (
              <div className="rounded-card border-2 border-warning/40 bg-warning-tint p-4">
                <p className="flex items-center gap-2 font-semibold text-warning"><TriangleAlert size={18} /> {t("À regarder avant d’installer")}</p>
                {warns.map((f, i) => <p key={i} className="mt-2 text-ui"><strong>{f.why}</strong><span className="block text-caption text-muted-foreground [overflow-wrap:anywhere]">« {f.excerpt} »</span></p>)}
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
                        <span className="min-w-0 text-ui"><strong>{m.title}</strong> · {m.when}<span className="block text-caption text-muted-foreground [overflow-wrap:anywhere]">{m.task}</span></span>
                      </label>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            <p className="rounded-card bg-accent/50 px-4 py-3 text-caption text-muted-foreground">
              {t("Il arrive en")} <strong>{t("mode prudent")}</strong> {t(": il ne voit ni tes connecteurs, ni Internet, ni tes autres Poks. Tu pourras lui faire confiance plus tard, dans ses réglages.")}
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
