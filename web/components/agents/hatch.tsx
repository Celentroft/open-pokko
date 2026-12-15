"use client";

import { useMemo, useState } from "react";
import { Dices } from "lucide-react";
import { AgentAvatar } from "@/components/agents/agent-avatar";
import { ImportPok } from "@/components/agents/pok-file";
import { createDesk, useBurrows } from "@/components/app/desk";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/feedback";
import { Modal, ModalHeader } from "@/components/ui/modal";
import { SwitchRow } from "@/components/ui/switch";
import { Tip } from "@/components/ui/tip";
import { AGENT_TYPES, COLORS, DEFAULT_CONFIG, soulPrompt } from "@/lib/agents";
import { api } from "@/lib/client";
import { randomName } from "@/lib/names";
import { cn } from "@/lib/utils";
import { t } from "@/lib/i18n";

// Chaque rôle a sa couleur et sa forme de départ ; tout se change ensuite dans ses réglages.
const ROLES = [
  { type: "assistant", color: "#FF6B4A", shape: "pebble" },
  { type: "researcher", color: "#3B82F6", shape: "squircle" },
  { type: "organizer", color: "#10B981", shape: "leaf" },
  { type: "writer", color: "#EC4899", shape: "circle" },
  { type: "leader", color: "#8B5CF6", shape: "hexagon" },
  { type: "skeptic", color: "#F59E0B", shape: "square" },
  { type: "mentor", color: "#06B6D4", shape: "circle" },
  { type: "companion", color: "#EF4444", shape: "pebble" },
];

// Création d'un Pok : un rôle, un nom, et il éclot.
export function Hatch({ agents, onClose, onCreated }: { agents: any[]; onClose: () => void; onCreated: (id: string) => Promise<void> }) {
  const taken = useMemo(() => agents.map((a) => a.name), [agents]);
  const [role, setRole] = useState(() => ROLES.find((r) => !agents.some((a) => a.type === r.type)) ?? ROLES[0]);
  const [name, setName] = useState(() => randomName(taken));
  const [busy, setBusy] = useState(false);
  // Un bureau à lui (terrier) : navigateur et écran, prêt à piloter. Proposé si le serveur sait le créer.
  const burrows = useBurrows();
  const [desk, setDesk] = useState(true);
  const toast = useToast();

  // Une couleur déjà portée par quelqu'un d'autre : on en prend une libre, pour les reconnaître d'un coup d'œil.
  const colorOf = (r) => {
    const used = new Set(agents.map((a) => a.color));
    return used.has(r.color) ? (COLORS.find((c) => !used.has(c)) ?? r.color) : r.color;
  };
  const config = { ...DEFAULT_CONFIG, name: name.trim(), type: role.type, color: colorOf(role), shape: role.shape, prompt: soulPrompt(role.type) };

  async function create(e) {
    e.preventDefault();
    if (!name.trim() || busy) return;
    setBusy(true);
    try {
      const { id } = await api("agents", "POST", { config });
      if (burrows && desk) await createDesk(id).catch((error) => toast(t("Son bureau n’a pas pu être créé"), { tone: "error", detail: error.message }));
      await onCreated(id);
    } catch (error) {
      toast(t("Il n’a pas pu naître"), { tone: "error", detail: error.message });
      setBusy(false);
    }
  }

  return (
    <Modal label={t("Nouveau Pok")} onClose={onClose} dismissable={!busy} className="max-w-[560px]">
      <ModalHeader onClose={onClose} className="pb-0" />
      <form onSubmit={create} className="flex max-h-[calc(92dvh-56px)] flex-col items-center overflow-y-auto px-6 pb-6 text-center max-sm:px-4">
        <span key={role.type} style={{ animation: "hop 420ms var(--ease-out) both" }}>
          <AgentAvatar agent={config} size={88} />
        </span>
        <h1 className="mt-5 text-page font-semibold">{t("Donne un rôle à ton Pok")}</h1>
        <div role="radiogroup" aria-label={t("Rôle")} className="mt-5 flex flex-wrap justify-center gap-2">
          {ROLES.map((r) => {
            const on = r === role;
            const color = colorOf(r);
            return (
              <button
                key={r.type}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => setRole(r)}
                className={cn("flex h-9 items-center gap-2 rounded-full border px-3.5 text-ui font-medium transition-colors", on ? "pl-1.5" : "border-border-strong text-muted-foreground hover:bg-accent hover:text-foreground")}
                // L'état actif prend la couleur du Pok : bordure et teinte douce.
                style={on ? { borderColor: `color-mix(in oklab, ${color} 45%, transparent)`, background: `color-mix(in oklab, ${color} 13%, transparent)`, color: `color-mix(in oklab, ${color} 72%, var(--foreground))` } : undefined}
              >
                {on && <AgentAvatar agent={{ ...config, color, shape: r.shape }} size={24} />}
                {AGENT_TYPES[r.type].label}
              </button>
            );
          })}
        </div>
        <p className="mt-4 min-h-10 max-w-sm text-balance text-ui text-muted-foreground">{AGENT_TYPES[role.type].hint}</p>
        <div className="mt-4 w-full max-w-[320px] text-left">
          <label htmlFor="pok-name" className="mb-1.5 block text-ui font-medium">{t("Son nom")}</label>
          <div className="relative">
            <input id="pok-name" data-autofocus value={name} maxLength={32} autoComplete="off" onChange={(e) => setName(e.target.value)} className="field h-11 pr-11 text-body" />
            <Tip label={t("Nom au hasard")}>
              <Button variant="ghost" icon size="sm" aria-label={t("Nom au hasard")} onClick={() => setName(randomName([...taken, name]))} className="absolute right-1.5 top-1.5 text-ink-3 pointer-coarse:size-8"><Dices size={16} /></Button>
            </Tip>
          </div>
        </div>
        {burrows && (
          <div className="mt-4 w-full max-w-[320px] text-left">
            <SwitchRow title={t("Lui donner un bureau")} description={t("Un ordinateur à lui, avec un navigateur : il peut se connecter à tes sites et tu le regardes faire.")} checked={desk} onChange={setDesk} className="p-3" />
          </div>
        )}
        <Button type="submit" variant="primary" size="lg" busy={busy} disabled={!name.trim()} className="mt-5 w-full max-w-[320px]">{t("Faire éclore {0}", name.trim() || t("ton Pok"))}</Button>
        <div className="mt-2"><ImportPok onImported={onCreated} /></div>
      </form>
    </Modal>
  );
}
