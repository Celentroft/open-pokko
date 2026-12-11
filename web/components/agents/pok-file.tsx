"use client";

import { useRef, useState } from "react";
import { Package, Share2, Upload } from "lucide-react";
import { AgentAvatar } from "@/components/agents/agent-avatar";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/feedback";
import { Modal, ModalHeader } from "@/components/ui/modal";
import { AGENT_TYPES } from "@/lib/agents";
import { api } from "@/lib/client";
import { t } from "@/lib/i18n";

const CHOICE = "flex items-start gap-3.5 rounded-[22px] border-2 border-border bg-surface p-4 text-left shadow-[0_5px_0_var(--edge)] hover:border-brand";
const plural = (n: number, word: string) => `${n} ${word}${n > 1 ? "s" : ""}`;

// Emporter un Pok : tout, pour le déménager ; ou seulement qui il est, pour le partager.
export function ExportPok({ agent, onClose }: { agent: any; onClose: () => void }) {
  const choice = (mode: string, Icon: any, title: string, detail: string) => (
    <a href={`/api/agents/${agent.id}/export/${mode}`} download onClick={() => setTimeout(onClose, 300)} className={CHOICE}>
      <Icon size={22} className="mt-0.5 shrink-0 text-brand" />
      <span>
        <span className="block font-semibold">{title}</span>
        <span className="mt-0.5 block text-ui text-muted-foreground">{detail}</span>
      </span>
    </a>
  );
  return (
    <Modal label={t("Exporter {0}", agent.name)} onClose={onClose} className="max-w-[480px]">
      <ModalHeader title={t("Mettre {0} dans un .pok", agent.name)} onClose={onClose} />
      <div className="flex flex-col gap-4 px-6 pb-6 pt-2 max-sm:px-4">
        {choice("soul", Share2, t("Pour le partager"), t("Son nom, son look et son caractère. Rien sur toi."))}
        {choice("full", Package, t("Pour le déménager"), t("Tout : aussi ses souvenirs, ses rappels, votre conversation et tes fichiers. Garde ce fichier pour toi."))}
      </div>
    </Modal>
  );
}

const read = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1] ?? "");
    reader.onerror = () => reject(new Error("Fichier illisible."));
    reader.readAsDataURL(file);
  });

// Accueillir un Pok depuis un fichier : on montre qui c'est avant de le créer.
export function ImportPok({ onImported }: { onImported: (id: string) => Promise<void> }) {
  const input = useRef<HTMLInputElement>(null);
  const [found, setFound] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const failed = (e: Error) => toast(t("Impossible d’ouvrir ce Pok"), { tone: "error", detail: e.message });

  async function pick(file: File) {
    try {
      const data = await read(file);
      setFound({ data, ...(await api("agents/import", "POST", { data, preview: true })) });
    } catch (e) {
      failed(e);
    }
  }
  async function welcome() {
    setBusy(true);
    try {
      const { id } = await api("agents/import", "POST", { data: found.data });
      await onImported(id);
    } catch (e) {
      failed(e);
      setBusy(false);
    }
  }
  const inside = found
    ? [found.memories && plural(found.memories, "souvenir"), found.reminders && plural(found.reminders, "rappel"), found.messages && plural(found.messages, "message"), found.files && plural(found.files, "fichier")].filter(Boolean)
    : [];

  return (
    <>
      <input
        ref={input}
        type="file"
        accept=".pok"
        hidden
        onChange={(e) => {
          if (e.target.files[0]) pick(e.target.files[0]);
          e.target.value = "";
        }}
      />
      <button type="button" onClick={() => input.current.click()} className="flex h-11 items-center gap-2 rounded-full px-4 text-[16px] text-muted-foreground hover:text-foreground">
        <Upload size={17} /> {t("J’ai déjà un fichier .pok")}
      </button>
      {found && (
        <Modal label={t("Accueillir {0}", found.config.name)} onClose={() => setFound(null)} className="max-w-[440px]">
          <ModalHeader title={t("Quelqu’un frappe à la porte")} onClose={() => setFound(null)} />
          <div className="flex flex-col items-center gap-3 px-6 pb-6 pt-2 text-center">
            <AgentAvatar agent={{ ...found.config, paused: false, offline: null }} size={110} />
            <p className="text-[24px] font-bold">{found.config.name}</p>
            <p className="text-muted-foreground">
              {AGENT_TYPES[found.config.type]?.label}
              {inside.length ? t(" · avec {0}", inside.join(", ")) : ""}
            </p>
            {found.config.prompt && (
              <p className="max-h-32 w-full overflow-y-auto whitespace-pre-wrap rounded-card bg-muted px-4 py-3 text-left text-ui">{found.config.prompt}</p>
            )}
            <Button variant="primary" busy={busy} onClick={welcome}>{t("Accueillir")} {found.config.name}</Button>
          </div>
        </Modal>
      )}
    </>
  );
}
