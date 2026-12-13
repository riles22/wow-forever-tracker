import test from "node:test";
import assert from "node:assert/strict";
import { loadData } from "../src/load.mjs";
import { raidBenchmark, benchmarkLines } from "../src/raid-benchmark.mjs";
import { dailyStatus } from "../src/daily-status.mjs";

function sample() {
  const data = loadData();
  const specs = data.specs.filter(s => s.role === "DPS").slice(0, 2);
  const read = (readOn, grades) => ({
    readOn,
    ratings: grades.flatMap((votes, i) => Object.entries(votes).map(([source, tier]) => ({
      spec: specs[i].spec, class: specs[i].class, role: "DPS", source, tier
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

test("future, missing, adjacent and patch-only reads never substitute for a checkpoint", () => {
  const data = sample();
  assert.equal(raidBenchmark(data, "2026-12-08"), null);
  assert.deepEqual(raidBenchmark(data, "2026-12-13").checkpoints.map(c=>c.status), ["pending","pending"]);
  data.reads = data.reads.filter(r => r.readOn !== "2026-12-23");
  assert.equal(raidBenchmark(data, "2026-12-23").checkpoints[0].status, "pending");
  assert.equal(raidBenchmark(data, "2026-12-24").checkpoints[0].status, "missing");
  assert.equal(raidBenchmark({ ...data, reads: [] }, "2026-12-24"), null);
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
