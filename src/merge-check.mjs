/* May the morning run merge its own pull request? (owner request 2026-12-19)

   A merge publishes the site, so the answer comes from the diff and not from the run's
   judgement: an ordinary morning goes through, anything else waits for Riley. It fetches
   main, prints its answer and changes nothing else. The GitHub half (checks, comments, the
   head commit) is in the watch-creators skill, step 11.

   Counting letters was not enough (audit 2026-12-21): fourteen bad mornings, one with five
   letters dropped from S to D, all came back CLEAR. So it also holds what looks like a
   misread, whatever its size: a letter that jumps, appears or vanishes, a page that moved
   under an old date or went back in time, words edited after they were published, a take
   from a video nobody recorded reading, and a log number that leaps. Two things still get
   through: up to five one-step misreads on a page whose date did move, and a new summary or
   take that says the wrong thing. */
import { execFileSync } from "node:child_process";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { isDeepStrictEqual } from "node:util";
import { loadData, ROOT } from "./load.mjs";
import { currentReview, discordScan } from "./daily-review.mjs";
import { dayKey, scopeLabel } from "./hotfixes.mjs";
import { placesHolds } from "./log-places.mjs";

/* The same five that make refresh-tiers name a page first. Across a whole morning it is
   ordinary churn: of the mornings from Dec 14 to Dec 19, only Dec 18 (nine) went past it. */
export const LETTER_LIMIT = 5;
/* Archon's page date runs behind its own daily rebuild, so its letters may move under it. */
const DATE_LAGS = new Set(["archon"]);
/* From Dec 13 to Dec 21 no median moved more than 9 points in a day and no parse count more
   than doubled. A table filed one row off breaks the second rule for most of its rows. */
export const LOG_JUMP = 15, LOG_GROWTH = 2;

const DATA_FILES = new Set(["creators", "hotfixes", "discord", "specs", "sources", "warcraftlogs", "log-places"].map(n => `data/${n}.json`));
const LOGS = new Set(["watch-creators", "refresh-tiers", "discord-scan"].map(n => `.claude/skills/${n}/log.md`));

const omit = (obj, ...keys) => Object.fromEntries(Object.entries(obj).filter(([k]) => !keys.includes(k)));

export function movedLetters(base, head) {
  const before = new Map(base.map(s => [s.id, s.ratings]));
  return head.flatMap(s => Object.keys({ ...before.get(s.id), ...s.ratings })
    .map(source => ({ spec: s.id, role: s.role, source, from: before.get(s.id)?.[source] ?? null, to: s.ratings[source] ?? null }))
    .filter(m => m.from !== m.to));
}
const say = m => `${m.spec} (${m.source}) ${m.from ?? "none"} to ${m.to ?? "none"}`;

/* Moves that look like a misread and not like an outlet changing its mind. A step is a place
   on the outlet's own scale, so C to F is two even though D and F both count 0. */
function oddLetters(moved, base, head) {
  const odd = [];
  for (const m of moved) {
    const tiers = head.scales.scales[head.sources.sources.find(s => s.id === m.source)?.scale]?.tiers ?? [];
    if (m.from === null || m.to === null) odd.push(`A letter ${m.to === null ? "vanishes" : "appears"}: ${say(m)}.`);
    else if (Math.abs(tiers.indexOf(m.from) - tiers.indexOf(m.to)) > 1) odd.push(`A letter jumps more than one step: ${say(m)}.`);
  }
  for (const source of head.sources.sources) for (const page of source.pages) {
    const was = base.sources.sources.find(s => s.id === source.id)?.pages.find(p => p.role === page.role);
    if (!was) continue;
    for (const key of ["pageDate", "listChanged"])
      if (was[key] && (page[key] ?? "") < was[key]) odd.push(`The ${source.id} ${page.role} page went back in time: ${key} ${was[key]} to ${page[key] ?? "none"}.`);
    if (!DATE_LAGS.has(source.id) && page.pageDate === was.pageDate && moved.some(m => m.source === source.id && m.role === page.role))
      odd.push(`Letters moved on the ${source.id} ${page.role} page but its date did not (${page.pageDate ?? "none"}).`);
  }
  return odd;
}

/* A morning may add published words or supersede them, never edit them in place. An open bug
   may still gain the fields that record a hotfix check or a fix. */
function rewrites(base, head) {
  const found = [];
  const lists = {
    "Discord note": [d => d.discord.notes, "id"], "bug": [d => d.discord.bugs, "id"],
    "creator take": [d => d.creators.takes, "id"], "video record": [d => d.creators.seen, "video"]
  };
  for (const [name, [pick, key]] of Object.entries(lists)) {
    const now = new Map(pick(head).map(x => [x[key], x]));
    for (const was of pick(base)) {
      const is = now.get(was[key]);
      if (!is) { found.push(`It deletes a ${name}: ${was[key]}.`); continue; }
      const free = [...(was.supersededBy === undefined ? ["supersededBy"] : []),
        ...(was.status === "open" ? ["status", "fixed", "fixedNote", "hotfixesChecked"] : [])];
      if (!isDeepStrictEqual(omit(was, ...free), omit(is, ...free))) found.push(`It edits a ${name} already on file: ${was[key]}.`);
    }
  }
  /* A summary may be rewritten only when Blizzard edited the post after it was written. */
  const days = new Map(head.hotfixes.days.map(d => [dayKey(d), d]));
  for (const was of base.hotfixes.days) {
    const is = days.get(dayKey(was));
    if (!is) continue; // a missing day is already "what the hotfix feed wrote"
    const current = s => s.summaryVersion === was.version;
    was.scopes.forEach((s, i) => {
      if (current(s) && !isDeepStrictEqual(s, is.scopes[i])) found.push(`It edits a hotfix summary already on file: ${was.date} ${scopeLabel(s)}.`);
    });
    if (was.note !== undefined && was.note !== is.note && was.scopes.every(current)) found.push(`It edits a hotfix day's note already on file: ${was.date}.`);
  }
  return found;
}

/* The scheduled run takes a view only from a video whose captions it read, and records that. */
function unreadTakes(base, head) {
  const known = new Set(base.creators.takes.map(t => t.id));
  const read = new Set(head.creators.seen.filter(s => s.outcome === "takes").map(s => `${s.creator}|${s.video}`));
  const video = url => { try { const u = new URL(url); return u.searchParams.get("v") ?? u.pathname.slice(1); } catch { return null; } };
  return head.creators.takes.filter(t => !known.has(t.id) && !read.has(`${t.creator}|${video(t.url)}`))
    .map(t => `A new creator take has no record of its video being read: ${t.id}.`);
}

function oddLogs(base, head) {
  const rowKey = r => `${r.raid} ${r.spec}`;
  const before = new Map(base.warcraftlogs.medians.map(r => [rowKey(r), r]));
  const holds = [], odd = [];
  const keys = d => d.warcraftlogs.medians.map(rowKey).sort();
  if (!isDeepStrictEqual(keys(base), keys(head))) holds.push("Warcraft Logs rows appear or vanish.");
  for (const r of head.warcraftlogs.medians) {
    const was = before.get(rowKey(r));
    if (!was) continue;
    const scores = `${rowKey(r)} score ${was.score ?? "none"} to ${r.score ?? "none"}`;
    if ((was.score === null) !== (r.score === null) || Math.abs(r.score - was.score) > LOG_JUMP) odd.push(scores);
    else if (r.parses > was.parses * LOG_GROWTH || r.parses * LOG_GROWTH < was.parses) odd.push(`${rowKey(r)} parses ${was.parses} to ${r.parses}`);
    else if (r.score !== was.score && r.parses === was.parses) odd.push(`${scores} on the same ${r.parses} parses`);
  }
  if (odd.length) holds.push(`Check these Warcraft Logs numbers (${odd.length}): ${odd.slice(0, 5).join("; ")}${odd.length > 5 ? "; and more" : ""}.`);
  return holds;
}

/* What a morning may never change by itself, with the fields it does write taken out. */
const registry = {
  "the roster": d => d.specs.map(s => ({ ...omit(s, "ratings"), outlets: Object.keys(s.ratings).sort() })),
  "the outlets, their pages or the raid date": d => ({
    ...omit(d.sources, "patch"),
    sources: d.sources.sources.map(s => ({ ...s, pages: s.pages.map(p => omit(p, "snapshot", "pageDate", "listChanged")) }))
  }),
  "the game patch label": d => d.sources.patch?.label,
  "the list of creators": d => omit(d.creators, "_comment", "takes", "seen"),
  "the Discord servers or named experts": d => ({ servers: d.discord.servers, experts: d.discord.experts }),
  "the Warcraft Logs raids": d => d.warcraftlogs.raids,
  "what the hotfix feed wrote": d => ({
    ...d.hotfixes,
    days: d.hotfixes.days.map(day => ({ ...omit(day, "note"),
      scopes: day.scopes.map(s => omit(s, "summary", "direction", "summaryVersion", "reach")) }))
  })
};

/* Every reason to leave the pull request to Riley. An empty list means it may be merged.
   `files` is [{ status, path }] as git names them; `review` is today's checked receipt. */
export function mergeHolds({ base, head, files, review, today }) {
  const holds = [];
  if (!files.length) holds.push("Nothing has changed.");
  for (const { status, path } of files) {
    const dated = path === `data/reads/${today}.json` || path === `data/reviews/${today}.json`;
    if (!/^[AM]$/.test(status) || !(dated || DATA_FILES.has(path) || LOGS.has(path)))
      holds.push(`It changes a file outside the morning's own: ${path} (${status}).`);
  }
  for (const [name, pick] of Object.entries(registry))
    if (!isDeepStrictEqual(pick(base), pick(head))) holds.push(`It changes ${name}.`);

  const letters = movedLetters(base.specs, head.specs);
  if (letters.length > LETTER_LIMIT)
    holds.push(`${letters.length} letters move, more than ${LETTER_LIMIT}: ${letters.map(say).join("; ")}.`);
  holds.push(...oddLetters(letters, base, head), ...rewrites(base, head), ...unreadTakes(base, head), ...oddLogs(base, head));
  holds.push(...placesHolds(base.logPlaces, head.logPlaces, today));

  const wasFixed = new Set(base.discord.bugs.filter(b => b.status === "fixed").map(b => b.id));
  for (const b of head.discord.bugs)
    if (b.status === "fixed" && !wasFixed.has(b.id)) holds.push(`It marks a bug as fixed: ${b.id}.`);

  // A video that would not download is not a gap: it stays unseen and the next morning takes it.
  for (const [key, name] of [["tiers", "tier lists"], ["wcl", "Warcraft Logs pages"], ["creators", "creator feeds"]]) {
    const part = review?.[key];
    if (!part?.total || part.checked !== part.total) holds.push(`Not all ${name} were read today (${part ? `${part.checked}/${part.total}` : "no record"}).`);
  }
  // A date moved without a scan would hide the days in between from the next one.
  const was = base.discord.scan.through, through = head.discord.scan.through, scan = discordScan(was, today);
  if (scan.due && through !== today) holds.push(`The Discord scan due since ${scan.last} was not finished today (through ${through}).`);
  if (!scan.due && through !== was) holds.push(`The Discord scan date moved from ${was} to ${through} with no scan due.`);
  return holds;
}

/* The answer for the checkout at `root`: { holds, commit }. main is fetched first: a stale
   copy of it answered CLEAR for a branch main had already moved past (audit 2026-12-21). */
export function check(root, now) {
  const git = (...args) => execFileSync("git", args,
    { cwd: root, encoding: "utf8", maxBuffer: 32 * 1024 * 1024, stdio: ["ignore", "pipe", "pipe"] }).trim();
  const answer = holds => ({ holds, commit: git("rev-parse", "HEAD") });
  try { git("fetch", "--quiet", "origin", "+refs/heads/main:refs/remotes/origin/main"); }
  catch { return answer(["main could not be fetched, so this branch was not compared with the published one."]); }
  const main = git("rev-parse", "refs/remotes/origin/main");
  if (git("status", "--porcelain")) return answer(["There are uncommitted changes."]);
  if (git("merge-base", main, "HEAD") !== main)
    return answer(["main has moved on. Merge origin/main into the branch and let the checks run again."]);
  const files = git("diff", "--name-status", "--no-renames", main, "HEAD").split("\n").filter(Boolean)
    .map(line => { const [status, path] = line.split("\t"); return { status, path }; });
  const base = Object.fromEntries(["specs", "sources", "discord", "hotfixes", "creators", "warcraftlogs"]
    .map(name => [name, JSON.parse(git("show", `${main}:data/${name}.json`))]));
  base.logPlaces = JSON.parse(git("show", `${main}:data/log-places.json`));
  const head = loadData(join(root, "data"));
  return answer(mergeHolds({ base, head, files, review: currentReview(root, head, now), today: now.slice(0, 10) }));
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  let result;
  try { result = check(ROOT, new Date().toISOString()); }
  catch (e) { result = { holds: [`The check itself failed: ${e.message}`] }; }
  console.log(result.holds.length ? "HOLD: leave this pull request to Riley.\n" + result.holds.map(h => "- " + h).join("\n")
    : `CLEAR: ${result.commit} may be merged once GitHub's checks pass.`);
  if (result.holds.length) process.exitCode = 1;
}
