/* What moved since the last refresh that changed a letter.

   data/reads/<date>.json is the committed record of every refresh. Replaying those files
   oldest first rebuilds the letters as they stood before each one. The baseline is the
   state just before the NEWEST read that changed a letter, so a refresh that finds nothing
   new leaves the last real change on the page instead of blanking it (the retail tracker's
   movement-baseline rule).

   "Now" is always data/specs.json, never the replay, so a reviewed hand edit to the roster
   still shows as it is. Display only: nothing here feeds the consensus or a rank. */
import { ROLES, consensusFor } from "./normalize.mjs";

const norm = s => String(s ?? "").trim().replace(/\s+/g, " ").toLowerCase();

/* Returns null when no read on file changed a letter (one read, or none). */
export function baselineFrom(specs, reads) {
  const find = r => specs.filter(s => s.role === r.role && norm(s.class) === norm(r.class) &&
    [s.spec, ...(s.aliases ?? [])].some(n => norm(n) === norm(r.spec)));
  const state = new Map(specs.map(s => [s.id, {}]));
  let baseline = null, prevDate = null;
  const ordered = [...(reads ?? [])].filter(r => typeof r?.readOn === "string").sort((a, b) => a.readOn.localeCompare(b.readOn));
  for (const read of ordered) {
    const before = new Map([...state].map(([id, r]) => [id, { ...r }]));
    let changed = false;
    for (const row of read.ratings ?? []) {
      const matches = find(row);
      if (matches.length !== 1) continue; /* a spec since renamed or removed: not comparable */
      const cur = state.get(matches[0].id), tier = row.tier ?? null;
      if (Object.hasOwn(cur, row.source) && cur[row.source] !== tier) changed = true;
      cur[row.source] = tier;
    }
    if (changed) baseline = { from: prevDate, to: read.readOn, ratings: before };
    prevDate = read.readOn;
  }
  return baseline;
}

function rankWithin(rows) {
  const rated = rows.filter(r => r.mean !== null).sort((a, b) => b.mean - a.mean);
  rated.forEach((r, i) => { r.rank = i > 0 && rated[i - 1].mean === r.mean ? rated[i - 1].rank : i + 1; });
}

/* { summary, bySpec }. summary is null when there is no baseline. bySpec maps a spec id to
   { sources: { <id>: { from, to, dir } }, consensus: { from, to, fromScore, toScore, dir } | null,
     rank: { from, to } | null }, only for specs where something moved.
   dir: "up" | "down", or "added" / "removed" when a list started or stopped rating the spec. */
export function movementFor({ specs, sources, scales, reads }) {
  const tierSources = sources.sources.filter(s => s.kind === "tier-list");
  const base = baselineFrom(specs, reads);
  const bySpec = new Map();
  if (!base) return { summary: null, bySpec };

  /* A letter the outlet's scale no longer holds cannot be scored; it reads as "not rated"
     on the baseline side rather than failing the build over a historical record. */
  const known = (src, tier) => (tier != null && Object.hasOwn(scales.scales[src.scale].values, tier) ? tier : null);
  let letters = 0, compared = 0;
  const rows = specs.map(s => {
    const was = base.ratings.get(s.id) ?? {};
    const before = {}, moved = {};
    for (const src of tierSources) {
      const hasNow = Object.hasOwn(s.ratings ?? {}, src.id), hadThen = Object.hasOwn(was, src.id);
      if (hadThen) before[src.id] = known(src, was[src.id]);
      if (!hasNow || !hadThen) continue; /* a page first read after the baseline: nothing to compare */
      compared++;
      const from = before[src.id], to = s.ratings[src.id] ?? null;
      if (from === to) continue;
      letters++;
      const values = scales.scales[src.scale].values;
      moved[src.id] = { from, to, dir: from === null ? "added" : to === null ? "removed" : values[to] > values[from] ? "up" : "down" };
    }
    const then = consensusFor(before, tierSources, scales), now = consensusFor(s.ratings, tierSources, scales);
    return { spec: s, moved, then, now, mean: then ? then.mean : null, rank: null };
  });
  for (const role of ROLES) rankWithin(rows.filter(r => r.spec.role === role));
  const nowRanks = new Map();
  for (const role of ROLES) {
    const list = rows.filter(r => r.spec.role === role).map(r => ({ id: r.spec.id, mean: r.now ? r.now.mean : null, rank: null }));
    rankWithin(list);
    for (const r of list) nowRanks.set(r.id, r.rank);
  }

  let consensusMoves = 0;
  for (const r of rows) {
    const consensus = r.then && r.now && r.then.mean !== r.now.mean
      ? { from: r.then.tier, to: r.now.tier, fromScore: r.then.score, toScore: r.now.score, dir: r.now.mean > r.then.mean ? "up" : "down" }
      : null;
    if (consensus) consensusMoves++;
    const rankNow = nowRanks.get(r.spec.id);
    const rank = r.rank !== null && rankNow !== null && r.rank !== rankNow ? { from: r.rank, to: rankNow } : null;
    if (Object.keys(r.moved).length || consensus || rank) bySpec.set(r.spec.id, { sources: r.moved, consensus, rank });
  }
  return { summary: { from: base.from, to: base.to, letters, of: compared, consensus: consensusMoves }, bySpec };
}
