import test from "node:test";
import assert from "node:assert/strict";
import { loadData } from "../src/load.mjs";
import { validateData, specId } from "../src/validate.mjs";

const fresh = () => structuredClone(loadData());
const errorsOf = (data, opts) => validateData(data, opts);
const has = (errors, re) => assert.ok(errors.some(e => re.test(e)), `expected an error matching ${re}, got:\n${errors.join("\n")}`);

test("the committed data validates clean", () => {
  assert.deepEqual(errorsOf(fresh()), []);
});

test("specId builds the roster id from class, spec and role", () => {
  assert.equal(specId("Hunter", "Beast Mastery", "DPS"), "hunter-beast-mastery-dps");
  assert.equal(specId("Druid", "Feral", "Tank"), "druid-feral-tank");
});

test("a letter outside the outlet's scale is refused", () => {
  const d = fresh();
  d.specs[0].ratings.mobalytics = "D";
  has(errorsOf(d), /tier "D" is not in scale "mobalytics"/);
});

test("a rating from an unregistered outlet is refused", () => {
  const d = fresh();
  d.specs[0].ratings.goldseller = "S";
  has(errorsOf(d), /unknown source "goldseller"/);
});

test("a read role page needs an explicit entry for every spec of that role", () => {
  const d = fresh();
  delete d.specs.find(s => s.role === "Tank").ratings.mobalytics;
  has(errorsOf(d), /has no entry for mobalytics/);
});

test("an explicit null is a valid 'not on this list'", () => {
  const d = fresh();
  d.specs[0].ratings.wowhead = null;
  assert.deepEqual(errorsOf(d), []);
});

test("a letter without a snapshot date on its page is refused", () => {
  const d = fresh();
  d.sources.sources[0].pages.find(p => p.role === "DPS").snapshot = null;
  has(errorsOf(d), /has a letter but its DPS page has no snapshot date/);
});

test("page dates must be real and in order", () => {
  const d = fresh();
  const pg = d.sources.sources[0].pages[0];
  pg.snapshot = "2026-11-30";
  pg.listChanged = null;
  pg.pageDate = "2026-12-05";
  has(errorsOf(d), /pageDate 2026-12-05 is after the snapshot/);
  pg.pageDate = "2026-02-30";
  has(errorsOf(d), /pageDate must be null or a real YYYY-MM-DD date/);
  const d2 = fresh();
  d2.sources.sources[0].pages[0].snapshot = "2099-01-01";
  has(errorsOf(d2, { today: "2026-11-30" }), /is in the future/);
});

test("page URLs must be https on the outlet's own host", () => {
  const d = fresh();
  d.sources.sources[0].pages[0].url = "http://www.wowhead.com/forever/x";
  has(errorsOf(d), /url must be https/);
  d.sources.sources[0].pages[0].url = "https://evil.example/forever/x";
  has(errorsOf(d), /is not the outlet's host/);
});

test("duplicate specs, bad ids and colliding aliases are refused", () => {
  const d = fresh();
  d.specs.push(structuredClone(d.specs[0]));
  has(errorsOf(d), /is listed twice/);
  const d2 = fresh();
  d2.specs[0].id = "druid-moonkin-dps";
  has(errorsOf(d2), /id must be "druid-balance-dps"/);
  const d3 = fresh();
  d3.specs.find(s => s.id === "druid-balance-dps").aliases = ["Feral Combat"];
  has(errorsOf(d3), /name "Feral Combat" also matches/);
});

test("scales: values fall from best to worst and bands are sorted down to 0", () => {
  const d = fresh();
  d.scales.scales.wowhead.values.A = 100;
  has(errorsOf(d), /values must fall from best to worst/);
  const d2 = fresh();
  d2.scales.consensus.bands.reverse();
  has(errorsOf(d2), /sorted by descending min/);
  const d3 = fresh();
  d3.scales.consensus.bands.at(-1).min = 5;
  has(errorsOf(d3), /must start at 0/);
});

test("only tier-list outlets exist in v1, each with a known scale", () => {
  const d = fresh();
  d.sources.sources[0].kind = "metrics";
  has(errorsOf(d), /only "tier-list" exists/);
  const d2 = fresh();
  d2.sources.sources[1].scale = "nope";
  has(errorsOf(d2), /unknown scale "nope"/);
});

test("the patch label's read date cannot be in the future when the caller gives its clock", () => {
  const d = fresh();
  d.sources.patch.asOf = "2026-12-08";
  has(errorsOf(d, { today: "2026-12-07" }), /patch\.asOf 2026-12-08 is in the future/);
  assert.ok(!errorsOf(d).some(e => /patch\.asOf/.test(e)), "without a clock nothing reads one");
});

test("raids is optional; when present it needs real dates, a name, and a Blizzard https address", () => {
  const without = fresh();
  delete without.sources.raids;
  assert.deepEqual(errorsOf(without), []);
  const d = fresh();
  d.sources.raids = { unlock: "2026-12-09", name: "Blizzard's raid overview", url: "https://news.blizzard.com/en-us/article/1/x", asOf: "2026-12-08" };
  assert.deepEqual(errorsOf(d), []);
  has(errorsOf(d, { today: "2026-12-07" }), /raids\.asOf 2026-12-08 is in the future/);
  d.sources.raids = { unlock: "Dec 9", name: " ", url: "https://www.wowhead.com/forever/raids", asOf: "2026-02-30" };
  const errors = errorsOf(d);
  has(errors, /raids\.unlock must be a real/);
  has(errors, /raids\.asOf .* must be a real/);
  has(errors, /raids\.name must say where/);
  has(errors, /raids\.url must be https on news\.blizzard\.com/);
  d.sources.raids = { unlock: "2026-12-09", name: "x", url: "http://news.blizzard.com/en-us/article/1/x", asOf: "2026-12-08" };
  has(errorsOf(d), /raids\.url must be https/);
  d.sources.raids = null;
  has(errorsOf(d), /raids\.unlock must be a real/);
});

test("every notListed entry carries a reason and a date", () => {
  const d = fresh();
  d.sources.notListed.push({ name: "x", reason: "" , asOf: "soon" });
  const errors = errorsOf(d);
  has(errors, /needs a name and a reason/);
  has(errors, /needs an asOf date/);
});
