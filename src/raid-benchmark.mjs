/* Forever publishes no PTR model. This measures how well the last recorded
   pre-raid ratings anticipate later editorial consensus, never combat performance.
   Read only the two dated cuts. Today's roster supplies identities, never letters. */
import { baselineFrom } from "./changes.mjs";
import { consensusFor, matchesRating } from "./normalize.mjs";

const dayAfter = (day, n) => new Date(Date.parse(day) + n * 86400000).toISOString().slice(0, 10);
// 00:00 UTC on a day as Riley's clock shows it. Built from parts: the joining words differ between Node versions.
const midnight = day => {
  const at = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: "America/Los_Angeles", month: "long", day: "numeric", hour: "numeric" })
    .formatToParts(Date.parse(day)).map(p => [p.type, p.value]));
  return `${at.hour} ${at.dayPeriod.toLowerCase()} Pacific on ${at.month} ${at.day}`;
};

// Check the checkpoint itself, never current snapshots or carried-forward votes.
// A publisher may omit a spec, but the read must explicitly record its null row.
// A list that joined the tracker later was never due, so it cannot ungrade the day. Neither can
// a spec: on the day every roster spec is due, and afterwards one with no row in that whole read
// joined the roster later.
function checkpointPages(specs, outlets, scales, date, reads, today) {
  const read = reads.find(r => r.readOn === date);
  const due = date === today ? specs : specs.filter(s => read?.ratings.some(r => matchesRating(s, r)));
  const known = new Set(reads.filter(r => r.readOn <= date).flatMap(r => (r.pages ?? []).map(p => p.source + "|" + p.role)));
  const pages = outlets.flatMap(o => o.pages.map(p => ({ source: o.id, role: p.role, scale: o.scale })))
    .filter(p => known.has(p.source + "|" + p.role));
  const missing = pages.filter(({ source, role, scale }) => {
    if (!read?.pages.some(p => p.source === source && p.role === role)) return true;
    const roster = due.filter(s => s.role === role);
    const rows = read.ratings.filter(r => r.source === source && r.role === role);
    return rows.length !== roster.length || !roster.every(s => rows.some(r =>
      matchesRating(s, r) && (r.tier === null || scales.scales[scale].tiers.includes(r.tier))));
  });
  return { due: pages.length, missing: missing.map(p => `${p.source} ${p.role}`) };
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

/* Each spec's blended grade on one read alone, for the public page (src/render-raid-page.mjs). */
export const gradesOn = ({ specs, sources, scales, reads }, date) =>
  observed(specs, sources.sources.filter(o => o.kind === "tier-list"), scales, reads.find(r => r.readOn === date));

export const mainLetter = tier => tier.replace(/\+$/, "");
const empty = () => ({ total: 0, main: 0, exact: 0 });
function score(count, guess, answer) {
  count.total++;
  if (mainLetter(guess) === mainLetter(answer)) count.main++;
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
    if (date > today) return result;
    const pages = checkpointPages(specs, outlets, scales, date, reads, today);
    if (date === today) result.pages = pages;
    if (!target?.ratings.length) return result;
    if (!pages.due || pages.missing.length) return { ...result, status: "partial" };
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

/* A comparison day has one chance: a list not read by the end of that UTC day leaves it
   ungraded for good. Null on every other day. */
export function raidDay(data, today) {
  const c = raidBenchmark(data, today)?.checkpoints.find(x => x.date === today);
  if (!c) return null;
  const { due, missing } = c.pages, day = `RAID COMPARISON DAY ${today} UTC`;
  return { complete: due > 0 && !missing.length, line: due > 0 && !missing.length ? `${day} — all ${due} lists are on file.`
    : `${day} — ${due - missing.length} of ${due} lists on file. Still due: ${missing.join(", ") || "every list"}. ` +
      `Read them before ${midnight(dayAfter(today, 1))} (00:00 UTC), or this day can never be graded.` };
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
      lines.push(`${label} — ${{ pending: `pending. Every list must be read between ${midnight(c.date)} and ${midnight(dayAfter(c.date, 1))}`, missing: "no rating read on file",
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
