/* The hotfix feed: reading a post, merging a re-read, validation, and what reaches the page.
   The posts here are made up, in the shape Blizzard's forum serves; none is Blizzard's text.
   Nothing pins a count from data/hotfixes.json, which the nightly Action is free to change. */
import test from "node:test";
import assert from "node:assert/strict";
import { loadData } from "../src/load.mjs";
import { validateData, HOTFIX_SUMMARY_MAX } from "../src/validate.mjs";
import { buildPayload } from "../src/build.mjs";
import { parseHtml, parseHeadingDate, parseHotfixPost, rosterOf, daysFromPosts, mergeHotfixes, formatHotfixes, hotfixFeed, pacificDate, PAGE_DAYS } from "../src/hotfixes.mjs";
import { fetchThreadPosts } from "../src/fetch-hotfixes.mjs";

const data = loadData();
const roster = rosterOf(data.specs);
const clone = v => JSON.parse(JSON.stringify(v));

const POST = `
<p><strong>December 4, 2026</strong></p>
<p><strong>Classes</strong></p>
<ul>
<li>A line that names no class.</li>
<li><em>Developers’ notes: commentary, not a change.</em></li>
<li><strong>Hunter</strong>
<ul>
<li><em>Developers&#8217; notes: more commentary.</em></li>
<li>First class-wide line.</li>
<li>Second class-wide line.
<ul><li><em>Developers’ notes: a note under a line.</em></li></ul>
</li>
<li><strong>Beast Mastery</strong>
<ul><li>A tree line.</li><li>Another tree line.</li></ul>
</li>
</ul>
</li>
<li><strong>Cooldown Manager</strong>
<ul><li>A general line under a heading that is not a class.</li></ul>
</li>
</ul>
<p><strong>Dungeons</strong></p>
<ul><li><strong>Paladin</strong><ul><li>Not a class change: it sits under Dungeons.</li></ul></li></ul>
<p><strong>December 3, 2026</strong></p>
<p><strong>Classes</strong></p>
<ul><li><strong>Mage</strong><ul><li>An older day stacked in the same post.</li></ul></li></ul>`;

test("a post yields its date, each class and tree with its change lines, and the general lines", () => {
  const r = parseHotfixPost(POST, roster);
  assert.equal(r.date, "2026-12-04");
  assert.equal(r.hasClasses, true);
  assert.deepEqual(r.scopes, [{ class: "Hunter", lines: 2 }, { class: "Hunter", spec: "Beast Mastery", lines: 2 }]);
  assert.equal(r.general, 2, "the unclaimed line and the line under a non-class heading; developers' notes are not counted");
  assert.deepEqual(r.warnings, []);
});

test("only the first dated block of a post is read, and other sections never count as class changes", () => {
  const r = parseHotfixPost(POST, roster);
  assert.ok(!r.scopes.some(s => s.class === "Mage"), "the older day stacked below is left to its own post");
  assert.ok(!r.scopes.some(s => s.class === "Paladin"), "a class named under Dungeons is not a class change");
});

test("the looser shapes Blizzard also posts: paragraph-wrapped names, a heading-level class, an alias", () => {
  const loose = `<p><strong>November 10, 2026</strong></p><p><strong>Classes</strong></p>
    <ul><li><p><strong>Druid</strong></p><ul><li>One line.</li><li><strong>Resto</strong><ul><li>A tree line.</li></ul></li></ul></li></ul>`;
  assert.deepEqual(parseHotfixPost(loose, roster).scopes, [{ class: "Druid", lines: 1 }, { class: "Druid", spec: "Restoration", lines: 1 }]);
  const undated = `<p>A notice with no date.</p><h2><a name="x"></a>Classes</h2><p><strong>Shaman</strong></p>
    <ul><li>One line.</li><li><strong>Enhancement</strong><ul><li>A.</li><li>B.</li></ul></li></ul>`;
  const r = parseHotfixPost(undated, roster);
  assert.equal(r.date, null);
  assert.deepEqual(r.scopes, [{ class: "Shaman", lines: 1 }, { class: "Shaman", spec: "Enhancement", lines: 2 }]);
});

test("a tree heading left unbolded inside another tree's list still starts that tree", () => {
  const slip = `<p><strong>Classes</strong></p><ul><li><strong>Rogue</strong><ul>
    <li><strong>Assassination</strong><ul><li>An Assassination line.</li><li>Combat</li><li>A Combat line.</li></ul></li></ul></li></ul>`;
  assert.deepEqual(parseHotfixPost(slip, roster).scopes, [{ class: "Rogue", spec: "Assassination", lines: 1 }, { class: "Rogue", spec: "Combat", lines: 1 }]);
});

test("a bold sub-heading that is not a talent tree counts for the whole class, with a warning", () => {
  const odd = `<p><strong>Classes</strong></p><ul><li><strong>Hunter</strong><ul><li><strong>Pets</strong><ul><li>A.</li><li>B.</li></ul></li></ul></li></ul>`;
  const r = parseHotfixPost(odd, roster);
  assert.deepEqual(r.scopes, [{ class: "Hunter", lines: 2 }]);
  assert.equal(r.warnings.length, 1);
});

test("heading dates: real dates only", () => {
  assert.equal(parseHeadingDate("December 7, 2026"), "2026-12-07");
  assert.equal(parseHeadingDate(" november 6,2026 "), "2026-11-06");
  for (const bad of ["Classes", "February 30, 2026", "Smarch 1, 2026", "December 2026"]) assert.equal(parseHeadingDate(bad), null, bad);
});

test("the HTML reader survives entities, void tags and stray closers", () => {
  const root = parseHtml(`<p>a &amp; b&nbsp;c<br>d</b></p><ul><li>one<li>two</ul>`);
  assert.equal(root.children[0].tag, "p");
  assert.equal(root.children[0].children[0].text, "a & b c");
  assert.equal(root.children[1].tag, "ul");
});

const post = (n, cooked, more = {}) => ({ id: 1000 + n, post_number: n, staff: true, version: 1, created_at: "2026-12-05T02:13:00Z", cooked, ...more });

test("thread posts become days: staff replies only, the first post skipped, an undated post takes its Pacific day", () => {
  const classes = `<p><strong>Classes</strong></p><ul><li><strong>Hunter</strong><ul><li>A.</li></ul></li></ul>`;
  const { days, errors } = daysFromPosts([
    post(1, `<p><strong>December 4, 2026</strong></p>` + classes),
    post(2, `<p><strong>December 4, 2026</strong></p>` + classes, { version: 3 }),
    post(3, classes, { created_at: "2026-12-06T03:00:00Z" }),
    post(4, `<p><strong>December 4, 2026</strong></p>` + classes, { staff: false }),
    post(5, `<p>We removed a change for now.</p>`),
    post(6, `<p><strong>December 4, 2026</strong></p><p><strong>Items</strong></p><ul><li>Nothing for a class.</li></ul>`)
  ], roster);
  assert.deepEqual(errors, []);
  assert.deepEqual(days, [
    { date: "2026-12-04", post: 2, version: 3, general: 0, scopes: [{ class: "Hunter", lines: 1 }] },
    { date: "2026-12-05", post: 3, version: 1, dateFrom: "posted", general: 0, scopes: [{ class: "Hunter", lines: 1 }] }
  ]);
  assert.equal(pacificDate("2026-11-07T01:07:00Z"), "2026-11-06", "an evening post in the US is the next day in UTC");
});

test("a heading date far from the day of posting is refused, not published", () => {
  const { days, errors } = daysFromPosts([post(2, `<p><strong>December 4, 2025</strong></p><p><strong>Classes</strong></p><ul><li><strong>Hunter</strong><ul><li>A.</li></ul></li></ul>`)], roster);
  assert.equal(days.length, 0);
  assert.equal(errors.length, 1);
});

test("one post with a bad date is left out and named, the other days still land, and a person's date settles it", () => {
  const body = d => `<p><strong>${d}</strong></p><p><strong>Classes</strong></p><ul><li><strong>Hunter</strong><ul><li>A.</li></ul></li></ul>`;
  const posts = [post(2, body("December 4, 2025")), post(3, body("December 4, 2026"))];
  const first = daysFromPosts(posts, roster);
  assert.deepEqual(first.days.map(d => d.post), [3]);
  assert.match(first.errors.join(), /post 2: heading date 2025-12-04/);
  const settled = daysFromPosts(posts, roster, { 2: "2026-12-04" });
  assert.deepEqual(settled.errors, []);
  assert.deepEqual(settled.days.map(d => [d.post, d.date]), [[2, "2026-12-04"], [3, "2026-12-04"]]);
});

/* 2026-12-21: the merge keeps every day on file, so a withdrawn change stayed on the page and
   the run said "no change". */
test("a day on file whose post lost its class changes, or is gone, is named until a person settles it", () => {
  const body = `<p><strong>December 4, 2026</strong></p><p><strong>Classes</strong></p><ul><li><strong>Hunter</strong><ul><li>A.</li></ul></li></ul>`;
  const known = [{ date: "2026-12-03", post: 2 }, { date: "2026-12-04", post: 3 }];
  const errors = (posts, dates) => daysFromPosts(posts, roster, dates, known).errors;
  assert.deepEqual(errors([post(2, body), post(3, body)]), [], "both still there");
  const edited = errors([post(2, `<p><strong>December 3, 2026</strong></p><p>Withdrawn.</p>`, { version: 2 }), post(3, body)]);
  assert.equal(edited.length, 1);
  assert.match(edited[0], /^post 2: it no longer lists the class changes on file for 2026-12-03/);
  assert.match(errors([post(3, body)]).join(), /^post 2: it is gone from the thread/);
  assert.deepEqual(errors([post(3, body)], { 2: null }), [], "null settles it");
  assert.equal(errors([post(2, body.replace("2026", "2025")), post(3, body)]).length, 1, "a post refused for its date is named once");
});

test("near misses of the Classes heading are read, and a class under an unknown heading is reported", () => {
  const list = name => `<ul><li><strong>${name}</strong><ul><li>A.</li></ul></li></ul>`;
  for (const heading of ["Class Changes", "Class", "CLASSES"])
    assert.deepEqual(parseHotfixPost(`<p><strong>${heading}</strong></p>` + list("Druids"), roster).scopes, [{ class: "Druid", lines: 1 }], heading);
  const odd = html => daysFromPosts([post(2, html)], roster).errors;
  assert.match(odd("<p><strong>Combat Balance</strong></p>" + list("Mage")).join(), /"Mage" is named under a heading other than Classes/);
  assert.match(odd("<p><strong>Mage</strong></p><ul><li>A.</li></ul>").join(), /"Mage" is named/);
  const oddPost = post(2, "<p><strong>Combat Balance</strong></p>" + list("Mage"));
  assert.deepEqual(daysFromPosts([oddPost], roster, { 2: null }), { days: [], warnings: [], errors: [] }, "null settles it for good");
  for (const fine of ["Player versus Player", "Dungeons and Raids"]) assert.deepEqual(odd(`<p><strong>${fine}</strong></p>` + list("Mage")), [], fine);
  assert.deepEqual(odd("<p><strong>Classes</strong></p>" + list("Mage") + "<p><strong>Quests</strong></p>" + list("Paladin")), [], "a class quest is not a tuning change");
});

/* Rated by every list, whatever the real lists do with it later. */
const survival = { ...data.specs.find(s => s.id === "hunter-survival-dps"), ratings: Object.fromEntries(data.sources.sources.map(s => [s.id, "A"])) };

test("a leveling-only change stays on file and never reads as tuning the lists have missed", () => {
  const spec = survival;
  const of = direction => hotfixFeed({ days: [{ date: "2099-01-01", post: 2, version: 1, general: 0, scopes: [{ class: "Hunter", lines: 1, summary: "x", direction, summaryVersion: 1 }] }] },
    data.specs, data.sources.sources.filter(s => s.kind === "tier-list")).forSpec(spec);
  assert.ok(of("up").newer, "a buff newer than every list is flagged");
  assert.equal(of("leveling").newer, null);
  assert.equal(of("leveling").list.length, 1);
});

/* The nightly adds a day at the top while the morning's pull request is still adding a note
   and summaries to the day under it. Both are ordinary, so git must be able to merge them. */
test("a new day merges with summaries still waiting in a pull request", async () => {
  const { spawnSync } = await import("node:child_process");
  const { mkdtempSync, writeFileSync, rmSync } = await import("node:fs");
  const { join } = await import("node:path");
  const { tmpdir } = await import("node:os");
  const day = (date, p, extra = {}, scope = {}) => ({ date, post: p, version: 1, general: 0, ...extra, scopes: [{ class: "Hunter", lines: 1, ...scope }] });
  const file = days => formatHotfixes({ _comment: "test", thread: FILE.thread, days });
  const old = day("2026-12-11", 24, { note: "An older note." }, { summary: "Older.", direction: "up", summaryVersion: 1 });
  const dir = mkdtempSync(join(tmpdir(), "forever-merge-"));
  try {
    const versions = {
      base: file([day("2026-12-14", 25), old]),
      pull: file([day("2026-12-14", 25, { note: "Written by the morning run." }, { summary: "Summarised.", direction: "down", summaryVersion: 1 }), old]),
      main: file([day("2026-12-15", 26), day("2026-12-14", 25), old])
    };
    for (const [name, text] of Object.entries(versions)) writeFileSync(join(dir, name), text);
    const r = spawnSync("git", ["merge-file", "-p", join(dir, "pull"), join(dir, "base"), join(dir, "main")], { encoding: "utf8" });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.deepEqual(JSON.parse(r.stdout).days.map(d => [d.post, d.note ?? null, d.scopes[0].summary ?? null]),
      [[26, null, null], [25, "Written by the morning run.", "Summarised."], [24, "An older note.", "Older."]]);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

const FILE = {
  _comment: "test", thread: { topic: 2403040, url: "https://us.forums.blizzard.com/en/wow/t/2403040" },
  days: [
    { date: "2026-12-04", post: 19, version: 1, general: 0, note: "A note written by hand.", scopes: [
      { class: "Hunter", lines: 7, summary: "A summary in our own words.", direction: "down", summaryVersion: 1 },
      { class: "Hunter", spec: "Survival", lines: 1, summary: "Another summary.", direction: "fix", summaryVersion: 1 }
    ] },
    { date: "2026-11-06", post: 4, version: 1, general: 1, scopes: [{ class: "Mage", lines: 2 }] }
  ]
};

test("a re-read keeps what was written by hand, takes the new counts, and never drops a day", () => {
  const read = [
    { date: "2026-12-07", post: 20, version: 1, general: 0, scopes: [{ class: "Druid", lines: 3 }] },
    { date: "2026-12-04", post: 19, version: 2, general: 0, scopes: [{ class: "Hunter", lines: 8 }] }
  ];
  const { file, changes } = mergeHotfixes(clone(FILE), read);
  assert.deepEqual(file.days.map(d => d.post), [20, 19, 4], "newest first, and the day the thread no longer returned is kept");
  const d19 = file.days[1];
  assert.equal(d19.version, 2);
  assert.equal(d19.note, "A note written by hand.");
  assert.deepEqual(d19.scopes, [{ class: "Hunter", lines: 8, summary: "A summary in our own words.", direction: "down", summaryVersion: 1 }]);
  assert.ok(changes.some(c => c.startsWith("new: 2026-12-07")));
  assert.ok(changes.some(c => c.includes("removed by Blizzard") && c.includes("Survival Hunter")), "a scope that left the post is reported, not dropped in silence");
  assert.deepEqual(mergeHotfixes(clone(file), read).changes, [], "reading the same thread again changes nothing");
});

test("the file's text form parses back to the same file", () => {
  assert.deepEqual(JSON.parse(formatHotfixes(FILE)), FILE);
  assert.deepEqual(JSON.parse(formatHotfixes({ ...FILE, days: [] })), { ...FILE, days: [] });
  assert.equal(formatHotfixes(data.hotfixes), formatHotfixes(JSON.parse(formatHotfixes(data.hotfixes))));
});

test("the committed file is in the form the nightly writes, so its first run changes nothing by formatting", async () => {
  const { readFileSync } = await import("node:fs");
  const onDisk = readFileSync(new URL("../data/hotfixes.json", import.meta.url), "utf8").replace(/\r\n/g, "\n");
  assert.equal(onDisk, formatHotfixes(data.hotfixes));
});

const withHotfixes = h => ({ ...data, hotfixes: h });
/* Only this file's errors: the committed Discord lane says which hotfix day its open bugs
   were checked through, and a fixture file with other days would trip that rule instead. */
const errorsFor = h => validateData(withHotfixes(h)).filter(e => e.startsWith("hotfixes.json"));

test("validation: the committed file passes, and each rule catches its own mistake", () => {
  assert.deepEqual(errorsFor(data.hotfixes), []);
  assert.deepEqual(errorsFor(FILE), []);
  const cases = [
    [f => { f.thread.url = "https://example.com/en/wow/t/2403040"; }, /thread\.url must be an https address/],
    [f => { f.thread.url += "/1"; }, /must end with \/t\/2403040/],
    [f => { f.days[0].scopes[0].class = "Monk"; }, /not in the roster/],
    [f => { f.days[0].scopes[1].spec = "Frost"; }, /not a Hunter talent tree/],
    [f => { f.days[0].scopes.push({ class: "Hunter", lines: 1 }); }, /listed twice/],
    [f => { f.days[0].scopes[0].lines = 0; }, /lines must be a count/],
    [f => { delete f.days[0].scopes[0].direction; }, /written together/],
    [f => { f.days[0].scopes[0].direction = "sideways"; }, /direction must be one of/],
    [f => { f.days[0].scopes[0].summaryVersion = 2; }, /summaryVersion must be/],
    [f => { f.days[0].scopes[0].summary = "x".repeat(HOTFIX_SUMMARY_MAX + 1); }, /in our own words/],
    [f => { f.days[0].post = 1; }, /post must be a reply's number/],
    [f => { f.days[1].post = 19; }, /the post is listed twice/],
    [f => { f.days.reverse(); }, /newest first/],
    [f => { f.days[1].scopes = []; f.days[1].general = 0; }, /needs a scope or a general line/],
    [f => { f.days[0].date = "2026-13-01"; }, /real YYYY-MM-DD/],
    [f => { f.days[0].scopes[0].reach = { "mage-frost-dps": "down" }; }, /reach names "mage-frost-dps", which is not a Hunter spec id/],
    [f => { f.days[0].scopes[0].reach = { "hunter-survival-dps": "sideways" }; }, /reach gives hunter-survival-dps "sideways"/],
    [f => { f.days[0].scopes[0].reach = {}; }, /reach must map one or more spec ids/],
    [f => { f.days[0].scopes[0].reach = ["hunter-survival-dps"]; }, /reach must map one or more spec ids/],
    [f => { f.days[0].scopes[0].reach = { "hunter-survival-dps": "up" }; }, /direction is down but its reach adds up to up/],
    [f => { f.days[0].scopes[0].reach = { "hunter-survival-dps": "up", "hunter-marksmanship-dps": "down" }; }, /its reach adds up to mixed/],
    [f => { f.days[1].scopes[0].reach = { "mage-frost-dps": "up" }; }, /reach is written with the summary/]
  ];
  for (const [mutate, want] of cases) {
    const f = clone(FILE);
    mutate(f);
    assert.ok(errorsFor(f).some(e => want.test(e)), `${want} from ${JSON.stringify(errorsFor(f))}`);
  }
  assert.ok(validateData(withHotfixes(FILE), { today: "2026-12-01" }).some(e => /in the future/.test(e)));
});

test("the page gets each spec's hotfixes: its class's lines and its own tree's, newest first", () => {
  const P = buildPayload(withHotfixes(FILE));
  const sv = P.specs.find(s => s.id === "hunter-survival-dps"), bm = P.specs.find(s => s.id === "hunter-beast-mastery-dps");
  assert.deepEqual(sv.hotfixes.map(e => [e.date, e.classWide, e.direction]), [["2026-12-04", true, "down"], ["2026-12-04", false, "fix"]]);
  assert.deepEqual(bm.hotfixes.map(e => [e.date, e.classWide]), [["2026-12-04", true]]);
  assert.equal(sv.hotfixes[0].url, "https://us.forums.blizzard.com/en/wow/t/2403040/19");
  assert.deepEqual(P.specs.find(s => s.class === "Druid").hotfixes, []);
  assert.equal(P.hotfixes.newest, "2026-12-04");
  assert.deepEqual(P.hotfixes.days.map(d => d.date), ["2026-12-04", "2026-11-06"]);
});

test("both Feral rows take a Feral tree change", () => {
  const f = clone(FILE);
  f.days = [{ ...f.days[0], scopes: [{ class: "Druid", spec: "Feral", lines: 1 }] }];
  const P = buildPayload(withHotfixes(f));
  assert.deepEqual(P.specs.filter(s => s.hotfixes.length).map(s => s.id).sort(), ["druid-feral-dps", "druid-feral-tank"]);
});

/* Blizzard files a line under a class or a talent tree; `reach` says whose play it changes
   (owner request 2026-12-09: a Shadow Focus line sits under "Priest" and is about Shadow). */
test("a reach sends a class line to the rows it really changes, each with its own direction", () => {
  const f = clone(FILE);
  f.days[0].scopes[0].reach = { "hunter-survival-dps": "down", "hunter-marksmanship-dps": "fix" };
  assert.deepEqual(errorsFor(f), [], "fix and down add up to down, the scope's own direction");
  const P = buildPayload(withHotfixes(f));
  const of = id => P.specs.find(s => s.id === id).hotfixes.map(e => [e.date, e.classWide, e.direction]);
  assert.deepEqual(of("hunter-survival-dps"), [["2026-12-04", false, "down"], ["2026-12-04", false, "fix"]]);
  assert.deepEqual(of("hunter-marksmanship-dps"), [["2026-12-04", false, "fix"]], "each row takes its own direction, not the scope's");
  assert.deepEqual(of("hunter-beast-mastery-dps"), [], "a row the reach leaves out gets nothing, though Blizzard filed the line under its class");
  const [scope, tree] = P.hotfixes.days[0].scopes;
  assert.deepEqual([scope.who, scope.everySpec], ["Marksmanship, Survival Hunter", false], "the strip names the rows, in roster order");
  assert.deepEqual([tree.who, tree.everySpec], ["Survival Hunter", false]);
  assert.deepEqual([P.hotfixes.days[1].scopes[0].who, P.hotfixes.days[1].scopes[0].everySpec], ["Mage", true], "a class line with no reach still reaches every spec");

  const g = clone(FILE);
  g.days = [{ ...g.days[0], scopes: [{ class: "Druid", lines: 1, summary: "A bear-only change.", direction: "up", summaryVersion: 1, reach: { "druid-feral-tank": "up" } }] }];
  assert.deepEqual(errorsFor(g), []);
  const G = buildPayload(withHotfixes(g));
  assert.equal(G.hotfixes.days[0].scopes[0].who, "Feral Tank Druid", "a name two rows share takes its role");
  assert.deepEqual(G.specs.filter(s => s.hotfixes.length).map(s => s.id), ["druid-feral-tank"]);

  const t = clone(FILE);
  t.days[0].scopes[1].reach = { "hunter-marksmanship-dps": "fix" };
  assert.deepEqual(errorsFor(t), []);
  const T = buildPayload(withHotfixes(t));
  assert.equal(T.hotfixes.days[0].scopes[1].who, "Marksmanship Hunter (Survival tree)", "a tree line reaching another tree's row names the tree it was filed under");
  assert.deepEqual(T.specs.find(s => s.id === "hunter-survival-dps").hotfixes.map(e => e.direction), ["down"], "and leaves its own tree's row");
});

test("a re-read carries a scope's reach across with its summary", () => {
  const f = clone(FILE);
  f.days[0].scopes[0].reach = { "hunter-survival-dps": "down" };
  const { file } = mergeHotfixes(f, [{ date: "2026-12-04", post: 19, version: 1, general: 0, scopes: [{ class: "Hunter", lines: 9 }, { class: "Hunter", spec: "Survival", lines: 1 }] }]);
  assert.deepEqual(file.days[0].scopes[0], { class: "Hunter", lines: 9, summary: "A summary in our own words.", direction: "down", summaryVersion: 1, reach: { "hunter-survival-dps": "down" } });
  assert.deepEqual(JSON.parse(formatHotfixes(file)), file);
});

test("newer: the outlets whose page is dated before a spec's newest change; a fix does not count", () => {
  const tier = data.sources.sources;
  const pageDate = (id, role) => tier.find(s => s.id === id).pages.find(p => p.role === role).pageDate;
  const dates = tier.map(s => pageDate(s.id, "DPS")).sort();
  const after = d => new Date(Date.parse(d + "T00:00:00Z") + 864e5).toISOString().slice(0, 10);
  const day = (date, scopes) => ({ date, post: 30, version: 1, general: 0, scopes });
  const feedFor = scopes => hotfixFeed({ ...FILE, days: [day(after(dates[0]), scopes)] }, data.specs, tier);
  const spec = survival;
  const older = tier.filter(s => pageDate(s.id, "DPS") < after(dates[0])).map(s => s.id);

  const tuned = feedFor([{ class: "Hunter", lines: 1, summary: "A tuning change.", direction: "down", summaryVersion: 1 }]).forSpec(spec);
  assert.deepEqual(tuned.newer, { date: after(dates[0]), direction: "down", sources: older });
  assert.equal(feedFor([{ class: "Hunter", lines: 1, summary: "A bug repair.", direction: "fix", summaryVersion: 1 }]).forSpec(spec).newer, null);
  assert.equal(feedFor([{ class: "Hunter", lines: 1 }]).forSpec(spec).newer.direction, null, "a line nobody has summarised yet counts, with no label");
  const both = feedFor([
    { class: "Hunter", lines: 1, summary: "A class change.", direction: "down", summaryVersion: 1 },
    { class: "Hunter", spec: "Survival", lines: 1, summary: "A tree change.", direction: "up", summaryVersion: 1 }
  ]).forSpec(spec);
  assert.equal(both.newer.direction, "mixed", "a day that reaches a spec twice, in two directions, is mixed");
  const sameDay = hotfixFeed({ ...FILE, days: [day(dates.at(-1), [{ class: "Hunter", lines: 1 }])] }, data.specs, tier).forSpec(spec);
  assert.ok(!sameDay.newer?.sources.includes(tier.find(s => pageDate(s.id, "DPS") === dates.at(-1)).id), "a page dated the same day is not called older");
});

test("the pages show the last four weeks of hotfixes, and an older day only where it still says something", () => {
  const tier = data.sources.sources.map(s => ({ ...s, pages: s.pages.map(p => ({ ...p, pageDate: "2027-03-01" })) }));
  const scope = (direction, spec) => ({ class: "Hunter", ...(spec && { spec }), lines: 1, summary: "Words.", direction, summaryVersion: 1 });
  const back = n => new Date(Date.parse("2027-03-01") - n * 864e5).toISOString().slice(0, 10);
  const day = (n, ...scopes) => ({ date: back(n), post: 100 - n, version: 1, general: 0, note: "Why.", scopes });
  const edge = back(PAGE_DAYS);
  const days = [day(0, scope("fix")), day(PAGE_DAYS, scope("fix")), day(PAGE_DAYS + 1, scope("fix")), day(40, scope("down")),
    day(50, scope("up")), day(60, scope("fix", "Survival")), day(70, scope("up"))];
  const feedOf = (list, sources = tier) => hotfixFeed({ ...FILE, days: list }, data.specs, sources);
  const of = (feed, id) => { const { list, older } = feed.forSpec(data.specs.find(s => s.id === id)); return [list.map(e => e.date), older]; };
  const feed = feedOf(days);
  assert.deepEqual([feed.summary.days.map(d => d.date), feed.summary.older], [[back(0), edge], 5]);
  /* Past the window: the last tuning change, and the last change of the spec's own. */
  assert.deepEqual(of(feed, "hunter-survival-dps"), [[back(0), edge, back(40), back(60)], 3]);
  assert.deepEqual(of(feed, "hunter-marksmanship-dps"), [[back(0), edge, back(40)], 3]);
  assert.deepEqual(of(feedOf([day(0, { class: "Mage", lines: 1 }), day(45, scope("fix")), day(46, scope("fix"))]), "hunter-marksmanship-dps"), [[back(45)], 1], "a quiet spec keeps its newest");
  /* A day one list is still older than stays in the strip, with the note the drawer quotes. */
  const stale = tier.map((s, i) => ({ ...s, pages: s.pages.map(p => ({ ...p, pageDate: i ? p.pageDate : back(45) })) }));
  assert.deepEqual(feedOf(days, stale).summary.days.map(d => d.date), [back(0), edge, back(40)]);
  /* So more history on file costs the page a number and nothing else. */
  const more = feedOf([...days, ...Array.from({ length: 60 }, (_, i) => day(80 + i, scope("up"), scope("down", "Survival")))]);
  assert.deepEqual({ ...more.summary, older: 5 }, feed.summary);
  assert.deepEqual(more.forSpec(data.specs.find(s => s.id === "hunter-survival-dps")).list, feed.forSpec(data.specs.find(s => s.id === "hunter-survival-dps")).list);
  assert.deepEqual(hotfixFeed({ ...FILE, days: [] }, data.specs, tier).summary.days, []);
});

test("a summary written before Blizzard edited the post is marked as such", () => {
  const f = clone(FILE);
  f.days[0].version = 2;
  const P = buildPayload(withHotfixes(f));
  assert.equal(P.specs.find(s => s.id === "hunter-survival-dps").hotfixes[0].edited, true);
  assert.equal(buildPayload(withHotfixes(FILE)).specs.find(s => s.id === "hunter-survival-dps").hotfixes[0].edited, false);
});

test("hotfixes never reach a letter: consensus and ranks are the same with and without them", () => {
  const strip = P => P.specs.map(s => [s.id, s.consensus, s.rank, s.ratings]);
  assert.deepEqual(strip(buildPayload(data)), strip(buildPayload(withHotfixes(null))));
});

test("a page with no hotfix file still builds", () => {
  const P = buildPayload(withHotfixes(null));
  assert.deepEqual(P.hotfixes, { url: null, newest: null, days: [], window: PAGE_DAYS, older: 0 });
  assert.ok(P.specs.every(s => s.hotfixes.length === 0 && s.hotfixNewer === null));
});

/* The fetch, against a stand-in for the forum: no test touches the network. */
const reply = (body, { ok = true, status = 200, type = "application/json; charset=utf-8" } = {}) => ({ ok, status, headers: { get: () => type }, json: async () => body });

test("the fetch reads the topic, then the posts the first response only listed", async () => {
  const asked = [];
  const fake = async url => {
    asked.push(url);
    if (url.endsWith("/2403040.json")) return reply({ id: 2403040, post_stream: { stream: [1, 2, 3], posts: [{ id: 1, post_number: 1 }, { id: 2, post_number: 2 }] } });
    return reply({ post_stream: { posts: [{ id: 3, post_number: 3 }] } });
  };
  const posts = await fetchThreadPosts(FILE.thread, fake);
  assert.deepEqual(posts.map(p => p.post_number), [1, 2, 3]);
  assert.deepEqual(asked, ["https://us.forums.blizzard.com/en/wow/t/2403040.json", "https://us.forums.blizzard.com/en/wow/t/2403040/posts.json?post_ids[]=3"]);
});

test("the fetch refuses a wrong topic, an error page and a non-JSON answer", async () => {
  await assert.rejects(fetchThreadPosts(FILE.thread, async () => reply({ id: 7, post_stream: { stream: [], posts: [] } })), /got 7/);
  await assert.rejects(fetchThreadPosts(FILE.thread, async () => reply({}, { ok: false, status: 503 })), /HTTP 503/);
  await assert.rejects(fetchThreadPosts(FILE.thread, async () => reply({}, { type: "text/html" })), /not JSON/);
  await assert.rejects(fetchThreadPosts(FILE.thread, async () => reply({ id: 2403040, post_stream: { stream: [], posts: [] } })), /no posts/);
});

/* The one workflow that pushes to main by itself. Its safety is its shape, so the shape is
   pinned: no secret, no AI, one file committed, and only after the checks. */
test("the hotfix workflow commits data/hotfixes.json alone, after validate, test and build, with no secret", async () => {
  const { readFileSync } = await import("node:fs");
  const yml = readFileSync(new URL("../.github/workflows/hotfixes.yml", import.meta.url), "utf8").replace(/\r\n/g, "\n");
  const body = yml.split("\n").filter(l => !l.trim().startsWith("#")).join("\n");
  assert.doesNotMatch(body, /secrets\./, "no secret");
  assert.doesNotMatch(body, /claude|anthropic|openai/i, "no AI step");
  const uses = [...body.matchAll(/uses:\s*(\S+)/g)].map(m => m[1]);
  assert.ok(uses.length > 0 && uses.every(u => /@[0-9a-f]{40}$/.test(u)), "every action pinned by commit");
  assert.deepEqual([...body.matchAll(/runs-on:\s*(\S+)/g)].map(m => m[1]), ["ubuntu-24.04"]);
  assert.deepEqual([...body.matchAll(/git add (.+)/g)].map(m => m[1].trim()), ["-- data/hotfixes.json"], "one file staged, by name");
  assert.doesNotMatch(body, /git (add|commit) .*(-A|--all|\s-a\b|\s\.)\s*$/m);
  const order = ["node src/fetch-hotfixes.mjs", "npm run validate", "npm test", "npm run build", "git commit", "git push origin HEAD:main", "gh workflow run deploy.yml"].map(s => body.indexOf(s));
  assert.ok(order.every(i => i >= 0) && order.every((i, n) => n === 0 || i > order[n - 1]), "read, validate, test, build, commit, push, deploy, in that order");
  assert.match(body.slice(order.at(-1)), /if: steps\.read\.outputs\.attention == 'true'[\s\S]*exit 1/, "a post nobody could place turns the run red only after the rest is published");
  const steps = body.split(/\n      - /).slice(1);
  for (const s of steps.filter(s => /npm run validate|npm test|npm run build|git commit|gh workflow run/.test(s)))
    assert.match(s, /if: steps\.diff\.outputs\.changed == 'true'/, "nothing after the read runs unless the file changed");
  assert.match(body, /^permissions:\n  contents: read$/m, "read-only by default");
  assert.match(body, /schedule:\n\s+- cron: "\d+ \d+ \* \* \*"/, "once a day");
});
