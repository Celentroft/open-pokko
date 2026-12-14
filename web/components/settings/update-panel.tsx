"use client";

import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, Check, CircleCheck, GitCommitHorizontal, Loader2, RefreshCw, RotateCw, Terminal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/feedback";
import { SectionTitle } from "@/components/ui/page";
import { api } from "@/lib/client";
import { ago, plural } from "@/lib/format";
import { cn } from "@/lib/utils";
import { fromServer, t } from "@/lib/i18n";

const STEPS = [
  { id: "fetch", label: t("Récupération du code"), detail: "git pull" },
  { id: "deps", label: t("Dépendances"), detail: t("npm ci, seulement si elles ont changé") },
  { id: "build", label: t("Compilation"), detail: t("next build, à côté de la version en ligne") },
  { id: "start", label: t("Démarrage de la nouvelle version"), detail: t("elle attend son tour, bots en veille") },
  { id: "switch", label: t("Bascule sans coupure"), detail: t("les bots passent à la nouvelle version") },
];

const UNSUPPORTED = {
  dev: {
    title: t("Serveur de développement"),
    body: t("Les mises à jour à chaud sont réservées au serveur de production. Pour héberger Open-Pokko avec ce bouton, lance :"),
    code: "cd web && npm run serve",
  },
  docker: {
    title: t("Image Docker à reconstruire"),
    body: t("Ce conteneur utilise une ancienne image, sans mises à jour à chaud. Reconstruis-la une dernière fois depuis l’hôte :"),
    code: "git pull && docker compose up -d --build",
  },
  manual: {
    title: t("Serveur lancé sans superviseur"),
    body: t("Les mises à jour à chaud passent par le superviseur de Open-Pokko, qui garde le port ouvert pendant la bascule. Relance le serveur avec :"),
    code: "cd web && npm run serve",
  },
};

export function UpdatePanel() {
  const [info, setInfo] = useState(null);
  const [showLog, setShowLog] = useState(false);
  const toast = useToast();
  const built = process.env.NEXT_PUBLIC_COMMIT || "dev";

  const load = useCallback(() => api("update").then(setInfo).catch(() => {}), []);
  useEffect(() => {
    load();
  }, [load]);

  const status = info?.status;
  const running = status?.state === "running" || status?.state === "checking";
  // Pendant une mise à jour, on suit l'avancement ; la bascule elle-même ne coupe pas ces requêtes.
  useEffect(() => {
    if (!running) return;
    const timer = setInterval(load, 1200);
    return () => clearInterval(timer);
  }, [running, load]);

  async function act(action) {
    try {
      setInfo(await api("update", "POST", { action }));
      setTimeout(load, 300);
    } catch (e) {
      toast(t("Action impossible"), { tone: "error", detail: e.message });
    }
  }

  if (!info) return <div className="flex items-center gap-2 text-ui text-muted-foreground"><Loader2 size={16} className="animate-spin" /> {t("Chargement…")}</div>;

  if (!info.supported) {
    const u = UNSUPPORTED[info.reason] ?? UNSUPPORTED.manual;
    return (
      <div className="flex flex-col gap-6">
        <Version commit={built} />
        <div className="rounded-card border border-border p-4">
          <div className="flex items-center gap-2 font-medium"><Terminal size={16} className="text-muted-foreground" /> {u.title}</div>
          <p className="mt-1.5 text-ui text-muted-foreground">{u.body}</p>
          <pre className="mt-3 overflow-x-auto rounded-control bg-muted px-3 py-2 font-mono text-caption">{u.code}</pre>
        </div>
      </div>
    );
  }

  const check = status?.check;
  const current = status?.current ?? built;
  const stale = status?.state === "done" && status.to && status.to !== built;
  const stepIndex = STEPS.findIndex((s) => s.id === status?.step);

  return (
    <div className="flex flex-col gap-8">
      <Version commit={current} branch={check?.branch} />

      {stale && (
        <div className="flex items-center gap-3 rounded-card border border-success/40 bg-success/10 p-4" role="status">
          <CircleCheck size={18} className="shrink-0 text-success" />
          <div className="flex-1">
            <div className="font-medium">{t("Open-Pokko")} {status.to} {t("est en ligne")}</div>
            <div className="text-caption text-muted-foreground">{t("Aucune coupure. Cet onglet utilise encore l’ancienne interface : recharge-le pour en profiter.")}</div>
          </div>
          <Button size="sm" variant="primary" onClick={() => location.reload()}><RotateCw size={14} /> {t("Recharger")}</Button>
        </div>
      )}

      {status?.state === "running" || status?.state === "error" ? (
        <section>
          <SectionTitle>{status.state === "error" ? t("La mise à jour a échoué") : t("Mise à jour en cours")}</SectionTitle>
          <ol className="flex flex-col gap-1">
            {STEPS.map((s, i) => {
              const done = stepIndex > i || (status.state === "error" ? false : stepIndex === -1);
              const now = stepIndex === i;
              const failed = status.state === "error" && now;
              return (
                <li key={s.id} className="flex items-start gap-3 py-1.5">
                  <span className={cn("mt-0.5 grid size-5 place-items-center rounded-full border", done ? "border-success bg-success text-white" : failed ? "border-destructive text-destructive" : now ? "border-brand text-brand" : "border-border text-ink-3")}>
                    {done ? <Check size={12} /> : failed ? <AlertTriangle size={11} /> : now ? <Loader2 size={12} className="animate-spin" /> : <span className="text-micro">{i + 1}</span>}
                  </span>
                  <span className="min-w-0">
                    <span className={cn("block text-ui", now || done ? "font-medium" : "text-muted-foreground")}>{s.label}</span>
                    <span className="block text-caption text-ink-3">{fromServer(s.detail)}</span>
                  </span>
                </li>
              );
            })}
          </ol>
          {status.state === "error" && (
            <div className="mt-3 rounded-card border border-destructive/40 bg-destructive/10 p-3 text-ui">
              {fromServer(status.error)} {t("La version en ligne n’a pas bougé.")}
              <div className="mt-2"><Button size="sm" onClick={() => act("retry")}><RotateCw size={14} /> {t("Réessayer")}</Button></div>
            </div>
          )}
          <button className="mt-3 text-caption text-muted-foreground underline-offset-2 hover:text-foreground hover:underline" onClick={() => setShowLog((v) => !v)}>
            {showLog ? t("Masquer le journal") : t("Voir le journal")}
          </button>
          {showLog && <pre className="mt-2 max-h-64 overflow-auto rounded-control bg-muted px-3 py-2 font-mono text-micro leading-relaxed">{status.log.join("\n") || "…"}</pre>}
        </section>
      ) : (
        <section>
          <SectionTitle
            action={
              <Button size="sm" variant="ghost" busy={status?.state === "checking"} onClick={() => act("check")}>
                <RefreshCw size={14} /> {t("Vérifier")}
              </Button>
            }
          >
            {t("Nouveautés")}
          </SectionTitle>
          {!check ? (
            <p className="text-ui text-muted-foreground">{t("Vérifie s’il y a des nouveautés sur le dépôt.")}</p>
          ) : check.error ? (
            <p className="text-ui text-destructive">{fromServer(check.error)}</p>
          ) : check.behind === 0 ? (
            <p className="flex items-center gap-2 text-ui text-muted-foreground"><CircleCheck size={16} className="text-success" /> {t("Open-Pokko est à jour · vérifié")} {ago(check.at)}</p>
          ) : (
            <>
              <p className="mb-2 text-ui">{plural(check.behind, t("nouveauté"))} {t("sur")} {check.upstream}</p>
              <ul className="divide-y divide-border border-y border-border">
                {check.commits.map((c) => (
                  <li key={c.hash} className="flex items-baseline gap-3 py-2">
                    <span className="font-mono text-micro text-ink-3">{c.hash}</span>
                    <span className="min-w-0 flex-1 text-ui">{c.subject}</span>
                    <span className="shrink-0 text-caption text-ink-3">{ago(c.time)}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
          <div className="mt-5 flex items-center gap-3 rounded-card border border-border p-4">
            <div className="flex-1">
              <div className="font-medium">{t("Mettre à jour sans coupure")}</div>
              <div className="text-caption text-muted-foreground">
                {t("La nouvelle version est compilée et démarrée à côté de celle-ci, puis prend le relais. Les réponses en cours se terminent sur l’ancienne.")}
              </div>
            </div>
            <Button variant="primary" onClick={() => act("apply")} disabled={check && !check.error && check.behind === 0}>
              {t("Mettre à jour")}
            </Button>
          </div>
        </section>
      )}
    </div>
  );
}

function Version({ commit, branch }: { commit?: any; branch?: any }) {
  return (
    <div className="flex items-center gap-3">
      <GitCommitHorizontal size={18} className="text-muted-foreground" />
      <div>
        <div className="text-caption text-muted-foreground">{t("Version en ligne")}</div>
        <div className="font-mono text-ui font-medium">{commit}{branch ? <span className="ml-2 font-sans text-caption font-normal text-ink-3">{t("branche")} {branch}</span> : null}</div>
      </div>
    </div>
  );
}
