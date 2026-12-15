"use client";

import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { AgentAvatar } from "@/components/agents/agent-avatar";
import { Button } from "@/components/ui/button";
import { Field, SecretInput } from "@/components/ui/field";
import { Modal, ModalHeader } from "@/components/ui/modal";
import { Menu } from "@/components/ui/menu";
import { AGENT_TYPES, offlineReason } from "@/lib/agents";
import { api } from "@/lib/client";
import { fromServer, t } from "@/lib/i18n";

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
// Le bouton ouvre une fenêtre où l'on donne le compte à utiliser : le Pok travaille avec, sans deviner.
export function HandOffButton({ able, agent, choose, text, email: suggested = "", onAsk, onAllow, onDone }: { able: any[]; agent: any; choose: (id: string) => void; text: string; email?: string; onAsk: (agent: any, text: string) => void; onAllow: (agent: any) => Promise<void>; onDone?: () => void }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="flex shrink-0 items-center gap-1">
      <Button variant="primary" onClick={() => setOpen(true)}><AgentAvatar agent={agent} size={18} /> {t("Confier à {0}", agent.name)}</Button>
      {able.length > 1 && (
        <Menu
          label={t("Choisir le Pok")}
          width={240}
          items={[{ heading: t("Qui s’en occupe ?") }, ...able.map((a) => ({ label: <span className="flex items-center gap-2"><AgentAvatar agent={a} size={18} /> {a.name}</span>, checked: a.id === agent.id, onSelect: () => choose(a.id) }))]}
          trigger={<Button icon aria-label={t("Choisir le Pok")}><ChevronDown size={17} /></Button>}
        />
      )}
      {open && <HandOffModal agent={agent} text={text} email={suggested} onAsk={onAsk} onAllow={onAllow} onClose={() => setOpen(false)} onDone={onDone} />}
    </div>
  );
}

function HandOffModal({ agent, text, email: suggested, onAsk, onAllow, onClose, onDone }: { agent: any; text: string; email: string; onAsk: (agent: any, text: string) => void; onAllow: (agent: any) => Promise<void>; onClose: () => void; onDone?: () => void }) {
  const [email, setEmail] = useState(suggested);
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      // Le compte reste sur le serveur (30 min, jamais en base) ; le Pok ne reçoit que l'adresse.
      await api(`agents/${agent.id}/account`, "POST", { email: email.trim(), password });
      if (!agent.computer) await onAllow(agent);
      onAsk(agent, t("{0} avec le compte {1}", text, email.trim()));
      onClose();
      onDone?.();
    } catch (e) {
      setError(e.message);
      setBusy(false);
    }
  }
  return (
    <Modal label={t("Confier à {0}", agent.name)} onClose={onClose} dismissable={!busy} className="max-w-[440px]">
      <ModalHeader title={t("Confier à {0}", agent.name)} onClose={busy ? undefined : onClose} />
      <form onSubmit={submit} className="flex flex-col gap-4 px-6 pb-6 pt-2 max-sm:px-4">
        <p className="text-muted-foreground">{t("Le compte avec lequel {0} doit se connecter. Il tape tout lui-même ; tu n’auras qu’à valider sur ton téléphone si on te le demande.", agent.name)}</p>
        <Field label={t("Adresse e-mail du compte")}>
          {(props) => <input {...props} type="email" required autoFocus autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="jo@exemple.fr" className="field" />}
        </Field>
        <Field label={t("Mot de passe (facultatif)")} hint={t("Jamais montré à l’IA ni enregistré : tapé seulement sur la page de connexion officielle, puis oublié au bout de 30 minutes. Sans lui, tu le taperas toi-même sur le bureau.")}>
          {(props) => <SecretInput {...props} autoComplete="off" value={password} onChange={(e) => setPassword(e.target.value)} />}
        </Field>
        {error && <p className="text-ui text-red">{fromServer(error)}</p>}
        <div className="flex justify-end gap-2">
          <Button type="button" onClick={onClose} disabled={busy}>{t("Annuler")}</Button>
          <Button type="submit" variant="primary" busy={busy}><AgentAvatar agent={agent} size={18} /> {t("Confier à {0}", agent.name)}</Button>
        </div>
      </form>
    </Modal>
  );
}
