import test from "node:test";
import assert from "node:assert/strict";
import { loadData } from "../src/load.mjs";
import { applyRatings } from "../src/apply-ratings.mjs";
import { dailyStatus } from "../src/daily-status.mjs";
import { recoveryPlan, mergeRead, formatRead } from "../src/recover-read.mjs";

const today = "2099-01-01";
function block(data, { source, role }) {
  return {
    readOn: today, readBy: "Test reader",
    pages: [{ source, role, pageDate: today, listChanged: null, note: "Test note" }],
    ratings: data.specs.filter(s => s.role === role).map(s => ({
      source, role, class: s.class, spec: s.spec, tier: s.ratings[source] ?? null
    }))
  };
}
function after(data, input) {
  const out = applyRatings(data, input, { today });
  assert.deepEqual(out.errors, []);
  return { ...out.data, reads: [...data.reads, input] };
}

test("a same-day file never skips missing lists or the independent all-raid log batch", () => {
  const d = loadData();
  const first = recoveryPlan(d, today);
  assert.equal(first.pages.length, d.sources.sources.flatMap(s => s.pages).length);
  assert.ok(first.pages.every(p => p.url.startsWith("https://")));
  assert.deepEqual(first.warcraftLogs, d.warcraftlogs.raids.flatMap(({ zone }) => [{ zone, role: "DPS" }, { zone, role: "Healer" }]));
  const only = { readOn: today, readBy: "Patch check", patch: { label: d.sources.patch.label, readFrom: d.sources.patch.readFrom }, pages: [], ratings: [] };
  const patch = after(d, only);
  assert.deepEqual(recoveryPlan(patch, today), first);
  const mixed = mergeRead(patch, block(patch, first.pages[0]), today);
  assert.deepEqual(mixed.read.patch, only.patch);
  const partial = after(d, mixed.read);
  assert.deepEqual(recoveryPlan(partial, today).pages, first.pages.slice(1));
  const summary = dailyStatus(partial, today);
  assert.match(summary, /Tier pages due/);
  assert.match(summary, /Warcraft Logs due as one batch/);
  partial.warcraftlogs.read.on = today;
  assert.deepEqual(recoveryPlan(partial, today).warcraftLogs, []);
  for (const s of partial.sources.sources) for (const pg of s.pages) pg.snapshot = today;
  partial.warcraftlogs.read.on = "2098-12-31";
  const wclOnly = recoveryPlan(partial, today);
  assert.deepEqual(wclOnly.pages, []);
  assert.deepEqual(wclOnly.warcraftLogs, first.warcraftLogs);
  partial.warcraftlogs.read.on = today;
  assert.equal(recoveryPlan(partial, today).warcraftLogsDue, false);
  assert.doesNotMatch(dailyStatus(partial, today), /Tier pages due|Warcraft Logs due/);
});

test("dry recovery preserves prior rows, notes and patch and refuses conflicting, incomplete or stale additions", () => {
  const d = loadData();
  const [a, b] = recoveryPlan(d, today).pages;
  const first = block(d, a);
  first.patch = { label: d.sources.patch.label, readFrom: d.sources.patch.readFrom };
  const partial = after(d, first);
  const next = block(partial, b);
  next.ratings[0].tier = next.ratings[0].tier === "A" ? "B" : "A";
  const before = structuredClone(partial);
  const { read, changes } = mergeRead(partial, next, today);
  assert.deepEqual(partial, before);
  assert.deepEqual(read.patch, first.patch);
  assert.deepEqual(read.pages, [...first.pages, ...next.pages]);
  assert.deepEqual(read.ratings, [...first.ratings, ...next.ratings]);
  assert.deepEqual(JSON.parse(formatRead(read)), read);
  assert.equal(changes.length, 1);
  assert.throws(() => mergeRead(partial, first, today), /already checked/);
  assert.throws(() => mergeRead(partial, { ...next, readOn: "2098-12-31" }, today), /UTC/);
  assert.throws(() => mergeRead(partial, { ...next, ratings: next.ratings.slice(1) }, today), /no row/);
  assert.throws(() => mergeRead(partial, { ...next, patch: { ...first.patch, label: "99.9.9" } }, today), /Conflicting/);
  assert.throws(() => mergeRead({ ...partial, reads: [] }, next, today), /applied pages differ/);
  const old = partial.reads.at(-1).ratings[0];
  old.tier = old.tier === "A" ? "B" : "A";
  assert.throws(() => mergeRead(partial, next, today), /earlier read differs/);
});
