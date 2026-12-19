/* May the morning run merge its own pull request? (owner request 2026-12-19)

   A merge publishes the site, so the answer comes from the diff and not from the run's
   judgement: an ordinary morning goes through, anything else waits for Riley. Read-only: it
   prints its answer and changes nothing. The GitHub half (checks, comments, the head commit)
   is in the watch-creators skill, step 11. */
import { execFileSync } from "node:child_process";
import { pathToFileURL } from "node:url";
import { isDeepStrictEqual } from "node:util";
import { loadData, ROOT } from "./load.mjs";
import { currentReview } from "./daily-review.mjs";

/* The same five that make refresh-tiers name a page first. Across a whole morning it is
   ordinary churn: of the mornings from Dec 14 to Dec 19, only Dec 18 (nine) went past it. */
export const LETTER_LIMIT = 5;

const DATA_FILES = new Set(["creators", "hotfixes", "discord", "specs", "sources", "warcraftlogs"].map(n => `data/${n}.json`));
const LOGS = new Set(["watch-creators", "refresh-tiers", "discord-scan"].map(n => `.claude/skills/${n}/log.md`));

const omit = (obj, ...keys) => Object.fromEntries(Object.entries(obj).filter(([k]) => !keys.includes(k)));

export function movedLetters(base, head) {
  const before = new Map(base.map(s => [s.id, s.ratings]));
  return head.flatMap(s => Object.keys({ ...before.get(s.id), ...s.ratings })
    .filter(o => (before.get(s.id)?.[o] ?? null) !== (s.ratings[o] ?? null))
    .map(o => `${s.id} (${o}) ${before.get(s.id)?.[o] ?? "none"} to ${s.ratings[o] ?? "none"}`));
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
    holds.push(`${letters.length} letters move, more than ${LETTER_LIMIT}: ${letters.join("; ")}.`);

  const wasFixed = new Set(base.discord.bugs.filter(b => b.status === "fixed").map(b => b.id));
  for (const b of head.discord.bugs)
    if (b.status === "fixed" && !wasFixed.has(b.id)) holds.push(`It marks a bug as fixed: ${b.id}.`);

  const records = {
    "Discord note": d => d.discord.notes.map(x => x.id),
    "bug": d => d.discord.bugs.map(x => x.id),
    "creator take": d => d.creators.takes.map(x => x.id),
    "video record": d => d.creators.seen.map(x => x.video)
  };
  for (const [name, pick] of Object.entries(records)) {
    const kept = new Set(pick(head));
    for (const id of pick(base)) if (!kept.has(id)) holds.push(`It deletes a ${name}: ${id}.`);
  }

  // A video that would not download is not a gap: it stays unseen and the next morning takes it.
  for (const [key, name] of [["tiers", "tier lists"], ["wcl", "Warcraft Logs pages"], ["creators", "creator feeds"]]) {
    const part = review?.[key];
    if (!part?.total || part.checked !== part.total) holds.push(`Not all ${name} were read today (${part ? `${part.checked}/${part.total}` : "no record"}).`);
  }
  if (head.discord.scan.through !== today) holds.push(`The Discord scan is not complete (through ${head.discord.scan.through}).`);
  return holds;
}

const git = (...args) => execFileSync("git", args, { cwd: ROOT, encoding: "utf8", maxBuffer: 32 * 1024 * 1024 }).trim();

function check(now) {
  const main = git("rev-parse", "origin/main");
  if (git("status", "--porcelain")) return ["There are uncommitted changes."];
  if (git("merge-base", main, "HEAD") !== main)
    return ["main has moved on. Merge origin/main into the branch and let the checks run again."];
  const files = git("diff", "--name-status", "--no-renames", main, "HEAD").split("\n").filter(Boolean)
    .map(line => { const [status, path] = line.split("\t"); return { status, path }; });
  const base = Object.fromEntries(["specs", "sources", "discord", "hotfixes", "creators", "warcraftlogs"]
    .map(name => [name, JSON.parse(git("show", `${main}:data/${name}.json`))]));
  const head = loadData();
  return mergeHolds({ base, head, files, review: currentReview(ROOT, head, now), today: now.slice(0, 10) });
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  let holds;
  try { holds = check(new Date().toISOString()); }
  catch (e) { holds = [`The check itself failed: ${e.message}`]; }
  console.log(holds.length ? "HOLD: leave this pull request to Riley.\n" + holds.map(h => "- " + h).join("\n")
    : `CLEAR: ${git("rev-parse", "HEAD")} may be merged once GitHub's checks pass.`);
  if (holds.length) process.exitCode = 1;
}
