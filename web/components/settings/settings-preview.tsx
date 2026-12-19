"use client";

import { useEffect, useState } from "react";
import { AgentAvatar } from "@/components/agents/agent-avatar";
import { UserAvatar } from "@/components/settings/user-avatar";
import { type PushState, pushState } from "@/lib/push";
import { MONO, SURFACES } from "@/lib/theme";
import { t } from "@/lib/i18n";

// Les réglages sur téléphone n'ont pas d'icônes : chaque ligne montre où en est la section (ton thème, tes Poks,
// ton fournisseur…), en texte sous son nom et en petit aperçu à droite. On lit ses réglages sans les ouvrir.

const PLATFORMS = [
  ["discord", "Discord"],
  ["telegram", "Telegram"],
  ["slack", "Slack"],
  ["teams", "Teams"],
] as const;

const MODE = { dark: t("Sombre"), light: t("Clair"), system: t("Système") };
const PUSH: Record<PushState, string> = {
  on: t("Activées sur cet appareil"),
  off: t("Désactivées sur cet appareil"),
  blocked: t("Bloquées par le navigateur"),
  insecure: t("Il faut une adresse en https"),
  install: t("Ajoute l’app à l’écran d’accueil"),
  unsupported: t("Pas prises en charge ici"),
};

export function usePush() {
  const [state, setState] = useState<PushState | null>(null);
  useEffect(() => {
    pushState().then(setState, () => setState("unsupported"));
  }, []);
  return state;
}

export function sectionSummary(id: string, data: any, version: string, push: PushState | null): { text: string; visual?: React.ReactNode } {
  const { user, instance } = data;
  const count = (n: number, zero: string, one: string, many: string) => (n === 0 ? t(zero) : n === 1 ? t(one) : t(many, n));
  switch (id) {
    case "account":
      return { text: `${user.email}`, visual: <UserAvatar user={user} size={26} /> };
    case "appearance": {
      const surface = SURFACES[user.theme.surface]?.label;
      const accent = user.theme.accent === MONO ? "var(--foreground)" : user.theme.accent;
      return {
        text: [MODE[user.theme.mode], user.theme.mode !== "light" && surface].filter(Boolean).join(" · "),
        // Un petit écran à tes couleurs : le fond, une barre de texte et l'accent.
        visual: (
          <span aria-hidden className="flex h-[22px] w-[34px] flex-col justify-center gap-[3px] rounded-[6px] px-[5px] ring-1 ring-border-strong" style={{ background: user.theme.mode === "light" ? "#FFFFFF" : (SURFACES[user.theme.surface]?.background ?? "#0B0B0D") }}>
            <i className="h-[3px] w-3/4 rounded-full bg-ink-3" />
            <i className="h-[5px] w-1/2 rounded-full" style={{ background: accent }} />
          </span>
        ),
      };
    }
    case "notifications":
      return {
        text: push ? PUSH[push] : "…",
        visual: (
          <span aria-hidden className={`relative h-5 w-[34px] rounded-full transition-colors ${push === "on" ? "bg-success" : "bg-border-strong"}`}>
            <span className={`absolute top-0.5 size-4 rounded-full bg-white transition-all ${push === "on" ? "right-0.5" : "left-0.5"}`} />
          </span>
        ),
      };
    case "phone":
      return { text: push === "insecure" ? t("Il faut une adresse en https") : t("Installer l’app, partager vers un Pok") };
    case "agents":
      return {
        text: count(data.agents.length, "Aucun Pok pour l’instant", "1 Pok", "{0} Poks"),
        visual: data.agents.length ? (
          <span className="flex" aria-hidden>
            {data.agents.slice(0, 3).map((a, i) => (
              <span key={a.id} className={i ? "-ml-1.5" : ""}>
                <AgentAvatar agent={a} size={22} />
              </span>
            ))}
          </span>
        ) : undefined,
      };
    case "shortcuts":
      return { text: count(user.shortcuts.length, "Aucun raccourci", "1 raccourci", "{0} raccourcis") };
    case "applications": {
      const used = PLATFORMS.filter(([p]) => data.agents.some((a) => a[p])).map(([, name]) => name);
      return { text: used.length ? used.join(" · ") : t("Aucun service branché") };
    }
    case "providers":
      return {
        text: data.ai.ready ? data.ai.name : t("Aucun fournisseur : tes Poks dorment"),
        visual: data.providers.length > 1 ? <span className="rounded-[6px] bg-accent px-1.5 py-0.5 text-micro font-semibold text-muted-foreground">+{data.providers.length - 1}</span> : <Dot on={data.ai.ready} />,
      };
    case "voice":
      return { text: t("Dictée et lecture à voix haute"), visual: <Wave /> };
    case "users":
      return { text: count(instance.users.length, "Aucun compte", "1 compte", "{0} comptes") };
    case "instance":
      return { text: `${instance.name} · ${version}`, visual: <Dot on /> };
    case "storage":
      return { text: count(data.documents.length, "Aucun document", "1 document", "{0} documents") };
    case "general":
      return { text: t("Envoi, étapes des Poks, langue") };
    case "updates":
      return { text: version };
    default:
      return { text: "" };
  }
}

function Dot({ on }: { on: boolean }) {
  return <span aria-hidden className={`size-2.5 rounded-full ${on ? "bg-success shadow-[0_0_0_4px_color-mix(in_oklab,var(--success)_20%,transparent)]" : "bg-warning"}`} />;
}

function Wave() {
  return (
    <span aria-hidden className="settings-wave flex h-4 items-center gap-[2px]">
      {[6, 12, 16, 9, 5].map((h, i) => (
        <i key={i} className="w-[3px] rounded-full bg-brand" style={{ height: h, animationDelay: `${i * 100}ms` }} />
      ))}
    </span>
  );
}
