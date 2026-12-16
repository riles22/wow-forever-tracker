/* Scale normalization and the consensus math. Everything is driven by data/scales.json;
   no letter or value is hard-coded here. Modeled on the retail tracker's normalize.mjs
   (scoreFor / consensusTier / consensusFor), without its era, season and frozen lanes. */

export const ROLES = ["DPS", "Tank", "Healer"];

/* Validation, refreshes and history must agree about which roster row a name identifies. */
export const rosterName = s => typeof s === "string" ? s.trim().replace(/\s+/g, " ").toLowerCase() : "";

export function matchesRating(spec, row) {
  return spec.role === row.role && rosterName(spec.class) === rosterName(row.class) &&
    [spec.spec, ...(spec.aliases ?? [])].some(n => rosterName(n) === rosterName(row.spec));
}

export function scoreFor(scales, scaleId, tier) {
  if (tier === null || tier === undefined) return null;
  const scale = scales.scales[scaleId];
  if (!Object.hasOwn(scales.scales, scaleId)) throw new Error(`Unknown scale "${scaleId}"`);
  const value = scale.values[tier];
  if (typeof tier !== "string" || !Object.hasOwn(scale.values, tier) || !Number.isFinite(value)) {
    throw new Error(`Tier "${tier}" is not defined in scale "${scaleId}"`);
  }
  return value;
}

/* Bands are sorted by descending min and end at 0 (validate.mjs enforces both). */
export function consensusTier(score, scales) {
  for (const band of scales.consensus.bands) {
    if (score >= band.min) return band.tier;
  }
  return scales.consensus.bands.at(-1).tier;
}

/* The letter comes from the exact mean, so the printed whole number must not cross into the
   next band: 81.25 is an A+, and plain rounding printed 81, which is an A. At a band edge
   the number steps to the nearest whole one its own letter covers (2026-12-15). */
export function shownScore(mean, scales) {
  const tier = consensusTier(mean, scales);
  return [Math.round(mean), Math.floor(mean), Math.ceil(mean)].find(n => consensusTier(n, scales) === tier) ?? Math.round(mean);
}

/* How far a mean moved, free of float noise, so equal moves compare equal. The printed
   scores are rounded, and their difference split five equal moves into 7s and 6s. */
export const meanChange = (from, to) => Math.round((to - from) * 100) / 100;

/* ratings: { [sourceId]: tier | null } for one spec.
   Returns null when no outlet has rated the spec. Every tier-list outlet that rated it
   counts once; the mean is unweighted. */
export function consensusFor(ratings, sources, scales) {
  const perSource = [];
  const seen = new Set();
  for (const source of sources) {
    if (source.kind !== "tier-list") continue;
    if (seen.has(source.id)) throw new Error(`Duplicate tier-list source "${source.id}"`);
    seen.add(source.id);
    const tier = ratings && Object.hasOwn(ratings, source.id) ? ratings[source.id] : null;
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
    score: shownScore(mean, scales),
    mean,
    spread,
    split: perSource.length > 1 && spread >= scales.consensus.spreadThreshold,
    count: perSource.length,
    perSource
  };
}
