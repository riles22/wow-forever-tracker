import test from "node:test";
import assert from "node:assert/strict";
import { loadData, loadReads } from "../src/load.mjs";
import { baselineFrom, movementFor, trendsFor } from "../src/changes.mjs";
import { buildPayload } from "../src/build.mjs";

/* Reads are built from the committed roster, so no assertion here depends on what the last
   refresh happened to find. A read is every spec's letter from every outlet, with
   `overrides` ({ specId: { sourceId: tier } }) standing in for what that day's lists said. */
const data = () => structuredClone(loadData());
const tierSources = d => d.sources.sources.filter(s => s.kind === "tier-list");
/* An outlet with no list for a role (Archon has no tank list) has no rows for it. */
const hasList = (src, role) => src.pages.some(p => p.role === role);
function readOf(d, readOn, overrides = {}) {
  const ratings = [];
  for (const s of d.specs) for (const src of tierSources(d)) {
    if (!hasList(src, s.role)) continue;
    const o = overrides[s.id];
    ratings.push({ source: src.id, role: s.role, class: s.class, spec: s.spec, tier: o && Object.hasOwn(o, src.id) ? o[src.id] : s.ratings[src.id] });
  }
  return { readOn, ratings };
}
const movement = (d, reads) => movementFor({ specs: d.specs, sources: d.sources, scales: d.scales, reads });
const other = t => (t === "A" ? "B" : "A");

test("no read, or a single read, means nothing to compare", () => {
  const d = data();
  for (const reads of [undefined, [], [readOf(d, "2026-12-01")]]) {
    const m = movement(d, reads);
    assert.equal(m.summary, null);
    assert.equal(m.bySpec.size, 0);
  }
});

test("two reads that differ: each changed letter is counted once, with its direction", () => {
  const d = data();
  const [a, b] = d.specs;
  const src = tierSources(d)[0], values = d.scales.scales[src.scale].values;
  const wasA = other(a.ratings[src.id]), wasB = other(b.ratings[src.id]);
  const reads = [readOf(d, "2026-12-01", { [a.id]: { [src.id]: wasA }, [b.id]: { [src.id]: wasB } }), readOf(d, "2026-12-05")];
  const m = movement(d, reads);
  assert.deepEqual({ from: m.summary.from, to: m.summary.to, letters: m.summary.letters }, { from: "2026-12-01", to: "2026-12-05", letters: 2 });
  assert.equal(m.summary.of, d.specs.reduce((n, s) => n + tierSources(d).filter(src => hasList(src, s.role) && Object.hasOwn(s.ratings, src.id)).length, 0));
  assert.deepEqual(m.summary.joined, [], "no list joined in the later read");
  const moveA = m.bySpec.get(a.id).sources[src.id];
  assert.deepEqual(moveA, { from: wasA, to: a.ratings[src.id], dir: values[a.ratings[src.id]] > values[wasA] ? "up" : "down" });
  assert.ok(m.bySpec.get(a.id).consensus, "one outlet's letter moving moves the consensus mean");
  assert.equal(m.summary.consensus, [...m.bySpec.values()].filter(x => x.consensus).length);
});

test("two letters that share the floor still move in the scale's own order", () => {
  /* Icy Veins' D and F are both worth 0, so the direction cannot come from the values. */
  for (const [was, now, dir] of [["D", "F", "down"], ["F", "D", "up"]]) {
    const d = data();
    const s = d.specs.find(x => Object.hasOwn(x.ratings, "icyveins"));
    s.ratings.icyveins = now;
    const m = movement(d, [readOf(d, "2026-12-01", { [s.id]: { icyveins: was } }), readOf(d, "2026-12-05")]);
    assert.deepEqual(m.bySpec.get(s.id).sources.icyveins, { from: was, to: now, dir });
    assert.equal(m.bySpec.get(s.id).consensus, null, "a move between two letters at the floor leaves the mean alone");
  }
});

test("a later read that changes nothing keeps the last real change on the page", () => {
  const d = data();
  const s = d.specs[0], src = tierSources(d)[0];
  const reads = [readOf(d, "2026-12-01", { [s.id]: { [src.id]: other(s.ratings[src.id]) } }), readOf(d, "2026-12-05"), readOf(d, "2026-12-09")];
  const m = movement(d, reads);
  assert.deepEqual([m.summary.from, m.summary.to, m.summary.letters], ["2026-12-01", "2026-12-05", 1]);
});

test("a list that joins in a later read is a change: that read is the baseline, named in joined, and moves no letter", () => {
  const d = data();
  const s = d.specs[0], [src, newcomer] = tierSources(d);
  const drop = r => ({ ...r, ratings: r.ratings.filter(x => !(x.source === newcomer.id && x.role === s.role)) });
  /* A real letter change on the 1st, then the newcomer's list for s's role first read on the 9th. */
  const reads = [
    drop(readOf(d, "2026-12-01", { [s.id]: { [src.id]: other(s.ratings[src.id]) } })),
    drop(readOf(d, "2026-12-05")),
    readOf(d, "2026-12-09")
  ];
  const m = movement(d, reads);
  assert.deepEqual([m.summary.from, m.summary.to, m.summary.letters], ["2026-12-05", "2026-12-09", 0], "the join is the newest change, and no letter moved in it");
  assert.deepEqual(m.summary.joined, [{ source: newcomer.id, role: s.role }]);
  for (const x of m.bySpec.values()) assert.equal(x.sources[newcomer.id], undefined, "a newly read list has nothing to compare against");
  const moved = [...m.bySpec.entries()].filter(([, x]) => x.consensus).map(([id]) => d.specs.find(y => y.id === id).role);
  assert.ok(moved.every(r => r === s.role), "only the joining list's role can move");
  /* The first read on file joins nothing: there was nothing before it. */
  assert.equal(movement(d, [readOf(d, "2026-12-01")]).summary, null);
});

test("reads are replayed by date, whatever order they arrive in", () => {
  const d = data();
  const s = d.specs[0], src = tierSources(d)[0];
  const reads = [readOf(d, "2026-12-05"), readOf(d, "2026-12-01", { [s.id]: { [src.id]: other(s.ratings[src.id]) } })];
  assert.equal(movement(d, reads).summary.to, "2026-12-05");
  assert.equal(baselineFrom(d.specs, reads).ratings.get(s.id)[src.id], other(s.ratings[src.id]));
});

test("patch-only dates cannot manufacture a join or become the previous ratings date", () => {
  const d = data();
  const s = d.specs[0], src = tierSources(d)[0];
  const patchOnly = { readOn: "2026-12-02", ratings: [], patch: d.sources.patch };
  const now = readOf(d, "2026-12-03");
  assert.equal(movement(d, [patchOnly, now]).summary, null);
  const before = readOf(d, "2026-12-01", { [s.id]: { [src.id]: other(s.ratings[src.id]) } });
  assert.deepEqual(movement(d, [before, patchOnly, now]), movement(d, [before, now]));
});

test("removed outlets and unmatched historical rows cannot displace a real move", () => {
  const d = data();
  const s = d.specs[0], src = tierSources(d)[0];
  const before = readOf(d, "2026-12-01", { [s.id]: { [src.id]: other(s.ratings[src.id]) } });
  const now = readOf(d, "2026-12-03");
  const retired = { readOn: "2026-12-05", ratings: [
    { ...now.ratings[0], source: "retired" }, { ...now.ratings[0], spec: "Retired spec" }
  ] };
  assert.deepEqual(movement(d, [before, now, retired]), movement(d, [before, now]));
});

test("a list that starts or stops rating a spec reads as added or removed, never as a move up or down", () => {
  const d = data();
  const [a, b] = d.specs;
  const src = tierSources(d)[0];
  const keptA = a.ratings[src.id];
  b.ratings[src.id] = null; /* today the list leaves b out */
  const reads = [readOf(d, "2026-12-01", { [a.id]: { [src.id]: null }, [b.id]: { [src.id]: "A" } }), readOf(d, "2026-12-05")];
  const m = movement(d, reads);
  assert.deepEqual(m.bySpec.get(a.id).sources[src.id], { from: null, to: keptA, dir: "added" });
  assert.deepEqual(m.bySpec.get(b.id).sources[src.id], { from: "A", to: null, dir: "removed" });
});

test("a letter the scale no longer holds reads as not rated; a row for a spec no longer on the roster is skipped", () => {
  const d = data();
  const s = d.specs[0], src = tierSources(d)[0];
  const first = readOf(d, "2026-12-01", { [s.id]: { [src.id]: "Z" } });
  first.ratings.push({ source: src.id, role: "DPS", class: "Death Knight", spec: "Frost", tier: "S" });
  const m = movement(d, [first, readOf(d, "2026-12-05")]);
  assert.equal(m.bySpec.get(s.id).sources[src.id].from, null);
  assert.equal(m.bySpec.get(s.id).sources[src.id].dir, "added");
  assert.equal(m.summary.letters, 1);
});

test("rows match the roster by alias, as the apply step does", () => {
  const d = data();
  const s = d.specs.find(x => (x.aliases ?? []).length);
  const src = tierSources(d)[0];
  const first = readOf(d, "2026-12-01", { [s.id]: { [src.id]: other(s.ratings[src.id]) } });
  first.ratings.find(r => r.spec === s.spec && r.class === s.class && r.role === s.role && r.source === src.id).spec = s.aliases[0].toUpperCase();
  assert.equal(movement(d, [first, readOf(d, "2026-12-05")]).summary.letters, 1);
});

test("a rank change is reported within the role, from the baseline's ranking to today's", () => {
  const d = data();
  const tanks = d.specs.filter(s => s.role === "Tank");
  const srcs = tierSources(d);
  /* Before: the first tank at the bottom of every list and the others at the top. */
  const worst = () => Object.fromEntries(srcs.map(src => [src.id, d.scales.scales[src.scale].tiers.at(-1)]));
  const best = () => Object.fromEntries(srcs.map(src => [src.id, d.scales.scales[src.scale].tiers[0]]));
  const overrides = Object.fromEntries(tanks.map((t, i) => [t.id, i === 0 ? worst() : best()]));
  const reads = [readOf(d, "2026-12-01", overrides), readOf(d, "2026-12-05")];
  const m = movement(d, reads);
  const pageRank = id => buildPayload({ ...d, reads }).specs.find(s => s.id === id).rank;
  for (const t of tanks) {
    const rank = m.bySpec.get(t.id)?.rank;
    if (!rank) continue;
    assert.notEqual(rank.from, rank.to);
    assert.equal(rank.to, pageRank(t.id), "today's rank is the page's rank");
  }
  /* Everyone else tied for first, so the first tank was last: rank = the number of tanks
     (competition ranking). If it is still last today, no rank change is reported. */
  assert.ok(tanks.length > 1);
  assert.equal(m.bySpec.get(tanks[0].id).rank?.from ?? pageRank(tanks[0].id), tanks.length);
});

test("movement is display only: the reads never change a consensus or a rank", () => {
  const d = data();
  const s = d.specs[0], src = tierSources(d)[0];
  const reads = [readOf(d, "2026-12-01", { [s.id]: { [src.id]: other(s.ratings[src.id]) } }), readOf(d, "2026-12-05")];
  const strip = p => p.specs.map(x => ({ id: x.id, ratings: x.ratings, consensus: x.consensus, rank: x.rank }));
  assert.deepEqual(strip(buildPayload({ ...d, reads })), strip(buildPayload({ ...d, reads: [] })));
  assert.equal(buildPayload({ ...d, reads: [] }).changes, null);
});

test("history keeps real rating dates, ties, held grades, nulls and outlet joins distinct", () => {
  const d = data();
  const [a, b, c] = d.specs.filter(s => s.role === "DPS");
  d.specs = [a, b, c];
  const [x, y] = tierSources(d);
  const first = readOf(d, "2026-11-30");
  first.ratings = first.ratings.filter(r => r.source === x.id);
  first.ratings.forEach((r, i) => { r.tier = i === 2 ? "A" : "S"; });
  const partial = { readOn: "2026-12-05", ratings: [{ ...first.ratings[0], tier: "B" }, { ...first.ratings[1], tier: null }] };
  const joined = { readOn: "2026-12-06", ratings: first.ratings.map(r => ({ ...r, source: y.id, tier: "A" })) };
  const reads = [joined, { readOn: "2026-12-03", ratings: [] }, partial, first,
    { ...partial, readOn: "2026-11-31" }, { ...first, readOn: "2026-12-01" }];
  const { DPS, Tank } = trendsFor({ ...d, reads });
  assert.deepEqual(DPS.map(s => s.date), ["2026-11-30", "2026-12-01", "2026-12-05", "2026-12-06"]);
  assert.deepEqual(Tank, []);
  assert.deepEqual(Object.values(DPS[0].rows).map(r => r.rank), [1, 1, 3]);
  assert.deepEqual(DPS[1].rows, DPS[0].rows);
  assert.deepEqual(DPS[2].rows[a.id].changes[x.id], ["S", "B"]);
  assert.equal(DPS[2].rows[b.id].score, null);
  assert.equal(DPS[2].rows[b.id].rank, null);
  assert.deepEqual(DPS[2].rows[c.id].held, [x.id]);
  assert.deepEqual(DPS[3].added, [y.id]);
  assert.deepEqual(DPS[3].rows[a.id].changes, { [y.id]: [null, "A"] });
  assert.equal(DPS[3].rows[a.id].score, 63);
  assert.equal(DPS[3].rows[a.id].count, 2);
  assert.equal(DPS[3].rows[b.id].count, 1);
  assert.deepEqual(trendsFor({ ...d, reads: [] }).DPS, []);
});

test("the committed reads replay cleanly, and the payload's counts agree with its rows", () => {
  const d = loadData();
  assert.deepEqual(d.reads.map(r => r.readOn), loadReads().map(r => r.readOn));
  assert.deepEqual(d.reads.map(r => r.readOn), [...d.reads.map(r => r.readOn)].sort(), "reads load oldest first");
  const p = buildPayload(d);
  const letterMoves = p.specs.reduce((n, s) => n + Object.keys(s.moved?.sources ?? {}).length, 0);
  if (p.changes === null) { assert.equal(letterMoves, 0); return; }
  assert.ok(d.reads.some(r => r.readOn === p.changes.to), "the change is dated by a read on file");
  assert.ok(p.changes.from === null || p.changes.from < p.changes.to);
  assert.equal(p.changes.letters, letterMoves);
  assert.ok(p.changes.letters <= p.changes.of);
  assert.ok(p.changes.letters >= 1 || p.changes.joined.length >= 1, "the baseline read moved a letter or added a list");
  assert.equal(p.changes.consensus, p.specs.filter(s => s.moved?.consensus).length);
  for (const s of p.specs) for (const [id, m] of Object.entries(s.moved?.sources ?? {})) {
    assert.equal(m.to, s.ratings[id], `${s.id} ${id}: "to" is today's letter`);
    assert.notEqual(m.from, m.to);
  }
});
