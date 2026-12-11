import { activate, getProvider, providerLimits, refreshModels } from "@/lib/server/ai";
import { admin, fail } from "@/lib/server/api";
import { db, setSetting } from "@/lib/server/db";

export const PATCH = admin(async ({ body, params }) => {
  const provider = getProvider(params.id);
  if (!provider) return fail("Fournisseur introuvable.", 404);

  if (body.defaultModel !== undefined) {
    if (!JSON.parse(provider.models).includes(body.defaultModel)) return fail("Modèle inconnu.");
    db().prepare("UPDATE providers SET default_model = ? WHERE id = ?").run(body.defaultModel, provider.id);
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
  // Basculer sur un fournisseur recharge sa liste de modèles.
  if (body.activate) activate(provider.id);
  if (body.activate || body.refresh) {
    try {
      await refreshModels(getProvider(provider.id));
    } catch (error) {
      return Response.json({ ok: true, warning: `Modèles non actualisés : ${error.message}` });
    }
  }
  return Response.json({ ok: true });
});

export const DELETE = admin(({ params }) => {
  db().prepare("DELETE FROM providers WHERE id = ?").run(params.id);
  const next = db().prepare("SELECT id FROM providers ORDER BY created_at LIMIT 1").get();
  if (next && !db().prepare("SELECT 1 FROM providers WHERE active = 1").get()) activate(next.id);
  return Response.json({ ok: true });
});
