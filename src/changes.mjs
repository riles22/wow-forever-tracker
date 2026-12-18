/* What moved since the last refresh that changed a letter.

   data/reads/<date>.json is the committed record of every refresh. Replaying those files
   oldest first rebuilds the letters as they stood before each one. The baseline is the
   state just before the NEWEST read that changed a letter, so a refresh that finds nothing
   new leaves the last real change on the page instead of blanking it (the retail tracker's
   movement-baseline rule).

   "Now" is always data/specs.json, never the replay, so a reviewed hand edit to the roster
   still shows as it is. Display only: nothing here feeds the consensus or a rank. */
import { ROLES, consensusFor, matchesRating, meanChange } from "./normalize.mjs";
import { movementReason } from "./grade-context.mjs";

/* Returns null when no read on file changed a letter (one read, or none).

   A list joining is a change too (2026-12-12, when Archon was added): the first read that
   carries an outlet's list for a role, after the first read on file, moves every consensus
   mean of that role without moving any letter that was there before. Counting only letter
   changes would leave the baseline on the read before it, and the page would credit those
   consensus moves to that older read. Such a read becomes the baseline, and `joined` names
   the lists ({ source, role }) it added. */
export function baselineFrom(specs, reads, sources, observe) {
  const active = sources && new Set(sources.flatMap(src => src.pages.map(pg => `${src.id}|${pg.role}`)));
  const state = new Map(specs.map(s => [s.id, {}]));
  const seen = new Set(); /* "<source>|<role>" lists read so far */
  let baseline = null, prevDate = null;
  const ordered = [...(reads ?? [])].filter(r => typeof r?.readOn === "string").sort((a, b) => a.readOn.localeCompare(b.readOn));
  for (const read of ordered) {
    const before = new Map([...state].map(([id, r]) => [id, { ...r }]));
    let changed = false;
    const joined = new Map();
    const lists = new Set(), observed = new Set();
    for (const row of read.ratings ?? []) {
      const key = `${row.source}|${row.role}`;
      if (active && !active.has(key)) continue;
      const matches = specs.filter(s => matchesRating(s, row));
      if (matches.length !== 1) continue; /* a spec since renamed or removed: not comparable */
      lists.add(key);
      observed.add(`${matches[0].id}|${row.source}`);
      if (prevDate !== null && !seen.has(key)) joined.set(key, { source: row.source, role: row.role });
      const cur = state.get(matches[0].id), tier = row.tier;
      if (Object.hasOwn(cur, row.source) && cur[row.source] !== tier) changed = true;
      cur[row.source] = tier;
    }
    /* A patch-label read is not a rating snapshot or evidence of any list joining. */
    if (!lists.size) continue;
    for (const key of lists) seen.add(key);
    if (changed || joined.size) baseline = { from: prevDate, to: read.readOn, ratings: before, joined: [...joined.values()] };
    observe?.({ date: read.readOn, state, before, lists, joined, observed });
    prevDate = read.readOn;
  }
  return baseline;
}

function rankWithin(rows) {
  const rated = rows.filter(r => r.mean !== null).sort((a, b) => b.mean - a.mean);
  rated.forEach((r, i) => { r.rank = i > 0 && rated[i - 1].mean === r.mean ? rated[i - 1].rank : i + 1; });
}

/* Keep each role's actual read dates, including unchanged reads. A partial read
   carries the last known grades forward and identifies them in the history. */
export function trendsFor({ specs, sources, scales, reads }) {
  const outlets = sources.sources.filter(s => s.kind === "tier-list");
  const trends = Object.fromEntries(ROLES.map(role => [role, []]));
  const dated = (reads ?? []).filter(r => /^\d{4}-\d{2}-\d{2}$/.test(r?.readOn) &&
    Number.isFinite(Date.parse(r.readOn)) && new Date(r.readOn).toISOString().startsWith(r.readOn));
  baselineFrom(specs, dated, outlets, ({ date, state, before, lists, joined, observed }) => {
    for (const role of ROLES) {
      const active = outlets.filter(src => lists.has(`${src.id}|${role}`));
      if (!active.length) continue;
      const added = active.filter(src => joined.has(`${src.id}|${role}`)).map(src => src.id);
      const rows = {};
      for (const { id } of specs.filter(s => s.role === role)) {
        const grades = {}, changes = {}, held = [];
        for (const src of outlets) {
          const known = t => Object.hasOwn(scales.scales[src.scale].values, t) ? t : null;
          const from = known(before.get(id)[src.id]), to = known(state.get(id)[src.id]);
          grades[src.id] = to;
          if (to !== null && !observed.has(`${id}|${src.id}`)) held.push(src.id);
          if (trends[role].length && from !== to) changes[src.id] = [from, to];
        }
        const c = consensusFor(grades, outlets, scales);
        const row = rows[id] = { mean: c?.mean ?? null, score: c?.score ?? null, tier: c?.tier ?? null, count: c?.count ?? 0, rank: null };
        if (Object.keys(changes).length) row.changes = changes;
        if (held.length) row.held = held;
      }
      rankWithin(Object.values(rows));
      trends[role].push({ date, added, rows });
    }
  });
  return trends;
}

/* { summary, bySpec }. summary is null when there is no baseline; its `joined` lists the
   outlets' lists ({ source, role }) the baseline read added, empty when it added none. bySpec maps a spec id to
   { sources: { <id>: { from, to, dir } }, consensus: { from, to, fromScore, toScore, delta, dir } | null,
     rank: { from, to } | null, reason: string }, only for specs where something moved.
   dir: "up" | "down", or "added" / "removed" when a list started or stopped rating the spec. */
export function movementFor({ specs, sources, scales, reads }) {
  const tierSources = sources.sources.filter(s => s.kind === "tier-list");
  const base = baselineFrom(specs, reads, tierSources);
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
      /* Letters that share a value (D and F, both 0) still have an order: the scale's own. */
      const { values, tiers } = scales.scales[src.scale];
      const rose = values[to] > values[from] || (values[to] === values[from] && tiers.indexOf(to) < tiers.indexOf(from));
      moved[src.id] = { from, to, dir: from === null ? "added" : to === null ? "removed" : rose ? "up" : "down" };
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
      ? { from: r.then.tier, to: r.now.tier, fromScore: r.then.score, toScore: r.now.score, delta: meanChange(r.then.mean, r.now.mean), dir: r.now.mean > r.then.mean ? "up" : "down" }
      : null;
    if (consensus) consensusMoves++;
    const rankNow = nowRanks.get(r.spec.id);
    const rank = r.rank !== null && rankNow !== null && r.rank !== rankNow ? { from: r.rank, to: rankNow } : null;
    if (Object.keys(r.moved).length || consensus || rank) {
      const reason = movementReason(r.then, r.now, rank, base.joined, r.spec.role);
      bySpec.set(r.spec.id, { sources: r.moved, consensus, rank, reason });
    }
  }
  return { summary: { from: base.from, to: base.to, letters, of: compared, consensus: consensusMoves, joined: base.joined }, bySpec };
}
