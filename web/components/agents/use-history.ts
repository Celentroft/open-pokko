import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useToast } from "@/components/ui/feedback";
import { api } from "@/lib/client";
import { t } from "@/lib/i18n";

// L'app ne tient à jour que les derniers messages (`recent`) ; les plus anciens se chargent à la demande.
export function useHistory(agentId: string, recent: any[], first?: number) {
  const [older, setOlder] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const toast = useToast();
  const start = recent[0]?.id;

  // De nouveaux messages poussent les plus vieux hors de `recent` : on les garde, sans trou dans la lecture.
  const before = useRef(recent);
  useEffect(() => {
    const out = before.current.filter((m) => m.id < start);
    before.current = recent;
    // Conversation effacée : les anciens partent avec.
    if (!recent.length) setOlder((o) => (o.length ? [] : o));
    else if (out.length) setOlder((o) => (o.length ? [...o, ...out.filter((m) => m.id > o.at(-1).id)] : o));
  }, [recent, start]);

  const messages = useMemo(() => (recent.length && older.length ? [...older.filter((m) => m.id < start), ...recent] : recent), [older, recent, start]);
  const top = messages[0]?.id;

  // Une page de plus, ou tout jusqu'au message `from`.
  const loadOlder = useCallback(
    async (from?: number) => {
      if (!top) return;
      setLoading(true);
      try {
        const page = await api(`messages?agentId=${agentId}&before=${top}${from ? `&from=${from}` : ""}`);
        setOlder((o) => [...page.filter((m) => !o.length || m.id < o[0].id), ...(o.length ? o : [])]);
      } catch (e) {
        toast(t("Impossible de charger la suite"), { tone: "error", detail: e.message });
      }
      setLoading(false);
    },
    [agentId, top, toast],
  );

  return { messages, loadOlder, loading, more: !!top && first !== undefined && first < top };
}
