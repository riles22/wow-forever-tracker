/* May the morning run merge its own pull request? (owner request 2026-12-19)

   A merge publishes the site, so the answer comes from the diff and not from the run's
   judgement: an ordinary morning goes through, anything else waits for the maintainer. It fetches
   main, prints its answer and changes nothing else. The GitHub half (checks, comments, the
   head commit) is in the watch-creators skill, step 11. A push is public too, so the run also
   asks before it (step 10): the check needs a commit, never a pushed branch.

   Counting letters was not enough (audit 2026-12-21): fourteen bad mornings, one with five
   letters dropped from S to D, all came back CLEAR. So it also holds what looks like a
   misread, whatever its size: a letter that jumps, appears or vanishes, a page that moved
   under an old date or went back in time, words edited after they were published, a take
   from a video nobody recorded reading, and a log number that leaps. Nineteen more bad
   mornings came back CLEAR on 2026-12-25. Validation now refuses the ones with raw text or a
   wrong take date. The check now holds log scores that move together, a changelog date with no
   letter behind it, Discord words without a scan, a run log that loses lines, and a stray file
   or a private address in any commit.

   Still let through: up to five one-step misreads on a page whose date did move, a wrong page
   date with no letter behind it, an old log table under a new date, a video filed as read that
   nobody opened, and a new summary or take that says the wrong thing. */
import { execFileSync } from "node:child_process";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { isDeepStrictEqual } from "node:util";
import { loadData, ROOT } from "./load.mjs";
import { videoOf } from "./validate.mjs";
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
/* Through Dec 25 the 75 scores never moved more than 1.4 points on average between two reads. The
   page's default view is not the median: for the one spec compared, on Dec 10, it read 87.31 and
   not 78.59. Every score 11% too high would be 6 points on average. One page of the six like that
   moves the average of them all by less than 2, so each raid and role is also held to its own. */
export const LOG_SHIFT = 3, LOG_PAGE_SHIFT = 5;
/* GitHub's own web commits use the second. */
const NOREPLY = /@users\.noreply\.github\.com$|^noreply@github\.com$/i;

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
    const movedHere = moved.some(m => m.source === source.id && m.role === page.role);
    if (movedHere && !DATE_LAGS.has(source.id) && page.pageDate === was.pageDate)
      odd.push(`Letters moved on the ${source.id} ${page.role} page but its date did not (${page.pageDate ?? "none"}).`);
    if (!movedHere && page.listChanged > (was.listChanged ?? ""))
      odd.push(`The ${source.id} ${page.role} changelog says letters moved on ${page.listChanged}, but none did.`);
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
  return head.creators.takes.filter(t => !known.has(t.id) && !read.has(`${t.creator}|${videoOf(t.url)}`))
    .map(t => `A new creator take has no record of its video being read: ${t.id}.`);
}

function oddLogs(base, head) {
  const rowKey = r => `${r.raid} ${r.spec}`;
  const before = new Map(base.warcraftlogs.medians.map(r => [rowKey(r), r]));
  const holds = [], odd = [], moves = new Map(), role = new Map(head.specs.map(s => [s.id, s.role]));
  const keys = d => d.warcraftlogs.medians.map(rowKey).sort();
  if (!isDeepStrictEqual(keys(base), keys(head))) holds.push("Warcraft Logs rows appear or vanish.");
  for (const r of head.warcraftlogs.medians) {
    const was = before.get(rowKey(r));
    if (!was) continue;
    const page = `${r.raid} ${role.get(r.spec)}`;
    if (was.score !== null && r.score !== null) moves.set(page, [...moves.get(page) ?? [], Math.abs(r.score - was.score)]);
    const scores = `${rowKey(r)} score ${was.score ?? "none"} to ${r.score ?? "none"}`;
    if ((was.score === null) !== (r.score === null) || Math.abs(r.score - was.score) > LOG_JUMP) odd.push(scores);
    else if (r.parses > was.parses * LOG_GROWTH || r.parses * LOG_GROWTH < was.parses) odd.push(`${rowKey(r)} parses ${was.parses} to ${r.parses}`);
    else if (r.score !== was.score && r.parses === was.parses) odd.push(`${scores} on the same ${r.parses} parses`);
  }
  const mean = list => list.reduce((sum, m) => sum + m, 0) / list.length;
  const shift = mean([...moves.values()].flat());
  if (shift > LOG_SHIFT) holds.push(`The Warcraft Logs scores moved ${shift.toFixed(1)} points on average. Check that every page showed the 50th percentile.`);
  for (const [page, list] of moves) if (mean(list) > LOG_PAGE_SHIFT)
    holds.push(`The ${page} log scores moved ${mean(list).toFixed(1)} points on average. Check that their page showed the 50th percentile.`);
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

/* What a push would publish for good. Taking a file out in a second commit leaves it in the history.
   A reason never prints the address itself, because reasons go in a public pull request. */
function pushHolds({ files, commits, today }) {
  const own = path => path === `data/reads/${today}.json` || path === `data/reviews/${today}.json` || DATA_FILES.has(path) || LOGS.has(path);
  const holds = files.filter(f => !/^[AM]$/.test(f.status) || !own(f.path))
    .map(f => `It changes a file outside the morning's own: ${f.path} (${f.status}).`);
  const undone = new Map(commits.flatMap(c => c.paths.filter(p => !own(p) && !files.some(f => f.path === p)).map(p => [p, c.sha])));
  for (const [path, sha] of undone) holds.push(`A file outside the morning's own is still in the branch's history: ${path} (commit ${sha}).`);
  for (const { sha, emails } of commits)
    if (!emails.every(e => NOREPLY.test(e))) holds.push(`Commit ${sha} has an author or committer address that is not a GitHub noreply one.`);
  return holds;
}

/* Every reason to leave the pull request to the maintainer. An empty list means it may be merged.
   `files` is [{ status, path, lost }] as git names them, `lost` being the lines taken out;
   `commits` is [{ sha, emails, paths }] for the branch's own, newest first; `review` is today's
   checked receipt. */
export function mergeHolds({ base, head, files, commits = [], review, today }) {
  const holds = pushHolds({ files, commits, today });
  if (!files.length) holds.push("Nothing has changed.");
  for (const { path, lost } of files) if (LOGS.has(path) && lost) holds.push(`A run log loses lines: ${path} (${lost}).`);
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
  const words = ["notes", "bugs"].flatMap(kind => head.discord[kind].filter(x => !base.discord[kind].some(y => y.id === x.id)).map(x => x.id));
  if (words.length && (through !== today || was === today)) holds.push(`It adds Discord notes or bugs without a scan finished today: ${words.join(", ")}.`);
  return holds;
}

/* The answer for the checkout at `root`: { holds, commit }. main is fetched first: a stale
   copy of it answered CLEAR for a branch main had already moved past (audit 2026-12-21). */
export function check(root, now) {
  const git = (...args) => execFileSync("git", args,
    { cwd: root, encoding: "utf8", maxBuffer: 32 * 1024 * 1024, stdio: ["ignore", "pipe", "pipe"] }).trim();
  let fetched = true;
  try { git("fetch", "--quiet", "origin", "+refs/heads/main:refs/remotes/origin/main"); } catch { fetched = false; }
  const main = git("rev-parse", "refs/remotes/origin/main"), start = git("merge-base", main, "HEAD");
  const diff = (...how) => git("diff", ...how, "--text", "--no-renames", start, "HEAD").split("\n").filter(Boolean).map(line => line.split("\t"));
  // A last line that only lost its line break is still there.
  const lost = new Map(diff("--numstat", "--ignore-space-at-eol").map(([, lines, path]) => [path, Number(lines)]));
  const files = diff("--name-status").map(([status, path]) => ({ status, path, lost: lost.get(path) }));
  // With -c a merge of main lists only what the merge itself changed, not what main brought in.
  const commits = git("log", "-c", "--name-only", "--no-renames", "--format=%x00%h%n%ae%n%ce", `${start}..HEAD`).split("\0").slice(1)
    .map(text => { const [sha, author, committer, ...paths] = text.split("\n"); return { sha, emails: [author, committer], paths: paths.filter(Boolean) }; });
  const branch = { files, commits, today: now.slice(0, 10) };
  // The run asks before it pushes, so a stray file or address is named even when something stops the comparison.
  const answer = (...holds) => ({ holds, commit: git("rev-parse", "HEAD") });
  const stopped = reason => answer(reason, ...pushHolds(branch));
  if (!fetched) return stopped("main could not be fetched, so this branch was not compared with the published one.");
  if (git("status", "--porcelain")) return stopped("There are uncommitted changes.");
  if (start !== main) return stopped("main has moved on. Merge origin/main into the branch and let the checks run again.");
  try { return answer(...compare(git, main, root, now, branch)); }
  catch (e) { return stopped(`The check itself failed: ${e.message}`); }
}

function compare(git, main, root, now, branch) {
  const base = Object.fromEntries(["specs", "sources", "discord", "hotfixes", "creators", "warcraftlogs"]
    .map(name => [name, JSON.parse(git("show", `${main}:data/${name}.json`))]));
  base.logPlaces = JSON.parse(git("show", `${main}:data/log-places.json`));
  const head = loadData(join(root, "data"));
  return mergeHolds({ ...branch, base, head, review: currentReview(root, head, now) });
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  let result;
  try { result = check(ROOT, new Date().toISOString()); }
  catch (e) { result = { holds: [`The check itself failed: ${e.message}`] }; }
  console.log(result.holds.length ? "HOLD: leave this pull request to the maintainer.\n" + result.holds.map(h => "- " + h).join("\n")
    : `CLEAR: ${result.commit} may be merged once GitHub's checks pass.`);
  if (result.holds.length) process.exitCode = 1;
}
