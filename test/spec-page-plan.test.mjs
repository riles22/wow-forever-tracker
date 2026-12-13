import test from "node:test";
import assert from "node:assert/strict";
import { closestPeer, specPagePlan } from "../src/spec-page-plan.mjs";

const row = (id, mean, role = "DPS") => ({
  id, role, rank: 1, class: "Example", spec: id,
  consensus: { tier: "A", mean, score: Math.round(mean) }
});

test("closestPeer resolves equal distances by higher mean then page slug, without reordering the plan", () => {
  const plan = Object.freeze(specPagePlan({ specs: [
    row("self", 75), row("a-far", 75.4), row("a-low", 74.75),
    { ...row("first-id", 75.25), spec: "Zulu" },
    { ...row("last-id", 75.25), spec: "Alpha" }
  ] }));
  const self = plan[0];
  assert.equal(closestPeer(self, plan).spec.id, "last-id");
  assert.equal(closestPeer(self, plan.toReversed()).spec.id, "last-id");
});

test("closestPeer requires two ranked specs with valid scores and IDs in the same known role", () => {
  const [self, ...unusable] = specPagePlan({ specs: [
    row("self", 75), row("tank", 75, "Tank"), row("bad,id", 75),
    { ...row("ungraded", 75), consensus: { mean: 75 } },
    { ...row("unranked", 75), rank: 0 },
    row("missing", NaN), row("too-low", -0.1), row("too-high", 100.1)
  ] });
  assert.equal(closestPeer(self, [self, ...unusable]), null);
  for (const entry of unusable) assert.equal(closestPeer(entry, [self]), null, entry.label);
  const unknown = specPagePlan({ specs: [row("a", 75, "Other"), row("b", 75, "Other")] });
  assert.equal(closestPeer(unknown[0], unknown), null);
});
