"use client";

import { PROVIDER_SERVICE, SERVICE_COLORS, ServiceIcon } from "@/components/brand/services";
import { Button } from "@/components/ui/button";
import { SectionTitle } from "@/components/ui/page";
import { list } from "@/lib/format";
import { cn } from "@/lib/utils";
import { t } from "@/lib/i18n";

const STATE = {
  on: "bg-success",
  off: "bg-ink-3",
  soon: "bg-ink-3",
  warn: "bg-warning",
};

function Source({ service, name, detail, state, label, action }: { service?: any; name?: any; detail?: any; state?: any; label?: any; action?: any }) {
  const color = SERVICE_COLORS[service];
  return (
    <li className="flex items-center gap-3 py-3">
      <span className="grid size-9 shrink-0 place-items-center rounded-control bg-muted ring-1 ring-border" style={color ? { background: `${color}1f`, color } : undefined}>
        <ServiceIcon service={service} size={18} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2 font-medium">
          {name}
          {state === "soon" && <span className="badge">{t("Bientôt")}</span>}
        </span>
        <span className="block truncate text-caption text-muted-foreground">{detail}</span>
      </span>
      {action ?? (
        state !== "soon" && (
          <span className="flex shrink-0 items-center gap-1.5 text-caption text-muted-foreground">
            <span className={cn("size-1.5 rounded-full", STATE[state])} />
            {label}
          </span>
        )
      )}
    </li>
  );
}

export function ApplicationsPanel({ data, onTab }: { data?: any; onTab?: (...args: any[]) => any }) {
  const using = (platform) => data.agents.filter((a) => a[platform]).map((a) => a.name);
  const bot = (platform) => {
    const names = using(platform);
    return names.length
      ? { detail: t("Utilisé par {0}", list(names)), state: "on", label: t("Connecté") }
      : {
          detail: t("Aucun Pok ne l’utilise."),
          state: "off",
          action: <Button size="sm" onClick={() => onTab?.("agents")}>{t("Connecter")}</Button>,
        };
  };

  return (
    <div className="flex flex-col gap-8">
      <section>
        <SectionTitle>{t("Services")}</SectionTitle>
        <ul className="divide-y divide-border border-y border-border">
          <Source service="telegram" name="Telegram" {...bot("telegram")} />
          <Source service="discord" name="Discord" {...bot("discord")} />
          <Source
            service={PROVIDER_SERVICE[data.ai.name] ?? "ai"}
            name={data.ai.ready ? data.ai.name : "Fournisseur IA"}
            detail={data.ai.ready ? t("Modèle par défaut : {0}", data.ai.defaultModel) : t("Tout service compatible OpenAI")}
            state={data.ai.ready ? "on" : "off"}
            label={data.ai.ready ? t("Actif") : t("Aucun")}
            action={!data.ai.ready && data.user.role === "admin" ? <Button size="sm" onClick={() => onTab?.("providers")}>{t("Configurer")}</Button> : undefined}
          />
        </ul>
      </section>
    </div>
  );
}
