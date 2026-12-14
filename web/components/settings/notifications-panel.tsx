"use client";

import { useEffect, useState } from "react";
import { BellRing } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/feedback";
import { SwitchRow } from "@/components/ui/switch";
import { api } from "@/lib/client";
import { disablePush, enablePush, pushState, type PushState } from "@/lib/push";
import { t } from "@/lib/i18n";

const WHY: Partial<Record<PushState, string>> = {
  blocked: t("Elles sont bloquées pour ce site : autorise-les dans les réglages de ton navigateur, puis reviens ici."),
  insecure: t("Il faut ouvrir Open-Pokko en HTTPS (ou sur localhost) pour recevoir des notifications."),
  install: t("Sur iPhone et iPad, ajoute d’abord Open-Pokko à l’écran d’accueil (Partager → Sur l’écran d’accueil), puis ouvre-le de là."),
  unsupported: t("Ce navigateur ne sait pas recevoir de notifications."),
};

export function NotificationsPanel() {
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
    <div className="flex flex-col gap-3">
      <SwitchRow
        icon={<BellRing size={17} className="shrink-0 text-ink-3" />}
        title={t("Me prévenir sur cet appareil")}
        description={t("Un rappel, une mission finie, un accord à donner : même quand l’app est fermée.")}
        // S’abonner prend quelques secondes : l’interrupteur répond tout de suite.
        checked={busy ? wanted : state === "on"}
        disabled={busy || !["on", "off"].includes(state)}
        onChange={() => {
          setWanted(state !== "on");
          act(state === "on" ? disablePush : enablePush, t("Réglage non enregistré"));
        }}
      />
      {WHY[state] && <p className="text-caption text-muted-foreground">{WHY[state]}</p>}
      {state === "on" && <Button size="sm" busy={busy} className="self-start" onClick={() => (setWanted(true), act(() => api("push", "POST", { test: true }), t("Essai non envoyé")))}>{t("Envoyer un essai")}</Button>}
    </div>
  );
}
