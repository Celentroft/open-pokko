import { activate, activeProvider, getProvider, providerLimits, refreshModels, testProvider } from "@/lib/server/ai";
import { admin, fail } from "@/lib/server/api";
import { db, getSetting, setSetting } from "@/lib/server/db";
import { backups, moveBackup, noteTrouble, recovered, setBackup } from "@/lib/server/relay";

export const PATCH = admin(async ({ body, params }) => {
  const provider = getProvider(params.id);
  if (!provider) return fail("Fournisseur introuvable.", 404);

  if (body.defaultModel !== undefined) {
    if (!JSON.parse(provider.models).includes(body.defaultModel)) return fail("Modèle inconnu.");
    db().prepare("UPDATE providers SET default_model = ? WHERE id = ?").run(body.defaultModel, provider.id);
  }
  // La fenêtre de contexte d'un modèle, fixée à la main (vide : on reprend celle du fournisseur).
  if (body.context) {
    const model = String(body.context.model ?? "");
    if (!JSON.parse(provider.models).includes(model)) return fail("Modèle inconnu.");
    const mine = { ...(getSetting(`context:${provider.id}`, {}) ?? {}) };
    const tokens = Math.round(Number(body.context.tokens));
    if (body.context.tokens === null || body.context.tokens === "") delete mine[model];
    else if (tokens >= 512 && tokens <= 10_000_000) mine[model] = tokens;
    else return fail("Contexte invalide : un nombre de tokens entre 512 et 10 000 000.");
    setSetting(`context:${provider.id}`, mine);
  }
  // Contrôle du débit : délai entre requêtes (0 à 2 min), attente maximale sur des 429 (0 à 10 min).
  if (body.limits) {
    const clamp = (v, max, fallback) => (Number.isFinite(Number(v)) ? Math.min(max, Math.max(0, Math.round(Number(v)))) : fallback);
    const current = providerLimits(provider.id);
    setSetting(`limits:${provider.id}`, {
      gapMs: clamp(body.limits.gapMs, 120_000, current.gapMs),
      maxWaitMs: clamp(body.limits.maxWaitMs, 600_000, current.maxWaitMs),
    });
  }
  if (body.backup !== undefined && !provider.active) setBackup(provider.id, body.backup === true);
  if (body.move) moveBackup(provider.id, Number(body.move));
  if (body.test) {
    try {
      const ms = await testProvider(provider);
      recovered(provider.id);
      return Response.json({ ok: true, ms });
    } catch (error) {
      noteTrouble(provider.id, error);
      return fail(error.message, 502);
    }
  }
  // Basculer sur un fournisseur recharge sa liste de modèles.
  if (body.activate) activate(provider.id);
  if (body.activate || body.refresh) {
    try {
      await refreshModels(getProvider(provider.id));
      if (body.refresh) recovered(provider.id);
    } catch (error) {
      return Response.json({ ok: true, warning: `Modèles non actualisés : ${error.message}` });
    }
  }
  return Response.json({ ok: true });
});

export const DELETE = admin(({ params }) => {
  db().prepare("DELETE FROM providers WHERE id = ?").run(params.id);
  setBackup(params.id, false);
  recovered(params.id);
  // Le principal est parti : le premier secours prend sa place.
  if (!activeProvider()) {
    const next = backups().find(getProvider) ?? db().prepare("SELECT id FROM providers ORDER BY created_at LIMIT 1").get()?.id;
    if (next) activate(next);
  }
  return Response.json({ ok: true });
});
