"use client";

import { useEffect, useState } from "react";
import { Camera, ExternalLink, Monitor, MonitorPlay, Plus, Wrench, X } from "lucide-react";
import { ConnectComputer } from "@/components/app/connect-computer";
import { CreateDesk, useBurrows } from "@/components/app/desk";
import { TeachTask } from "@/components/app/teach-task";
import { Button } from "@/components/ui/button";
import { useConfirm, useToast } from "@/components/ui/feedback";
import { EmptyState } from "@/components/ui/empty-state";
import { Page, SectionTitle } from "@/components/ui/page";
import { api } from "@/lib/client";
import { cn } from "@/lib/utils";
import { t } from "@/lib/i18n";

const CARD = "rounded-card border border-border p-4";
const MODES = { plan: t("Plan"), ask: t("Demander"), auto: t("Auto"), bypass: t("Sans limite") };

// Les ordinateurs reliés (Pokko Nest et Pokko Burrow), et de quoi les piloter à distance.
export function Computers({ computers, onChange }: { computers: any[]; onChange: () => Promise<void> }) {
  const [connecting, setConnecting] = useState(false);
  const burrows = useBurrows();
  const connect = (
    <div className="flex flex-wrap justify-center gap-2">
      {burrows && <CreateDesk onDone={onChange} />}
      <Button variant={computers.length ? "secondary" : "primary"} onClick={() => setConnecting(true)}><Plus size={16} /> {t("Relier un ordinateur")}</Button>
    </div>
  );
  return (
    <Page action={computers.length > 0 && connect} title={t("Ordinateurs")} subtitle={t("Là où tes Poks peuvent travailler : ton ordinateur, ou leur propre terrier.")}>
      <div className="flex flex-col gap-3">
        {computers.map((c) => (
          <Computer key={c.id} computer={c} onChange={onChange} />
        ))}
        <Recipes computers={computers} />
        {!computers.length && (
          <EmptyState icon={Monitor} title={t("Aucun ordinateur pour l’instant")} action={connect}>
            {t("Installe Pokko Nest sur ton ordinateur, ou crée un terrier avec Pokko Burrow sur ton serveur.")}
          </EmptyState>
        )}
      </div>
      {connecting && <ConnectComputer onClose={() => setConnecting(false)} />}
    </Page>
  );
}

// Les outils que les Poks ont fabriqués avec le navigateur.
function Recipes({ computers }: { computers: any[] }) {
  const [recipes, setRecipes] = useState<any[]>([]);
  const [teaching, setTeaching] = useState(false);
  const toast = useToast();
  const confirm = useConfirm();
  const load = () => api("recipes").then((r) => setRecipes(r.recipes)).catch(() => {});
  useEffect(() => {
    load();
  }, []);

  async function remove(recipe: any) {
    if (!(await confirm({ title: t("Supprimer « {0} » ?", recipe.name), body: t("Tes Poks ne pourront plus l’utiliser."), action: "Supprimer", danger: true }))) return;
    try {
      await api(`recipes/${recipe.id}`, "DELETE");
      await load();
    } catch (e) {
      toast(t("Impossible de le supprimer"), { tone: "error", detail: e.message });
    }
  }

  const teach = computers.some((c) => c.web);
  if (!recipes.length && !teach) return null;
  return (
    <section className="order-last mt-6">
      <SectionTitle>{t("Outils fabriqués par ta bande")}</SectionTitle>
      {teach && (
        <div className="mb-3 flex flex-wrap items-center gap-3 rounded-card border border-border px-3.5 py-3">
          <Wrench size={16} className="shrink-0 text-muted-foreground" />
          <p className="min-w-0 flex-1 text-caption text-muted-foreground">{t("Montre une tâche une fois dans le navigateur : tes Poks la referont d’un coup.")}</p>
          <Button size="sm" onClick={() => setTeaching(true)}>{t("Enseigner une tâche")}</Button>
        </div>
      )}
      {teaching && <TeachTask computers={computers} onClose={() => setTeaching(false)} onDone={load} />}
      {recipes.length > 0 && (
      <div className="divide-y divide-border rounded-card border border-border">
      {recipes.map((r) => (
        <div key={r.id} className="flex items-start gap-3 px-3.5 py-3">
          <Wrench size={16} className="mt-0.5 shrink-0 text-muted-foreground" />
          <details className="min-w-0 flex-1">
            <summary className="cursor-pointer">
              <span className="text-ui font-medium">{r.name}</span>
              <span className="block text-caption text-muted-foreground">{r.description}</span>
            </summary>
            <ol className="mt-2 list-decimal pl-5 text-caption text-muted-foreground">
              {r.steps.map((step: string, i: number) => (
                <li key={i} className="break-words">{step}</li>
              ))}
            </ol>
          </details>
          <Button variant="ghost" size="sm" onClick={() => remove(r)}>{t("Supprimer")}</Button>
        </div>
      ))}
      </div>
      )}
    </section>
  );
}

// Ouvre le bureau d'un terrier dans un nouvel onglet, pour le piloter soi-même.
export const openScreen = (id: string) => window.open(`${location.pathname}#/screen/${id}`, `pokko-screen-${id}`);

function Computer({ computer: c, onChange }: { computer: any; onChange: () => Promise<void> }) {
  const [screen, setScreen] = useState("");
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const confirm = useConfirm();
  const usable = c.online && !c.paused;

  async function look() {
    setBusy(true);
    try {
      const result = await api(`computers/${c.id}`, "POST", { kind: "screen" });
      setScreen(`data:image/png;base64,${result.image}`);
    } catch (e) {
      toast(t("Pas de capture"), { tone: "error", detail: e.message });
    }
    setBusy(false);
  }

  async function remove() {
    if (!(await confirm({ title: t("Retirer {0} ?", c.name), body: c.burrow && c.made ? t("Le terrier est supprimé avec ses fichiers et ses connexions.") : c.burrow ? t("Tes Poks n’y auront plus accès. Le terrier continue de tourner : supprime-le sur le serveur avec « burrow rm ».") : t("Tes Poks n’y auront plus accès. Tu pourras le reconnecter depuis Pokko Nest."), action: "Retirer", danger: true }))) return;
    try {
      await api(`computers/${c.id}`, "DELETE");
      await onChange();
    } catch (e) {
      toast(t("Impossible de le retirer"), { tone: "error", detail: e.message });
    }
  }

  return (
    <section className={cn(CARD, "flex flex-col gap-4")}>
      <div className="flex flex-wrap items-center gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-control bg-muted text-muted-foreground"><Monitor size={18} /></span>
        <div className="min-w-0 flex-1 basis-40">
          <h2 className="truncate text-ui font-semibold">{c.name}</h2>
          <p className="flex items-center gap-1.5 text-caption text-muted-foreground">
            <span className={cn("size-1.5 rounded-full", usable ? "bg-success" : "bg-border-strong")} />
            {c.burrow && t("Terrier · ")}{!c.online ? t("Éteint") : c.paused ? t("En pause") : t("Connecté · mode {0}", MODES[c.mode] ?? c.mode)}
          </p>
        </div>
        {c.burrow ? (
          <Button size="sm" disabled={!usable} onClick={() => openScreen(c.id)}><MonitorPlay size={16} /> {t("Prendre la main")} <ExternalLink size={13} className="text-ink-3" /></Button>
        ) : (
          <Button size="sm" disabled={!usable} busy={busy} onClick={look}><Camera size={16} /> {t("Voir l’écran")}</Button>
        )}
        <Button variant="ghost" size="sm" onClick={remove}>{t("Retirer")}</Button>
      </div>
      {screen && (
        <div className="relative">
          <img src={screen} alt={t("Écran de {0}", c.name)} className="w-full rounded-card border border-border" />
          <Button size="sm" variant="ghost" icon aria-label={t("Fermer")} className="absolute right-2 top-2 bg-background/80" onClick={() => setScreen("")}><X size={15} /></Button>
        </div>
      )}
    </section>
  );
}
