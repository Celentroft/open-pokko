"use client";

import { useEffect, useState } from "react";
import { Camera, Monitor, MonitorPlay, Terminal, Wrench, X } from "lucide-react";
import { LiveScreen } from "@/components/app/live-screen";
import { Button } from "@/components/ui/button";
import { useConfirm, useToast } from "@/components/ui/feedback";
import { api } from "@/lib/client";
import { cn } from "@/lib/utils";

const CARD = "rounded-[26px] border-2 border-border bg-surface p-5 shadow-[0_6px_0_var(--edge)]";
const MODES = { plan: "Plan", ask: "Demander", auto: "Auto", bypass: "Sans limite" };

// Les ordinateurs reliés (Pokko Nest et Pokko Burrow), et de quoi les piloter à distance.
export function Computers({ computers, onChange }: { computers: any[]; onChange: () => Promise<void> }) {
  return (
    <div className="animate-page h-full overflow-y-auto">
      <div className="mx-auto flex max-w-[760px] flex-col gap-5 px-4 pb-12 pt-4 sm:px-6">
        <div>
          <h1 className="text-[30px] font-bold leading-tight sm:text-[36px]">Les nids de ta bande</h1>
          <p className="mt-1 text-body text-muted-foreground">Les ordinateurs où tes Poks peuvent travailler : le tien, ou leur propre terrier.</p>
        </div>
        {computers.map((c) => (
          <Computer key={c.id} computer={c} onChange={onChange} />
        ))}
        <Recipes />
        {!computers.length && (
          <div className={cn(CARD, "text-center")}>
            <p className="text-[18px] font-semibold">Aucun ordinateur pour l’instant</p>
            <p className="mt-1 text-muted-foreground">Installe Pokko Nest sur ton ordinateur, ou crée un terrier avec Pokko Burrow sur ton serveur.</p>
          </div>
        )}
      </div>
    </div>
  );
}

// Les outils que les Poks ont fabriqués avec le navigateur.
function Recipes() {
  const [recipes, setRecipes] = useState<any[]>([]);
  const toast = useToast();
  const confirm = useConfirm();
  const load = () => api("recipes").then((r) => setRecipes(r.recipes)).catch(() => {});
  useEffect(() => {
    load();
  }, []);

  async function remove(recipe: any) {
    if (!(await confirm({ title: `Supprimer « ${recipe.name} » ?`, body: "Tes Poks ne pourront plus l’utiliser.", action: "Supprimer", danger: true }))) return;
    try {
      await api(`recipes/${recipe.id}`, "DELETE");
      await load();
    } catch (e) {
      toast("Impossible de le supprimer", { tone: "error", detail: e.message });
    }
  }

  if (!recipes.length) return null;
  return (
    <section className={cn(CARD, "order-last flex flex-col gap-3")}>
      <h2 className="text-[20px] font-semibold">Les outils fabriqués par ta bande</h2>
      {recipes.map((r) => (
        <div key={r.id} className="flex items-start gap-3 border-t border-border pt-3">
          <Wrench size={18} className="mt-1 shrink-0 text-muted-foreground" />
          <details className="min-w-0 flex-1">
            <summary className="cursor-pointer">
              <span className="font-semibold">{r.name}</span>
              <span className="block text-ui text-muted-foreground">{r.description}</span>
            </summary>
            <ol className="mt-2 list-decimal pl-5 text-caption text-muted-foreground">
              {r.steps.map((step: string, i: number) => (
                <li key={i} className="break-words">{step}</li>
              ))}
            </ol>
          </details>
          <Button variant="ghost" size="sm" onClick={() => remove(r)}>Supprimer</Button>
        </div>
      ))}
    </section>
  );
}

function Computer({ computer: c, onChange }: { computer: any; onChange: () => Promise<void> }) {
  const [screen, setScreen] = useState("");
  const [command, setCommand] = useState("");
  const [output, setOutput] = useState("");
  const [busy, setBusy] = useState("");
  const [live, setLive] = useState(false);
  const toast = useToast();
  const confirm = useConfirm();
  const usable = c.online && !c.paused;

  async function ask(kind: "screen" | "run") {
    setBusy(kind);
    try {
      const result = await api(`computers/${c.id}`, "POST", { kind, command });
      if (kind === "screen") setScreen(`data:image/png;base64,${result.image}`);
      else setOutput(`$ ${command}\n${result.output || "(rien)"}${result.code ? `\n(code ${result.code})` : ""}`);
    } catch (e) {
      toast(kind === "screen" ? "Pas de capture" : "Commande non lancée", { tone: "error", detail: e.message });
    }
    setBusy("");
  }

  async function remove() {
    if (!(await confirm({ title: `Retirer ${c.name} ?`, body: c.burrow ? "Tes Poks n’y auront plus accès. Le terrier continue de tourner : supprime-le sur le serveur avec « burrow rm »." : "Tes Poks n’y auront plus accès. Tu pourras le reconnecter depuis Pokko Nest.", action: "Retirer", danger: true }))) return;
    try {
      await api(`computers/${c.id}`, "DELETE");
      await onChange();
    } catch (e) {
      toast("Impossible de le retirer", { tone: "error", detail: e.message });
    }
  }

  return (
    <section className={cn(CARD, "flex flex-col gap-4")}>
      <div className="flex flex-wrap items-center gap-3">
        <span className="grid size-12 shrink-0 place-items-center rounded-[16px] bg-muted"><Monitor size={24} /></span>
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-[20px] font-semibold leading-6">{c.name}</h2>
          <p className="flex items-center gap-1.5 text-ui text-muted-foreground">
            <span className={cn("size-2.5 rounded-full", usable ? "bg-[#5FD6A0]" : "bg-border-strong")} />
            {c.burrow && "Terrier · "}{!c.online ? "Éteint" : c.paused ? "En pause" : `Connecté · mode ${MODES[c.mode] ?? c.mode}`}
          </p>
        </div>
        {c.burrow ? (
          <Button variant={live ? "secondary" : "primary"} disabled={!usable} onClick={() => setLive(!live)}>
            {live ? <><X size={16} /> Fermer le bureau</> : <><MonitorPlay size={16} /> Ouvrir le bureau</>}
          </Button>
        ) : (
          <Button disabled={!usable} busy={busy === "screen"} onClick={() => ask("screen")}><Camera size={16} /> Voir l’écran</Button>
        )}
        <Button variant="ghost" onClick={remove}>Retirer</Button>
      </div>
      {live && usable && <LiveScreen id={c.id} name={c.name} />}
      {screen && <img src={screen} alt={`Écran de ${c.name}`} className="w-full rounded-card border-2 border-border" />}
      {usable && c.remote ? (
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (command.trim()) ask("run");
          }}
        >
          <input className="field flex-1 font-mono" aria-label="Commande" placeholder="ls ~/Documents" value={command} onChange={(e) => setCommand(e.target.value)} spellCheck={false} />
          <Button type="submit" variant="primary" busy={busy === "run"}><Terminal size={16} /> Lancer</Button>
        </form>
      ) : (
        usable && <p className="text-caption text-muted-foreground">Pour taper des commandes d’ici, active « Contrôle à distance » dans Pokko Nest.</p>
      )}
      {output && <pre className="max-h-72 overflow-auto whitespace-pre-wrap break-words rounded-card bg-muted p-3 font-mono text-caption">{output}</pre>}
    </section>
  );
}
