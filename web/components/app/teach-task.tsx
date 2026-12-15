"use client";

import { useEffect, useState } from "react";
import { Circle, Wrench } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { useToast } from "@/components/ui/feedback";
import { Modal, ModalHeader } from "@/components/ui/modal";
import { Switch } from "@/components/ui/switch";
import { api } from "@/lib/client";
import { fromServer, t } from "@/lib/i18n";

// Enseigner une tâche : on la fait une fois dans la fenêtre du navigateur de Pokko Nest, qui la note ;
// on nomme l'outil et on dit quelles valeurs changent. Les Poks la rejouent ensuite d'un coup.

const sentence = (s: any) =>
  s.action === "open" ? t("Ouvrir {0}", s.url) : s.action === "click" ? t("Cliquer sur « {0} »", s.name) : t("Écrire « {0} » dans « {1} »{2}", s.text, s.name, s.submit ? t(" puis Entrée") : "");

function Timer() {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => setSeconds((n) => n + 1), 1000);
    return () => clearInterval(timer);
  }, []);
  return <span className="tabular-nums">{String(Math.floor(seconds / 60)).padStart(2, "0")}:{String(seconds % 60).padStart(2, "0")}</span>;
}

export function TeachTask({ computers, onClose, onDone }: { computers: any[]; onClose: () => void; onDone: () => void }) {
  const ready = computers.filter((c) => c.web && c.online);
  const [phase, setPhase] = useState<"form" | "recording" | "review">("form");
  const [url, setUrl] = useState("");
  const [computerId, setComputerId] = useState(ready[0]?.id ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [draft, setDraft] = useState<any>(null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  // Par étape de saisie : le nom du paramètre, s'il change d'une fois à l'autre.
  const [params, setParams] = useState<Record<number, string>>({});
  const toast = useToast();

  async function call(action: () => Promise<any>, next?: (result: any) => void) {
    setBusy(true);
    setError("");
    try {
      next?.(await action());
    } catch (e) {
      setError(fromServer(e.message));
    }
    setBusy(false);
  }

  const start = () => call(() => api("recipes/teach", "POST", { step: "start", url, computerId }), () => setPhase("recording"));
  const stop = () =>
    call(() => api("recipes/teach", "POST", { step: "stop" }), (result) => {
      setDraft(result);
      setPhase("review");
    });
  const save = () =>
    call(
      () =>
        api("recipes/teach", "POST", {
          step: "finish",
          name,
          description: description || name,
          steps: draft.steps,
          parameters: draft.values.filter((v: any) => params[v.step] !== undefined).map((v: any) => ({ name: params[v.step] || v.name, description: v.name, value: v.value })),
        }),
      () => {
        toast(t("Outil « {0} » créé", name));
        onDone();
        onClose();
      },
    );
  async function leave() {
    if (phase === "recording") await api("recipes/teach", "POST", { step: "cancel" }).catch(() => {});
    onClose();
  }

  return (
    <Modal label={t("Enseigner une tâche")} onClose={leave} dismissable={phase === "form"} className="max-w-xl">
      <ModalHeader title={t("Enseigner une tâche")} onClose={leave} />
      <div className="flex flex-col gap-4 px-6 pb-6 max-sm:px-4">
        {phase === "form" && (
          <>
            <p className="text-ui text-muted-foreground">{t("Fais la tâche une fois dans la fenêtre du navigateur de Pokko Nest : tes Poks l’apprennent et la referont d’un coup. Tes mots de passe ne sont jamais notés.")}</p>
            <Field label={t("Page de départ")} hint={t("Le site où commence la tâche, ex. wikipedia.org")}>
              {(p) => <input {...p} className="field" value={url} placeholder="https://" onChange={(e) => setUrl(e.target.value)} autoFocus />}
            </Field>
            {ready.length > 1 && (
              <Field label={t("Sur quel ordinateur ?")}>
                {(p) => (
                  <select {...p} className="field" value={computerId} onChange={(e) => setComputerId(e.target.value)}>
                    {ready.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                )}
              </Field>
            )}
            {!ready.length && <p role="alert" className="text-caption text-destructive">{t("Aucun ordinateur n’est prêt : ouvre Pokko Nest et allume « Navigateur ».")}</p>}
          </>
        )}
        {phase === "recording" && (
          <div className="flex flex-col items-center gap-3 py-4 text-center">
            <span className="inline-flex items-center gap-2 rounded-full bg-surface px-4 py-2 text-ui font-medium shadow-raised">
              <Circle size={10} className="animate-pulse fill-destructive text-destructive" aria-hidden /> {t("Je regarde et j’apprends")} · <Timer />
            </span>
            <p className="max-w-sm text-ui text-muted-foreground">{t("Fais la tâche dans la fenêtre du navigateur, comme d’habitude. Quand c’est fini, reviens ici et termine.")}</p>
          </div>
        )}
        {phase === "review" && draft && (
          <>
            <Field label={t("Nom de l’outil")}>{(p) => <input {...p} className="field" value={name} placeholder={t("Chercher sur Wikipédia")} maxLength={40} onChange={(e) => setName(e.target.value)} autoFocus />}</Field>
            <Field label={t("À quoi il sert")}>{(p) => <input {...p} className="field" value={description} maxLength={300} onChange={(e) => setDescription(e.target.value)} />}</Field>
            <div>
              <p className="mb-1.5 text-ui font-medium">{t("Ce que j’ai vu")}</p>
              <ol className="flex flex-col gap-2">
                {draft.steps.map((s: any, i: number) => {
                  const value = draft.values.find((v: any) => v.step === i);
                  return (
                    <li key={i} className="rounded-control border border-border px-3 py-2">
                      <div className="flex items-start gap-2">
                        <span className="mt-0.5 w-5 shrink-0 text-caption tabular-nums text-ink-3">{i + 1}</span>
                        <span className="min-w-0 flex-1 break-words text-ui">{sentence(s)}</span>
                      </div>
                      {value && (
                        <div className="mt-2 flex flex-wrap items-center gap-3 pl-7">
                          <label className="flex items-center gap-2 text-caption text-muted-foreground">
                            <Switch checked={params[i] !== undefined} onChange={(on) => setParams((p) => { const next = { ...p }; if (on) next[i] = ""; else delete next[i]; return next; })} aria-label={t("Cette valeur change d’une fois à l’autre")} />
                            {t("Change d’une fois à l’autre")}
                          </label>
                          {params[i] !== undefined && <input className="field h-8 w-44" value={params[i]} placeholder={t("Nom, ex. recherche")} aria-label={t("Nom du paramètre")} onChange={(e) => setParams((p) => ({ ...p, [i]: e.target.value }))} />}
                        </div>
                      )}
                    </li>
                  );
                })}
              </ol>
            </div>
            {draft.notes.map((n: string) => <p key={n} className="text-caption text-muted-foreground">{fromServer(n)}</p>)}
          </>
        )}
        {error && <p role="alert" className="text-caption text-destructive">{error}</p>}
        <div className="flex justify-end gap-2">
          {phase === "form" && <Button variant="primary" busy={busy} disabled={!url.trim() || !ready.length} onClick={start}><Wrench size={15} /> {t("Commencer")}</Button>}
          {phase === "recording" && <Button variant="primary" busy={busy} onClick={stop}>{t("Terminer")}</Button>}
          {phase === "review" && <Button variant="primary" busy={busy} disabled={!name.trim()} onClick={save}>{t("Créer l’outil")}</Button>}
        </div>
      </div>
    </Modal>
  );
}
