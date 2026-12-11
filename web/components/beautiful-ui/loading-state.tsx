"use client";

import { useEffect, useState } from "react";
import { num } from "@/lib/format";
import { Shimmer } from "./shimmer";
import { t } from "@/lib/i18n";

// Chargeur en grille de pixels, avec libellé scintillant et chronomètre.
const DELAYS = Array.from({ length: 9 }, (_, i) => ((i % 3) + Math.abs(Math.floor(i / 3) - 1)) * 90);

export function LoadingState({ label = t("Réflexion") }: { label?: any }) {
  const [ds, setDs] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setDs((d) => d + 1), 100);
    return () => clearInterval(t);
  }, []);

  return (
    <div role="status" className="bui flex min-h-8 w-fit items-center gap-2.5">
      <span aria-hidden className="grid shrink-0 grid-cols-[repeat(3,4px)] gap-0.5">
        {DELAYS.map((delay, i) => (
          <span key={i} className="size-1 rounded-[1px] bg-ink" style={{ opacity: 0.15, animation: `pixel-on 650ms ease-in-out ${delay}ms infinite` }} />
        ))}
      </span>
      <Shimmer className="text-ui font-medium">{label}</Shimmer>
      <span className="text-caption tabular-nums text-ink-3">{num(ds / 10, { minimumFractionDigits: 1, maximumFractionDigits: 1 })} s</span>
    </div>
  );
}
