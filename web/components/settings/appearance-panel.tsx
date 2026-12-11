"use client";

import { Segmented } from "@/components/ui/segmented";
import { ThemePicker } from "@/components/settings/theme-picker";
import { LANGUAGES, language, setLanguage, t } from "@/lib/i18n";

export function AppearancePanel({ data, onTheme }: { data?: any; onTheme?: (...args: any[]) => any }) {
  return (
    <div className="flex flex-col gap-6">
      <fieldset>
        <legend className="mb-1 text-ui font-medium">{t("Langue")}</legend>
        <p className="mb-2.5 text-caption text-muted-foreground">{t("Celle de l’interface. Tes Poks répondent dans la langue de ton message.")}</p>
        <Segmented label={t("Langue")} value={language()} onChange={(id) => id !== language() && setLanguage(id)} options={LANGUAGES} />
      </fieldset>
      <ThemePicker theme={data.user.theme} onChange={onTheme} />
    </div>
  );
}
