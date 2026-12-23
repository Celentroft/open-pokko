"use client";

import { useEffect, useState } from "react";
import { Copy, Link2, Link2Off, TriangleAlert } from "lucide-react";
import { MiniAppIcon } from "@/components/agents/mini-app-cards";
import { Button, Spinner } from "@/components/ui/button";
import { copyText, useConfirm, useToast } from "@/components/ui/feedback";
import { Modal, ModalHeader } from "@/components/ui/modal";
import { api } from "@/lib/client";
import { t } from "@/lib/i18n";

// Le lien de partage d'une app : qui l'a ouvre cette app, et elle seule, sans compte ni Open-Pokko (app/s/[token]).
// Le premier lien ouvre l'adresse publique, le dernier coupé la referme (lib/server/tailnet.ts).
export function ShareApp({ app, onClose, onChange }: { app: any; onClose: () => void; onChange: () => Promise<void> }) {
  const [share, setShare] = useState<{ link: string | null; open: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const toast = useToast();
  const confirm = useConfirm();
  useEffect(() => {
    api(`mini-apps/${app.id}/share`).then(setShare, (e) => setError(e.message));
  }, [app.id]);

  async function create() {
    setBusy(true);
    setError("");
    try {
      setShare(await api(`mini-apps/${app.id}/share`, "POST"));
      await onChange();
    } catch (e) {
      setError(e.message);
    }
    setBusy(false);
  }
  async function cut() {
    if (!(await confirm({ title: t("Couper le lien ?"), body: t("Il ne mènera plus nulle part, tout de suite. Tes données restent là."), action: "Couper", danger: true }))) return;
    setBusy(true);
    try {
      await api(`mini-apps/${app.id}/share`, "DELETE");
      setShare({ link: null, open: false });
      await onChange();
      toast(t("Le lien est coupé"));
    } catch (e) {
      setError(e.message);
    }
    setBusy(false);
  }
  async function copy() {
    if (share?.link && (await copyText(share.link))) toast(t("Lien copié"));
  }

  return (
    <Modal label={t("Partager {0}", app.name)} onClose={onClose} className="max-w-md max-sm:pt-[var(--safe-top)]">
      <ModalHeader title={t("Partager par lien")} onClose={onClose} />
      <div className="flex flex-col gap-4 px-6 pb-6 max-sm:px-4">
        <div className="flex items-center gap-3.5">
          <MiniAppIcon icon={app.icon} color={app.maker.color} size={52} />
          <p className="min-w-0 text-ui text-muted-foreground"><strong className="block truncate text-foreground">{app.name}</strong>{t("Qui a le lien utilise cette app avec toi, depuis son navigateur, sans compte. Vous voyez les mêmes données.")}</p>
        </div>
        {!share && !error ? (
          <div className="grid place-items-center py-4"><Spinner size={20} /></div>
        ) : share?.link ? (
          <>
            <div className="flex gap-2">
              <input readOnly aria-label={t("Lien de partage")} className="field min-w-0 flex-1 font-mono text-caption" value={share.link} onFocus={(e) => e.target.select()} />
              <Button variant="primary" onClick={copy}><Copy size={15} /> {t("Copier")}</Button>
            </div>
            {!share.open && <p role="alert" className="flex gap-2.5 rounded-card bg-warning-tint px-3.5 py-3 text-caption font-medium text-warning"><TriangleAlert size={16} className="mt-0.5 shrink-0" /> {t("L’adresse publique est fermée pour l’instant : le lien ne marche pas. Vérifie que Tailscale tourne.")}</p>}
            <p className="text-caption text-ink-3">{t("Ce lien ne montre rien d’autre de ton Open-Pokko : ni tes Poks, ni tes conversations, ni tes autres apps. Mais toute personne qui l’a peut modifier l’app : ne l’envoie qu’à qui tu veux.")}</p>
            <div className="flex justify-between gap-2">
              <Button variant="danger" busy={busy} onClick={cut}><Link2Off size={15} /> {t("Couper le lien")}</Button>
              <Button onClick={onClose}>{t("Fermer")}</Button>
            </div>
          </>
        ) : (
          <>
            <p className="text-caption text-ink-3">{t("Le lien passe par Internet, avec Tailscale Funnel. Seules les apps partagées y sont visibles : le reste de ton Open-Pokko reste privé.")}</p>
            {error && <p role="alert" className="flex gap-2.5 rounded-card bg-warning-tint px-3.5 py-3 text-caption font-medium text-warning"><TriangleAlert size={16} className="mt-0.5 shrink-0" /> {error}</p>}
            <div className="flex justify-end gap-2">
              <Button onClick={onClose}>{t("Annuler")}</Button>
              <Button variant="primary" busy={busy} onClick={create}><Link2 size={15} /> {t("Créer le lien")}</Button>
            </div>
          </>
        )}
      </div>
    </Modal>
  );
}
