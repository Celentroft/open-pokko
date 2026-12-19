"use client";

import { createContext, useContext, useState } from "react";
import { Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/feedback";
import { api } from "@/lib/client";
import { glyphOf } from "@/lib/mini-apps";
import { cn } from "@/lib/utils";
import { t } from "@/lib/i18n";

// Les mini-apps gardées, pour les cartes du chat. Fourni par l'espace de travail (pokko-app.tsx).
export const MiniAppsContext = createContext<{ apps: any[]; me: string; open: (id: string) => void; changed: () => Promise<void> } | null>(null);

// L'icône d'une app : son émoji, sur la couleur du Pok qui l'a faite. Celles du catalogue ont un dessin sombre sur un fond uni, comme
// les yeux des Poks sur leur corps.
export function MiniAppIcon({ icon, color = "#71717A", size, className }: { icon: string; color?: string; size: number; className?: string }) {
  const glyph = glyphOf(icon);
  if (glyph)
    return (
      <svg aria-hidden viewBox="0 0 24 24" width={size} height={size} className={cn("shrink-0 select-none", className)} style={{ borderRadius: size * 0.26, background: glyph.color }}>
        <path d={glyph.path} fill="#0B0B0D" />
      </svg>
    );
  return (
    <span
      aria-hidden
      className={cn("grid shrink-0 select-none place-items-center leading-none ring-1 ring-border", className)}
      style={{ width: size, height: size, borderRadius: size * 0.26, fontSize: size * 0.48, background: `radial-gradient(120% 130% at 25% 0%, color-mix(in oklab, ${color} 42%, var(--surface)), color-mix(in oklab, ${color} 14%, var(--surface)))` }}
    >
      {icon}
    </span>
  );
}

// Garder une page du chat, ou la mettre à la place d'une app déjà gardée. null : ce fichier n'est pas une page web.
export function useKeep(file: { id: string; name: string }, agentId?: string) {
  const mini = useContext(MiniAppsContext);
  const [busy, setBusy] = useState("");
  const toast = useToast();
  if (!mini || !/\.html?$/i.test(file.name)) return null;
  const kept = mini.apps.find((a) => a.files.includes(file.id));
  const keep = async (into?: any): Promise<string | null> => {
    setBusy(into ? "into" : "new");
    try {
      const id: string = into ? (await api(`mini-apps/${into.id}`, "PATCH", { fileId: file.id }), into.id) : (await api("mini-apps", "POST", { fileId: file.id })).id;
      await mini.changed();
      toast(into ? t("« {0} » est à jour", into.name) : t("Gardée dans tes mini-apps"), { detail: into ? t("Ses données n’ont pas bougé.") : t("Tu la retrouves sur tous tes appareils, avec ses données.") });
      return id;
    } catch (e) {
      toast(t("Impossible de garder cette page"), { tone: "error", detail: e.message });
      return null;
    } finally {
      setBusy("");
    }
  };
  // Le même Pok a refait la même page : elle peut remplacer l'ancienne.
  const older = kept ? undefined : mini.apps.findLast((a) => a.agentId === agentId && a.fileName === file.name);
  return { kept, older, busy, keep, open: mini.open };
}

// Sous la carte d'une page : la garder.
export function KeepStrip({ keeping }: { keeping: NonNullable<ReturnType<typeof useKeep>> }) {
  const { kept, older, busy, keep } = keeping;
  if (kept) return null;
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-border px-3 py-2.5">
      <p className="min-w-0 flex-1 basis-44 text-caption text-muted-foreground">
        {older ? t("Elle peut remplacer « {0} », sans toucher à ses données.", older.name) : t("Garde-la pour la retrouver partout, avec ce que tu y notes.")}
      </p>
      <span className="flex gap-2">
        {older && <Button size="sm" variant="primary" busy={busy === "into"} disabled={!!busy} onClick={() => keep(older)}>{t("Remplacer")}</Button>}
        <Button size="sm" variant={older ? "secondary" : "primary"} busy={busy === "new"} disabled={!!busy} onClick={() => keep()}>{older ? t("Garder à part") : t("Garder")}</Button>
      </span>
    </div>
  );
}

// Dans la conversation, après un changement : l'app, prête à ouvrir.
export function MiniAppCard({ app }: { app: { id: string; name: string; icon: string; version: number } }) {
  const mini = useContext(MiniAppsContext);
  const live = mini?.apps.find((a) => a.id === app.id);
  return (
    <div className="mt-1.5 flex w-full max-w-md items-center gap-3 rounded-card border border-border bg-surface p-2.5" style={{ animation: "fade-up 260ms var(--ease-out) both" }}>
      <MiniAppIcon icon={live?.icon ?? app.icon} color={live?.maker.color} size={44} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-ui font-medium">{live?.name ?? app.name}</span>
        <span className="block truncate text-caption text-ink-3">{live ? t("Version {0} · tes données sont gardées", app.version) : t("Mini-app supprimée")}</span>
      </span>
      {live && <Button size="sm" variant="primary" onClick={() => mini!.open(app.id)}><Play size={13} /> {t("Ouvrir")}</Button>}
    </div>
  );
}
