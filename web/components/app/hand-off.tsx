"use client";

import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { AgentAvatar } from "@/components/agents/agent-avatar";
import { Button } from "@/components/ui/button";
import { Menu } from "@/components/ui/menu";
import { AGENT_TYPES, offlineReason } from "@/lib/agents";
import { t } from "@/lib/i18n";

// Confier une tâche faite dans le navigateur piloté (brancher un service…) à un Pok.
// L'utilisateur choisit lequel ; par défaut, le premier qui a déjà un ordinateur.

// Qui peut le faire, et ce qu'il manque sinon.
export function whoCan(agents: any[], computers: any[]): { able: any[]; missing?: keyof typeof MISSING } {
  const ready = computers.filter((c) => c.web && c.online && !c.paused);
  if (!ready.length) return { able: [], missing: computers.some((c) => !c.burrow && c.online) ? "browser" : computers.some((c) => !c.burrow) ? "offline" : "computer" };
  const able = agents.filter((a) => !offlineReason(a) && !a.untrusted && AGENT_TYPES[a.type]?.tools !== "none" && (!a.computerId || ready.some((c) => c.id === a.computerId)));
  // D'abord ceux qui ont déjà un ordinateur : ils n'ont rien à demander.
  const sorted = [...able.filter((a) => a.computer), ...able.filter((a) => !a.computer)];
  return sorted.length ? { able: sorted } : { able: [], missing: "pok" };
}

export const MISSING = {
  computer: t("Un Pok s’occupe de tout, dans un navigateur qu’il pilote sur ton ordinateur. Il faut d’abord relier ton ordinateur avec Pokko Nest."),
  offline: t("Un Pok s’occupe de tout, sur ton ordinateur. Ouvre d’abord Pokko Nest dessus."),
  browser: t("Presque prêt : dans Pokko Nest, active « Navigateur » pour que tes Poks puissent faire la configuration."),
  pok: t("Il te faut un Pok réveillé, avec des outils, pour faire la configuration."),
};

// Le Pok choisi (état partagé entre le texte et le bouton d'une carte).
export function useHandOff(able: any[]) {
  const [chosen, setChosen] = useState<string | null>(null);
  return { agent: able.find((a) => a.id === chosen) ?? able[0] ?? null, choose: setChosen };
}

// « Confier à X » et, s'il y a plusieurs Poks capables, la flèche pour en choisir un autre.
export function HandOffButton({ able, agent, choose, text, onAsk, onAllow, onDone }: { able: any[]; agent: any; choose: (id: string) => void; text: string; onAsk: (agent: any, text: string) => void; onAllow: (agent: any) => Promise<void>; onDone?: () => void }) {
  const [busy, setBusy] = useState(false);
  async function go() {
    setBusy(true);
    try {
      if (!agent.computer) await onAllow(agent);
      onAsk(agent, text);
      onDone?.();
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="flex shrink-0 items-center gap-1">
      <Button variant="primary" busy={busy} onClick={go}><AgentAvatar agent={agent} size={18} /> {t("Confier à {0}", agent.name)}</Button>
      {able.length > 1 && (
        <Menu
          label={t("Choisir le Pok")}
          width={240}
          items={[{ heading: t("Qui s’en occupe ?") }, ...able.map((a) => ({ label: <span className="flex items-center gap-2"><AgentAvatar agent={a} size={18} /> {a.name}</span>, checked: a.id === agent.id, onSelect: () => choose(a.id) }))]}
          trigger={<Button icon aria-label={t("Choisir le Pok")} disabled={busy}><ChevronDown size={17} /></Button>}
        />
      )}
    </div>
  );
}
