"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/feedback";
import { SettingRow, SettingsGroup, ToggleRow } from "@/components/settings/rows";
import { api } from "@/lib/client";
import { disablePush, enablePush, pushState, type PushState } from "@/lib/push";
import { t } from "@/lib/i18n";

const WHY: Partial<Record<PushState, string>> = {
  blocked: t("Elles sont bloquées pour ce site : autorise-les dans les réglages de ton navigateur, puis reviens ici."),
  insecure: t("Il faut ouvrir Open-Pokko en HTTPS (ou sur localhost) pour recevoir des notifications."),
  install: t("Sur iPhone et iPad, ajoute d’abord Open-Pokko à l’écran d’accueil (Partager → Sur l’écran d’accueil), puis ouvre-le de là."),
  unsupported: t("Ce navigateur ne sait pas recevoir de notifications."),
};

export function NotificationsPanel({ onTab }: { onTab?: (id: string) => void }) {
  const [state, setState] = useState<PushState | null>(null);
  const [busy, setBusy] = useState(false);
  const [wanted, setWanted] = useState(false);
  const toast = useToast();
  const refresh = () => pushState().then(setState, () => setState("unsupported"));
  useEffect(() => {
    refresh();
  }, []);

  async function act(work: () => Promise<unknown>, failure: string) {
    setBusy(true);
    try {
      await work();
    } catch (e) {
      toast(failure, { tone: "error", detail: e.message });
    }
    await refresh();
    setBusy(false);
  }

  return (
    <SettingsGroup title={t("Sur cet appareil")} badge={state === "on" ? t("Activées") : undefined} hint={t("Un rappel, une mission finie, un accord à donner : même quand l’app est fermée.")}>
      <ToggleRow
        title={t("Me prévenir sur cet appareil")}
        description={WHY[state] ?? t("Validations, réponses de mission, rappels et tâches bloquées.")}
        // S’abonner prend quelques secondes : l’interrupteur répond tout de suite.
        checked={busy ? wanted : state === "on"}
        disabled={busy || !["on", "off"].includes(state)}
        onChange={() => {
          setWanted(state !== "on");
          act(state === "on" ? disablePush : enablePush, t("Réglage non enregistré"));
        }}
      />
      {["insecure", "install"].includes(state) && onTab && (
        <SettingRow title={t("Open-Pokko sur ton téléphone")} description={t("L’adresse sécurisée, l’installation et les notifications, étape par étape.")}>
          <Button size="sm" onClick={() => onTab("phone")}>{t("Voir comment")}</Button>
        </SettingRow>
      )}
      {state === "on" && (
        <SettingRow title={t("Notification d’essai")} description={t("Pour vérifier qu’elles arrivent bien.")}>
          <Button size="sm" busy={busy} onClick={() => (setWanted(true), act(() => api("push", "POST", { test: true }), t("Essai non envoyé")))}>{t("Envoyer un essai")}</Button>
        </SettingRow>
      )}
    </SettingsGroup>
  );
}
