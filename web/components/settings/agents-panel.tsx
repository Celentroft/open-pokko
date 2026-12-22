"use client";

import { useEffect, useState } from "react";
import { Bot, ChevronDown, Pause, Pencil, Play, Plus, Send, Trash2, Unplug } from "lucide-react";
import { AgentAvatar } from "@/components/agents/agent-avatar";
import { BehaviourFields, ChannelFields, IdentityFields, PLATFORM } from "@/components/agents/agent-form";
import { SERVICE_COLORS, ServiceIcon } from "@/components/brand/services";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { useConfirm, useToast } from "@/components/ui/feedback";
import { SectionTitle } from "@/components/ui/page";
import { AGENT_TYPES } from "@/lib/agents";
import { api } from "@/lib/client";
import { cn } from "@/lib/utils";
import { fromServer, t } from "@/lib/i18n";

// Champs de configuration qu'on compare pour savoir s'il reste des changements non enregistrés.
const FIELDS = ["name", "color", "shape", "eyes", "mouth", "pattern", "banner", "accessory", "type", "prompt", "model", "provider", "voice", "untrusted", "wake"];
const pick = (a) => JSON.stringify(FIELDS.map((k) => a[k]));

// État du bot. Vers un groupe Telegram, il ne fait qu'envoyer : « ok ».
const LIVE = {
  ok: { dot: "bg-success", text: (c) => t("Envoie vers {0}", c.target) },
  online: { dot: "bg-success", text: (c, platform) => (platform === "telegram" || platform === "slack" || platform === "teams" ? t("En ligne : écris-lui en message privé") : t("En ligne · salon {0}", c.target)) },
  connecting: { dot: "animate-pulse bg-warning", text: () => t("Connexion…") },
  waiting: { dot: "bg-warning", text: () => t("Écris-lui un premier message dans Teams") },
  reconnecting: { dot: "animate-pulse bg-warning", text: () => t("Reconnexion…") },
  refused: { dot: "bg-destructive", text: (c) => c.live.error ? fromServer(c.live.error) : t("Connexion refusée") },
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
      toast(kind === "test" ? t("Message non envoyé") : t("Action impossible"), { tone: "error", detail: e.message });
    }
    setBusy(null);
  }

  if (current && editing) {
    return (
      <div className="flex flex-col gap-2">
        <ChannelFields platform={platform} agentId={agent.id} keepToken value={draft} onChange={(v) => (v ? setDraft(v) : (setEditing(false), setDraft(null)))} />
        <div className="flex justify-end gap-2">
          <Button onClick={() => (setEditing(false), setDraft(null))}>{t("Annuler")}</Button>
          <Button
            variant="primary"
            busy={busy === "connect"}
            disabled={!draft?.target}
            onClick={() => run("connect", () => api(`agents/${agent.id}`, "PATCH", { [platform]: draft }), t("Bot {0} mis à jour", name))}
          >
            {t("Enregistrer")}
          </Button>
        </div>
      </div>
    );
  }

  if (!current) {
    return (
      <div className="flex flex-col gap-2">
        <ChannelFields platform={platform} agentId={agent.id} value={draft} onChange={setDraft} />
        {draft && (
          <Button
            variant="primary"
            className="self-end"
            busy={busy === "connect"}
            disabled={!draft.token || !draft.target || (platform === "slack" && !draft.appToken) || (platform === "teams" && !(draft.appId && draft.tenant))}
            onClick={() => run("connect", () => api(`agents/${agent.id}`, "PATCH", { [platform]: draft }), t("Bot {0} connecté", name))}
          >
            {t("Connecter le bot")}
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
          {LIVE[live ?? "ok"].text(current, platform)}
        </div>
      </div>
      <div className="flex gap-2">
        <Button size="sm" busy={busy === "test"} onClick={() => run("test", () => api(`agents/${agent.id}/test`, "POST", { platform }), t("Message de test envoyé sur {0}", name))}>
          <Send size={14} /> {t("Tester")}
        </Button>
        <Button size="sm" variant={live === "refused" ? "primary" : "secondary"} onClick={() => (setDraft({ token: "", ...(platform === "slack" ? { appToken: "" } : {}), ...(platform === "teams" ? { appId: current.appId, tenant: current.tenant } : {}), target: current.target }), setEditing(true))}>
          <Pencil size={14} /> {t("Modifier")}
        </Button>
        <Button
          size="sm"
          variant="ghost"
          busy={busy === "remove"}
          onClick={async () => {
            if (await confirm({ title: t("Retirer le bot {0} ?", name), body: t("{0} n’écrira plus sur {1}. Il faudra ressaisir le token pour le reconnecter.", agent.name, name), action: "Retirer", danger: true })) {
              run("remove", () => api(`agents/${agent.id}`, "PATCH", { [platform]: null }), t("Bot {0} retiré", name));
            }
          }}
        >
          <Unplug size={14} /> {t("Retirer")}
        </Button>
      </div>
    </div>
  );
}

function Editor({ agent, ai, onChange, onDirty, onArena }: { agent?: any; ai?: any; onChange?: (...args: any[]) => any; onDirty?: (...args: any[]) => any; onArena?: () => void }) {
  const [config, setConfig] = useState(agent);
  const [busy, setBusy] = useState(false);
  const [pausing, setPausing] = useState(false);
  const toast = useToast();
  const confirm = useConfirm();
  const dirty = pick(config) !== pick(agent);
  const [nameError, setNameError] = useState("");

  useEffect(() => onDirty(dirty), [dirty, onDirty]);

  async function save() {
    if (!config.name.trim()) return setNameError(t("Donne un nom à ton Pok."));
    setNameError("");
    setBusy(true);
    try {
      await api(`agents/${agent.id}`, "PATCH", { config: Object.fromEntries(FIELDS.map((k) => [k, config[k]])) });
      await onChange();
      toast(t("Modifications enregistrées"));
    } catch (e) {
      toast(t("Enregistrement impossible"), { tone: "error", detail: e.message });
    }
    setBusy(false);
  }

  // La pause n'envoie que `paused` : les modifications en cours restent en brouillon.
  async function togglePause() {
    setPausing(true);
    try {
      await api(`agents/${agent.id}`, "PATCH", { config: { paused: !agent.paused } });
      await onChange();
      toast(agent.paused ? t("{0} est relancé", agent.name) : t("{0} est en pause", agent.name));
    } catch (e) {
      toast(t("Action impossible"), { tone: "error", detail: e.message });
    }
    setPausing(false);
  }

  async function remove() {
    const ok = await confirm({
      title: t("Supprimer {0} ?", agent.name),
      body: t("Sa configuration, ses bots et sa conversation seront supprimés. Cette action est définitive."),
      action: "Supprimer",
      danger: true,
    });
    if (!ok) return;
    try {
      await api(`agents/${agent.id}`, "DELETE");
      onDirty(false);
      await onChange();
      toast(t("{0} a été supprimé", agent.name));
    } catch (e) {
      toast(t("Suppression impossible"), { tone: "error", detail: e.message });
    }
  }

  return (
    <div className="flex flex-col gap-8 pb-4">
      <section>
        <SectionTitle>{t("Identité")}</SectionTitle>
        <IdentityFields config={config} onChange={setConfig} error={nameError} />
      </section>
      <section>
        <SectionTitle>{t("Comportement")}</SectionTitle>
        <BehaviourFields config={config} onChange={setConfig} ai={ai} onArena={onArena} />
      </section>
      <section>
        <SectionTitle>{t("Bots")}</SectionTitle>
        <div className="flex flex-col gap-3">
          {Object.keys(PLATFORM).map((p) => <Channel key={p} agent={agent} platform={p} onChange={onChange} />)}
        </div>
      </section>
      <section>
        <SectionTitle>{t("État")}</SectionTitle>
        <div className="flex flex-col divide-y divide-border rounded-card border border-border">
          <div className="flex items-center gap-3 p-4">
            <div className="flex-1">
              <div className="font-medium">{agent.paused ? t("En pause") : t("Actif")}</div>
              <div className="text-caption text-muted-foreground">{agent.paused ? t("Le Pok ne répond plus tant qu’il est en pause.") : t("Le Pok répond et prend ses initiatives.")}</div>
            </div>
            <Button size="sm" busy={pausing} onClick={togglePause}>{agent.paused ? <><Play size={14} /> {t("Relancer")}</> : <><Pause size={14} /> {t("Mettre en pause")}</>}</Button>
          </div>
          <div className="flex items-center gap-3 p-4">
            <div className="flex-1">
              <div className="font-medium text-destructive">{t("Supprimer le Pok")}</div>
              <div className="text-caption text-muted-foreground">{t("Définitif.")}</div>
            </div>
            <Button size="sm" variant="danger" onClick={remove}><Trash2 size={14} /> {t("Supprimer")}</Button>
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
        <span className="flex-1 text-ui font-medium">{t("Modifications non enregistrées")}</span>
        <Button size="sm" variant="ghost" onClick={() => setConfig(agent)} tabIndex={dirty ? 0 : -1}>{t("Annuler")}</Button>
        <Button size="sm" variant="primary" busy={busy} onClick={save} tabIndex={dirty ? 0 : -1}>{t("Enregistrer")}</Button>
      </div>
    </div>
  );
}

export function AgentsPanel({ data, onChange, initialId, onNewAgent, onArena, onDirty = () => {} }: { data?: any; onChange?: (...args: any[]) => any; initialId?: any; onNewAgent?: (...args: any[]) => any; onArena?: () => void; onDirty?: (...args: any[]) => any }) {
  const [selected, setSelected] = useState(initialId);
  const [dirty, setDirty] = useState(false);
  const confirm = useConfirm();
  const agent = data.agents.find((a) => a.id === selected);

  useEffect(() => onDirty(dirty), [dirty, onDirty]);

  // Un second clic replie le Pok.
  async function choose(id) {
    if (dirty && agent && !(await confirm({ title: t("Abandonner les modifications ?"), body: t("Les changements apportés à {0} ne sont pas enregistrés.", agent.name), action: t("Abandonner"), danger: true }))) return;
    setDirty(false);
    setSelected(id === selected ? null : id);
  }

  if (!data.agents.length) {
    return (
      <EmptyState icon={Bot} title={t("Aucun Pok")} action={<Button variant="primary" onClick={onNewAgent}><Plus size={16} /> {t("Créer un Pok")}</Button>}>
        {t("Crée ton premier Pok pour le configurer ici.")}
      </EmptyState>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <ul className="divide-y divide-border rounded-card border border-border">
        {data.agents.map((a) => {
          const open = a.id === agent?.id;
          return (
            <li key={a.id} id={`settings-pok-${a.id}`} className="scroll-mt-4">
              <button
                type="button"
                aria-expanded={open}
                onClick={() => choose(a.id)}
                className="flex w-full items-center gap-3 rounded-card px-4 py-3 text-left transition-colors duration-120 hover:bg-accent/40"
              >
                <AgentAvatar agent={a} size={32} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{a.name}</span>
                  <span className="block truncate text-caption text-muted-foreground">{AGENT_TYPES[a.type]?.label}{a.paused ? ` · ${t("En pause")}` : ""}</span>
                </span>
                <ChevronDown size={16} className={cn("shrink-0 text-ink-3 transition-transform duration-200", open && "rotate-180")} />
              </button>
              {open && <div className="px-4 pt-4"><Editor key={a.id} agent={a} ai={data.ai} onChange={onChange} onDirty={setDirty} onArena={onArena} /></div>}
            </li>
          );
        })}
      </ul>
      <Button className="self-start" onClick={onNewAgent}><Plus size={14} /> {t("Nouveau Pok")}</Button>
    </div>
  );
}
