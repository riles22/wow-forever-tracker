import test from "node:test";
import assert from "node:assert/strict";
import { buildPayload } from "../src/build.mjs";
import { loadData } from "../src/load.mjs";

// Synthetic votes, using the published half-step bands. One list predates
// the raid, two have no stated change date, and one was updated afterwards.
const { scales } = loadData();
const sources = {
  patch: {}, raids: { unlock: "2026-12-09" },
  sources: ["First", "Second", "Third", "Fourth"].map((name, i) => ({
    name, id: name.toLowerCase(), kind: "tier-list", scale: "wowhead",
    pages: [{ role: "Healer", listChanged: ["2026-12-07", null, null, "2026-12-10"][i] }]
  }))
};
function payload(now, before) {
  const specs = now.map((ratings, i) => ({ id: `row-${i}`, role: "Healer", class: "Test", spec: `Spec ${i}`, ratings }));
  const read = (readOn, rows) => ({ readOn, ratings: rows.flatMap((votes, i) =>
    Object.entries(votes).map(([source, tier]) => ({ source, tier, class: "Test", role: "Healer", spec: specs[i].spec }))) });
  const reads = before ? [read("2026-12-11", before), read("2026-12-12", now)] : [];
  return buildPayload({ specs, sources, scales, reads });
}

test("a newly covered list can change a grade without moving an existing vote", () => {
  const earlier = { first: "S", second: "S", third: "A" };
  const p = payload([{ ...earlier, fourth: "S" }], [earlier]);
  const { moved, consensus } = p.specs[0];
  assert.deepEqual([moved.consensus.from, moved.consensus.to], ["A+", "S"]);
  assert.equal(moved.reason, "Fourth joined at S. Other grades held.");
  assert.equal(consensus.check, "A+ if any one of First, Second or Fourth is left out.");
  assert.equal(p.changes.letters, 0);
});

test("an existing list adding a vote, dropping one and changing a grade stay distinct", () => {
  const [r] = payload([{ first: "B", second: "C", third: null }], [{ first: "C", second: null, third: "S" }]).specs;
  assert.equal(r.moved.reason, "First C → B · Second now counts at C · Third’s S no longer counts.");
});

test("a peer moving past a tied spec changes rank without a grade or score change", () => {
  const same = { first: "A" };
  const [row] = payload([same, { first: "S" }], [same, same]).specs;
  assert.deepEqual(row.moved.rank, { from: 1, to: 2 });
  assert.equal(row.moved.reason, "Score held. Other specs in this role moved.");
});

test("each exclusion starts from the selected view and counts only actual votes", () => {
  const p = payload([{ first: "S", second: "A", third: "B", fourth: null },
    { first: "A", second: "A" }, { first: "C" }, {}, { first: "A", second: "A", third: "C", fourth: null }]);
  const [split, stable, single, empty, two] = p.specs;
  assert.equal(two.consensus.check, "B if either First or Second is left out · A without Third.");
  const filtered = row => p.withoutPreRaid[row.id].consensus;
  assert.equal(split.consensus.check, "B+ without First · A+ without Third.");
  assert.equal(filtered(split).check, "B without Second · A without Third.");
  assert.equal(stable.consensus.check, "Leave out any one list and it is still A.");
  assert.equal(filtered(stable).check, "Only Second counts here.");
  assert.equal(single.consensus.check, "Only First counts here.");
  assert.equal(filtered(single), null);
  assert.equal(empty.consensus, null);
  assert.ok(p.specs.every(s => !s.moved), "without a prior read no movement is explained");
});
