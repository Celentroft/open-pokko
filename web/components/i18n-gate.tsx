"use client";

import { useEffect, useState } from "react";
import { loadLanguage } from "@/lib/i18n";
import { PhonePreview, isPhoneRoute } from "@/components/phone-preview";

// Charge le dictionnaire de la langue avant d'importer l'application : ses textes sont construits à l'import,
// ils doivent donc trouver le dictionnaire déjà là. Le français n'a rien à charger.
// #/phone montre l'application dans un cadre de téléphone (voir components/phone-preview.tsx).
export function I18nGate() {
  const [App, setApp] = useState<null | (() => React.ReactNode)>(null);
  const [ready, setReady] = useState(false);
  const [phone, setPhone] = useState(false);
  useEffect(() => {
    const sync = () => setPhone(isPhoneRoute());
    sync();
    window.addEventListener("hashchange", sync);
    loadLanguage().then(() => setReady(true));
    return () => window.removeEventListener("hashchange", sync);
  }, []);
  useEffect(() => {
    if (ready && !phone && !App) import("@/components/app/pokko-app").then((m) => setApp(() => m.default));
  }, [ready, phone, App]);
  if (!ready) return null;
  if (phone) return <PhonePreview />;
  return App ? <App /> : null;
}
