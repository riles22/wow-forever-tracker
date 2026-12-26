/* Warcraft Logs numbers, per spec and raid (owner decision 2026-12-10, after the raids
   unlocked on 12-09: "Median per raid").

   What is shown: WCL's own statistics page for each Forever raid, read in Riley's Brave
   through Claude in Chrome (hard rule 6; ordinary page loads, no API). Each number is WCL's
   normalized score at the 50th percentile of the logged parses, over WCL's default window
   (the last two weeks, current standings), aggregated over the bosses WCL includes once 50
   public kills of a boss are logged. DPS specs are scored on damage, healers on healing.

   What is not: tanks. WCL ranks tanks on the damage they deal, which says little about
   tanking, so tanks carry no log numbers (same decision). Nothing here is a letter, and
   nothing here is read by consensusFor or the ranking (hard rule 7): the numbers sit beside
   the letters. A test builds the page with and without this file and compares every
   letter, score and rank.

   data/warcraftlogs.json holds one read: { read: { on, by }, raids: [{ id, zone, name }],
   medians: [{ raid, spec, score, parses }] }. A new read replaces the file; git keeps the
   old ones, and src/log-places.mjs each day's places. Nothing here reads a clock. */

export const WCL_SITE = "https://forever.warcraftlogs.com/";
export const WCL_PERCENTILE = 50;
/* What WCL scores each role on, and the statistics query that shows it. */
export const WCL_ROLES = Object.freeze({
  DPS: { measure: "damage", query: "" },
  Healer: { measure: "healing", query: "metric=hps&class=Healers&" }
});
/* A sanity bound, not a claim about the scale: WCL's normalized score passes 100 for the
   best parses, and a median sits well under that. A value past this is a misread. */
export const WCL_SCORE_MAX = 200;

export const statisticsUrl = (zone, role) => `${WCL_SITE}zone/statistics/${zone}?${WCL_ROLES[role].query}dataset=${WCL_PERCENTILE}`;

const ISO = /^\d{4}-\d{2}-\d{2}$/;
export const isIsoDate = v => typeof v === "string" && ISO.test(v) && !Number.isNaN(Date.parse(v + "T00:00:00Z"))
  && new Date(v + "T00:00:00Z").toISOString().slice(0, 10) === v;
export const KEBAB = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/* Every error names the file, so a test can filter to this lane. */
export function validateWarcraftLogs(wcl, specs, errors, today) {
  if (wcl === undefined || wcl === null) return;
  const where = "warcraftlogs.json";
  if (!isIsoDate(wcl.read?.on)) errors.push(`${where}: read.on must be a real YYYY-MM-DD date`);
  else if (today && wcl.read.on > today) errors.push(`${where}: read.on ${wcl.read.on} is in the future`);
  if (typeof wcl.read?.by !== "string" || !wcl.read.by.trim()) errors.push(`${where}: read.by must say who read the pages and how`);

  const raids = new Map(), zones = new Set();
  if (!Array.isArray(wcl.raids) || wcl.raids.length === 0) errors.push(`${where}: raids must list at least one raid`);
  for (const r of wcl.raids ?? []) {
    if (typeof r?.id !== "string" || !KEBAB.test(r.id)) { errors.push(`${where}: raid id "${r?.id}" must be lowercase words joined by dashes`); continue; }
    const w = `${where}: raid "${r.id}"`;
    if (raids.has(r.id)) errors.push(`${w} is listed twice`);
    raids.set(r.id, r);
    if (!Number.isInteger(r.zone) || r.zone <= 0) errors.push(`${w}: zone must be WCL's zone number`);
    else if (zones.has(r.zone)) errors.push(`${w}: zone ${r.zone} is listed twice`);
    zones.add(r.zone);
    if (typeof r.name !== "string" || !r.name.trim()) errors.push(`${w} needs its name, as WCL prints it`);
  }

  const specById = new Map((specs ?? []).map(s => [s.id, s]));
  const seen = new Set();
  if (!Array.isArray(wcl.medians)) errors.push(`${where}: medians must be a list`);
  for (const m of Array.isArray(wcl.medians) ? wcl.medians : []) {
    const w = `${where}: ${m?.raid} ${m?.spec}`;
    if (!raids.has(m?.raid)) { errors.push(`${w}: raid "${m?.raid}" is not in raids`); continue; }
    const spec = specById.get(m.spec);
    if (!spec) { errors.push(`${w}: spec is not in the roster`); continue; }
    if (!WCL_ROLES[spec.role]) { errors.push(`${w}: ${spec.role} specs carry no log numbers (WCL ranks tanks on damage)`); continue; }
    const key = `${m.raid}\n${m.spec}`;
    if (seen.has(key)) errors.push(`${w} is listed twice`);
    seen.add(key);
    if (!Number.isInteger(m.parses) || m.parses < 0) errors.push(`${w}: parses must be WCL's parse count, a whole number`);
    if (m.parses === 0) {
      if (m.score !== null) errors.push(`${w}: a spec with no parses has score null`);
    } else if (typeof m.score !== "number" || !Number.isFinite(m.score) || m.score < 0 || m.score > WCL_SCORE_MAX) {
      errors.push(`${w}: score must be WCL's number as printed, from 0 to ${WCL_SCORE_MAX}`);
    }
  }
  /* Every DPS and healer spec, in every raid: a spec WCL does not list is recorded with
     parses 0 and score null, never left out, so a missing row is a misread. */
  for (const s of specs ?? []) {
    if (!WCL_ROLES[s.role]) continue;
    for (const id of raids.keys()) {
      if (!seen.has(`${id}\n${s.id}`)) errors.push(`${where}: ${id} has no row for ${s.id}`);
    }
  }
}

/* Competition ranks within a role on one raid's medians, best first (1, 1, 3). A spec with
   no parses gets no rank. */
function ranksOf(rows) {
  const scored = rows.filter(r => r.score !== null).sort((a, b) => b.score - a.score);
  const rank = new Map();
  scored.forEach((r, i) => rank.set(r, i > 0 && scored[i - 1].score === r.score ? rank.get(scored[i - 1]) : i + 1));
  return { rank, of: scored.length };
}

/* The page's view: per spec, one entry per raid in the file's order; and a summary for the
   footer and the "how to read it" note. With no file, nothing. */
export function logsFor(wcl, specs) {
  if (!wcl) return { forSpec: () => [], summary: null };
  const specById = new Map(specs.map(s => [s.id, s]));
  const entries = new Map();
  for (const raid of wcl.raids) {
    for (const role of Object.keys(WCL_ROLES)) {
      const rows = wcl.medians.filter(m => m.raid === raid.id && specById.get(m.spec)?.role === role);
      const { rank, of } = ranksOf(rows);
      for (const m of rows) {
        if (!entries.has(m.spec)) entries.set(m.spec, []);
        entries.get(m.spec).push({
          raid: raid.name, score: m.score, parses: m.parses,
          rank: rank.get(m) ?? null, of, url: statisticsUrl(raid.zone, role)
        });
      }
    }
  }
  return {
    forSpec: s => entries.get(s.id) ?? [],
    summary: {
      readOn: wcl.read.on, percentile: WCL_PERCENTILE, site: WCL_SITE,
      measures: Object.fromEntries(Object.entries(WCL_ROLES).map(([role, r]) => [role, r.measure])),
      raids: wcl.raids.map(r => ({ name: r.name, links: Object.keys(WCL_ROLES).map(role => ({ role, url: statisticsUrl(r.zone, role) })) }))
    }
  };
}
