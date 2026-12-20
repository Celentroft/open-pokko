"use client";

import { useEffect, useState } from "react";
import { Check, ExternalLink, RefreshCw } from "lucide-react";
import { ModelIcon, ServiceIcon, providerService } from "@/components/brand/services";
import { Button, Spinner } from "@/components/ui/button";
import { Combobox } from "@/components/ui/combobox";
import { Field, SecretInput } from "@/components/ui/field";
import { Segmented } from "@/components/ui/segmented";
import { api } from "@/lib/client";
import { contextLabel, plural } from "@/lib/format";
import { PRESETS } from "@/lib/providers";
import { cn } from "@/lib/utils";
import { fromServer, t } from "@/lib/i18n";

// Connexion avec un abonnement ChatGPT (voir lib/server/chatgpt.ts). OpenAI renvoie vers une adresse
// locale qui ne s'ouvre pas : l'utilisateur colle cette adresse ici. Sert aussi à se reconnecter.
export function ChatgptSignIn({ providerId, backup, onDone, onCancel }: { providerId?: string; backup?: boolean; onDone: (...args: any[]) => any; onCancel?: (...args: any[]) => any }) {
  const [opened, setOpened] = useState(false);
  const [pasted, setPasted] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function open() {
    setError("");
    // Fenêtre ouverte tout de suite, sinon le navigateur la bloque.
    const tab = window.open("", "_blank");
    try {
      const { url } = await api("providers/chatgpt", "POST", { step: "start" });
      if (tab) {
        tab.opener = null;
        tab.location.href = url;
      } else window.location.assign(url);
      setOpened(true);
    } catch (e) {
      tab?.close();
      setError(e.message);
    }
  }

  async function finish() {
    setBusy(true);
    setError("");
    try {
      await api("providers/chatgpt", "POST", { step: "finish", url: pasted, backup, providerId });
      await onDone();
    } catch (e) {
      setError(e.message);
    }
    setBusy(false);
  }

  return (
    <div className="flex flex-col gap-4">
      <p className="text-caption text-muted-foreground">
        {t("Utilise ton abonnement ChatGPT (Plus, Pro…) au lieu d’une clé API. C’est la connexion officielle d’OpenAI pour les applis open source ; l’usage compte dans les limites de ton abonnement.")}
      </p>
      <div>
        <Button variant={opened ? "secondary" : "primary"} onClick={open}><ExternalLink size={14} /> {opened ? t("Rouvrir la page de connexion") : t("Se connecter avec ChatGPT")}</Button>
      </div>
      {opened && (
        <Field
          label={t("Adresse de la page d’arrivée")}
          hint={t("Après avoir accepté, la page affiche une erreur : c’est normal. Copie son adresse, qui commence par http://127.0.0.1:1455, et colle-la ici.")}
        >
          {(p) => <input {...p} className="field font-mono text-caption" value={pasted} onChange={(e) => setPasted(e.target.value)} placeholder="http://127.0.0.1:1455/auth/callback?code=…" spellCheck={false} autoComplete="off" />}
        </Field>
      )}
      {error && <p role="alert" className="text-caption text-destructive">{fromServer(error)}</p>}
      <div className="flex justify-end gap-2">
        {onCancel && <Button onClick={onCancel}>{t("Annuler")}</Button>}
        {opened && <Button variant="primary" disabled={!pasted.includes("code=")} busy={busy} onClick={finish}>{t("Terminer la connexion")}</Button>}
      </div>
    </div>
  );
}

// Ajout d'un fournisseur : les modèles sont récupérés dès que l'URL (et la clé) sont saisies.
type ModelProbe = { key?: string; models?: string[]; contexts?: Record<string, number>; error?: string };

// `choice` : un principal répond déjà, celui-ci peut se contenter de le secourir.
export function ProviderForm({ onSaved, onCancel, choice, submitLabel }: { choice?: boolean; onSaved?: (...args: any[]) => any; onCancel?: (...args: any[]) => any; submitLabel?: any }) {
  const [preset, setPreset] = useState(null);
  const [name, setName] = useState("");
  const [baseUrl, setBaseUrl] = useState("");
  const [apiKey, setApiKey] = useState("");
  const [result, setResult] = useState<ModelProbe>({});
  const [model, setModel] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [backup, setBackup] = useState(!!choice);

  const ready = !!preset && /^https?:\/\/.+/.test(baseUrl) && (!preset.needsKey || apiKey.length >= 8);
  const key = `${baseUrl}\n${apiKey}\n${attempt}`;
  const current: ModelProbe = result.key === key ? result : {};
  const loading = ready && !current.models && !current.error;
  const models = current.models ?? [];
  const chosen = models.includes(model) ? model : (models[0] ?? "");

  useEffect(() => {
    if (!ready) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const found = await api("providers/probe", "POST", { baseUrl, apiKey, kind: preset.kind });
        if (!cancelled) setResult({ key, models: found.models, contexts: found.contexts ?? {} });
      } catch (e) {
        if (!cancelled) setResult({ key, error: e.message });
      }
    }, 600);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [ready, key, baseUrl, apiKey, preset]);

  function choose(p) {
    setPreset(p);
    setName(!p.baseUrl ? "" : p.name);
    setBaseUrl(p.baseUrl);
    setApiKey("");
    setModel("");
    setError("");
    setAttempt((n) => n + 1);
  }

  async function save(event) {
    event.preventDefault();
    if (!name.trim()) return setError(t("Donne un nom à ce fournisseur."));
    setSaving(true);
    setError("");
    try {
      await api("providers", "POST", { name: name.trim(), baseUrl, apiKey, defaultModel: chosen, backup, kind: preset.kind });
      setPreset(null);
      await onSaved(backup);
    } catch (e) {
      setError(e.message);
    }
    setSaving(false);
  }

  return (
    <form onSubmit={save} className="flex flex-col gap-5">
      <fieldset>
        <legend className="mb-2 text-ui font-medium">{t("Service")}</legend>
        <div role="radiogroup" className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {PRESETS.map((p) => (
            <button
              type="button"
              role="radio"
              key={p.name}
              aria-checked={preset?.name === p.name}
              onClick={() => choose(p)}
              className={cn(
                "flex h-10 items-center gap-2.5 rounded-control border border-border-strong px-3 text-left text-ui font-medium transition-colors duration-120 hover:bg-accent/50",
                preset?.name === p.name && "border-brand bg-accent-tint hover:bg-accent-tint",
              )}
            >
              <ServiceIcon service={providerService(p)} size={18} className="shrink-0" />
              <span className="truncate">{p.baseUrl ? p.name : t("Autre")}</span>
            </button>
          ))}
        </div>
      </fieldset>
      {preset?.subscription && (
        <>
          {choice && (
            <div>
              <p className="mb-2 text-ui font-medium">{t("Son rôle")}</p>
              <Segmented label={t("Son rôle")} value={backup} onChange={setBackup} options={[{ id: true, label: t("Secours") }, { id: false, label: t("Principal") }]} />
            </div>
          )}
          <ChatgptSignIn backup={backup} onCancel={onCancel} onDone={() => onSaved(backup)} />
        </>
      )}
      {preset && !preset.subscription && (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label={t("Nom")}>{(p) => <input {...p} className="field" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} placeholder={t("Mon fournisseur")} />}</Field>
            <Field label={t("URL de base")}>
              {(p) => <input {...p} className="field font-mono text-caption" value={baseUrl} onChange={(e) => setBaseUrl(e.target.value)} placeholder="https://exemple.com/v1" spellCheck={false} />}
            </Field>
          </div>
          <Field
            label={t("Clé API")}
            aside={!preset.needsKey && <span className="text-caption text-ink-3">{t("Facultative")}</span>}
            hint={preset.kind === "anthropic" ? t("Une clé de la Console Claude (platform.claude.com). Avec un forfait Max, Ultra ou Team, les crédits API inclus sont utilisés. Chiffrée et stockée sur ton serveur uniquement.") : preset.needsKey ? t("Chiffrée et stockée sur ton serveur uniquement.") : t("Utile seulement si ton serveur local en demande une.")}
          >
            {(p) => <SecretInput {...p} autoComplete="off" spellCheck={false} value={apiKey} onChange={(e) => setApiKey(e.target.value)} />}
          </Field>
          <div className="flex min-h-9 flex-wrap items-center gap-3 text-caption" role="status">
            {loading ? (
              <span className="flex items-center gap-2 text-muted-foreground"><Spinner size={14} /> {t("Connexion à")} {name || t("ce service")}…</span>
            ) : current.error ? (
              <>
                <span className="text-destructive">{fromServer(current.error)}</span>
                <Button size="sm" onClick={() => setAttempt((n) => n + 1)}><RefreshCw size={13} /> {t("Réessayer")}</Button>
              </>
            ) : models.length > 0 ? (
              <span className="flex items-center gap-1.5 text-success"><Check size={14} /> {t("Connecté ·")} {plural(models.length, t("modèle disponible"), t("modèles disponibles"))}</span>
            ) : (
              <span className="text-muted-foreground">{preset.needsKey ? t("Saisis ta clé : les modèles seront chargés automatiquement.") : t("Saisis l’URL : les modèles seront chargés automatiquement.")}</span>
            )}
          </div>
          {models.length > 0 && (
            <Field label={t("Modèle par défaut")} hint={t("Chaque Pok peut en choisir un autre.")}>
              {(p) => <Combobox id={p.id} value={chosen} onChange={setModel} options={models.map((m) => ({ value: m, label: m, lead: <ModelIcon model={m} provider={{ name, baseUrl }} />, ...(current.contexts?.[m] ? { hint: contextLabel(current.contexts[m]) } : {}) }))} searchLabel={t("Chercher un modèle…")} />}
            </Field>
          )}
          {choice && models.length > 0 && (
            <div>
              <p className="mb-2 text-ui font-medium">{t("Son rôle")}</p>
              <Segmented label={t("Son rôle")} value={backup} onChange={setBackup} options={[{ id: true, label: t("Secours") }, { id: false, label: t("Principal") }]} />
              <p className="mt-2 text-caption text-muted-foreground">{backup ? t("Il répond quand le principal est en panne ou saturé. Tes messages lui sont alors envoyés.") : t("Il répond à tout, à la place de l’actuel.")}</p>
            </div>
          )}
          {error && <p role="alert" className="text-caption text-destructive">{error}</p>}
          <div className="flex justify-end gap-2">
            {onCancel && <Button onClick={onCancel}>{t("Annuler")}</Button>}
            <Button type="submit" variant="primary" disabled={!models.length} busy={saving}>{submitLabel ?? (backup ? t("Ajouter en secours") : t("Enregistrer et utiliser"))}</Button>
          </div>
        </>
      )}
      {!preset && onCancel && (
        <div className="flex justify-end">
          <Button onClick={onCancel}>{t("Annuler")}</Button>
        </div>
      )}
    </form>
  );
}
