import test from "node:test";
import assert from "node:assert/strict";
import { loadData } from "../src/load.mjs";
import { raidBenchmark, benchmarkLines, raidDay } from "../src/raid-benchmark.mjs";
import { dailyStatus } from "../src/daily-status.mjs";

function sample() {
  const data = loadData();
  const specs = data.specs.filter(s => s.role === "DPS").slice(0, 2);
  for (const source of data.sources.sources) source.pages = source.pages.filter(p => p.role === "DPS");
  const pages = data.sources.sources.map(o => ({ source: o.id, role: "DPS" }));
  const read = (readOn, grades) => ({
    readOn, pages: grades.length ? pages : [],
    ratings: grades.flatMap((votes, i) => pages.map(({ source }) => ({
      spec: specs[i].spec, class: specs[i].class, role: "DPS", source, tier: votes[source] ?? null
    })))
  });
  data.sources.raids = { unlock: "2026-12-09" };
  const snapshot = [{ wowhead: "S", icyveins: "A" }, { icyveins: "B", mobalytics: "B" }];
  const reads = [
    read("2026-12-23", [{ wowhead: "A", icyveins: "A" }, { wowhead: "B", icyveins: "B" }]),
    read("2026-12-07", snapshot), read("2026-12-08", []),
    read("2026-12-09", [{ wowhead: "C", icyveins: "C" }]),
    read("2027-01-06", [{ wowhead: "A" }, { wowhead: "B", icyveins: null }]),
    read("2027-01-07", snapshot)
  ];
  return { ...data, specs, reads };
}

test("pre-raid grades use recorded letters, match each publisher's sample and separate main from exact", () => {
  const data = sample();
  const original = structuredClone(data);
  const report = raidBenchmark(data, "2027-01-07");
  assert.deepEqual(data, original);
  assert.equal(report.cutoff, "2026-12-07");
  assert.equal(report.eligible, 2);
  const [first, second] = report.checkpoints;
  assert.equal(first.date, "2026-12-23");
  assert.deepEqual(first.consensus, { total: 2, main: 2, exact: 1 });
  const w = first.comparisons.find(c => c.id === "wowhead");
  assert.deepEqual(w.list, { total: 1, main: 0, exact: 0 });
  assert.deepEqual(w.blend, { total: 1, main: 1, exact: 0 });
  assert.equal(second.date, "2027-01-06");
  assert.equal(second.status, "insufficient");
  assert.deepEqual(second.comparisons, []);
  assert.match(benchmarkLines(data, "2027-01-07").join("\n"), /wowhead matched 0\/1 main/);
  for (const spec of data.specs) spec.ratings = {};
  assert.deepEqual(raidBenchmark(data, "2027-01-07"), report);
});

test("a list that joins the tracker after a checkpoint does not ungrade it", () => {
  const data = sample();
  const before = raidBenchmark(data, "2027-01-07");
  data.sources.sources.push({ ...structuredClone(data.sources.sources[0]), id: "late-outlet", pages: [{ role: "DPS" }] });
  assert.deepEqual(raidBenchmark(data, "2027-01-07").checkpoints[0].consensus, before.checkpoints[0].consensus);
  data.reads[0].pages = data.reads[0].pages.slice(1);
  assert.equal(raidBenchmark(data, "2027-01-07").checkpoints[0].status, "partial", "a known list left out still does");
});

test("a spec that joins the roster after a checkpoint does not ungrade it, but one an earlier read names must be read that day", () => {
  const data = sample(), days = ["2026-12-23", "2026-12-24", "2027-01-07"], first = () => days.map(day => raidBenchmark(data, day).checkpoints[0]);
  const before = first();
  data.specs = [...data.specs, { ...data.specs[0], id: "late-spec-dps", spec: "Late Spec", aliases: undefined }];
  assert.deepEqual(first(), before);
  const earlier = data.reads.find(r => r.readOn === "2026-12-09");
  earlier.ratings.push({ ...earlier.ratings[0], spec: "Late Spec", tier: null });
  assert.deepEqual(first().map(c => c.status), days.map(() => "partial"), "on the day and ever after");
});

test("a spec that has left the roster since does not ungrade a checkpoint, which then covers the specs that remain", () => {
  const data = sample(), total = specs => {
    const c = raidBenchmark({ ...data, specs }, "2027-01-07").checkpoints[0];
    assert.equal(c.status, "observed");
    return c.consensus.total;
  };
  assert.equal(total(data.specs), 2);
  assert.equal(total(data.specs.slice(1)), 1);
});

test("future, missing, adjacent and patch-only reads never substitute for a checkpoint", () => {
  const data = sample();
  assert.equal(raidBenchmark(data, "2026-12-08"), null);
  assert.deepEqual(raidBenchmark(data, "2026-12-13").checkpoints.map(c=>c.status), ["pending","pending"]);
  data.reads = data.reads.filter(r => r.readOn !== "2026-12-23");
  assert.equal(raidBenchmark(data, "2026-12-23").checkpoints[0].status, "pending");
  assert.equal(raidBenchmark(data, "2026-12-24").checkpoints[0].status, "missing");
  assert.equal(raidBenchmark({ ...data, reads: [] }, "2026-12-24"), null);
});

test("only complete dated reads can grade either raid checkpoint", () => {
  const data = loadData();
  const pages = data.sources.sources.flatMap(o => o.pages.map(({ role }) => ({ source: o.id, role })));
  const full = { pages, ratings: pages.flatMap(({ source, role }) => data.specs.filter(s => s.role === role)
    .map(s => ({ source, role, spec: s.spec, class: s.class, tier: s.ratings[source] ?? null }))) };
  const dates = ["2026-12-23", "2027-01-06"];
  const check = read => {
    const reads = [...data.reads.filter(r => r.readOn < dates[0]), ...dates.map(readOn => ({ ...read, readOn }))];
    const fixture = { ...data, reads };
    const results = raidBenchmark(fixture, "2027-01-07").checkpoints;
    if (read === full) return assert.deepEqual(results.map(c => c.status), ["observed", "observed"]);
    for (const c of results) {
      assert.equal(c.status, "partial");
      assert.equal(c.consensus, undefined);
    }
    assert.equal(benchmarkLines(fixture, "2027-01-07").filter(line => line.includes("ungraded")).length, 2);
  };
  check(full);
  check({ ...full, pages: full.pages.slice(1), ratings: full.ratings.filter(r =>
    r.source !== full.pages[0].source || r.role !== full.pages[0].role) });
  check({ ...full, pages: [full.pages[1], ...full.pages.slice(1)] });
  check({ ...full, ratings: full.ratings.slice(1) });
  check({ ...full, ratings: full.ratings.filter(r => r.role !== "Tank") });
  check({ ...full, ratings: [full.ratings[1], ...full.ratings.slice(1)] });
  check({ ...full, ratings: [...full.ratings, full.ratings[0]] });
});

test("on a comparison day the report opens with the lists still due and the hour the day ends", () => {
  const d = loadData(), day = "2027-01-06";
  const pages = d.sources.sources.flatMap(o => o.pages.map(({ role }) => ({ source: o.id, role })));
  const read = { readOn: day, pages, ratings: pages.flatMap(({ source, role }) => d.specs.filter(s => s.role === role)
    .map(s => ({ source, role, spec: s.spec, class: s.class, tier: s.ratings[source] ?? null }))) };
  const without = lost => ({ ...read, pages: pages.filter(p => p !== lost), ratings: read.ratings.filter(r => r.source !== lost.source || r.role !== lost.role) });
  const reads = d.reads.filter(r => r.readOn < day);
  const line = (today, ...more) => dailyStatus({ ...d, reads: [...reads, ...more] }, today).split("\n")[1];
  const lost = pages.find(p => p.source === "wowhead" && p.role === "Tank");
  assert.equal(line(day, without(lost)), `- RAID COMPARISON DAY 2027-01-06 UTC — ${pages.length - 1} of ${pages.length} lists on file. Still due: wowhead Tank. ` +
    "Read them before 4 pm Pacific on January 6 (00:00 UTC), or this day can never be graded.");
  assert.match(line(day), new RegExp(`0 of ${pages.length} lists on file\\. Still due: wowhead DPS, wowhead Tank, .*archon Healer\\. Read them before`));
  assert.equal(line(day, read), `- RAID COMPARISON DAY 2027-01-06 UTC — all ${pages.length} lists are on file.`);
  for (const other of ["2027-01-05", "2027-01-07"]) {
    assert.equal(raidDay({ ...d, reads: [...reads, read] }, other), null);
    assert.doesNotMatch(line(other, read), /RAID/);
  }
  assert.match(benchmarkLines({ ...d, reads }, "2027-01-05").join("\n"),
    /Raid \+28 \(2027-01-06 UTC\) — pending\. Every list must be read between 4 pm Pacific on January 5 and 4 pm Pacific on January 6\./);
});

test("the regular status report includes the benchmark without modifying rankings", () => {
  const d = loadData();
  d.sources.raids = { ...d.sources.raids, unlock: "2026-12-09" };
  d.reads = d.reads.filter(r => r.readOn <= "2026-12-12");
  const lines = dailyStatus(d, "2026-12-13");
  assert.match(lines, /Pre-raid benchmark from 2026-12-07 — 28\/28/);
  assert.match(lines, /Raid \+14 \(2026-12-23 UTC\) — pending/);
  assert.match(lines, /Raid \+28 \(2027-01-06 UTC\) — pending/);
});
