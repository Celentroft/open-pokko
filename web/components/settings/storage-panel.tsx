"use client";

import { useEffect, useState } from "react";
import { Download, FolderOpen, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useConfirm, useToast } from "@/components/ui/feedback";
import { SwitchRow } from "@/components/ui/switch";
import { SectionTitle } from "@/components/ui/page";
import { api } from "@/lib/client";
import { useLog } from "@/lib/use-log";
import { clock, dayLabel, integer, num } from "@/lib/format";
import { fromServer, t } from "@/lib/i18n";

const megabytes = (size: number) => t("{0} Mo", num(size / 1e6, { maximumFractionDigits: 1 }));

// Une copie de la base par jour, pour l'admin.
function Backups() {
  const [state, setState] = useState<any>(null);
  const all = state?.backups;
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  useEffect(() => {
    api("backups").then(setState, () => {});
  }, []);

  async function now() {
    setBusy(true);
    try {
      setState(await api("backups", "POST"));
      toast(t("Sauvegarde faite"));
    } catch (e) {
      toast(t("Sauvegarde impossible"), { tone: "error", detail: e.message });
    }
    setBusy(false);
  }

  return (
    <section>
      <SectionTitle action={<Button size="sm" variant="ghost" busy={busy} onClick={now}>{t("Sauvegarder maintenant")}</Button>}>{t("Sauvegardes")}</SectionTitle>
      <p className="mb-3 text-caption text-muted-foreground">{t("Une copie de toute la base chaque jour ; les 7 dernières sont gardées, sur le même disque. Télécharges-en une de temps en temps, avec le fichier secret.key du dossier ci-dessus : il faut les deux pour tout retrouver.")}</p>
      {all?.length > 0 && (
        <ul className="divide-y divide-border rounded-card border border-border">
          {all.map((b) => (
            <li key={b.name} className="flex items-center gap-3 py-2 pl-4 pr-2 text-ui">
              <span className="min-w-0 flex-1 truncate">{dayLabel(b.at)} <span className="text-caption text-muted-foreground">{clock(b.at)} · {megabytes(b.size)}</span></span>
              <Button size="sm" variant="ghost" icon aria-label={t("Télécharger {0}", b.name)} onClick={() => window.location.assign(`/api/backups/${b.name}`)}><Download size={15} /></Button>
            </li>
          ))}
        </ul>
      )}
      {state && <Copy state={state} onState={setState} />}
    </section>
  );
}

// Chaque sauvegarde, aussi sur un de tes serveurs.
function Copy({ state, onState }: { state: any; onState: (state: any) => void }) {
  const { copy, servers, hasKey } = state;
  const [busy, setBusy] = useState(false);
  const toast = useToast();

  async function choose(server: string, key: boolean) {
    setBusy(true);
    try {
      onState(await api("backups", "PATCH", { server, key }));
    } catch (e) {
      toast(t("Action impossible"), { tone: "error", detail: e.message });
    }
    setBusy(false);
  }

  if (!servers.length && !copy) return <p className="mt-3 text-caption text-muted-foreground">{t("Branche un serveur dans Connecteurs → Serveurs pour y envoyer aussi une copie, au cas où ce disque lâche.")}</p>;
  // Choisi par un autre administrateur : ses serveurs ne sont pas les nôtres.
  const names = copy && !servers.includes(copy.server) ? [copy.server, ...servers] : servers;
  return (
    <div className="mt-3 flex flex-col gap-3 rounded-card border border-border p-4">
      <label className="flex flex-wrap items-center gap-3">
        <span className="min-w-0 flex-1 basis-52">
          <span className="block text-ui font-medium">{t("Copier aussi sur un serveur")}</span>
          <span className="block text-caption text-muted-foreground">{t("Envoyée chaque jour par SSH ; les 14 dernières y sont gardées.")}</span>
        </span>
        <select className="field w-auto min-w-36" disabled={busy} value={copy?.server ?? ""} onChange={(e) => choose(e.target.value, copy?.key ?? false)}>
          <option value="">{t("Nulle part")}</option>
          {names.map((name) => <option key={name} value={name}>{name}</option>)}
        </select>
      </label>
      {copy?.mine && hasKey && (
        <SwitchRow plain className="-mx-3.5" disabled={busy} checked={copy.key} onChange={(on) => choose(copy.server, on)} title={t("Avec la clé de chiffrement")} description={t("Sans elle, tes conversations se retrouvent, mais pas tes clés API ni tes connexions. Avec elle, qui lit ce dossier du serveur peut tout lire.")} />
      )}
      {copy && (
        <p role="status" className={copy.error ? "text-caption text-destructive" : "text-caption text-muted-foreground"}>
          {busy ? t("Envoi…") : copy.error ? `${t("Dernier essai raté, nouvel essai dans l’heure.")} ${fromServer(copy.error)}` : copy.at ? `${t("Dernier envoi : {0} à {1}.", dayLabel(copy.at), clock(copy.at))} ${copy.folder ?? ""}` : t("En attente du premier envoi.")}
        </p>
      )}
    </div>
  );
}

export function StoragePanel({ data, onChange }: { data?: any; onChange?: (...args: any[]) => any }) {
  const confirm = useConfirm();
  const toast = useToast();
  const stamp = new Date().toISOString().slice(0, 10);
  const log = useLog(data);

  function download() {
    // Les jetons des bots ne quittent jamais le serveur : l'export n'en contient pas.
    const url = URL.createObjectURL(new Blob([JSON.stringify({ ...data, log }, null, 2)], { type: "application/json" }));
    const link = Object.assign(document.createElement("a"), { href: url, download: `pokko-export-${stamp}.json` });
    link.click();
    URL.revokeObjectURL(url);
    toast(t("Export téléchargé"), { detail: t("pokko-export-{0}.json", stamp) });
  }

  async function clear() {
    const ok = await confirm({
      title: t("Effacer tout l’historique ?"),
      body: t("Seront supprimés : tes conversations avec les Poks, les validations et le suivi des tokens. Tes Poks et leurs bots sont conservés."),
      action: t("Tout effacer"),
      danger: true,
    });
    if (!ok) return;
    try {
      await api("activity", "DELETE");
      await onChange();
      toast(t("Historique effacé"));
    } catch (e) {
      toast(t("Effacement impossible"), { tone: "error", detail: e.message });
    }
  }

  return (
    <div className="flex flex-col gap-8">
      <section>
        <SectionTitle>{t("Emplacement")}</SectionTitle>
        <div className="flex items-start gap-3 rounded-card border border-border p-4">
          <FolderOpen size={18} className="mt-0.5 shrink-0 text-muted-foreground" />
          <div className="min-w-0">
            <p className="text-ui">{t("Tout est stocké sur le serveur qui fait tourner Open-Pokko, rien dans le cloud.")}</p>
            {data.instance.dataDir && <p className="mt-1.5 break-all font-mono text-caption text-ink-2">{data.instance.dataDir}</p>}
          </div>
        </div>
      </section>
      <section>
        <SectionTitle>{t("Contenu")}</SectionTitle>
        <dl className="divide-y divide-border border-y border-border text-ui">
          {[
            ["Poks", data.agents.length],
            [t("Messages récents"), data.messages.length],
            [t("Actions sur 12 mois"), log?.length],
          ].map(([k, v]) => (
            <div key={k} className="flex justify-between py-2.5">
              <dt className="text-muted-foreground">{k}</dt>
              <dd className="font-medium tabular-nums">{v === undefined ? "…" : integer(v)}</dd>
            </div>
          ))}
        </dl>
      </section>
      {data.user.role === "admin" && <Backups />}
      <section className="flex flex-col gap-3">
        <div className="flex items-center gap-3 rounded-card border border-border p-4">
          <div className="flex-1">
            <div className="font-medium">{t("Exporter mes données")}</div>
            <div className="text-caption text-muted-foreground">{t("Fichier JSON. Les tokens des bots et les clés API n’y figurent pas.")}</div>
          </div>
          <Button size="sm" disabled={!log} onClick={download}><Download size={14} /> {t("Exporter")}</Button>
        </div>
        <div className="flex items-center gap-3 rounded-card border border-border p-4">
          <div className="flex-1">
            <div className="font-medium text-destructive">{t("Effacer l’historique")}</div>
            <div className="text-caption text-muted-foreground">{t("Conversations et suivi des tokens. Définitif.")}</div>
          </div>
          <Button size="sm" variant="danger" onClick={clear}><Trash2 size={14} /> {t("Effacer")}</Button>
        </div>
      </section>
    </div>
  );
}
