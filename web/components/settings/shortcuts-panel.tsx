"use client";

import { useState } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { useToast } from "@/components/ui/feedback";
import { api } from "@/lib/client";
import { t } from "@/lib/i18n";

// Ses propres commandes « / » : un texte qu'on retape souvent.
export function ShortcutsPanel({ data, onChange }: { data?: any; onChange?: () => Promise<any> }) {
  const all: { name: string; text: string }[] = data.user.shortcuts;
  const [editing, setEditing] = useState<string | null>(null); // nom du raccourci ouvert, "" pour un nouveau
  const [form, setForm] = useState({ name: "", text: "" });
  const [busy, setBusy] = useState(false);
  const toast = useToast();

  const open = (shortcut?: { name: string; text: string }) => {
    setForm(shortcut ?? { name: "", text: "" });
    setEditing(shortcut?.name ?? "");
  };

  async function save(shortcuts: typeof all) {
    setBusy(true);
    try {
      await api("account", "PATCH", { shortcuts });
      await onChange();
      setEditing(null);
    } catch (e) {
      toast(t("Réglage non enregistré"), { tone: "error", detail: e.message });
    }
    setBusy(false);
  }

  const form_ = (
    <form
      className="flex flex-col gap-4 p-4"
      onSubmit={(e) => {
        e.preventDefault();
        const next = { name: form.name.replace(/^\//, "").trim().toLowerCase(), text: form.text };
        save(editing ? all.map((s) => (s.name === editing ? next : s)) : [...all, next]);
      }}
    >
      <Field label={t("Nom")} hint={t("Un seul mot : tu taperas / puis ce mot.")}>{(p) => <input {...p} autoFocus required maxLength={25} className="field" placeholder="/mail" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />}</Field>
      <Field label={t("Texte")}>{(p) => <textarea {...p} required rows={4} maxLength={2000} className="field" placeholder={t("Réécris ce mail, plus court et plus poli :")} value={form.text} onChange={(e) => setForm({ ...form, text: e.target.value })} />}</Field>
      <div className="flex justify-end gap-2">
        <Button type="button" onClick={() => setEditing(null)}>{t("Annuler")}</Button>
        <Button type="submit" variant="primary" busy={busy}>{t("Enregistrer")}</Button>
      </div>
    </form>
  );

  return (
    <div className="flex flex-col gap-4">
      <p className="text-caption text-muted-foreground">{t("Les demandes que tu retapes souvent. Tape / dans une conversation pour les retrouver.")}</p>
      {(all.length > 0 || editing === "") && (
        <div className="divide-y divide-border rounded-card border border-border">
          {all.map((s) =>
            editing === s.name ? (
              <div key={s.name}>{form_}</div>
            ) : (
              <div key={s.name} className="flex items-center gap-3 py-2.5 pl-4 pr-2">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-ui font-medium">/{s.name}</span>
                  <span className="block truncate text-caption text-muted-foreground">{s.text}</span>
                </span>
                <Button variant="ghost" size="sm" icon aria-label={t("Modifier {0}", `/${s.name}`)} onClick={() => open(s)}><Pencil size={15} /></Button>
                <Button variant="ghost" size="sm" icon aria-label={t("Supprimer {0}", `/${s.name}`)} disabled={busy} onClick={() => save(all.filter((x) => x !== s))}><Trash2 size={15} /></Button>
              </div>
            ),
          )}
          {editing === "" && form_}
        </div>
      )}
      {editing === null && <Button size="sm" className="self-start" onClick={() => open()}><Plus size={14} /> {t("Nouveau raccourci")}</Button>}
    </div>
  );
}
