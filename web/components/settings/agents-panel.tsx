"use client";

import { useEffect, useState } from "react";
import { Bot, Pause, Pencil, Play, Plus, Send, Trash2, Unplug } from "lucide-react";
import { AgentAvatar } from "@/components/agents/agent-avatar";
import { BehaviourFields, ChannelFields, IdentityFields, PLATFORM } from "@/components/agents/agent-form";
import { SERVICE_COLORS, ServiceIcon } from "@/components/brand/services";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { useConfirm, useToast } from "@/components/ui/feedback";
import { SectionTitle } from "@/components/ui/page";
import { api } from "@/lib/client";
import { cn } from "@/lib/utils";

// Champs de configuration qu'on compare pour savoir s'il reste des changements non enregistrés.
const FIELDS = ["name", "color", "shape", "eyes", "mouth", "pattern", "banner", "accessory", "type", "prompt", "model"];
const pick = (a) => JSON.stringify(FIELDS.map((k) => a[k]));

// État du bot Discord (connexion au Gateway) ; Telegram n'en a pas : « ok ».
const LIVE = {
  ok: { dot: "bg-success", text: (c) => `Envoie vers ${c.target}` },
  online: { dot: "bg-success", text: (c) => `En ligne · salon ${c.target}` },
  connecting: { dot: "animate-pulse bg-warning", text: () => "Connexion à Discord…" },
  reconnecting: { dot: "animate-pulse bg-warning", text: () => "Reconnexion à Discord…" },
  refused: { dot: "bg-destructive", text: (c) => `${c.live.error ?? "Connexion refusée"} : modifie le token.` },
};

export function Channel({ agent, platform, onChange }: { agent?: any; platform?: any; onChange?: (...args: any[]) => any }) {
  const [draft, setDraft] = useState(null);
  const [busy, setBusy] = useState(null);
  const toast = useToast();
  const confirm = useConfirm();
  const current = agent[platform];
  const name = PLATFORM[platform].name;
  const [editing, setEditing] = useState(false);
  const live = current?.live?.status;

  // Le bot se connecte en une à deux secondes : on relit son état tant qu'il n'est pas fixé.
  useEffect(() => {
    if (live !== "connecting" && live !== "reconnecting") return;
    const timer = setTimeout(onChange, 2000);
    return () => clearTimeout(timer);
  }, [live, onChange]);

  async function run(kind, action, success) {
    setBusy(kind);
    try {
      await action();
      await onChange();
      setDraft(null);
      setEditing(false);
      toast(success);
    } catch (e) {
      toast(kind === "test" ? "Message non envoyé" : "Action impossible", { tone: "error", detail: e.message });
    }
    setBusy(null);
  }

  if (current && editing) {
    return (
      <div className="flex flex-col gap-2">
        <ChannelFields platform={platform} keepToken value={draft} onChange={(v) => (v ? setDraft(v) : (setEditing(false), setDraft(null)))} />
        <div className="flex justify-end gap-2">
          <Button onClick={() => (setEditing(false), setDraft(null))}>Annuler</Button>
          <Button
            variant="primary"
            busy={busy === "connect"}
            disabled={!draft?.target}
            onClick={() => run("connect", () => api(`agents/${agent.id}`, "PATCH", { [platform]: draft }), `Bot ${name} mis à jour`)}
          >
            Enregistrer
          </Button>
        </div>
      </div>
    );
  }

  if (!current) {
    return (
      <div className="flex flex-col gap-2">
        <ChannelFields platform={platform} value={draft} onChange={setDraft} />
        {draft && (
          <Button
            variant="primary"
            className="self-end"
            busy={busy === "connect"}
            disabled={!draft.token || !draft.target}
            onClick={() => run("connect", () => api(`agents/${agent.id}`, "PATCH", { [platform]: draft }), `Bot ${name} connecté`)}
          >
            Connecter le bot
          </Button>
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-3 rounded-card border border-border p-4">
      <span className="grid size-9 shrink-0 place-items-center rounded-control" style={{ background: `${SERVICE_COLORS[platform]}22`, color: SERVICE_COLORS[platform] }}>
        <ServiceIcon service={platform} size={18} />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2 font-medium">
          {name} · {current.botName}
          <span className={cn("size-1.5 rounded-full", LIVE[live ?? "ok"].dot)} />
        </div>
        <div className={cn("truncate text-caption", live === "refused" ? "text-destructive" : "text-muted-foreground")}>
          {LIVE[live ?? "ok"].text(current)}
        </div>
      </div>
      <div className="flex gap-2">
        <Button size="sm" busy={busy === "test"} onClick={() => run("test", () => api(`agents/${agent.id}/test`, "POST", { platform }), `Message de test envoyé sur ${name}`)}>
          <Send size={14} /> Tester
        </Button>
        <Button size="sm" variant={live === "refused" ? "primary" : "secondary"} onClick={() => (setDraft({ token: "", target: current.target }), setEditing(true))}>
          <Pencil size={14} /> Modifier
        </Button>
        <Button
          size="sm"
          variant="ghost"
          busy={busy === "remove"}
          onClick={async () => {
            if (await confirm({ title: `Retirer le bot ${name} ?`, body: `${agent.name} n’écrira plus sur ${name}. Il faudra ressaisir le token pour le reconnecter.`, action: "Retirer", danger: true })) {
              run("remove", () => api(`agents/${agent.id}`, "PATCH", { [platform]: null }), `Bot ${name} retiré`);
            }
          }}
        >
          <Unplug size={14} /> Retirer
        </Button>
      </div>
    </div>
  );
}

function Editor({ agent, ai, onChange, onDirty }: { agent?: any; ai?: any; onChange?: (...args: any[]) => any; onDirty?: (...args: any[]) => any }) {
  const [config, setConfig] = useState(agent);
  const [busy, setBusy] = useState(false);
  const [pausing, setPausing] = useState(false);
  const toast = useToast();
  const confirm = useConfirm();
  const dirty = pick(config) !== pick(agent);
  const [nameError, setNameError] = useState("");

  useEffect(() => onDirty(dirty), [dirty, onDirty]);

  async function save() {
    if (!config.name.trim()) return setNameError("Donne un nom à ton Pok.");
    setNameError("");
    setBusy(true);
    try {
      await api(`agents/${agent.id}`, "PATCH", { config: Object.fromEntries(FIELDS.map((k) => [k, config[k]])) });
      await onChange();
      toast("Modifications enregistrées");
    } catch (e) {
      toast("Enregistrement impossible", { tone: "error", detail: e.message });
    }
    setBusy(false);
  }

  // La pause n'envoie que `paused` : les modifications en cours restent en brouillon.
  async function togglePause() {
    setPausing(true);
    try {
      await api(`agents/${agent.id}`, "PATCH", { config: { paused: !agent.paused } });
      await onChange();
      toast(agent.paused ? `${agent.name} est relancé` : `${agent.name} est en pause`);
    } catch (e) {
      toast("Action impossible", { tone: "error", detail: e.message });
    }
    setPausing(false);
  }

  async function remove() {
    const ok = await confirm({
      title: `Supprimer ${agent.name} ?`,
      body: "Sa configuration, ses bots et sa conversation seront supprimés. Cette action est définitive.",
      action: "Supprimer",
      danger: true,
    });
    if (!ok) return;
    try {
      await api(`agents/${agent.id}`, "DELETE");
      onDirty(false);
      await onChange();
      toast(`${agent.name} a été supprimé`);
    } catch (e) {
      toast("Suppression impossible", { tone: "error", detail: e.message });
    }
  }

  return (
    <div className="flex flex-col gap-8 pb-4">
      <section>
        <SectionTitle>Identité</SectionTitle>
        <IdentityFields config={config} onChange={setConfig} error={nameError} />
      </section>
      <section>
        <SectionTitle>Comportement</SectionTitle>
        <BehaviourFields config={config} onChange={setConfig} ai={ai} />
      </section>
      <section>
        <SectionTitle>Bots</SectionTitle>
        <div className="flex flex-col gap-3">
          {Object.keys(PLATFORM).map((p) => <Channel key={p} agent={agent} platform={p} onChange={onChange} />)}
        </div>
      </section>
      <section>
        <SectionTitle>État</SectionTitle>
        <div className="flex flex-col divide-y divide-border rounded-card border border-border">
          <div className="flex items-center gap-3 p-4">
            <div className="flex-1">
              <div className="font-medium">{agent.paused ? "En pause" : "Actif"}</div>
              <div className="text-caption text-muted-foreground">{agent.paused ? "Le Pok ne répond plus tant qu’il est en pause." : "Le Pok répond et prend ses initiatives."}</div>
            </div>
            <Button size="sm" busy={pausing} onClick={togglePause}>{agent.paused ? <><Play size={14} /> Relancer</> : <><Pause size={14} /> Mettre en pause</>}</Button>
          </div>
          <div className="flex items-center gap-3 p-4">
            <div className="flex-1">
              <div className="font-medium text-destructive">Supprimer le Pok</div>
              <div className="text-caption text-muted-foreground">Définitif.</div>
            </div>
            <Button size="sm" variant="danger" onClick={remove}><Trash2 size={14} /> Supprimer</Button>
          </div>
        </div>
      </section>

      {/* Barre collante tant qu'il reste des changements non enregistrés. */}
      <div
        className={cn(
          "sticky bottom-0 -mx-1 flex items-center gap-3 rounded-card border border-border bg-surface px-4 py-3 shadow-raised transition-[opacity,transform] duration-200",
          dirty ? "translate-y-0 opacity-100" : "pointer-events-none translate-y-2 opacity-0",
        )}
        aria-hidden={!dirty}
      >
        <span className="flex-1 text-ui font-medium">Modifications non enregistrées</span>
        <Button size="sm" variant="ghost" onClick={() => setConfig(agent)} tabIndex={dirty ? 0 : -1}>Annuler</Button>
        <Button size="sm" variant="primary" busy={busy} onClick={save} tabIndex={dirty ? 0 : -1}>Enregistrer</Button>
      </div>
    </div>
  );
}

export function AgentsPanel({ data, onChange, initialId, onNewAgent, onDirty = () => {} }: { data?: any; onChange?: (...args: any[]) => any; initialId?: any; onNewAgent?: (...args: any[]) => any; onDirty?: (...args: any[]) => any }) {
  const [selected, setSelected] = useState(initialId);
  const [dirty, setDirty] = useState(false);
  const confirm = useConfirm();
  const agent = data.agents.find((a) => a.id === selected) ?? data.agents[0];

  useEffect(() => onDirty(dirty), [dirty, onDirty]);

  async function choose(id) {
    if (id === agent?.id) return;
    if (dirty && !(await confirm({ title: "Abandonner les modifications ?", body: `Les changements apportés à ${agent.name} ne sont pas enregistrés.`, action: "Abandonner", danger: true }))) return;
    setDirty(false);
    setSelected(id);
  }

  if (!agent) {
    return (
      <EmptyState icon={Bot} title="Aucun Pok" action={<Button variant="primary" onClick={onNewAgent}><Plus size={16} /> Créer un Pok</Button>}>
        Crée ton premier Pok pour le configurer ici.
      </EmptyState>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <div role="tablist" aria-label="Poks" className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1">
        {data.agents.map((a) => (
          <button
            key={a.id}
            role="tab"
            aria-selected={a.id === agent.id}
            onClick={() => choose(a.id)}
            className={cn("btn shrink-0 pl-2", a.id === agent.id && "border-brand bg-accent-tint")}
          >
            <AgentAvatar agent={a} size={20} /> {a.name}
          </button>
        ))}
        <button className="btn btn-ghost shrink-0" onClick={onNewAgent}><Plus size={14} /> Nouveau Pok</button>
      </div>
      <Editor key={agent.id} agent={agent} ai={data.ai} onChange={onChange} onDirty={setDirty} />
    </div>
  );
}
