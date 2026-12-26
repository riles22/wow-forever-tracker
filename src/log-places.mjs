/* Where each spec stood in the raid logs on each day they were read (owner decision 2026-12-25), so
   its page can say what came after Blizzard buffed or nerfed it.

   Kept: places, in data/log-places.json, one entry per day, oldest first:
   { on, raids: [raid id], places: { <spec id>: [its place in each raid, in that order, or null] } }.
   They are the ranks src/warcraftlogs.mjs works out within a role, so tanks have none.
   Never kept: a score or a parse count. One read of those still replaces the last.

   Display only, like the medians themselves (hard rule 7). Only the command reads a clock. */
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { isDeepStrictEqual } from "node:util";
import { DATA, formatSpecs, loadData } from "./load.mjs";
import { tuningBetween } from "./hotfixes.mjs";
import { isIsoDate, KEBAB, logsFor, validateWarcraftLogs } from "./warcraftlogs.mjs";

const COMMENT = "Each spec's place by Warcraft Logs median within its role, one line per day the pages were read, oldest first (owner decision 2026-12-25). Places only: a past score is never kept. Written by node src/log-places.mjs, never by hand. Display only: nothing here reaches a letter.";

/** One read's places, from a data/warcraftlogs.json object and that day's roster. */
export function placesEntry(wcl, specs) {
  const { forSpec } = logsFor(wcl, specs);
  return {
    on: wcl.read.on, raids: wcl.raids.map(r => r.id),
    places: Object.fromEntries(specs.map(s => [s.id, forSpec(s).map(e => e.rank)]).filter(([, places]) => places.length))
  };
}

/** The history with one more read in it. A second read on a day replaces the first. */
export function filePlaces(history, entry) {
  const { reads, ...rest } = history ?? { _comment: COMMENT, reads: [] };
  return { ...rest, reads: [...reads.filter(r => r.on !== entry.on), entry].sort((a, b) => a.on.localeCompare(b.on)) };
}

/* One line per read, so a morning's change is one line in the diff. */
export function formatPlaces({ reads, ...rest }) {
  const head = Object.entries(rest).map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)},\n`).join("");
  return `{\n${head}  "reads": ${formatSpecs(reads).trim().replaceAll("\n", "\n  ")}\n}\n`;
}

/* Every error names the file. The newest entry has to be the read on file, so a read cannot land
   without its places. An older one may name a raid or a spec that has since left. */
export function validatePlaces(history, wcl, specs, errors, today) {
  if (history === undefined || history === null) return;
  const where = "log-places.json";
  if (!Array.isArray(history.reads)) { errors.push(`${where}: reads must be a list, one entry per day the logs were read`); return; }
  let last = "";
  for (const r of history.reads) {
    const w = `${where}: read ${r?.on}`;
    if (!isIsoDate(r?.on)) { errors.push(`${w}: on must be a real YYYY-MM-DD date`); continue; }
    if (today && r.on > today) errors.push(`${w} is in the future`);
    if (r.on <= last) errors.push(`${w} ${r.on === last ? "is listed twice" : `is listed after ${last}: the oldest goes first`}`);
    last = r.on;
    const extra = Object.keys(r).filter(k => !["on", "raids", "places"].includes(k));
    if (extra.length) errors.push(`${w}: holds ${extra.join(", ")}; an entry is on, raids and places, never a score`);
    const raids = Array.isArray(r.raids) ? r.raids : [];
    if (!raids.length || raids.some(id => typeof id !== "string" || !KEBAB.test(id)) || new Set(raids).size !== raids.length) { errors.push(`${w}: raids must list each raid's id once`); continue; }
    const rows = r.places && typeof r.places === "object" && !Array.isArray(r.places) ? Object.entries(r.places) : [];
    if (!rows.length) errors.push(`${w}: places must map each spec's id to its places`);
    // No place is past the number of specs, which also catches a score filed as a place.
    const ok = p => p === null || (Number.isInteger(p) && p >= 1 && p <= rows.length);
    for (const [id, places] of rows) {
      if (!KEBAB.test(id) || !Array.isArray(places) || places.length !== raids.length || !places.every(ok))
        errors.push(`${w}: ${id} needs a place for each raid, a whole number from 1 to ${rows.length}, or null for no logs`);
    }
  }
  // A log file with faults of its own is reported by its own checks first.
  if (!wcl || errors.some(e => e.startsWith("warcraftlogs.json"))) return;
  const newest = history.reads.at(-1);
  if (!isDeepStrictEqual(newest, placesEntry(wcl, specs))) errors.push(`${where}: the newest entry (${newest?.on ?? "none"}) does not hold the places ` +
    `in warcraftlogs.json (read ${wcl.read.on}). Run node src/log-places.mjs and commit data/log-places.json with the read`);
}

/* The morning may file today's places, or file them again. The rest of the history is not its to
   change. A morning that read no logs leaves the file alone, which holds nothing. */
export function placesHolds(was, is, today) {
  const earlier = h => h && { ...h, reads: h.reads.filter(r => r.on !== today) };
  const filed = h => h?.reads.some(r => r.on === today);
  return isDeepStrictEqual(earlier(was), earlier(is)) && (filed(is) || !filed(was)) ? []
    : ["It changes data/log-places.json other than to file today's places."];
}

/* The statistics pages cover two weeks, and a read and a change are both filed by the day, not the
   hour. A read on day D holds about D-14 to D, so T+14 is the first one that starts with a change
   dated T: December 29 for December 15. About a day of its logs can still be from before it. */
export const LOG_DAYS = 14;
const daysFrom = (from, to) => (Date.parse(to) - Date.parse(from)) / 864e5;

/** What a spec's page can say about the newest buff, nerf or mixed change to it, or null.
    `older`: how many of the 14 days of logs on the page are from before it. Once none are: the
    spec's places before and after it, and every change that fell between the two. */
export function logChange(spec, { hotfixes, warcraftlogs, logPlaces, opened = "" }) {
  // A tank has no logs here, and no raid log is older than the raids.
  if (!warcraftlogs?.medians.some(m => m.spec === spec.id && m.score !== null)) return null;
  const tuned = tuningBetween(hotfixes, spec, opened, "9999").filter(c => c.date > opened);
  /* A post nobody has read yet has no direction. It may be a bug fix, or about another spec of the
     class, so it is never named, and nothing is compared across it (below). */
  const changes = tuned.filter(c => c.direction), unread = tuned.filter(c => !c.direction);
  const newest = changes.at(-1);
  if (!newest) return null;
  const since = daysFrom(newest.date, warcraftlogs.read.on);
  if (since < LOG_DAYS) return { changes: [newest], older: Math.min(LOG_DAYS, LOG_DAYS - since) };

  const reads = (logPlaces?.reads ?? []).filter(r => r.on > opened);
  /* The first read that is all from after the change, not the latest. That answer stays true of this
     change, while the table above it goes on moving with whatever other specs get later. */
  const after = reads.find(r => daysFrom(newest.date, r.on) >= LOG_DAYS);
  /* The read before is the last one up to the change. If an earlier change falls inside its two
     weeks, it is part before and part after that one, so go back past both and name both. */
  const upTo = day => reads.findLast(r => r.on <= day);
  let first = changes.length - 1, before = upTo(newest.date);
  while (before && first > 0 && daysFrom(changes[first - 1].date, before.on) < LOG_DAYS) before = upTo(changes[--first].date);
  if (!before || !after || unread.some(c => daysFrom(c.date, before.on) < LOG_DAYS && c.date < after.on)) return null;
  const place = (read, raid) => read.places[spec.id]?.[read.raids.indexOf(raid.id)] ?? null;
  const raids = warcraftlogs.raids.map(r => ({ raid: r.name, from: place(before, r), to: place(after, r) })).filter(r => r.from !== null && r.to !== null);
  return raids.length ? { changes: changes.slice(first), before: before.on, after: after.on, raids } : null;
}

/** The command: file the read in `dir`/warcraftlogs.json into the history beside it, and say so. */
export function fileRead(dir, today) {
  const { specs, warcraftlogs: wcl, logPlaces } = loadData(dir);
  const errors = wcl ? [] : ["There is no warcraftlogs.json."];
  validateWarcraftLogs(wcl, specs, errors, today);
  validatePlaces(logPlaces, null, specs, errors, today);
  const newest = errors.length ? undefined : logPlaces?.reads.at(-1)?.on;
  if (newest && newest > wcl.read.on) errors.push(`log-places.json already holds ${newest}, but warcraftlogs.json is the older read of ${wcl.read.on}. Restore the two files together.`);
  if (errors.length) return { ok: false, text: "Nothing filed.\n" + errors.map(e => "  - " + e).join("\n") };
  const { on } = wcl.read, next = filePlaces(logPlaces, placesEntry(wcl, specs));
  if (isDeepStrictEqual(next, logPlaces)) return { ok: true, text: `The places of ${on} are already on file. Nothing changed.` };
  writeFileSync(join(dir, "log-places.json"), formatPlaces(next));
  return { ok: true, text: `${newest === on ? "Replaced" : "Filed"} the places of ${on}. Days on file: ${next.reads.length}, from ${next.reads[0].on}.` };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const { ok, text } = fileRead(DATA, new Date().toISOString().slice(0, 10));
  console.log(text);
  if (!ok) process.exitCode = 1;
}
