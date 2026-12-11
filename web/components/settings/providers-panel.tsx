"use client";

import { useState } from "react";
import { Plus, RefreshCw, Trash2 } from "lucide-react";
import { PROVIDER_SERVICE, ServiceIcon } from "@/components/brand/services";
import { ProviderForm } from "@/components/settings/provider-form";
import { Button } from "@/components/ui/button";
import { Combobox } from "@/components/ui/combobox";
import { useConfirm, useToast } from "@/components/ui/feedback";
import { Tip } from "@/components/ui/tip";
import { api } from "@/lib/client";
import { plural } from "@/lib/format";
import { cn } from "@/lib/utils";
import { t } from "@/lib/i18n";

const host = (url) => {
  try {
    const u = new URL(url);
    return u.host;
  } catch {
    return url;
  }
};

// Contrôle du débit : utile avec les offres gratuites (Groq, OpenRouter…) limitées en tokens par minute.
const GAPS = [0, 2000, 5000, 10_000, 20_000, 30_000, 60_000];
const WAITS = [0, 30_000, 60_000, 120_000, 300_000, 600_000];
const span = (ms) => (ms >= 60_000 ? `${ms / 60_000} min` : `${ms / 1000} s`);

function RateLimits({ provider, onSave }: { provider?: any; onSave?: (...args: any[]) => any }) {
  const { gapMs, maxWaitMs } = provider.limits;
  return (
    <div className="mt-3 flex flex-col gap-2.5 border-t border-border pt-3">
      <div className="flex items-center gap-3 max-sm:flex-col max-sm:items-stretch">
        <span className="text-caption text-muted-foreground sm:w-32">{t("Délai entre requêtes")}</span>
        <Combobox
          className="flex-1"
          value={String(gapMs)}
          onChange={(v) => onSave({ gapMs: Number(v) }, Number(v) ? t("Une requête toutes les {0} au plus", span(Number(v))) : t("Requêtes sans délai"))}
          options={[...new Set([...GAPS, gapMs])].sort((a, b) => a - b).map((ms) => ({ value: String(ms), label: ms ? span(ms) : "Aucun", hint: ms ? t("plus lent, moins de refus") : t("le plus rapide") }))}
        />
      </div>
      <div className="flex items-center gap-3 max-sm:flex-col max-sm:items-stretch">
        <span className="text-caption text-muted-foreground sm:w-32">{t("Si le fournisseur sature")}</span>
        <Combobox
          className="flex-1"
          value={String(maxWaitMs)}
          onChange={(v) => onSave({ maxWaitMs: Number(v) }, Number(v) ? t("Attente jusqu’à {0} en cas de limite", span(Number(v))) : t("Plus d’attente en cas de limite"))}
          options={[...new Set([...WAITS, maxWaitMs])].sort((a, b) => a - b).map((ms) => ({ value: String(ms), label: ms ? t("Attendre jusqu’à {0}", span(ms)) : t("Échouer tout de suite") }))}
        />
      </div>
      <p className="text-caption text-muted-foreground">
        {t("En cas d’erreur 429, Open-Pokko attend le délai demandé par le fournisseur puis réessaie ; tous les Poks patientent ensemble.")}
      </p>
    </div>
  );
}

export function ProvidersPanel({ data, onChange }: { data?: any; onChange?: (...args: any[]) => any }) {
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState("");
  const toast = useToast();
  const confirm = useConfirm();

  async function run(id, body, success, method = "PATCH") {
    setBusy(`${id}:${Object.keys(body ?? { delete: 1 })[0]}`);
    try {
      const result = await api(`providers/${id}`, method, body);
      await onChange();
      if (result.warning) toast(success, { tone: "info", detail: result.warning });
      else toast(success);
    } catch (e) {
      toast(t("Action impossible"), { tone: "error", detail: e.message });
    }
    setBusy("");
  }

  const providers = data.providers.toSorted((a, b) => b.active - a.active);

  return (
    <div className="flex flex-col gap-3">
      <p className="text-ui text-muted-foreground">{t("Tout service compatible OpenAI. Bascule en un clic : les modèles sont rechargés automatiquement.")}</p>
      {providers.map((p) => (
        <div key={p.id} className={cn("rounded-card border border-border p-4", p.active && "border-brand/70 bg-accent-tint")}>
          <div className="flex flex-wrap items-center gap-3">
            <span className="grid size-9 shrink-0 place-items-center rounded-control bg-muted ring-1 ring-border">
              <ServiceIcon service={PROVIDER_SERVICE[p.name] ?? p.name.toLowerCase()} size={18} />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 font-medium">
                {p.name}
                {p.active && <span className="badge border-brand/40 text-brand-text">{t("Actif")}</span>}
              </div>
              <div className="truncate text-caption text-muted-foreground">
                {host(p.baseUrl)} · {plural(p.models.length, t("modèle"))}{p.hasKey ? t(" · clé enregistrée") : ""}
              </div>
            </div>
            <div className="flex gap-1.5">
              {!p.active && (
                <Button size="sm" busy={busy === `${p.id}:activate`} disabled={!!busy} onClick={() => run(p.id, { activate: true }, t("{0} est maintenant actif", p.name))}>
                  {t("Utiliser")}
                </Button>
              )}
              <Tip label={t("Recharger la liste des modèles")}>
                <Button size="sm" variant="ghost" icon disabled={!!busy} aria-label={t("Recharger les modèles de {0}", p.name)} onClick={() => run(p.id, { refresh: true }, t("Modèles rechargés"))}>
                  <RefreshCw size={14} className={busy === `${p.id}:refresh` ? "motion-safe:animate-spin" : ""} />
                </Button>
              </Tip>
              <Tip label={t("Supprimer")}>
                <Button
                  size="sm"
                  variant="ghost"
                  icon
                  disabled={!!busy}
                  aria-label={t("Supprimer {0}", p.name)}
                  onClick={async () => {
                    const ok = await confirm({
                      title: t("Supprimer {0} ?", p.name),
                      body: p.active ? t("C’est le fournisseur actif : tes Poks ne pourront plus répondre tant qu’un autre n’est pas activé.") : t("Sa clé API sera effacée du serveur."),
                      action: "Supprimer",
                      danger: true,
                    });
                    if (ok) run(p.id, undefined, t("{0} supprimé", p.name), "DELETE");
                  }}
                >
                  <Trash2 size={14} />
                </Button>
              </Tip>
            </div>
          </div>
          {p.models.length > 0 && (
            <div className="mt-3 flex items-center gap-3 border-t border-border pt-3 max-sm:flex-col max-sm:items-stretch">
              <span className="text-caption text-muted-foreground sm:w-32">{t("Modèle par défaut")}</span>
              <Combobox
                className="flex-1"
                value={p.defaultModel}
                onChange={(m) => run(p.id, { defaultModel: m }, t("Modèle par défaut : {0}", m))}
                options={p.models.map((m) => ({ value: m, label: m }))}
                searchLabel={t("Chercher un modèle…")}
              />
            </div>
          )}
          <RateLimits provider={p} onSave={(limits, label) => run(p.id, { limits }, label)} />
        </div>
      ))}
      {adding || data.providers.length === 0 ? (
        <div className="rounded-card border border-border p-4" style={{ animation: "fade-up 220ms var(--ease-out) both" }}>
          <p className="mb-4 font-medium">{t("Ajouter un fournisseur")}</p>
          <ProviderForm
            onCancel={data.providers.length ? () => setAdding(false) : undefined}
            onSaved={async () => {
              setAdding(false);
              await onChange();
              toast(t("Fournisseur ajouté et activé"));
            }}
          />
        </div>
      ) : (
        <Button className="self-start" onClick={() => setAdding(true)}><Plus size={14} /> {t("Ajouter un fournisseur")}</Button>
      )}
    </div>
  );
}
