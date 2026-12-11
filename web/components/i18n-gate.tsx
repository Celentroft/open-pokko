"use client";

import { useEffect, useState } from "react";
import { loadLanguage } from "@/lib/i18n";

// Charge le dictionnaire de la langue avant d'importer l'application : ses textes sont construits à l'import,
// ils doivent donc trouver le dictionnaire déjà là. Le français n'a rien à charger.
export function I18nGate() {
  const [App, setApp] = useState<null | (() => React.ReactNode)>(null);
  useEffect(() => {
    loadLanguage()
      .then(() => import("@/components/app/pokko-app"))
      .then((m) => setApp(() => m.default));
  }, []);
  return App ? <App /> : null;
}
