"use client";

import { useState } from "react";
import { Check, Hand, ShieldCheck, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { clock } from "@/lib/format";
import { cn } from "@/lib/utils";
import { t } from "@/lib/i18n";

const RESULT = {
  approved: { tone: "bg-green-tint text-green", dot: "bg-green text-white", label: t("Approuvé"), icon: Check },
  rejected: { tone: "bg-accent text-ink-2", dot: "bg-ink-3 text-background", label: t("Refusé"), icon: X },
  failed: { tone: "bg-red-tint text-red", dot: "bg-red text-white", label: t("Échec"), icon: X },
};

// Champs modifiables avant validation, selon l'outil.
const EDITABLE = {
  send_notification: [{ key: "message", label: t("Message"), type: "textarea" }],
};

// Demande de validation : ce que le Pok veut faire, avec quoi, et ce qui se passera.
export function ApprovalCard({ approval, onDecide }: { approval?: any; onDecide?: (...args: any[]) => any }) {
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState("");
  const [draft, setDraft] = useState(null);
  const fields = EDITABLE[approval.tool];
  // Le Pok ne demande pas une permission mais un coup de main (captcha, mot de passe).
  const help = approval.tool === "computer_web_help";

  async function decide(approve) {
    setBusy(approve ? "approve" : "reject");
    setError("");
    try {
      const args = draft && approve ? Object.fromEntries(fields.map((f) => [f.key, f.type === "number" ? Number(draft[f.key]) : draft[f.key]])) : undefined;
      await onDecide(approval.id, approve, args);
    } catch (e) {
      setError(e.message);
    }
    setBusy(null);
  }

  const done = RESULT[approval.status];
  if (done) {
    const Icon = done.icon;
    return (
      <div className="bui flex flex-wrap items-center gap-2" style={{ animation: "pop-in 260ms var(--ease-out) both" }}>
        <span className={cn("inline-flex h-6 items-center gap-1.5 rounded-full pl-1 pr-2.5 text-caption font-medium", done.tone)}>
          <span className={cn("grid size-4 place-items-center rounded-full", done.dot)}>
            <Icon size={11} strokeWidth={3} aria-hidden />
          </span>
          {help ? { approved: t("C’est fait"), rejected: t("Passé"), failed: t("Échec") }[approval.status] : done.label}
        </span>
        <span className="text-caption text-ink-2">{approval.result || approval.title}</span>
      </div>
    );
  }

  return (
    <section
      aria-label={help ? approval.title : t("Validation demandée : {0}", approval.title)}
      className="bui w-full max-w-md overflow-hidden rounded-card border-l-2 border-warning bg-surface shadow-card"
      style={{ animation: "fade-up 320ms var(--ease-out) both" }}
    >
      <div className="p-4 pb-3">
        <div className="flex items-start gap-2.5">
          {help ? <Hand size={18} className="mt-0.5 shrink-0 text-warning" /> : <ShieldCheck size={18} className="mt-0.5 shrink-0 text-warning" />}
          <div className="min-w-0 flex-1">
            <div className="flex items-baseline justify-between gap-3">
              <h3 className="text-body font-medium text-ink">{approval.title}{help ? "" : " ?"}</h3>
              {approval.createdAt && <time className="shrink-0 text-micro tabular-nums text-ink-3">{clock(approval.createdAt)}</time>}
            </div>
            {draft ? (
              <div className="mt-3 flex flex-col gap-3">
                {fields.map((f) => (
                  <label key={f.key} className="flex flex-col gap-1.5 text-caption font-medium text-ink-2">
                    {f.label}
                    {f.type === "textarea" ? (
                      <textarea className="field resize-y" rows={3} value={draft[f.key] ?? ""} onChange={(e) => setDraft({ ...draft, [f.key]: e.target.value })} />
                    ) : (
                      <input className="field" type="number" step={f.step} min={f.min} max={f.max} value={draft[f.key] ?? ""} onChange={(e) => setDraft({ ...draft, [f.key]: e.target.value })} />
                    )}
                  </label>
                ))}
              </div>
            ) : (
              <dl className="mt-2 flex flex-col gap-1.5">
                {approval.details.map(([k, v]) => (
                  <div key={k} className="flex gap-3 text-ui">
                    <dt className="w-24 shrink-0 text-ink-2">{k}</dt>
                    <dd className="min-w-0 whitespace-pre-wrap break-words tabular-nums text-ink">{v}</dd>
                  </div>
                ))}
              </dl>
            )}
            <p className="mt-3 text-caption text-ink-2">{help ? t("J’attends que tu aies fini.") : t("Rien ne sera fait sans ton accord.")}</p>
            {error && <p role="alert" className="mt-1.5 text-caption text-red">{error}</p>}
          </div>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2 border-t border-border bg-inset/60 px-4 py-2.5">
        {fields &&
          (draft ? (
            <Button variant="ghost" size="sm" onClick={() => setDraft(null)} disabled={!!busy}>{t("Annuler la modification")}</Button>
          ) : (
            <Button variant="ghost" size="sm" onClick={() => setDraft({ ...approval.input })} disabled={!!busy}>{t("Modifier")}</Button>
          ))}
        <span className="flex-1" />
        <Button onClick={() => decide(false)} busy={busy === "reject"} disabled={!!busy}>{help ? t("Laisse tomber") : t("Refuser")}</Button>
        <Button variant="primary" onClick={() => decide(true)} busy={busy === "approve"} disabled={!!busy}>
          {approval.action ?? t("Approuver")}
        </Button>
      </div>
    </section>
  );
}
