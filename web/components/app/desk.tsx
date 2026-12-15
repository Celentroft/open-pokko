"use client";

import { useEffect, useState } from "react";
import { MonitorPlay } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/feedback";
import { api } from "@/lib/client";
import { t } from "@/lib/i18n";

// Le serveur sait-il créer un terrier tout seul ? Demandé une fois par page.
let asked: Promise<boolean> | null = null;
export function useBurrows() {
  const [available, setAvailable] = useState(false);
  useEffect(() => {
    asked ??= api("computers").then((r) => !!r.burrows, () => false);
    asked.then(setAvailable);
  }, []);
  return available;
}

// Crée un terrier (un bureau Linux avec navigateur), pour un Pok ou pour tous.
export async function createDesk(agentId?: string, name?: string) {
  return api("computers", "POST", agentId ? { agentId } : { name });
}

export function CreateDesk({ agentId, name, onDone, className, variant = "secondary" }: { agentId?: string; name?: string; onDone: () => Promise<any> | void; className?: string; variant?: "primary" | "secondary" }) {
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  async function create() {
    setBusy(true);
    try {
      await createDesk(agentId, name);
      await onDone();
      toast(t("Bureau prêt : il démarre dans quelques secondes"));
    } catch (e) {
      toast(t("Bureau non créé"), { tone: "error", detail: e.message });
    }
    setBusy(false);
  }
  return (
    <Button variant={variant} busy={busy} onClick={create} className={className}>
      <MonitorPlay size={16} /> {busy ? t("Préparation du bureau…") : agentId ? t("Lui créer un bureau") : t("Créer un bureau")}
    </Button>
  );
}
