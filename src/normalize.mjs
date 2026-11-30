/* Scale normalization and the consensus math. Everything is driven by data/scales.json;
   no letter or value is hard-coded here. Modeled on the retail tracker's normalize.mjs
   (scoreFor / consensusTier / consensusFor), without its era, season and frozen lanes. */

export const ROLES = ["DPS", "Tank", "Healer"];

export function scoreFor(scales, scaleId, tier) {
  if (tier === null || tier === undefined) return null;
  const scale = scales.scales[scaleId];
  if (!scale) throw new Error(`Unknown scale "${scaleId}"`);
  const value = scale.values[tier];
  if (value === undefined) throw new Error(`Tier "${tier}" is not defined in scale "${scaleId}"`);
  return value;
}

/* Bands are sorted by descending min and end at 0 (validate.mjs enforces both). */
export function consensusTier(score, scales) {
  for (const band of scales.consensus.bands) {
    if (score >= band.min) return band.tier;
  }
  return scales.consensus.bands.at(-1).tier;
}

/* ratings: { [sourceId]: tier | null } for one spec.
   Returns null when no outlet has rated the spec. Every tier-list outlet that rated it
   counts once; the mean is unweighted. */
export function consensusFor(ratings, sources, scales) {
  const perSource = [];
  for (const source of sources) {
    if (source.kind !== "tier-list") continue;
    const tier = ratings?.[source.id] ?? null;
    const score = scoreFor(scales, source.scale, tier);
    if (score === null) continue;
    perSource.push({ source: source.id, label: source.name, tier, score });
  }
  if (perSource.length === 0) return null;
  const mean = perSource.reduce((sum, p) => sum + p.score, 0) / perSource.length;
  const scores = perSource.map(p => p.score);
  const spread = Math.max(...scores) - Math.min(...scores);
  return {
    tier: consensusTier(mean, scales),
    score: Math.round(mean),
    mean,
    spread,
    split: perSource.length > 1 && spread >= scales.consensus.spreadThreshold,
    count: perSource.length,
    perSource
  };
}
