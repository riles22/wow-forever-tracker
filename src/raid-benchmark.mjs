/* Forever publishes no PTR model. This measures how well the last recorded
   pre-raid ratings anticipate later editorial consensus, never combat performance.
   Read only the two dated cuts. Today's roster supplies identities, never letters. */
import { baselineFrom } from "./changes.mjs";
import { consensusFor, matchesRating } from "./normalize.mjs";

const dayAfter = (day, n) => new Date(Date.parse(day) + n * 86400000).toISOString().slice(0, 10);

// Check the checkpoint itself, never current snapshots or carried-forward votes.
// A publisher may omit a spec, but the read must explicitly record its null row.
// A list that joined the tracker later was never due, so it cannot ungrade the day.
function completeCheckpoint(specs, outlets, scales, read, reads) {
  const known = new Set(reads.filter(r => r.readOn <= read.readOn).flatMap(r => (r.pages ?? []).map(p => p.source + "|" + p.role)));
  const pages = outlets.flatMap(o => o.pages.map(p => ({ source: o.id, role: p.role, scale: o.scale })))
    .filter(p => known.has(p.source + "|" + p.role));
  return pages.length > 0 && pages.every(({ source, role, scale }) => {
    if (!read.pages.some(p => p.source === source && p.role === role)) return false;
    const roster = specs.filter(s => s.role === role);
    const rows = read.ratings.filter(r => r.source === source && r.role === role);
    return rows.length === roster.length && roster.every(s => rows.some(r =>
      matchesRating(s, r) && (r.tier === null || scales.scales[scale].tiers.includes(r.tier))));
  });
}

function observed(specs, outlets, scales, read) {
  const rows = new Map();
  // Replaying one file in isolation excludes every carried-forward vote.
  baselineFrom(specs, [read], outlets, ({ state }) => {
    for (const [id, grades] of state) {
      const known = Object.fromEntries(outlets.filter(o =>
        Object.hasOwn(scales.scales[o.scale].values, grades[o.id])).map(o => [o.id, grades[o.id]]));
      const cell = consensusFor(known, outlets, scales);
      if (cell) rows.set(id, cell);
    }
  });
  return rows;
}

const empty = () => ({ total: 0, main: 0, exact: 0 });
function score(count, guess, answer) {
  count.total++;
  if (guess.replace(/\+$/, "") === answer.replace(/\+$/, "")) count.main++;
  if (guess === answer) count.exact++;
}

export function raidBenchmark({ specs, sources, scales, reads = [] }, today) {
  const unlock = sources.raids?.unlock;
  if (!unlock || unlock > today) return null;
  const outlets = sources.sources.filter(o => o.kind === "tier-list");
  const prior = reads.filter(r => r.readOn < unlock && r.ratings.length)
    .sort((a,b) => b.readOn.localeCompare(a.readOn))[0];
  if (!prior) return null;
  const start = observed(specs, outlets, scales, prior);
  const checkpoints = [14, 28].map(days => {
    const date = dayAfter(unlock, days);
    const target = reads.find(r => r.readOn === date);
    const result = { days, date, status: date >= today ? "pending" : "missing" };
    if (date > today || !target?.ratings.length) return result;
    if (!completeCheckpoint(specs, outlets, scales, target, reads)) return { ...result, status: "partial" };
    const end = observed(specs, outlets, scales, target);
    const consensus = empty(), comparisons = [];
    for (const [id, before] of start) {
      const after = end.get(id);
      if (before.count >= 2 && after?.count >= 2) score(consensus, before.tier, after.tier);
    }
    for (const outlet of outlets) {
      const list = empty(), blend = empty();
      for (const [id, before] of start) {
        const vote = before.perSource.find(v => v.source === outlet.id);
        const after = end.get(id);
        if (!vote || before.count < 2 || !(after?.count >= 2)) continue;
        score(list, vote.tier, after.tier);
        score(blend, before.tier, after.tier);
      }
      if (list.total) comparisons.push({ id: outlet.id, list, blend });
    }
    return { ...result, status: consensus.total ? "observed" : "insufficient", consensus, comparisons };
  });
  return { unlock, cutoff: prior.readOn, eligible: [...start.values()].filter(c => c.count >= 2).length, checkpoints };
}

export function benchmarkLines(data, today) {
  const report = raidBenchmark(data, today);
  if (!report) return [];
  const lines = [
    `- Pre-raid benchmark from ${report.cutoff} — ${report.eligible}/${data.specs.length} specs with two or more lists. Later consensus can include the same publishers. This measures agreement only.`
  ];
  const hits = v => `${v.main}/${v.total} main letters and ${v.exact}/${v.total} exact grades`;
  for (const c of report.checkpoints) {
    const label = `- Raid +${c.days} (${c.date} UTC)`;
    if (c.status !== "observed") {
      lines.push(`${label} — ${{ pending: "pending", missing: "no rating read on file",
        partial: "incomplete tier read, ungraded", insufficient: "insufficient comparable ratings" }[c.status]}.`);
      continue;
    }
    lines.push(`${label} — pre-raid consensus matched ${hits(c.consensus)}.`);
    for (const { id, list, blend } of c.comparisons) {
      lines.push(`  - ${id} matched ${hits(list)}. The blend on those same specs matched ${hits(blend)}.`);
    }
  }
  return lines;
}
