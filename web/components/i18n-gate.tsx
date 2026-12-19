"use client";

import { useEffect, useState } from "react";
import { loadLanguage } from "@/lib/i18n";
import { PhonePreview, isPhoneRoute } from "@/components/phone-preview";
import { Splash, READY } from "@/components/splash";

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
    // L'état du compte part en même temps que le code de l'app, sans attendre qu'il soit là (voir loadState dans lib/client.ts).
    if (!isPhoneRoute()) globalThis.__pokkoState = fetch("/api/state?log=0");
    return () => window.removeEventListener("hashchange", sync);
  }, []);
  useEffect(() => {
    if (ready && !phone && !App) import("@/components/app/pokko-app").then((m) => setApp(() => m.default));
  }, [ready, phone, App]);
  // L'app s'annonce prête : elle arrive derrière l'écran de lancement qui s'efface.
  const [arrived, setArrived] = useState(false);
  useEffect(() => {
    const on = () => setArrived(true);
    window.addEventListener(READY, on);
    return () => window.removeEventListener(READY, on);
  }, []);
  if (phone) return ready ? <PhonePreview /> : null;
  return (
    <>
      <Splash />
      {ready && App && (
        <div className={arrived ? "app-arrive" : undefined}>
          <App />
        </div>
      )}
    </>
  );
}
