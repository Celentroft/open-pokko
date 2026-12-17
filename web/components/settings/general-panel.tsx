"use client";

import { Choice, SettingRow, SettingsGroup, ToggleRow } from "@/components/settings/rows";
import { usePref } from "@/lib/hooks";
import { LANGUAGES, language, setLanguage, t } from "@/lib/i18n";

// Général : comment on écrit, ce qu'on voit des Poks, la langue. Ces réglages restent sur cet appareil.
export function GeneralPanel() {
  const [sendKey, setSendKey] = usePref<"enter" | "mod">("pokko-send-key", "enter");
  const [steps, setSteps] = usePref("pokko-steps-open", false);
  const mac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);
  return (
    <>
      <SettingsGroup title={t("Conversations")}>
        <SettingRow title={t("Raccourci d’envoi")} description={t("Les touches qui envoient un message sur cet appareil. Maj + Entrée va toujours à la ligne.")}>
          <Choice label={t("Raccourci d’envoi")} value={sendKey} onChange={setSendKey} options={[{ value: "enter", label: t("Entrée pour envoyer") }, { value: "mod", label: mac ? t("⌘ + Entrée pour envoyer") : t("Ctrl + Entrée pour envoyer") }]} />
        </SettingRow>
        <ToggleRow title={t("Afficher les étapes des Poks")} description={t("Déplie par défaut les outils utilisés à chaque réponse (mails lus, recherches, commandes…).")} checked={steps} onChange={setSteps} />
      </SettingsGroup>
      <SettingsGroup title={t("Langue")}>
        <SettingRow title={t("Langue de l’interface")} description={t("Tes Poks répondent dans la langue de ton message.")}>
          <Choice label={t("Langue")} value={language()} onChange={(id) => id !== language() && setLanguage(id)} options={LANGUAGES.map((l) => ({ value: l.id, label: l.label }))} />
        </SettingRow>
      </SettingsGroup>
    </>
  );
}
