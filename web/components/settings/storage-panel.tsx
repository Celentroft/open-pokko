"use client";

import { Download, FolderOpen, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useConfirm, useToast } from "@/components/ui/feedback";
import { SectionTitle } from "@/components/ui/page";
import { api } from "@/lib/client";
import { integer } from "@/lib/format";
import { t } from "@/lib/i18n";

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
