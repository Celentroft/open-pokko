"use client";

import { useId, useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { cn } from "@/lib/utils";
import { t } from "@/lib/i18n";

// Champ avec libellé, aide et message d'erreur sous le champ concerné.
export function Field({ label, hint, error, children, className, id: given, aside }: { label?: any; hint?: any; error?: any; children?: React.ReactNode | ((props: Record<string, any>) => React.ReactNode); className?: string; id?: string; aside?: any }) {
  const auto = useId();
  const id = given ?? auto;
  const child = typeof children === "function" ? children({ id, "aria-invalid": error ? true : undefined, "aria-describedby": hint || error ? `${id}-help` : undefined }) : children;
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      {label && (
        <div className="flex items-baseline justify-between gap-3">
          <label htmlFor={id} className="text-ui font-medium">{label}</label>
          {aside}
        </div>
      )}
      {child}
      {(error || hint) && (
        <p id={`${id}-help`} role={error ? "alert" : undefined} className={cn("text-caption", error ? "text-destructive" : "text-muted-foreground")}>
          {error || hint}
        </p>
      )}
    </div>
  );
}

// Mot de passe ou clé API, avec bouton pour afficher le texte.
export function SecretInput({ className, ...props }: { className?: string; [key: string]: any }) {
  const [shown, setShown] = useState(false);
  return (
    <div className="relative">
      <input {...props} type={shown ? "text" : "password"} className={cn("field pr-10", className)} />
      <button
        type="button"
        onClick={() => setShown(!shown)}
        aria-label={shown ? t("Masquer") : t("Afficher")}
        aria-pressed={shown}
        className="absolute inset-y-0 right-0 grid w-10 place-items-center rounded-r-control text-ink-3 hover:text-foreground"
      >
        {shown ? <EyeOff size={16} /> : <Eye size={16} />}
      </button>
    </div>
  );
}
