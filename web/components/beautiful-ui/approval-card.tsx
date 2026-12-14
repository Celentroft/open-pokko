"use client";

import { useState } from "react";
import { Check, Hand, ShieldCheck, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { clock } from "@/lib/format";
import { t, translateApproval } from "@/lib/i18n";

const RESULT = {
  approved: { tone: "text-green", label: t("Approuvé"), icon: Check },
  rejected: { tone: "text-ink-3", label: t("Refusé"), icon: X },
  failed: { tone: "text-red", label: t("Échec"), icon: X },
};

// Champs modifiables avant validation, selon l'outil.
const EDITABLE = {
  send_notification: [{ key: "message", label: t("Message"), type: "textarea" }],
  create_pok: [{ key: "name", label: t("Nom"), type: "text" }, { key: "instructions", label: t("Consignes"), type: "textarea" }],
  update_pok: [{ key: "instructions", label: t("Consignes"), type: "textarea", optional: true }],
};

// Demande de validation : ce que le Pok veut faire, avec quoi, et ce qui se passera.
export function ApprovalCard({ approval: raw, onDecide }: { approval?: any; onDecide?: (...args: any[]) => any }) {
  const approval = translateApproval(raw);
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState("");
  const [draft, setDraft] = useState(null);
  // Un champ facultatif ne se modifie que si le Pok l’a rempli.
  const editable = EDITABLE[approval.tool]?.filter((f) => !f.optional || approval.input?.[f.key]);
  const fields = editable?.length ? editable : null;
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
      <p className="bui flex flex-wrap items-center gap-x-1.5 px-1 text-caption text-muted-foreground" style={{ animation: "pop-in 260ms var(--ease-out) both" }}>
        <Icon size={14} strokeWidth={2.4} className={done.tone} aria-hidden />
        <span className="font-medium text-foreground">{help ? { approved: t("C’est fait"), rejected: t("Passé"), failed: t("Échec") }[approval.status] : done.label}</span>
        <span>· {approval.result || approval.title}</span>
      </p>
    );
  }

  return (
    <section
      aria-label={help ? approval.title : t("Validation demandée : {0}", approval.title)}
      className="bui w-full max-w-md overflow-hidden rounded-card border border-warning/30 bg-surface"
      style={{ animation: "fade-up 320ms var(--ease-out) both" }}
    >
      <div className="p-4 pb-3">
        <div className="flex items-start gap-2.5">
          {help ? <Hand size={18} className="mt-0.5 shrink-0 text-warning" /> : <ShieldCheck size={18} className="mt-0.5 shrink-0 text-warning" />}
          <div className="min-w-0 flex-1">
            <div className="flex items-baseline justify-between gap-3">
              <h3 className="text-body font-semibold">{approval.title}{help ? "" : t(" ?")}</h3>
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
                      <input className="field" type={f.type} step={f.step} min={f.min} max={f.max} value={draft[f.key] ?? ""} onChange={(e) => setDraft({ ...draft, [f.key]: e.target.value })} />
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
      <div className="flex flex-wrap items-center justify-end gap-x-1.5 gap-y-2 px-4 pb-4 pt-1">
        {fields &&
          (draft ? (
            <Button variant="ghost" size="sm" className="mr-auto" onClick={() => setDraft(null)} disabled={!!busy}>{t("Annuler la modification")}</Button>
          ) : (
            <Button variant="ghost" size="sm" className="mr-auto" onClick={() => setDraft({ ...approval.input })} disabled={!!busy}>{t("Modifier")}</Button>
          ))}
        <Button variant="ghost" onClick={() => decide(false)} busy={busy === "reject"} disabled={!!busy}>{help ? t("Laisse tomber") : t("Refuser")}</Button>
        <Button variant="primary" onClick={() => decide(true)} busy={busy === "approve"} disabled={!!busy}>
          {approval.action ?? t("Autoriser")}
        </Button>
      </div>
    </section>
  );
}
