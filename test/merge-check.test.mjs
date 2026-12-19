/* The morning run may merge an ordinary day by itself. Everything else waits for Riley. */
import test from "node:test";
import assert from "node:assert/strict";
import { loadData } from "../src/load.mjs";
import { LETTER_LIMIT, mergeHolds, movedLetters } from "../src/merge-check.mjs";

const today = "2099-01-01";
const full = n => ({ checked: n, total: n });
const other = tier => tier === "A" ? "B" : "A";

// An ordinary morning on the data on file: letters at the limit, a take, a summary, new dates.
function morning() {
  const base = loadData(), head = structuredClone(base);
  let left = LETTER_LIMIT;
  for (const s of head.specs) if (left && s.ratings.wowhead) { s.ratings.wowhead = other(s.ratings.wowhead); left--; }
  for (const s of head.sources.sources) for (const p of s.pages) Object.assign(p, { snapshot: today, pageDate: today });
  head.sources.patch.asOf = today;
  head.creators.takes.unshift({ ...head.creators.takes[0], id: "fixture-take" });
  head.creators.takes[1].supersededBy = "fixture-take";
  head.creators.seen.unshift({ ...head.creators.seen[0], video: "fixture" });
  head.hotfixes.days[0].note = "Fixture";
  Object.assign(head.hotfixes.days.find(d => d.scopes.length).scopes[0], { summary: "Fixture", direction: "mixed", summaryVersion: 9 });
  head.discord.scan.through = today;
  head.warcraftlogs.read.on = today;
  return {
    base, head, today,
    files: [{ status: "M", path: "data/specs.json" }, { status: "A", path: `data/reads/${today}.json` },
      { status: "M", path: ".claude/skills/watch-creators/log.md" }],
    review: { tiers: full(11), wcl: full(6), creators: { ...full(7), pending: 2, outcome: "partial" } }
  };
}

test("an ordinary morning may be merged", () => {
  const m = morning();
  assert.equal(movedLetters(m.base.specs, m.head.specs).length, LETTER_LIMIT);
  assert.deepEqual(mergeHolds(m), []);
});

const touch = (path, status = "M") => m => { m.files.push({ status, path }); };
const cases = {
  "one letter past the limit": [m => { const s = m.head.specs.find(s => s.ratings.icyveins); s.ratings.icyveins = other(s.ratings.icyveins); }, /letters move/],
  "a bug marked fixed": [m => { m.head.discord.bugs[0] = { ...m.head.discord.bugs[0], id: "x", status: "open" }; m.base.discord.bugs[0] = { ...m.head.discord.bugs[0] }; m.head.discord.bugs[0].status = "fixed"; }, /marks a bug as fixed: x/],
  "a new bug filed as fixed": [m => { m.head.discord.bugs.push({ id: "y", status: "fixed" }); }, /marks a bug as fixed: y/],
  "a tier page left unread": [m => { m.review.tiers.checked = 10; }, /tier lists were read today \(10\/11\)/],
  "a log page left unread": [m => { m.review.wcl.checked = 5; }, /Warcraft Logs pages were read today \(5\/6\)/],
  "a creator feed that did not answer": [m => { m.review.creators.checked = 6; }, /creator feeds were read today \(6\/7\)/],
  "no creator scan": [m => { m.review.creators = null; }, /creator feeds were read today \(no record\)/],
  "a partial Discord scan": [m => { m.head.discord.scan.through = "2098-12-31"; }, /Discord scan/],
  "a code change": [touch("src/build.mjs"), /src\/build\.mjs/],
  "a change to the procedure": [touch(".claude/skills/watch-creators/SKILL.md"), /SKILL\.md/],
  "a scale change": [touch("data/scales.json"), /scales/],
  "an earlier day's read": [touch("data/reads/2026-12-19.json"), /2026-12-19/],
  "a deleted file": [touch("data/creators.json", "D"), /creators\.json \(D\)/],
  "no change at all": [m => { m.files = []; }, /Nothing/],
  "a new spec": [m => { m.head.specs.push({ ...m.head.specs[0], id: "x", ratings: {} }); }, /roster/],
  "a dropped outlet page": [m => { m.head.sources.sources[0].pages.pop(); }, /outlets/],
  "a pre-raid ruling": [m => { m.head.sources.sources[0].pages[0].preRaidChange = today; }, /outlets/],
  "a new patch label": [m => { m.head.sources.patch.label = "9.9.9"; }, /patch label/],
  "a new creator": [m => { m.head.creators.creators.push({ id: "x" }); }, /list of creators/],
  "a new named expert": [m => { m.head.discord.experts.push({ id: "x" }); }, /named experts/],
  "a hotfix day the feed did not write": [m => { m.head.hotfixes.days.unshift({ date: today, scopes: [] }); }, /hotfix feed/],
  "a settled hotfix date": [m => { m.head.hotfixes.dates = { 30: today }; }, /hotfix feed/],
  "a deleted note": [m => { m.base.discord.notes.push({ id: "x" }); }, /deletes a Discord note: x/],
  "a deleted take": [m => { m.base.creators.takes.push({ id: "x" }); }, /deletes a creator take: x/]
};
for (const [name, [change, reason]] of Object.entries(cases)) test(`${name} waits for Riley`, () => {
  const m = morning();
  change(m);
  assert.match(mergeHolds(m).join("\n"), reason);
});
