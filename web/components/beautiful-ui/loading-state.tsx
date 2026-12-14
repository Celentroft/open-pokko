"use client";

import { useEffect, useState } from "react";
import { AgentAvatar } from "@/components/agents/agent-avatar";
import { num } from "@/lib/format";
import { t } from "@/lib/i18n";
import { Shimmer } from "./shimmer";

// Le Pok au travail : son avatar porte l'état, une ligne scintillante dit le reste.
export function LoadingState({ label = t("Réflexion"), agent, mood = "thinking" }: { label?: any; agent?: any; mood?: string }) {
  const [ds, setDs] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setDs((d) => d + 1), 100);
    return () => clearInterval(t);
  }, []);

  return (
    <div role="status" className="bui flex min-h-8 w-fit items-center gap-2.5 pl-0.5">
      {agent && <AgentAvatar agent={{ ...agent, paused: false, offline: null }} size={24} mood={mood} />}
      <Shimmer className="text-ui font-medium">{label}</Shimmer>
      {/* Les premières secondes n'intéressent personne. */}
      {ds > 30 && <span aria-hidden className="text-micro tabular-nums text-ink-3">{num(Math.floor(ds / 10))} s</span>}
    </div>
  );
}
