import { useEffect, useState } from "react";
import { api } from "@/lib/client";

// Les actions d'un an, pour les statistiques. undefined : en route. Relues quand un message arrive.
export function useLog(data: any): any[] | undefined {
  const [log, setLog] = useState<any[] | undefined>(data.log);
  const given = !!data.log;
  useEffect(() => {
    if (given) return;
    let left = false;
    api("activity").then((r) => left || setLog(r.log), () => left || setLog((l) => l ?? []));
    return () => void (left = true);
  }, [given, data.messages]);
  return log;
}
