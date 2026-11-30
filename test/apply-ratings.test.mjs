import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { loadData, formatSpecs } from "../src/load.mjs";
import { applyRatings } from "../src/apply-ratings.mjs";

const fresh = () => structuredClone(loadData());
const committedReads = JSON.parse(readFileSync(new URL("../data/reads/2026-11-30.json", import.meta.url), "utf8"));

/* A full Icy Veins Tank block built from the committed data, so the tests track the roster. */
function tankBlock(data, overrides = {}) {
  const rows = data.specs.filter(s => s.role === "Tank").map(s => ({
    source: "icyveins", role: "Tank", class: s.class, spec: s.spec, tier: overrides[s.id] ?? s.ratings.icyveins
  }));
  return { readOn: "2026-12-07", pages: [{ source: "icyveins", role: "Tank", pageDate: "2026-12-06", listChanged: "2026-12-06" }], ratings: rows };
}

test("re-applying the committed reads changes nothing", () => {
  const { errors, changes, data } = applyRatings(fresh(), committedReads);
  assert.deepEqual(errors, []);
  assert.equal(changes.length, 0);
  assert.equal(formatSpecs(data.specs), readFileSync(new URL("../data/specs.json", import.meta.url), "utf8").replace(/\r\n/g, "\n"));
});

test("a changed letter is reported and only the read page gets the new dates", () => {
  const d = fresh();
  const { errors, changes, data } = applyRatings(d, tankBlock(d, { "paladin-protection-tank": "A" }));
  assert.deepEqual(errors, []);
  assert.equal(changes.length, 1);
  assert.equal(changes[0].before, "B");
  assert.equal(changes[0].after, "A");
  const iv = data.sources.sources.find(s => s.id === "icyveins");
  assert.equal(iv.pages.find(p => p.role === "Tank").snapshot, "2026-12-07");
  assert.equal(iv.pages.find(p => p.role === "DPS").snapshot, "2026-11-30");
  assert.equal(d.specs.find(s => s.id === "paladin-protection-tank").ratings.icyveins, "B", "input data is not mutated");
});

test("aliases match case-insensitively (Feral Combat, prot)", () => {
  const d = fresh();
  const input = tankBlock(d);
  input.ratings.find(r => r.spec === "Feral").spec = "feral combat";
  input.ratings.find(r => r.class === "Warrior").spec = "PROT";
  assert.deepEqual(applyRatings(d, input).errors, []);
});

test("an unmatched row refuses the whole file", () => {
  const d = fresh();
  const input = tankBlock(d);
  input.ratings.push({ source: "icyveins", role: "Tank", class: "Death Knight", spec: "Blood", tier: "S" });
  const { errors } = applyRatings(d, input);
  assert.ok(errors.some(e => /Blood Death Knight .* matches no roster spec/.test(e)), errors.join("\n"));
});

test("a block missing a roster spec is refused; null is the way to say 'left off the list'", () => {
  const d = fresh();
  const input = tankBlock(d);
  input.ratings = input.ratings.filter(r => r.class !== "Paladin");
  assert.ok(applyRatings(d, input).errors.some(e => /no row for Protection Paladin/.test(e)));
  const withNull = tankBlock(d, { "paladin-protection-tank": null });
  withNull.ratings.find(r => r.class === "Paladin").tier = null;
  const res = applyRatings(d, withNull);
  assert.deepEqual(res.errors, []);
  assert.equal(res.data.specs.find(s => s.id === "paladin-protection-tank").ratings.icyveins, null);
});

test("pages and ratings must pair up, and letters must be on the outlet's scale", () => {
  const d = fresh();
  const noPage = tankBlock(d);
  noPage.pages = [];
  assert.ok(applyRatings(d, noPage).errors.some(e => /have no pages entry/.test(e)));
  const noRows = tankBlock(d);
  noRows.pages.push({ source: "wowhead", role: "Tank", pageDate: "2026-12-01" });
  assert.ok(applyRatings(d, noRows).errors.some(e => /pages entry wowhead Tank has no ratings/.test(e)));
  const offScale = tankBlock(d);
  offScale.ratings[0].tier = "D";
  assert.ok(applyRatings(d, offScale).errors.some(e => /tier "D" is not in scale "icyveins"/.test(e)));
});

test("duplicate rows and a bad read date are refused", () => {
  const d = fresh();
  const dup = tankBlock(d);
  dup.ratings.push({ ...dup.ratings[0] });
  assert.ok(applyRatings(d, dup).errors.some(e => /listed twice/.test(e)));
  const badDate = tankBlock(d);
  badDate.readOn = "Dec 7";
  assert.ok(applyRatings(d, badDate).errors.some(e => /readOn must be/.test(e)));
});

test("a page date after the read date fails validation and writes nothing", () => {
  const d = fresh();
  const input = tankBlock(d);
  input.pages[0].pageDate = "2026-12-09";
  assert.ok(applyRatings(d, input).errors.some(e => /is after the snapshot/.test(e)));
});
