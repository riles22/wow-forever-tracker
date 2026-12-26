import test from "node:test";
import assert from "node:assert/strict";
import { loadData } from "../src/load.mjs";
import { dailyStatus } from "../src/daily-status.mjs";
import { discordScan } from "../src/daily-review.mjs";
import { buildPayload, staticGridHtml } from "../src/build.mjs";

test("the newest list cannot re-date another role or an unread page", () => {
  const d = loadData();
  const pages = d.sources.sources.flatMap(s => s.pages);
  for (const pg of pages) pg.snapshot = "2026-12-12";
  const initial = buildPayload(d);
  assert.deepEqual(initial.readCoverage, { current: pages.length, total: pages.length, missing: [] });
  pages[0].snapshot = "2026-12-11";
  pages[1].snapshot = null;
  const p = buildPayload(d);
  const n = pages.length - 2;
  assert.equal(p.readCoverage.current, n);
  assert.deepEqual(p.readCoverage.missing.map(x => x.snapshot), ["2026-12-11", null]);
  assert.deepEqual(p.specs, initial.specs, "coverage does not change rankings or grades");
  assert.ok(staticGridHtml(p).includes(`${n} of ${pages.length} lists read`));
  const summary = dailyStatus(d, "2026-12-13");
  assert.ok(summary.includes(`${n}/${pages.length}`));
  assert.match(summary, /last read 2026-12-11/);
  assert.match(summary, /last read never/);
  assert.match(summary, /No read recorded for today yet — tier lists/);
  for (const pg of pages) pg.snapshot = null;
  assert.equal(buildPayload(d).readCoverage.current, 0);
  assert.doesNotMatch(staticGridHtml(buildPayload(d)), /Lists last read/);
});

test("daily checks distinguish released posts, missing summaries, edits and bug review dates", () => {
  const d = loadData();
  const post = { date: "2026-12-30", post: 299, version: 2, general: 0,
    scopes: [{ class: d.specs[0].class, lines: 1, summary: "Older reviewed details", summaryVersion: 1 }] };
  d.hotfixes.days = [{ date: "2027-01-01", post: 300, version: 1, general: 0,
    scopes: [{ class: d.specs[0].class, lines: 1 }] }, post,
    { ...post, date: "2026-11-01", post: 250 }, { ...post, date: "2026-10-30", post: 249, version: 1 }];
  d.discord.scan.hotfixesThrough = post.date;
  for (const pg of d.sources.sources.flatMap(s => s.pages)) pg.snapshot = post.date;
  d.warcraftlogs = null;
  const status = dailyStatus(d, "2027-01-01");
  assert.ok(status.includes("Summaries needing review — 2027-01-01, 2026-12-30, 2026-11-01."), "a post the page no longer shows can still be edited");
  assert.match(status, /New hotfix dates pending — 2027-01-01/);
  assert.match(status, /No read recorded for today yet — tier lists, Warcraft Logs/);
  assert.match(status, /No creator scan recorded today/);
  assert.ok(!status.includes(post.scopes.find(s => s.summary).summary));
});

/* Owner decision 2026-12-24. The morning run scans when the status line says so and works out no
   weekday itself. Here December 27 is a Saturday and December 31 a Wednesday. */
test("the Discords are due on Wednesdays and Saturdays, and a missed scan stays due", () => {
  const next = { "2098-12-27": "2098-12-31", "2098-12-28": "2098-12-31", "2098-12-29": "2098-12-31", "2098-12-30": "2098-12-31",
    "2098-12-31": "2099-01-03", "2099-01-01": "2099-01-03", "2099-01-02": "2099-01-03", "2099-01-03": "2099-01-07" };
  const due = through => Object.keys(next).filter(day => day >= (through ?? "") && discordScan(through, day).due);
  assert.deepEqual(due("2098-12-27"), ["2098-12-31", "2099-01-01", "2099-01-02", "2099-01-03"], "Wednesday's is missed");
  assert.deepEqual(due("2098-12-31"), ["2099-01-03"], "Wednesday's is done");
  assert.deepEqual(due("2099-01-01"), ["2099-01-03"], "Wednesday's is made up on Thursday");
  assert.deepEqual(due(null), Object.keys(next), "nothing was ever read");
  for (const [day, then] of Object.entries(next)) assert.equal(discordScan(day, day).next, then, day);

  const d = loadData();
  d.discord.scan.through = "2098-12-27";
  assert.match(dailyStatus(d, "2098-12-30"), /Discord scan through 2098-12-27 — next due on 2098-12-31\./);
  assert.match(dailyStatus(d, "2099-01-01"), /Discord scan through 2098-12-27 — due today\./);
});

/* Made-up hotfix days, takes and notes, counted from the raid unlock. The real ones change by
   themselves, and a test they could fail would stop a morning. */
test("a spec counts as current only with a take or note newer than the raids and its last tuning", () => {
  const d = loadData();
  const on = n => new Date(Date.parse(d.sources.raids.unlock) + n * 86400000).toISOString().slice(0, 10);
  const tank = d.specs.find(s => s.role === "Tank" && d.specs.filter(x => x.class === s.class && x.spec === s.spec).length === 1);
  const creator = d.creators.creators.find(c => c.kind === "general").id, expert = d.discord.experts[0].id;
  const take = (n, more) => ({ id: "t" + n, creator, spec: tank.id, date: on(n), url: "https://www.wowhead.com/", text: "A made-up view.", ...more });
  const note = n => ({ id: "n" + n, expert, spec: tank.id, date: on(n), channel: "#made-up", text: "A made-up note." });
  const change = (n, direction) => ({ date: on(n), post: 900 + n, version: 1, general: 0,
    scopes: [{ class: tank.class, lines: 1, ...(direction && { summary: "A made-up change.", direction, summaryVersion: 1 }) }] });
  const line = ({ takes = [], notes = [], days = [] }) => {
    d.creators.takes = takes;
    d.discord.notes = notes;
    d.hotfixes.days = days;
    return dailyStatus(d, on(20)).split("\n").find(l => l.includes("newer than the raids and their last tuning")) ?? "";
  };
  for (const [what, lanes, current] of [
    ["nothing on file", {}, false],
    ["a take from the day the raids opened", { takes: [take(0)] }, false],
    ["a take from the day after", { takes: [take(1)] }, true],
    ["a note counts too", { notes: [note(1)] }, true],
    ["a superseded take does not", { takes: [take(1, { supersededBy: "t2" })] }, false],
    ["tuned since", { takes: [take(1)], notes: [note(1)], days: [change(2, "up")] }, false],
    ["tuned that same day", { takes: [take(2)], days: [change(2, "down")] }, false],
    ["a change nobody has read yet", { takes: [take(1)], days: [change(2)] }, false],
    ["a note newer than the tuning", { takes: [take(1)], notes: [note(3)], days: [change(2, "mixed")] }, true],
    ["a later fix and leveling change are not tuning", { takes: [take(3)], days: [change(5, "leveling"), change(4, "fix"), change(2, "up")] }, true]
  ]) {
    const [, tanks, older] = line(lanes).match(/ Tank (\d+)\/\d+,.* Older: (.+)\.$/) ?? [];
    assert.equal(tanks, current ? "1" : "0", what);
    assert.equal(older.split(", ").includes(`${tank.spec} ${tank.class}`), !current, `${what}: named`);
  }
  // A take on a whole class counts once for each of its specs, whatever else those have.
  const wide = (cls, i) => take(1, { id: "c" + i, spec: undefined, class: cls });
  const count = (role, rows) => `${role} ${rows.filter(s => s.role === role).length}/${d.specs.filter(s => s.role === role).length}`;
  const text = line({ takes: [wide(tank.class, 0), take(2)] });
  for (const role of ["DPS", "Tank", "Healer"]) assert.ok(text.includes(count(role, d.specs.filter(s => s.class === tank.class))), role);
  assert.match(line({ takes: [...new Set(d.specs.map(s => s.class))].map(wide) }), / Older: none\.$/);
});
