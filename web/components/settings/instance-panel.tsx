"use client";

import { useState } from "react";
import { Wand2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/feedback";
import { Field } from "@/components/ui/field";
import { SwitchRow } from "@/components/ui/switch";
import { api } from "@/lib/client";
import { t } from "@/lib/i18n";

export function RegistrationToggle({ open, onChange }: { open?: any; onChange?: (...args: any[]) => any }) {
  return (
    <SwitchRow
      title={t("Autoriser les inscriptions")}
      description={t("Toute personne qui peut ouvrir cette page pourra créer un compte et utiliser ton fournisseur IA.")}
      checked={open}
      onChange={onChange}
    />
  );
}

export function InstancePanel({ data, onChange, onRestartSetup }: { data?: any; onChange?: (...args: any[]) => any; onRestartSetup?: (...args: any[]) => any }) {
  const [name, setName] = useState(data.instance.name);
  const [busy, setBusy] = useState(false);
  const toast = useToast();

  async function save(patch, message) {
    try {
      await api("instance", "PATCH", patch);
      await onChange();
      toast(message);
    } catch (e) {
      toast(t("Enregistrement impossible"), { tone: "error", detail: e.message });
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <form
        className="flex items-start gap-2 max-sm:flex-col max-sm:items-stretch"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          await save({ name }, t("Nom de l’instance enregistré"));
          setBusy(false);
        }}
      >
        <Field label={t("Nom de l’instance")} hint={t("Affiché sous le logo et dans l’onglet du navigateur.")} className="flex-1">
          {(p) => <input {...p} className="field" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} />}
        </Field>
        <Button type="submit" variant="primary" busy={busy} disabled={name.trim() === data.instance.name || !name.trim()} className="mt-[26px] max-sm:mt-0">{t("Enregistrer")}</Button>
      </form>
      <RegistrationToggle
        open={data.instance.registrationOpen}
        onChange={(registrationOpen) => save({ registrationOpen }, registrationOpen ? t("Inscriptions ouvertes") : t("Inscriptions fermées"))}
      />
        <div className="flex items-center gap-3 rounded-card border border-border p-4">
          <Wand2 size={18} className="shrink-0 text-muted-foreground" />
          <div className="flex-1">
            <div className="font-medium">{t("Assistant de configuration")}</div>
            <div className="text-caption text-muted-foreground">{t("Repasse par les étapes du premier lancement. Rien n’est effacé.")}</div>
          </div>
          <Button size="sm" onClick={onRestartSetup}>{t("Relancer")}</Button>
        </div>
    </div>
  );
}
