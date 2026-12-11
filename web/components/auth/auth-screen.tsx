"use client";

import { useState } from "react";
import { LivePok } from "@/components/brand/live-pok";
import { CozyBackdrop, POK_COLORS, Wordmark } from "@/components/brand/pok";
import { Button } from "@/components/ui/button";
import { Field, SecretInput } from "@/components/ui/field";
import { api } from "@/lib/client";
import { t } from "@/lib/i18n";

export function AuthScreen({ setup, onDone }: { setup?: any; onDone?: (...args: any[]) => any }) {
  const [mode, setMode] = useState(setup.needsAdmin ? "register" : "login");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const register = mode === "register";

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api("auth", "POST", { mode, ...Object.fromEntries(new FormData(event.currentTarget)) });
      await onDone();
    } catch (e) {
      setError(e.message);
      setBusy(false);
    }
  }

  return (
    <main className="cozy relative grid min-h-dvh place-items-center bg-background px-4 py-10 text-foreground">
      <CozyBackdrop />
      <div className="relative z-10 w-full max-w-[400px]" style={{ animation: "fade-up 360ms var(--ease-out) both" }}>
        {/* La bande, Pip au milieu */}
        <div className="flex items-end justify-center gap-2" aria-hidden>
          <LivePok color={POK_COLORS.amber} mood="happy" size={48} style={{ animation: "hop 500ms var(--ease-out) 250ms both" }} />
          <LivePok size={92} style={{ animation: "hop 600ms var(--ease-out) 80ms both" }} />
          <LivePok color={POK_COLORS.mint} mood="wow" size={48} style={{ animation: "hop 500ms var(--ease-out) 380ms both" }} />
        </div>
        <Wordmark className="mt-4 block text-center text-[44px]" />
        <div className="cozy-panel mt-7 rounded-panel p-6 sm:p-8">
        <h1 className="text-center font-display text-[24px] font-bold leading-tight">
          {setup.needsAdmin ? t("Crée le compte admin") : register ? t("Crée ton compte") : t("Content de te revoir !")}
        </h1>
        <p className="mt-1 text-center text-muted-foreground">
          {setup.needsAdmin ? t("Tes Poks n’attendent plus que toi.") : t("Connexion à {0}.", setup.instanceName)}
        </p>
        <form key={mode} onSubmit={submit} className="mt-6 flex flex-col gap-4">
          {register && (
            <Field label={t("Prénom ou pseudo")}>{(p) => <input {...p} className="field" name="name" autoComplete="name" required autoFocus maxLength={40} />}</Field>
          )}
          <Field label={t("E-mail")}>
            {(p) => <input {...p} className="field" name="email" type="email" autoComplete="email" inputMode="email" required autoFocus={!register} />}
          </Field>
          <Field label={t("Mot de passe")} hint={register ? t("8 caractères minimum.") : undefined}>
            {(p) => <SecretInput {...p} name="password" autoComplete={register ? "new-password" : "current-password"} minLength={8} required />}
          </Field>
          {error && <p role="alert" className="-mt-1 text-caption text-destructive">{error}</p>}
          <Button type="submit" variant="primary" busy={busy} className="btn-big mt-2">
            {setup.needsAdmin ? t("Commencer") : register ? t("Créer le compte") : t("Se connecter")}
          </Button>
        </form>
        {!setup.needsAdmin && setup.registrationOpen && (
          <p className="mt-5 text-center text-ui text-muted-foreground">
            {register ? t("Déjà un compte ?") : t("Pas encore de compte ?")}{" "}
            <button
              type="button"
              onClick={() => {
                setMode(register ? "login" : "register");
                setError("");
              }}
              className="font-medium text-brand-text hover:underline"
            >
              {register ? t("Se connecter") : t("Créer un compte")}
            </button>
          </p>
        )}
        </div>
        <p className="mt-5 text-center text-caption text-ink-3">{t("Auto-hébergé : tes données restent sur ton serveur.")}</p>
      </div>
    </main>
  );
}
