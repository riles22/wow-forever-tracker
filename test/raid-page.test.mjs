/* The pre-raid page (src/render-raid-page.mjs), held to the reads it is made from and to the
   benchmark `npm run status` prints. The real reads up to the first comparison day never change;
   anything about the second day, ties or tuning is made up here. No test asserts a real letter. */
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadData } from "../src/load.mjs";
import { buildPayload, renderHtml, sitemapDates, writeSite, SITE_URL } from "../src/build.mjs";
import { consensusFor, matchesRating } from "../src/normalize.mjs";
import { raidBenchmark } from "../src/raid-benchmark.mjs";
import { RAID_PAGE, raidReport, renderRaidPage } from "../src/render-raid-page.mjs";
import { renderSpecPages, specPagePlan, esc } from "../src/render-spec-page.mjs";
import { renderRolePages } from "../src/render-role-pages.mjs";
import { VISIT_COUNTER, visitPixelHTML } from "../src/analytics.mjs";

const template = readFileSync(new URL("../src/template.html", import.meta.url), "utf8");
const data = loadData();
const CUT = "2026-12-07", FIRST = "2026-12-23", SECOND = "2027-01-06";
const outlets = data.sources.sources.filter(o => o.kind === "tier-list");
const unesc = s => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&");
const upTo = (day, ...more) => ({ ...data, reads: [...data.reads.filter(r => r.readOn <= day), ...more] });

/* A complete read in which `grade` gives each spec's letter on each list. */
const read = (readOn, grade, roster = data.specs) => {
  const pages = outlets.flatMap(o => o.pages.map(p => ({ source: o.id, role: p.role, pageDate: readOn, listChanged: null })));
  return { readOn, pages, ratings: pages.flatMap(({ source, role }) => roster.filter(s => s.role === role)
    .map(s => ({ source, role, spec: s.spec, class: s.class, tier: grade(s, source) }))) };
};
const made = (before, after, more = {}) => ({ ...data, hotfixes: { ...data.hotfixes, days: [] }, ...more, reads: [read(CUT, before), read(FIRST, after)] });
const pageOf = d => renderRaidPage(raidReport(d), buildPayload(d), { siteUrl: SITE_URL })?.html;
const rowsOf = html => [...html.matchAll(/<tr data-spec="([^"]+)" data-move="(up|kept|down)">([\s\S]*?)<\/tr>/g)].map(([, id, move, cells]) => ({
  id, move, cells,
  from: cells.match(/data-letter="before">([^<]*)</)[1], to: cells.match(/data-letter="after">([^<]*)</)[1],
  scores: [...cells.matchAll(/<\/span><small>(\d+)<\/small>/g)].map(m => Number(m[1])),
  track: cells.match(/--a:([\d.]+);--b:([\d.]+)/).slice(1).map(Number),
  tuned: unesc(cells.match(/<\/a><small>([^<]*)<\/small>/)?.[1] ?? "").replace(/\u00a0/g, " ")
}));
const listsOf = html => Object.fromEntries([...html.matchAll(/<tr data-list="([^"]+)">([\s\S]*?)<\/tr>/g)]
  .map(([, id, cells]) => [id, [...cells.matchAll(/<td>(\d+) of (\d+)<\/td>/g)].map(m => m.slice(1).map(Number))]));
const ledes = html => [...html.matchAll(/<p class="lede">([\s\S]*?)<\/p>/g)]
  .map(m => unesc([...m[1].matchAll(/(?:^|>)([^<]*)/g)].map(text => text[1]).join("")));

test("the page shows every spec both reads grade, once, with the letters, scores and track of those two reads", () => {
  const d = upTo(FIRST), html = pageOf(d), rows = rowsOf(html), plan = new Map(specPagePlan(buildPayload(d)).map(p => [p.spec.id, p]));
  /* Worked out again here from the raw files: the plain mean of the letters read that day. */
  const cell = (spec, day) => {
    const votes = d.reads.find(r => r.readOn === day).ratings.filter(r => r.tier !== null && matchesRating(spec, r));
    const values = votes.map(r => d.scales.scales[outlets.find(o => o.id === r.source).scale].values[r.tier]);
    return { count: values.length, mean: values.reduce((a, b) => a + b, 0) / values.length,
      ...consensusFor(Object.fromEntries(votes.map(r => [r.source, r.tier])), outlets, d.scales) };
  };
  const expected = d.specs.map(s => ({ s, from: cell(s, CUT), to: cell(s, FIRST) })).filter(e => e.from.count > 1 && e.to.count > 1);
  assert.deepEqual(rows.map(r => r.id).sort(), expected.map(e => e.s.id).sort());
  for (const { s, from, to } of expected) {
    const row = rows.find(r => r.id === s.id), plain = t => t.replace("+", "");
    assert.deepEqual([row.from, row.to, ...row.scores], [from.tier, to.tier, from.score, to.score], s.id);
    assert.deepEqual(row.track, [from.mean, to.mean].map(m => Number(m.toFixed(1))), `${s.id}: the track is drawn from the two averages`);
    assert.equal(row.move, plain(from.tier) === plain(to.tier) ? "kept" : to.mean > from.mean ? "up" : "down", s.id);
    assert.ok(row.cells.includes(`href="../${plan.get(s.id).name}">${esc(plan.get(s.id).label)}</a>`), `${s.id} links to its own page`);
  }
  const groups = ["up", "kept", "down"].map(m => expected.filter(e => rows.find(r => r.id === e.s.id).move === m));
  assert.deepEqual(rows.map(r => r.move), groups.flatMap((g, i) => g.map(() => ["up", "kept", "down"][i])), "in three groups");
  for (const g of groups) {
    const moves = g.map(e => e.to.mean - e.from.mean).sort((a, b) => b - a), shown = rows.filter(r => g.some(e => e.s.id === r.id)).map(r => expected.find(e => e.s.id === r.id));
    shown.forEach((e, i) => assert.ok(Math.abs(e.to.mean - e.from.mean - moves[i]) < 0.01, `${e.s.id}: each group runs from the biggest rise to the biggest drop`));
  }
});

test("its counts and its list table are the benchmark's own, so the page and the status report agree", () => {
  const d = upTo(FIRST), html = pageOf(d), rows = rowsOf(html), report = raidReport(d);
  const day = raidBenchmark(d, FIRST).checkpoints[0], count = move => rows.filter(r => r.move === move).length;
  assert.deepEqual([count("kept"), rows.length], [day.consensus.main, day.consensus.total]);
  assert.equal(ledes(html)[0], `${day.consensus.main} of ${day.consensus.total} specs still had their pre-raid letter two weeks into the raids. ${count("up")} had gone up and ${count("down")} had gone down.`);
  const lists = listsOf(html);
  assert.deepEqual(Object.keys(lists), outlets.map(o => o.id).filter(id => day.comparisons.some(c => c.id === id)), "only lists read before the raids");
  for (const { id, list } of day.comparisons) {
    const [matched, changed] = lists[id], tier = (when, spec) => d.reads.find(r => r.readOn === when).ratings.find(r => r.source === id && matchesRating(spec, r))?.tier ?? null;
    const rated = d.specs.filter(s => rows.some(r => r.id === s.id) && tier(CUT, s) !== null);
    assert.deepEqual(matched, [list.main, list.total], id);
    assert.deepEqual(changed, [rated.filter(s => tier(CUT, s) !== tier(FIRST, s)).length, rated.length], `${id}: its own letters since`);
  }
  const { news: _window, ...link } = buildPayload(d).raids.report; // it closes as the lists are read later: a test of its own, below
  assert.deepEqual(link, { path: RAID_PAGE, date: FIRST, kept: report.kept, of: rows.length });
  for (const name of report.joined) assert.ok(html.includes(`${esc(name)} counted too`), `${name} joined after the raids opened`);
  assert.match(html, /A second reading follows on Jan 6, 2027, four weeks after the raids opened\./);
});

test("the second reading takes the page over and keeps the first in the list table; an unfinished one is only named", () => {
  const grades = (s, id) => s.ratings[id] ?? null, full = read(SECOND, grades), d = upTo("2027-01-05", full), html = pageOf(d);
  const [first, second] = raidBenchmark(d, SECOND).checkpoints;
  assert.equal(raidReport(d).date, SECOND);
  assert.match(ledes(html)[0], new RegExp(`^${second.consensus.main} of ${second.consensus.total} specs .* four weeks into the raids\\.`));
  assert.match(html, /<th scope="col">Matched Dec 23<\/th><th scope="col">Matched Jan 6<\/th>/);
  for (const { id, list } of second.comparisons) assert.deepEqual(listsOf(html)[id].slice(0, 2), [first, second].map(c => c.comparisons.find(x => x.id === id).list).map(l => [l.main, l.total]), id);
  assert.doesNotMatch(html, /second reading follows|all read on/);
  assert.equal(html.match(/Dec 7, 2026 and (?:<time datetime="2027-01-06">)?Jan 6, 2027/g)?.length, 2, "the line above the title and the search text name both years");
  assert.ok(unesc(html.match(/<meta name="description" content="([^"]*)">/)[1]).length <= 160, "and the search text still fits");
  assert.match(pageOf(upTo(FIRST)), /lists read Dec 7 and <time datetime="2026-12-23">Dec 23, 2026/, "one year is named once");

  const lost = full.pages[0], short = { ...full, pages: full.pages.slice(1), ratings: full.ratings.filter(r => r.source !== lost.source || r.role !== lost.role) };
  const later = read("2027-01-09", grades), kept = pageOf(upTo("2027-01-05"));
  for (const [what, reads] of [["one list short", [short]], ["never read", [later]]]) {
    const page = pageOf(upTo("2027-01-05", ...reads));
    assert.match(page, /The lists weren't all read on Jan 6, so that day isn't counted\./, what);
    assert.doesNotMatch(page, /second reading follows|Matched Jan 6/, what);
    assert.deepEqual([ledes(page), rowsOf(page), listsOf(page)], [ledes(kept), rowsOf(kept), listsOf(kept)], `${what}: the first reading stands`);
  }
});

test("until a reading is graded there is no page, link or sitemap entry, and an earlier build's page is cleared away", () => {
  const out = mkdtempSync(join(tmpdir(), "forever-raids-"));
  try {
    const built = writeSite(upTo(FIRST), out), page = join(out, ...RAID_PAGE.split("/")), sitemap = () => readFileSync(join(out, "sitemap.xml"), "utf8");
    assert.ok(built.pages.includes(RAID_PAGE) && existsSync(page) && sitemap().includes(SITE_URL + RAID_PAGE));
    assert.equal(sitemapDates(built.payload).get(RAID_PAGE), FIRST);
    assert.ok(renderHtml(template, built.payload).includes(`<a href="${RAID_PAGE}">Pre-raid lists</a>`), "linked from the tracker's page list");
    for (const { name, html } of [...renderSpecPages(built.payload, { siteUrl: SITE_URL }), ...renderRolePages(built.payload, { siteUrl: SITE_URL })])
      assert.ok(html.includes(`href="../${RAID_PAGE}"`), `${name} links it`);
    const early = upTo("2026-12-22"), rebuilt = writeSite(early, out);
    assert.equal(raidReport(early), null);
    assert.equal(rebuilt.payload.raids.report, undefined);
    assert.ok(!rebuilt.pages.includes(RAID_PAGE) && !existsSync(page) && !sitemap().includes(RAID_PAGE));
    assert.ok(!renderHtml(template, rebuilt.payload).includes(RAID_PAGE));
  } finally { rmSync(out, { recursive: true, force: true }); }
});

test("the reading is news on the tracker for four weeks, and the link among the pages stays", () => {
  const on = day => {
    const d = structuredClone(upTo(FIRST));
    for (const p of d.sources.sources.flatMap(s => s.pages)) p.snapshot = day;
    return buildPayload(d);
  };
  assert.equal(on("2027-01-20").raids.report.news, true);
  assert.equal(on("2027-01-21").raids.report.news, false);
  assert.ok(renderHtml(template, on("2027-06-01")).includes(`<a href="${RAID_PAGE}">Pre-raid lists</a>`));
});

test("a row names Blizzard's changes to that spec from the day of the first read to the day before the second", () => {
  const [a, b, c] = data.specs.filter(s => s.role === "DPS"), other = data.specs.find(s => ![a, b, c].some(x => x.class === s.class));
  const one = (spec, direction) => ({ class: spec.class, lines: 1, direction, reach: { [spec.id]: direction } });
  const day = (date, ...scopes) => ({ date, post: 1, version: 1, general: 0, scopes });
  const days = [
    day("2026-12-04", one(a, "up")), day(CUT, one(a, "down")), day("2026-12-24", one(a, "down")),
    day("2026-12-08", one(a, "up")), day("2026-12-16", one(a, "down"), one(a, "up")), day(FIRST, one(a, "down")),
    day("2026-12-09", one(b, "fix"), { class: other.class, lines: 1, direction: "leveling" }),
    day("2026-12-10", { class: c.class, spec: c.spec, lines: 1 })
  ];
  const d = made(() => "A", () => "A", { hotfixes: { ...data.hotfixes, days } }), html = pageOf(d), rows = rowsOf(html), said = id => rows.find(r => r.id === id).tuned;
  assert.equal(said(a.id), "Nerfed Dec 7 · buffed Dec 8 · adjusted Dec 16", "the first read's own day counts, the second's does not, and nothing before the first does");
  const next = pageOf({ ...d, reads: [...d.reads, read(SECOND, () => "A")] });
  assert.equal(rowsOf(next).find(r => r.id === a.id).tuned, "Nerfed Dec 7 · buffed Dec 8 · adjusted Dec 16 · nerfed Dec 23 · nerfed Dec 24", "the next reading takes up the days from there");
  assert.equal(said(b.id), "", "a bug fix is not tuning");
  assert.equal(said(c.id), "Tuned Dec 10", "a change nobody has summed up yet has no direction");
  const tuned = rows.filter(r => r.tuned), quiet = [...new Set(data.specs.map(s => s.class))].filter(k => !data.specs.some(s => s.class === k && tuned.some(r => r.id === s.id)));
  assert.ok(html.includes(`Blizzard tuned ${tuned.length} of these specs in between`));
  /* The Hunter nerfs of December 4: newer than two of the three lists read on December 7, and in no row. */
  const older = " Some lists were already weeks old on Dec 7, so earlier tuning can show in these moves too. It isn't marked.";
  assert.ok(!html.includes(older), "not said when no list states an older date");
  assert.ok(pageOf(upTo(FIRST)).includes(older), "Icy Veins' letters were from November 15");
  assert.ok(quiet.length > 2 && quiet.every(k => html.match(/ No ([^.]*) spec was tuned\./)[1].split(/, | or /).includes(k)), "the classes with no tuning at all");
});

test("an outlet's newer pre-raid list is named with what it would have matched, and graded nowhere", () => {
  const [a, b] = outlets.filter(o => o.pages.some(p => p.role === "DPS")), dps = data.specs.filter(s => s.role === "DPS").length;
  const total = o => data.specs.filter(s => o.pages.some(p => p.role === s.role)).length;
  /* Every list said B before the raids and A after. Two DPS lists had already moved to A by the read in between. */
  const between = (first, second) => {
    const r = read("2026-12-10", (s, id) => id === a.id && s.id === data.specs.filter(x => x.role === "DPS")[1].id ? "S" : s.role !== "DPS" || [a.id, b.id].includes(id) ? "A" : "B");
    for (const [o, day] of [[a, first], [b, second]]) r.pages.find(p => p.source === o.id && p.role === "DPS").listChanged = day;
    return r;
  };
  const page = (r, stated) => {
    const d = made(() => "B", (s, id) => s.id === data.specs.find(x => x.role === "DPS").id && id === a.id ? "S" : "A", { sources: structuredClone(data.sources) });
    for (const p of d.sources.sources.flatMap(o => o.pages)) delete p.preRaidChange;
    if (stated) d.sources.sources.find(o => o.id === b.id).pages.find(p => p.role === "DPS").preRaidChange = stated;
    return pageOf({ ...d, reads: [...d.reads, r].sort((x, y) => x.readOn.localeCompare(y.readOn)) });
  };
  const said = html => unesc(html.match(/<p class="note" data-newer>(.*?)<\/p>/)?.[1] ?? "");
  const one = page(between("2026-12-08", "2026-12-09"));
  assert.equal(said(one), `${a.name} put out a newer pre-raid DPS list on Dec 8, after our Dec 7 reading. With those letters, ${a.name} would have matched ${dps - 1} of ${total(a)} on Dec 23.`, "a change on the unlock day is not pre-raid by its date");
  assert.deepEqual(listsOf(one)[a.id][0], [0, total(a)], "the table still grades the list read on December 7");
  assert.equal(said(page(between("2026-12-08", "2026-12-09"), "2026-12-09")),
    `${a.name} and ${b.name} put out newer pre-raid DPS lists on Dec 8 and Dec 9, after our Dec 7 reading. With those letters, ${a.name} would have matched ${dps - 1} of ${total(a)} on Dec 23 and ${b.name} ${dps}.`, "unless the outlet calls it that");
  assert.equal(said(page(between("2026-12-10", null))), "", "a list changed after the unlock is not a pre-raid one");
  assert.equal(said(page(between("2026-12-10", "2026-12-12"), "2026-12-09")), "", "nor is a change made after the one its outlet called pre-raid");
  /* A list with the same change date in both reads is the one we already had. */
  const old = structuredClone(between(null, null)), d = made(() => "B", () => "A");
  for (const r of [d.reads[0], old]) r.pages.find(p => p.source === a.id && p.role === "DPS").listChanged = "2026-12-01";
  assert.equal(said(pageOf({ ...d, reads: [d.reads[0], old, d.reads[1]] })), "", "an unchanged list is not a newer one");
  const wide = between("2026-12-08", null); wide.pages.find(p => p.source === a.id && p.role === "Healer").listChanged = "2026-12-08";
  assert.match(said(page(wide)), / put out newer pre-raid DPS and Healer lists on Dec 8, /);
  assert.equal(said(pageOf(made(() => "B", () => "A"))), "", "nothing to name, nothing said");
});

test("every spec that shares the biggest move is named, and a side with no move is left out", () => {
  const [a, b, c] = data.specs.filter(s => s.role === "DPS"), name = s => specPagePlan(buildPayload(data)).find(p => p.spec.id === s.id).label;
  const moves = (...pairs) => { const to = new Map(pairs.map(([s, t]) => [s.id, t])); return ledes(pageOf(made(s => s.id === c.id && to.size > 2 ? "B" : "A", s => to.get(s.id) ?? "A"))); };
  const by = (...specs) => specs.map(name).sort((x, y) => x.localeCompare(y, "en"));
  const [x, y] = by(a, b);
  assert.equal(moves([a, "S"], [b, "S"])[1], `${x} and ${y} rose the most, both from A to S.`);
  assert.equal(moves([a, "C"])[1], `${name(a)} dropped the most, from A to C.`);
  const mixed = moves([a, "S"], [b, "C"], [c, "A"])[1], [p, q] = by(a, c), step = { [name(a)]: "A to S", [name(c)]: "B to A" };
  assert.equal(mixed, `${p} (${step[p]}) and ${q} (${step[q]}) rose the most. ${name(b)} dropped the most, from A to C.`);
  const list = outlets[0].id, dropped = listsOf(pageOf(made(() => "A", (s, id) => s.id === a.id && id === list ? null : "A")))[list];
  assert.deepEqual(dropped.at(-1), [1, data.specs.length], "a letter a list stopped giving counts as changed");
  const still = pageOf(made(() => "A", () => "A"));
  assert.equal(ledes(still).length, 1, "no empty sentence when nothing moved");
  assert.match(still, new RegExp(`${outlets.at(-1).name} changed the fewest, 0 letters each\\.`), "lists that tie are all named");
});

test("it is a static page like the others: its own address, text and pixel, no script, and only links the build writes", () => {
  const d = upTo(FIRST), html = pageOf(d), P = buildPayload(d), tag = re => unesc(html.match(re)[1]);
  const title = tag(/<title>([^<]*)<\/title>/), description = tag(/<meta name="description" content="([^"]*)">/);
  assert.ok(title.length <= 60 && description.length <= 160, `${title.length} and ${description.length} characters`);
  assert.equal(tag(/<link rel="canonical" href="([^"]*)">/), SITE_URL + RAID_PAGE);
  assert.equal(tag(/<meta property="og:url" content="([^"]*)">/), SITE_URL + RAID_PAGE);
  assert.match(tag(/<meta property="og:title" content="([^"]*)">/), /^WoW Forever · \d+ of \d+ specs kept their pre-raid tier$/);
  const policy = page => page.match(/<meta http-equiv="Content-Security-Policy" content="([^"]*)">/)[1];
  assert.equal(policy(html), policy(renderSpecPages(P, { siteUrl: SITE_URL })[0].html), "the policy every static page has");
  assert.equal(html.split("<img").length - 1, 1);
  assert.ok(html.includes(`</main>\n${visitPixelHTML("/" + RAID_PAGE, "Pre-raid lists")}\n</body>`) && html.includes(VISIT_COUNTER.endpoint));
  assert.doesNotMatch(html, /<script/i);
  assert.doesNotMatch(html.replace(/<style>[\s\S]*?<\/style>/, ""), /\son[a-z]+=|__[A-Z_]+__|undefined|NaN/);
  const known = new Set(["../", "#main", ...P.roles.map(r => `../roles/${r.toLowerCase()}.html`), ...specPagePlan(P).map(p => "../" + p.name)]);
  for (const [, href] of html.matchAll(/<a[^>]* href="([^"]*)"/g)) assert.ok(/^https:\/\//.test(href) || known.has(href), href);
  assert.match(html, /<h1>Pre-raid tier lists <span>how they held up<\/span><\/h1>/);
  assert.ok(!html.includes("so a letter here is the letter there"), "these are two past days' letters, and the footer says so");
});

test("a hostile spec, class or outlet name prints as text", () => {
  const BAD = `<img src=x onerror=alert(1)>"'&</td></table><script>alert(2)</script>`, d = structuredClone(upTo(FIRST)), was = { ...d.specs[0] };
  const list = d.sources.sources.find(o => d.reads.find(r => r.readOn === CUT).pages.some(p => p.source === o.id));
  Object.assign(d.specs[0], { spec: `Spec ${BAD}`, class: `Class ${BAD}` });
  for (const r of d.reads.flatMap(r => r.ratings)) if (matchesRating(was, r)) Object.assign(r, { spec: `Spec ${BAD}`, class: `Class ${BAD}` });
  list.name = `Outlet ${BAD}`;
  const html = pageOf(d), own = specPagePlan(buildPayload(d)).find(p => p.spec.id === was.id);
  assert.equal(html.split("<img").length - 1, 1, "its own pixel and no other image");
  assert.doesNotMatch(html, /<script/i);
  assert.ok(rowsOf(html).some(r => r.cells.includes(esc(own.label))) && own.label.includes(BAD) && html.includes(esc(list.name)));
});

test("a spec that joins or leaves the roster later cannot take the page down", () => {
  const d = upTo(FIRST), late = { ...d.specs[0], id: "late-spec-dps", spec: "Late Spec", aliases: undefined };
  const rows = specs => raidReport({ ...d, specs })?.rows.map(r => r.id), all = rows(d.specs);
  assert.deepEqual(rows([...d.specs, late]), all);
  assert.deepEqual(rows(d.specs.slice(1)), all.filter(id => id !== d.specs[0].id));
  const out = mkdtempSync(join(tmpdir(), "forever-raid-roster-"));
  try {
    mkdirSync(join(out, "raids"));
    writeFileSync(join(out, "raids", "old.html"), "stale");
    writeSite({ ...d, specs: [...d.specs, late] }, out);
    assert.ok(existsSync(join(out, ...RAID_PAGE.split("/"))) && !existsSync(join(out, "raids", "old.html")));
  } finally { rmSync(out, { recursive: true, force: true }); }
});
