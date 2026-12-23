"use client";

import { useEffect, useState } from "react";
import { loadLanguage } from "@/lib/i18n";

// Comme components/i18n-gate.tsx : la langue d'abord, le reste ensuite, car ses textes sont construits à l'import.
export function SharedGate() {
  const [App, setApp] = useState<null | (() => React.ReactNode)>(null);
  useEffect(() => {
    loadLanguage()
      .then(() => import("@/components/shared/shared-app"))
      .then((m) => setApp(() => m.SharedApp));
  }, []);
  return App ? <App /> : null;
}
