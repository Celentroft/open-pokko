"use client";

import { useEffect, useState } from "react";
import { Download, FolderOpen, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useConfirm, useToast } from "@/components/ui/feedback";
import { SectionTitle } from "@/components/ui/page";
import { api } from "@/lib/client";
import { clock, dayLabel, integer, num } from "@/lib/format";
import { t } from "@/lib/i18n";

const megabytes = (size: number) => t("{0} Mo", num(size / 1e6, { maximumFractionDigits: 1 }));

// Une copie de la base par jour, pour l'admin.
function Backups() {
  const [all, setAll] = useState<any[] | null>(null);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  useEffect(() => {
    api("backups").then((r) => setAll(r.backups), () => {});
  }, []);

  async function now() {
    setBusy(true);
    try {
      setAll((await api("backups", "POST")).backups);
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
    </section>
  );
}

export function StoragePanel({ data, onChange }: { data?: any; onChange?: (...args: any[]) => any }) {
  const confirm = useConfirm();
  const toast = useToast();
  const stamp = new Date().toISOString().slice(0, 10);

  function download() {
    // Les jetons des bots ne quittent jamais le serveur : l'export n'en contient pas.
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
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
            [t("Actions sur 12 mois"), data.log.length],
          ].map(([k, v]) => (
            <div key={k} className="flex justify-between py-2.5">
              <dt className="text-muted-foreground">{k}</dt>
              <dd className="font-medium tabular-nums">{integer(v)}</dd>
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
          <Button size="sm" onClick={download}><Download size={14} /> {t("Exporter")}</Button>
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
