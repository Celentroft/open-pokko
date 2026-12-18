"use client";

import { useEffect, useState } from "react";
import { ArrowDown, ArrowUp, ChevronDown, Ellipsis, KeyRound, LifeBuoy, Plus, RefreshCw, Star, Trash2, TriangleAlert, Zap } from "lucide-react";
import { ModelIcon, ServiceIcon, providerService } from "@/components/brand/services";
import { ChatgptSignIn, ProviderForm } from "@/components/settings/provider-form";
import { Button } from "@/components/ui/button";
import { Combobox } from "@/components/ui/combobox";
import { useConfirm, useToast } from "@/components/ui/feedback";
import { Menu, type MenuItem } from "@/components/ui/menu";
import { Tip } from "@/components/ui/tip";
import { api } from "@/lib/client";
import { contextLabel, integer, parseWindow, plural, seconds } from "@/lib/format";
import { TROUBLES } from "@/lib/providers";
import { cn } from "@/lib/utils";
import { fromServer, t } from "@/lib/i18n";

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

function RateLimits({ provider, covered, onSave }: { covered?: boolean; provider?: any; onSave?: (...args: any[]) => any }) {
  const { gapMs, maxWaitMs } = provider.limits;
  return (
    <div className="mt-3 flex flex-col gap-2.5 border-t border-border pt-3">
      <div className="flex items-center gap-3 max-sm:flex-col max-sm:items-stretch">
        <span className="text-caption text-muted-foreground sm:w-32">{t("Délai entre requêtes")}</span>
        <Combobox
          className="sm:flex-1"
          value={String(gapMs)}
          onChange={(v) => onSave({ gapMs: Number(v) }, Number(v) ? t("Une requête toutes les {0} au plus", span(Number(v))) : t("Requêtes sans délai"))}
          options={[...new Set([...GAPS, gapMs])].sort((a, b) => a - b).map((ms) => ({ value: String(ms), label: ms ? span(ms) : t("Aucun"), hint: ms ? t("plus lent, moins de refus") : t("le plus rapide") }))}
        />
      </div>
      <div className="flex items-center gap-3 max-sm:flex-col max-sm:items-stretch">
        <span className="text-caption text-muted-foreground sm:w-32">{t("Si le fournisseur sature")}</span>
        <Combobox
          className="sm:flex-1"
          value={String(maxWaitMs)}
          onChange={(v) => onSave({ maxWaitMs: Number(v) }, Number(v) ? t("Attente jusqu’à {0} en cas de limite", span(Number(v))) : t("Plus d’attente en cas de limite"))}
          options={[...new Set([...WAITS, maxWaitMs])].sort((a, b) => a - b).map((ms) => ({ value: String(ms), label: ms ? t("Attendre jusqu’à {0}", span(ms)) : t("Échouer tout de suite") }))}
        />
      </div>
      <p className="text-caption text-muted-foreground">
        {covered ? t("Si un autre fournisseur peut répondre, on lui passe la main sans attendre.") : t("En cas d’erreur 429, Open-Pokko attend le délai demandé par le fournisseur puis réessaie ; tous les Poks patientent ensemble.")}
      </p>
    </div>
  );
}

// La fenêtre de contexte du modèle par défaut : celle du fournisseur, ou celle qu'on fixe à la main.
function ContextRow({ provider: p, onSave }: { provider: any; onSave: (tokens: number | null) => void }) {
  const model = p.defaultModel;
  const size: number | undefined = p.contexts[model];
  const mine = p.customContexts.includes(model);
  const [text, setText] = useState("");
  const [editing, setEditing] = useState(false);
  useEffect(() => setEditing(false), [model, size]);
  const save = () => {
    const tokens = text.trim() ? parseWindow(text) : null;
    if (text.trim() && (!tokens || tokens < 512)) return setEditing(false);
    setEditing(false);
    onSave(tokens);
  };
  return (
    <div className="mt-3 flex items-center gap-3 max-sm:flex-col max-sm:items-stretch">
      <span className="text-caption text-muted-foreground sm:w-32">{t("Contexte maximum")}</span>
      <div className="flex min-w-0 flex-1 items-center gap-2 text-ui">
        {editing ? (
          <input autoFocus className="field h-8 w-40" inputMode="decimal" placeholder={t("ex. 128k")} aria-label={t("Contexte maximum")} value={text} onChange={(e) => setText(e.target.value)} onBlur={save} onKeyDown={(e) => { if (e.key === "Enter") save(); if (e.key === "Escape") setEditing(false); }} />
        ) : (
          <>
            <span className={cn("tabular-nums", size ? "font-medium" : "text-ink-3")}>{size ? `${contextLabel(size)} ${t("tokens")}` : t("Non indiqué")}</span>
            <span className="text-caption text-ink-3">{size ? (mine ? t("fixé par toi") : t("indiqué par le fournisseur")) : t("le fournisseur ne le dit pas")}</span>
            <button type="button" className="rounded-chip text-caption text-ink-2 underline underline-offset-2 hover:text-foreground" onClick={() => { setText(size ? String(size) : ""); setEditing(true); }}>{size ? t("Modifier") : t("Le renseigner")}</button>
            {mine && <button type="button" className="rounded-chip text-caption text-ink-3 underline underline-offset-2 hover:text-foreground" onClick={() => onSave(null)}>{t("Reprendre celui du fournisseur")}</button>}
          </>
        )}
      </div>
    </div>
  );
}

// Une panne en cours : ce qui se passe, et quand on réessaiera.
function Trouble({ trouble, covered }: { trouble: any; covered: boolean }) {
  const left = Math.max(1, Math.ceil((trouble.until - Date.now()) / 60_000));
  return (
    <div role="status" className="mt-3 flex items-start gap-2 rounded-control bg-warning-tint px-3 py-2 text-caption text-warning">
      <TriangleAlert size={14} className="mt-0.5 shrink-0" />
      <p className="min-w-0 [overflow-wrap:anywhere]">
        <span className="font-medium">{TROUBLES[trouble.kind] ?? TROUBLES.other}.</span>{" "}
        {covered ? t("Un secours répond, nouvel essai dans {0} min.", left) : trouble.message}
      </p>
    </div>
  );
}

function ProviderCard({ provider: p, rank, total, covered, busy, run, onDelete, onChange }: { provider: any; rank: number; total: number; covered: boolean; busy: string; run: (body: any, success: string | ((result: any) => string)) => void; onDelete: () => void; onChange: () => any }) {
  const [open, setOpen] = useState(false);
  const [reconnect, setReconnect] = useState(false);
  const toast = useToast();
  const details = p.active || open;
  const items: MenuItem[] = [
    ...(p.active
      ? []
      : ([
          { label: t("En faire le principal"), icon: Star, onSelect: () => run({ activate: true }, t("{0} est maintenant le principal", p.name)) },
          p.backup
            ? { label: t("Ne plus l’utiliser en secours"), icon: LifeBuoy, onSelect: () => run({ backup: false }, t("{0} ne sert plus de secours", p.name)) }
            : { label: t("Utiliser en secours"), icon: LifeBuoy, onSelect: () => run({ backup: true }, t("{0} prendra le relais en cas de panne", p.name)) },
        ] as MenuItem[])),
    ...(p.backup > 0 && total > 1
      ? ([
          { label: t("Appeler plus tôt"), icon: ArrowUp, disabled: rank === 1, onSelect: () => run({ move: -1 }, t("Ordre des secours changé")) },
          { label: t("Appeler plus tard"), icon: ArrowDown, disabled: rank === total, onSelect: () => run({ move: 1 }, t("Ordre des secours changé")) },
        ] as MenuItem[])
      : []),
    { label: t("Recharger la liste des modèles"), icon: RefreshCw, onSelect: () => run({ refresh: true }, t("Modèles rechargés")) },
    ...(p.kind === "chatgpt" ? ([{ label: t("Se reconnecter à ChatGPT"), icon: KeyRound, onSelect: () => setReconnect(true) }] as MenuItem[]) : []),
    "separator",
    { label: t("Supprimer"), icon: Trash2, danger: true, onSelect: onDelete },
  ];
  return (
    <div className={cn("rounded-card border border-border p-4", p.active && "border-brand/70 bg-accent-tint")}>
      <div className="flex items-center gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-control bg-muted ring-1 ring-border">
          <ServiceIcon service={providerService(p)} size={18} />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 font-medium">
            <span className="truncate">{p.name}</span>
            {p.active && <span className="badge shrink-0 border-brand/40 text-brand-text">{t("Principal")}</span>}
            {p.backup > 0 && <span className="badge shrink-0">{total > 1 ? t("Secours {0}", rank) : t("Secours")}</span>}
          </div>
          <div className="truncate text-caption text-muted-foreground">
            {p.kind === "chatgpt" ? t("Abonnement ChatGPT") + (p.account ? ` · ${p.account}` : "") : host(p.baseUrl)} · {plural(p.models.length, t("modèle"))}{p.hasKey && p.kind !== "chatgpt" ? t(" · clé enregistrée") : ""}
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {p.backup > 0 && total > 1 && (
            <span className="flex max-sm:hidden">
              <Button size="sm" variant="ghost" icon disabled={!!busy || rank === 1} aria-label={t("Faire passer {0} avant", p.name)} onClick={() => run({ move: -1 }, t("Ordre des secours changé"))}><ArrowUp size={14} /></Button>
              <Button size="sm" variant="ghost" icon disabled={!!busy || rank === total} aria-label={t("Faire passer {0} après", p.name)} onClick={() => run({ move: 1 }, t("Ordre des secours changé"))}><ArrowDown size={14} /></Button>
            </span>
          )}
          {!p.active && !p.backup && (
            <Button size="sm" busy={busy === `${p.id}:backup`} disabled={!!busy} onClick={() => run({ backup: true }, t("{0} prendra le relais en cas de panne", p.name))}>{t("En secours")}</Button>
          )}
          <Tip label={t("Envoyer une petite question pour vérifier")}>
            <Button size="sm" variant="ghost" busy={busy === `${p.id}:test`} disabled={!!busy} aria-label={t("Tester {0}", p.name)} onClick={() => run({ test: true }, (r) => t("{0} répond en {1}", p.name, seconds(r.ms)))}>
              <Zap size={14} /> <span className="max-sm:sr-only">{t("Tester")}</span>
            </Button>
          </Tip>
          <Menu label={p.name} width={280} items={items} trigger={<Button size="sm" variant="ghost" icon disabled={!!busy} aria-label={t("Plus d’options pour {0}", p.name)}><Ellipsis size={16} /></Button>} />
        </div>
      </div>
      {p.trouble && <Trouble trouble={p.trouble} covered={covered} />}
      {reconnect && (
        <div className="mt-3 border-t border-border pt-3">
          <ChatgptSignIn
            providerId={p.id}
            onCancel={() => setReconnect(false)}
            onDone={async () => {
              setReconnect(false);
              await onChange();
              toast(t("{0} est reconnecté", p.name));
            }}
          />
        </div>
      )}
      {details && (
        <>
          {p.models.length > 0 && (
            <div className="mt-3 flex items-center gap-3 border-t border-border pt-3 max-sm:flex-col max-sm:items-stretch">
              <span className="text-caption text-muted-foreground sm:w-32">{t("Modèle par défaut")}</span>
              <Combobox
                className="sm:flex-1"
                value={p.defaultModel}
                onChange={(m) => run({ defaultModel: m }, t("Modèle par défaut : {0}", m))}
                options={p.models.map((m) => ({ value: m, label: m, lead: <ModelIcon model={m} provider={p} />, ...(p.contexts[m] ? { hint: contextLabel(p.contexts[m]) } : {}) }))}
                searchLabel={t("Chercher un modèle…")}
              />
            </div>
          )}
          {p.models.length > 0 && <ContextRow provider={p} onSave={(tokens) => run({ context: { model: p.defaultModel, tokens } }, tokens ? t("Contexte de {0} : {1} tokens", p.defaultModel, integer(tokens)) : t("Contexte de {0} : celui du fournisseur", p.defaultModel))} />}
          <RateLimits provider={p} covered={covered} onSave={(limits, label) => run({ limits }, label)} />
        </>
      )}
      {!p.active && (
        <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="mt-2 flex max-w-full items-center gap-1 rounded-chip text-caption text-ink-3 hover:text-foreground">
          <ChevronDown size={13} className={cn("shrink-0 transition-transform", open && "rotate-180")} />
          <span className="truncate">{open ? t("Réduire") : t("Modèle et débit · {0}", p.defaultModel)}{!open && p.contexts[p.defaultModel] ? ` · ${contextLabel(p.contexts[p.defaultModel])}` : ""}</span>
        </button>
      )}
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
      const said = typeof success === "function" ? success(result) : success;
      if (result.warning) toast(said, { tone: "info", detail: fromServer(result.warning) });
      else toast(said);
    } catch (e) {
      await onChange();
      toast(body?.test ? t("Le test a échoué") : t("Action impossible"), { tone: "error", detail: e.message });
    }
    setBusy("");
  }

  async function remove(p) {
    const ok = await confirm({
      title: t("Supprimer {0} ?", p.name),
      body: !p.active ? t("Sa clé API sera effacée du serveur.") : data.providers.length > 1 ? t("C’est le principal : le suivant prendra sa place. Sa clé API sera effacée du serveur.") : t("C’est ton seul fournisseur : tes Poks ne pourront plus répondre tant que tu n’en ajoutes pas un autre."),
      action: "Supprimer",
      danger: true,
    });
    if (ok) run(p.id, undefined, t("{0} supprimé", p.name), "DELETE");
  }

  const main = data.providers.filter((p) => p.active);
  const spare = data.providers.filter((p) => p.backup > 0).sort((a, b) => a.backup - b.backup);
  const idle = data.providers.filter((p) => !p.active && !p.backup);
  const card = (p, i, list) => <ProviderCard key={p.id} provider={p} rank={i + 1} total={list.length} covered={spare.length > 0} busy={busy} run={(body, success) => run(p.id, body, success)} onDelete={() => remove(p)} onChange={onChange} />;
  const group = (title, hint, list) =>
    list.length > 0 && (
      <section className="mt-3 flex flex-col gap-3">
        <div>
          <h3 className="section-title">{title}</h3>
          <p className="mt-0.5 text-caption text-muted-foreground">{hint}</p>
        </div>
        {list.map(card)}
      </section>
    );

  return (
    <div className="flex flex-col gap-3">
      <p className="text-ui text-muted-foreground">
        {spare.length ? t("Le principal répond à tout. S’il coupe, refuse ou atteint sa limite, le secours suivant prend le relais au milieu de la réponse, sans que tu aies rien à faire.") : t("Tout service compatible OpenAI. Ajoutes-en un deuxième en secours : si le premier coupe ou atteint sa limite, tes Poks continuent de répondre.")}
      </p>
      {main.map(card)}
      {group(t("En secours"), t("Dans l’ordre où on les appelle."), spare)}
      {group(t("Pas utilisés"), t("Rien ne leur est envoyé."), idle)}
      {adding || data.providers.length === 0 ? (
        <div className="rounded-card border border-border p-4" style={{ animation: "fade-up 220ms var(--ease-out) both" }}>
          <p className="mb-4 font-medium">{t("Ajouter un fournisseur")}</p>
          <ProviderForm
            choice={main.length > 0}
            onCancel={data.providers.length ? () => setAdding(false) : undefined}
            onSaved={async (backup) => {
              setAdding(false);
              await onChange();
              toast(backup ? t("Fournisseur ajouté en secours") : t("Fournisseur ajouté et activé"));
            }}
          />
        </div>
      ) : (
        <Button className="mt-1 self-start" onClick={() => setAdding(true)}><Plus size={14} /> {main.length && !spare.length ? t("Ajouter un secours") : t("Ajouter un fournisseur")}</Button>
      )}
    </div>
  );
}
