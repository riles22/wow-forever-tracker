import test from "node:test";
import { shownScore, meanChange, consensusTier as bandOf } from "../src/normalize.mjs";
import { loadData as committed } from "../src/load.mjs";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { scoreFor, consensusTier, consensusFor } from "../src/normalize.mjs";

const scales = JSON.parse(readFileSync(new URL("../data/scales.json", import.meta.url), "utf8"));
const sources = [
  { id: "wowhead", name: "Wowhead", kind: "tier-list", scale: "wowhead" },
  { id: "icyveins", name: "Icy Veins", kind: "tier-list", scale: "icyveins" },
  { id: "mobalytics", name: "Mobalytics", kind: "tier-list", scale: "mobalytics" }
];
const tierOf = r => consensusFor(r, sources, scales)?.tier ?? null;

test("scoreFor maps letters through the outlet's scale and passes null through", () => {
  assert.equal(scoreFor(scales, "wowhead", "S"), 100);
  assert.equal(scoreFor(scales, "wowhead", "D"), 0);
  assert.equal(scoreFor(scales, "icyveins", "C"), 25);
  assert.equal(scoreFor(scales, "icyveins", null), null);
  assert.equal(scoreFor(scales, "icyveins", "D"), 0);
  /* D and F both sit at the floor, at every outlet (owner decision 2026-12-21). */
  for (const id of Object.keys(scales.scales)) for (const t of ["D", "F"]) assert.equal(scoreFor(scales, id, t), 0, `${id} ${t}`);
  assert.throws(() => scoreFor(scales, "mobalytics", "E"), /not defined/);
  assert.throws(() => scoreFor(scales, "nope", "S"), /Unknown scale/);
});

test("the same letter means the same value at every outlet", () => {
  for (const t of ["S", "A", "B", "C", "D", "F"]) {
    const vals = new Set(Object.values(scales.scales).map(s => s.values[t]));
    assert.equal(vals.size, 1, `letter ${t} differs between outlets`);
  }
});

test("unanimous letters keep their letter", () => {
  for (const t of ["S", "A", "B", "C"]) assert.equal(tierOf({ wowhead: t, icyveins: t, mobalytics: t }), t);
  assert.equal(tierOf({ wowhead: "D" }), "D");
  assert.equal(tierOf({ icyveins: "F" }), "D", "the consensus has no F: the floor reads D");
  assert.equal(tierOf({ wowhead: "C", icyveins: "F" }), "D+");
});

test("a split between two adjacent letters reads as the lower letter with a plus", () => {
  assert.equal(tierOf({ wowhead: "S", icyveins: "A" }), "A+");
  assert.equal(tierOf({ wowhead: "S", icyveins: "S", mobalytics: "A" }), "A+");
  assert.equal(tierOf({ wowhead: "S", icyveins: "A", mobalytics: "A" }), "A+");
  assert.equal(tierOf({ wowhead: "A", icyveins: "A", mobalytics: "B" }), "B+");
  assert.equal(tierOf({ wowhead: "B", icyveins: "C" }), "C+");
  assert.equal(tierOf({ wowhead: "C", icyveins: "C", mobalytics: "B" }), "C+");
  assert.equal(tierOf({ wowhead: "D", icyveins: "C" }), "D+");
});

test("a three-way S/A/B spread averages to A and is flagged as split", () => {
  const c = consensusFor({ wowhead: "S", icyveins: "A", mobalytics: "B" }, sources, scales);
  assert.equal(c.tier, "A");
  assert.equal(c.spread, 50);
  assert.equal(c.split, true);
  assert.equal(c.count, 3);
});

test("one letter apart is a plus, not a split", () => {
  const c = consensusFor({ wowhead: "S", icyveins: "A" }, sources, scales);
  assert.equal(c.split, false);
});

test("unrated and unknown entries are skipped; nothing rated gives null", () => {
  assert.equal(consensusFor({}, sources, scales), null);
  assert.equal(consensusFor({ wowhead: null, icyveins: null }, sources, scales), null);
  const c = consensusFor({ wowhead: "S", icyveins: null, stranger: "S" }, sources, scales);
  assert.equal(c.count, 1);
  assert.equal(c.split, false);
  assert.deepEqual(c.perSource.map(p => p.source), ["wowhead"]);
});

test("consensusTier uses the bands, inclusive at each minimum", () => {
  assert.equal(consensusTier(100, scales), "S");
  assert.equal(consensusTier(93.75, scales), "S");
  assert.equal(consensusTier(93.7, scales), "A+");
  assert.equal(consensusTier(0, scales), "D");
});

test("only own, numeric scale entries and one vote per registered source can count", () => {
  assert.throws(() => scoreFor(scales, "wowhead", "constructor"), /not defined/);
  assert.throws(() => scoreFor(scales, "toString", "A"), /Unknown scale/);
  assert.equal(consensusFor(Object.create({ wowhead: "A" }), sources, scales), null);
  assert.throws(() => consensusFor({ wowhead: "A" }, [...sources, sources[0]], scales), /Duplicate tier-list source/);
});

test("the printed score never sits outside its own letter's band", () => {
  const { scales } = committed();
  for (let n = 0; n <= 1200; n++) {
    const mean = n / 12, shown = shownScore(mean, scales);
    assert.equal(bandOf(shown, scales), bandOf(mean, scales), `${mean} printed as ${shown}`);
    assert.ok(Number.isInteger(shown) && Math.abs(shown - mean) < 1);
  }
  const edge = scales.consensus.bands.find(b => b.min % 1 === 0.25);
  if (edge) assert.equal(shownScore(edge.min, scales), Math.ceil(edge.min));
});

test("equal moves stay equal whatever the scores round to", () => {
  assert.equal(meanChange(81.25, 87.5), meanChange(68.75, 75));
  assert.equal(meanChange(200 / 3, 75), meanChange(175 / 3, 200 / 3));
  assert.equal(meanChange(75, 68.75), -6.25);
});
