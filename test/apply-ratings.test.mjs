import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { loadData, formatSpecs } from "../src/load.mjs";
import { applyRatings } from "../src/apply-ratings.mjs";

/* Every fixture starts from the committed data with its page dates rewound to BASE, so no
   assertion here depends on when the lists were last refreshed. (Until 2026-12-07 these tests
   named the first read file and its dates outright, and the second refresh reddened four.) */
const BASE = "2026-11-30";
const fresh = () => {
  const d = structuredClone(loadData());
  for (const s of d.sources.sources) for (const p of s.pages) { p.snapshot = BASE; p.pageDate = null; p.listChanged = null; delete p.raidReviewed; }
  /* The patch label's and the raid date's read dates rewind too: a test that pins `today`
     must not start failing the day one of them is next read. */
  d.sources.patch.asOf = BASE;
  if (d.sources.raids) d.sources.raids.asOf = BASE;
  return d;
};
const readsDir = new URL("../data/reads/", import.meta.url);
const allReads = readdirSync(readsDir).filter(f => /^\d{4}-\d{2}-\d{2}\.json$/.test(f)).sort()
  .map(f => JSON.parse(readFileSync(new URL(f, readsDir), "utf8")));
/* The newest read that carries letters: a read may carry the patch label alone. */
const committedReads = allReads.filter(r => r.ratings?.length).at(-1);
const otherLetter = t => (t === "A" ? "B" : "A");

test("each refresh filename matches its recorded read date", () => {
  const files = readdirSync(readsDir).filter(f => /^\d{4}-\d{2}-\d{2}\.json$/.test(f)).sort();
  assert.deepEqual(allReads.map(r => r.readOn + ".json"), files);
});

/* A full Icy Veins Tank block built from the committed data, so the tests track the roster. */
function tankBlock(data, overrides = {}) {
  const rows = data.specs.filter(s => s.role === "Tank").map(s => ({
    source: "icyveins", role: "Tank", class: s.class, spec: s.spec, tier: overrides[s.id] ?? s.ratings.icyveins
  }));
  return { readOn: "2026-12-07", pages: [{ source: "icyveins", role: "Tank", pageDate: "2026-12-06", listChanged: "2026-12-06" }], ratings: rows };
}

test("re-applying the newest committed reads changes nothing", () => {
  const { errors, changes, data } = applyRatings(structuredClone(loadData()), committedReads);
  assert.deepEqual(errors, []);
  assert.equal(changes.length, 0);
  assert.equal(formatSpecs(data.specs), readFileSync(new URL("../data/specs.json", import.meta.url), "utf8").replace(/\r\n/g, "\n"));
});

/* A raid comparison day is lost for good if one list cannot be recorded (owner decision
   2026-12-21), so a list that adds a bottom row that day must still be readable. */
test("any list may add a D or an F row and still be read whole", () => {
  for (const source of fresh().sources.sources) for (const { role } of source.pages) for (const tier of ["D", "F"]) {
    const d = fresh(), rows = d.specs.filter(s => s.role === role);
    const { errors, data } = applyRatings(d, { readOn: "2026-12-07", pages: [{ source: source.id, role, pageDate: null, listChanged: null }],
      ratings: rows.map((s, i) => ({ source: source.id, role, class: s.class, spec: s.spec, tier: i ? s.ratings[source.id] : tier })) });
    assert.deepEqual(errors, [], `${source.id} ${role} ${tier}`);
    assert.equal(data.specs.find(s => s.id === rows[0].id).ratings[source.id], tier);
  }
});

test("a changed letter is reported and only the read page gets the new dates", () => {
  const d = fresh();
  const was = d.specs.find(s => s.id === "paladin-protection-tank").ratings.icyveins;
  const now = otherLetter(was);
  const { errors, changes, data } = applyRatings(d, tankBlock(d, { "paladin-protection-tank": now }));
  assert.deepEqual(errors, []);
  assert.equal(changes.length, 1);
  assert.equal(changes[0].before, was);
  assert.equal(changes[0].after, now);
  const iv = data.sources.sources.find(s => s.id === "icyveins");
  assert.equal(iv.pages.find(p => p.role === "Tank").snapshot, "2026-12-07");
  assert.equal(iv.pages.find(p => p.role === "DPS").snapshot, BASE);
  assert.equal(d.specs.find(s => s.id === "paladin-protection-tank").ratings.icyveins, was, "input data is not mutated");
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
  offScale.ratings[0].tier = "E";
  assert.ok(applyRatings(d, offScale).errors.some(e => /tier "E" is not in scale "icyveins"/.test(e)));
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

test("a stale page refuses the entire refresh, including a newer patch and other changed letters", () => {
  const d = fresh();
  const input = tankBlock(d);
  input.patch = { label: "9.9.9", readFrom: "icyveins" };
  input.ratings[0].tier = otherLetter(input.ratings[0].tier);
  d.sources.sources.find(s => s.id === "icyveins").pages.find(p => p.role === "Tank").snapshot = "2026-12-08";
  const result = applyRatings(d, input);
  assert.match(result.errors.join("\n"), /icyveins Tank already has a newer snapshot/);
  assert.deepEqual(result.changes, []);
  assert.deepEqual(result.data, d);
});

test("a refresh must state omitted tiers and unstated dates explicitly", () => {
  const d = fresh();
  for (const [block, field] of [["ratings", "tier"], ["pages", "pageDate"], ["pages", "listChanged"]]) {
    const input = tankBlock(d);
    delete input[block][0][field];
    const result = applyRatings(d, input);
    assert.match(result.errors.join("\n"), new RegExp(field));
    assert.deepEqual(result.data, d);
    assert.deepEqual(result.changes, []);
  }
  const input = tankBlock(d);
  Object.assign(input.pages[0], { pageDate: null, listChanged: null });
  assert.deepEqual(applyRatings(d, input).errors, []);
});

test("invalid read dates and malformed records return errors without partial output", () => {
  const d = fresh();
  for (const bad of [{ readOn: "2026-11-31" }, { pages: [null] }, { ratings: {} }, { ratings: [null] }, { pages: [], ratings: [] }]) {
    const result = applyRatings(d, { ...tankBlock(d), ...bad });
    assert.ok(result.errors.length > 0);
    assert.deepEqual(result.data, d);
    assert.deepEqual(result.changes, []);
  }
});

test("every current outlet page and rating agrees with its latest committed read, including partial refreshes", () => {
  const d = loadData();
  for (const source of d.sources.sources) for (const page of source.pages) {
    const onPage = r => r.source === source.id && r.role === page.role;
    const receipt = allReads.findLast(r => r.pages.some(onPage));
    const key = source.id + " " + page.role;
    assert.equal(page.snapshot, receipt?.readOn ?? null, key);
    if (!receipt) continue;
    const replay = applyRatings(d, {
      readOn: receipt.readOn, pages: receipt.pages.filter(onPage), ratings: receipt.ratings.filter(onPage)
    });
    assert.deepEqual(replay.errors, [], key);
    assert.deepEqual(replay.changes, [], key);
    assert.deepEqual(replay.data.sources, d.sources, key);
  }
});

test("a read dated after today is refused when the caller gives its clock; without one nothing reads a clock", () => {
  const d = fresh();
  const input = tankBlock(d); /* readOn 2026-12-07 */
  assert.ok(applyRatings(d, input, { today: "2026-12-06" }).errors.some(e => /readOn 2026-12-07 is in the future/.test(e)));
  assert.deepEqual(applyRatings(d, input, { today: "2026-12-07" }).errors, []);
  assert.deepEqual(applyRatings(d, input).errors, []);
});

/* ---------- the patch label ---------- */

test("a read may carry the patch label alone: label, outlet and date move, and nothing else does", () => {
  const d = fresh();
  const { errors, changes, data } = applyRatings(d, { readOn: "2026-12-08", patch: { label: "9.9.9", readFrom: "wowhead" }, pages: [], ratings: [] });
  assert.deepEqual(errors, []);
  assert.equal(changes.length, 0);
  assert.deepEqual(data.sources.patch, { label: "9.9.9", readFrom: "wowhead", asOf: "2026-12-08" });
  assert.deepEqual(data.sources.sources, d.sources.sources, "no page date moved");
  assert.deepEqual(data.specs, d.specs, "no letter moved");
  assert.equal(d.sources.patch.asOf, BASE, "input data is not mutated");
});

test("a read with letters and no patch entry leaves the patch label and its date alone", () => {
  const d = fresh();
  const { errors, data } = applyRatings(d, tankBlock(d));
  assert.deepEqual(errors, []);
  assert.deepEqual(data.sources.patch, d.sources.patch);
});

test("a patch entry needs a label and a known outlet, a dotted version, and a read no older than the one on file", () => {
  const d = fresh();
  const read = patch => ({ readOn: "2026-12-08", patch, pages: [], ratings: [] });
  const refused = /patch needs a label and readFrom/;
  assert.ok(applyRatings(d, read({ label: "1.60.1", readFrom: "goldseller" })).errors.some(e => refused.test(e)));
  assert.ok(applyRatings(d, read({ readFrom: "wowhead" })).errors.some(e => refused.test(e)));
  assert.ok(applyRatings(d, read(null)).errors.some(e => refused.test(e)));
  assert.ok(applyRatings(d, read({ label: "Phase 2", readFrom: "wowhead" })).errors.some(e => /patch\.label must be a dotted version/.test(e)));
  const later = fresh();
  later.sources.patch.asOf = "2026-12-09";
  assert.ok(applyRatings(later, read({ label: "1.60.1", readFrom: "wowhead" })).errors.some(e => /already holds a patch label read 2026-12-09/.test(e)));
});

test("the patch label on file is the one the newest committed read that names one wrote", () => {
  const withPatch = allReads.filter(r => r.patch).at(-1);
  if (!withPatch) return; /* before 2026-12-08 no read file carried the label */
  const committed = loadData().sources.patch;
  assert.deepEqual(committed, { label: withPatch.patch.label, readFrom: withPatch.patch.readFrom, asOf: withPatch.readOn });
});
