import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { gzipSync } from "node:zlib";
import { loadData } from "../src/load.mjs";
import { buildPayload, packPayload, HISTORY_DAYS, renderHtml, embedJson, finishHtml, ICON_ASSETS, ROOT_ICON, PREVIEW_CARD, MISSING_PAGE, STATIC_ASSETS, SITE_URL, robotsTxt, sitemapXml, VISIT_COUNTER_TOKENS } from "../src/build.mjs";
import { VISIT_COUNTER, VISIT_COUNTER_HOSTS, visitPixelHTML } from "../src/analytics.mjs";
import { ROLES } from "../src/normalize.mjs";
import { rolePath } from "../src/render-role-pages.mjs";
import { PAGE_DAYS, pageStart } from "../src/hotfixes.mjs";
import { logsFixture } from "./fixtures/warcraftlogs.mjs";
import { ARCHON_SITE, ARCHON_VIEW, ARCHON_SLUGS, archonBuildUrl } from "../src/archon.mjs";

const template = readFileSync(new URL("../src/template.html", import.meta.url), "utf8");
const payloadOf = html => JSON.parse(html.match(/<script id="payload" type="application\/json">([\s\S]*?)<\/script>/)[1]);

test("the payload carries every spec, with a consensus and a rank in its role for each one a list rates", () => {
  const data = loadData();
  const p = buildPayload(data);
  assert.equal(p.specs.length, data.specs.length);
  for (const s of p.specs) {
    const rated = Object.values(s.ratings).some(Boolean);
    assert.equal(!!s.consensus, rated, `${s.id}: a grade, if any list rates it`);
    assert.ok(rated ? Number.isInteger(s.rank) && s.rank >= 1 : s.rank === null, `${s.id}: rank ${s.rank}`);
    assert.deepEqual(Object.keys(s.ratings), p.sources.map(x => x.id));
  }
  for (const role of p.roles) {
    const ranks = p.specs.filter(s => s.role === role && s.rank !== null).map(s => s.rank);
    assert.equal(Math.min(...ranks), 1, `${role} ranking starts at 1`);
  }
  const snapshots = data.sources.sources.flatMap(s => s.pages.map(pg => pg.snapshot)).filter(Boolean).sort();
  assert.equal(p.latestSnapshot, snapshots.at(-1));
});

test("equal consensus means share a rank (competition ranking)", () => {
  const data = structuredClone(loadData());
  const tanks = data.specs.filter(s => s.role === "Tank");
  for (const t of tanks) t.ratings = { wowhead: "A", icyveins: "A", mobalytics: "A" };
  const ranks = buildPayload(data).specs.filter(s => s.role === "Tank").map(s => s.rank);
  assert.deepEqual(ranks, tanks.map(() => 1));
});

/* ---------- the raid unlock ---------- */

test("raids: the payload counts the lists last changed before the unlock and marks each page; a list changed that day is not before it", () => {
  const data = structuredClone(loadData());
  data.sources.raids = { unlock: "2026-12-09", name: "A raid post", url: "https://news.blizzard.com/en-us/article/1/x", asOf: "2026-12-08" };
  const pages = data.sources.sources.flatMap(s => s.pages);
  pages.forEach((pg, i) => { pg.listChanged = i === 0 ? "2026-12-09" : i === 1 ? null : "2026-12-08"; pg.pageDate = "2026-12-12"; delete pg.preRaidChange; delete pg.raidReviewed; });
  const p = buildPayload(data);
  const { report: _page, ...raids } = p.raids; // the pre-raid page's link has tests of its own
  assert.deepEqual(raids, { unlock: "2026-12-09", name: "A raid post", url: "https://news.blizzard.com/en-us/article/1/x", asOf: "2026-12-08", before: pages.length - 2, unstated: 1, of: pages.length });
  const states = p.sources.flatMap(s => s.pages.map(pg => pg.raid));
  assert.deepEqual(states, pages.map((_, i) => (i === 0 ? "after" : i === 1 ? "unstated" : "before")));
});

test("raids: with no changelog, a page last updated before the unlock is pre-raid, and a later page date proves nothing", () => {
  const data = structuredClone(loadData());
  data.sources.raids = { unlock: "2026-12-09", name: "A raid post", url: "https://news.blizzard.com/en-us/article/1/x", asOf: "2026-12-08" };
  const pages = data.sources.sources.flatMap(s => s.pages);
  pages.forEach((pg, i) => { pg.listChanged = null; pg.pageDate = i === 0 ? "2026-12-08" : i === 1 ? null : "2026-12-09"; delete pg.raidReviewed; });
  const p = buildPayload(data);
  assert.equal(p.raids.before, 1);
  assert.equal(p.raids.unstated, p.raids.of - 1);
  const states = p.sources.flatMap(s => s.pages.map(pg => [pg.raid, pg.raidBasis]));
  assert.deepEqual(states, pages.map((_, i) => (i === 0 ? ["before", "page"] : ["unstated", null])));
});

test("raids: a change the outlet itself calls pre-raid counts as pre-raid until a newer change is read", () => {
  const data = structuredClone(loadData());
  data.sources.raids = { unlock: "2026-12-09" };
  for (const s of data.sources.sources) for (const pg of s.pages) Object.assign(pg, { listChanged: "2026-12-10", pageDate: "2026-12-10", preRaidChange: undefined });
  const page = data.sources.sources[0].pages[0];
  Object.assign(page, { listChanged: "2026-12-09", preRaidChange: "2026-12-09" });
  assert.equal(buildPayload(data).raids.before, 1);
  assert.equal(buildPayload(data).sources[0].pages[0].raidBasis, "stated");
  page.listChanged = "2026-12-20";
  assert.equal(buildPayload(data).raids.before, 0, "the mark lapses by itself");
});

test("raids: a list the outlet says it reviewed after the unlock is not pre-raid, however old its last change", () => {
  const data = structuredClone(loadData());
  data.sources.raids = { unlock: "2026-12-09" };
  for (const s of data.sources.sources) for (const pg of s.pages) Object.assign(pg, { snapshot: "2026-12-21", listChanged: "2026-12-10", pageDate: "2026-12-20", preRaidChange: undefined, raidReviewed: undefined });
  const page = data.sources.sources[0].pages.find(p => p.role === "Tank");
  page.listChanged = "2026-11-13";
  const state = () => {
    const p = buildPayload(data), { raid, raidBasis, reviewed } = p.sources[0].pages.find(x => x.role === "Tank");
    return [p.raids.before, Object.keys(p.withoutPreRaid).length, raid, raidBasis, reviewed];
  };
  const tanks = data.specs.filter(s => s.role === "Tank").length, letters = buildPayload(data).specs;
  assert.deepEqual(state(), [1, tanks, "before", "changed", undefined]);
  page.raidReviewed = "2026-12-20";
  assert.deepEqual(state(), [0, 0, "after", null, "2026-12-20"]);
  assert.deepEqual(buildPayload(data).specs, letters, "no letter, score or rank moves");
  page.listChanged = "2026-12-20";
  assert.deepEqual(state(), [0, 0, "after", null, undefined], "a newer change says it all");
  Object.assign(page, { listChanged: null, pageDate: "2026-12-08" });
  assert.deepEqual(state(), [0, 0, "after", null, "2026-12-20"], "with no changelog too");
});

/* What a spec's page says of its newest change in the logs starts from the day the raids opened, so it
   may differ here. It has tests of its own (test/log-places.test.mjs). */
const withoutLogChange = specs => specs.map(({ logChange, ...rest }) => rest);

test("raids: without the entry the payload says nothing, and with it no letter, score or rank moves", () => {
  const withRaids = structuredClone(loadData());
  withRaids.sources.raids = { unlock: "2026-12-09", name: "A raid post", url: "https://news.blizzard.com/en-us/article/1/x", asOf: "2026-12-08" };
  const without = structuredClone(loadData());
  delete without.sources.raids;
  const a = buildPayload(withRaids), b = buildPayload(without);
  assert.equal(b.raids, null);
  assert.ok(b.sources.every(s => s.pages.every(pg => pg.raid === null)));
  assert.deepEqual(withoutLogChange(a.specs), withoutLogChange(b.specs));
  assert.deepEqual(a.changes, b.changes);
});

test("excluding pre-raid lists re-ranks only their roles, retains unknown dates and keeps the published grid", () => {
  const d = structuredClone(loadData());
  d.sources.raids = { unlock: "2026-12-09" };
  for (const s of d.sources.sources) for (const pg of s.pages) {
    pg.listChanged = pg.role !== "Tank" ? "2026-12-09" : s.id === "wowhead" ? "2026-12-08" :
      s.id === "mobalytics" ? null : "2026-12-09";
    pg.pageDate = "2026-12-12";
    delete pg.preRaidChange;
    delete pg.raidReviewed;
  }
  const tanks = d.specs.filter(s => s.role === "Tank");
  tanks[0].ratings = { wowhead: "S", icyveins: "B", mobalytics: "B" };
  tanks[1].ratings = { wowhead: "C", icyveins: "A", mobalytics: "S" };
  tanks[2].ratings = { wowhead: "A", icyveins: null, mobalytics: null };
  const p = buildPayload(d), alternate = p.withoutPreRaid;
  assert.deepEqual(Object.keys(alternate), tanks.map(t => t.id));
  const [a, b, c] = tanks.map(t => alternate[t.id]);
  assert.deepEqual([a.rank, a.consensus.tier, a.consensus.split], [2, "B", false]);
  assert.deepEqual([b.rank, b.consensus.tier, b.consensus.score, b.consensus.mean, b.consensus.count], [1, "A+", 88, 87.5, 2]);
  assert.deepEqual(c, { consensus: null, rank: null });
  const published = p.specs.filter(s => s.role === "Tank");
  assert.deepEqual(published.map(t => t.rank), [2, 2, 1]);
  assert.equal(published[0].consensus.split, true);
  delete d.sources.raids;
  const original = buildPayload(d);
  assert.deepEqual(original.withoutPreRaid, {});
  assert.deepEqual(withoutLogChange(p.specs), withoutLogChange(original.specs));
  assert.deepEqual(p.trends, original.trends);
});

/* ---------- Warcraft Logs (made-up numbers: test/fixtures/warcraftlogs.mjs) ---------- */

test("log numbers: with or without them, no letter, score, rank or change moves", () => {
  const withLogs = structuredClone(loadData());
  withLogs.warcraftlogs = logsFixture(withLogs.specs);
  const without = structuredClone(loadData());
  without.warcraftlogs = null;
  const a = buildPayload(withLogs), b = buildPayload(without);
  assert.equal(b.logs, null);
  assert.ok(b.specs.every(s => s.logs.length === 0));
  const strip = specs => specs.map(({ logs, logChange, ...rest }) => rest);
  assert.deepEqual(strip(a.specs), strip(b.specs));
  assert.deepEqual(a.changes, b.changes);
  assert.deepEqual(a.sources, b.sources);
});

test("log numbers: one entry per raid in the file's order, ranked within the role, and none for a tank", () => {
  const data = structuredClone(loadData());
  const wcl = data.warcraftlogs = logsFixture(data.specs);
  const p = buildPayload(data);
  const role = new Map(data.specs.map(s => [s.id, s.role]));
  for (const s of p.specs) {
    if (s.role === "Tank") { assert.deepEqual(s.logs, [], `${s.id}: a tank has no log numbers`); continue; }
    assert.deepEqual(s.logs.map(e => e.raid), wcl.raids.map(r => r.name), `${s.id}: a raid per entry`);
    for (const [i, e] of s.logs.entries()) {
      const raid = wcl.raids[i];
      const row = wcl.medians.find(m => m.raid === raid.id && m.spec === s.id);
      assert.equal(e.score, row.score);
      assert.equal(e.parses, row.parses);
      const peers = wcl.medians.filter(m => m.raid === raid.id && role.get(m.spec) === s.role && m.score !== null);
      assert.equal(e.of, peers.length, `${s.id} ${raid.id}: ranked among its role's scored specs`);
      assert.equal(e.rank, row.score === null ? null : 1 + peers.filter(m => m.score > row.score).length, `${s.id} ${raid.id}: competition rank`);
      assert.equal(e.url, `https://forever.warcraftlogs.com/zone/statistics/${raid.zone}?${s.role === "Healer" ? "metric=hps&class=Healers&" : ""}dataset=50`);
    }
  }
  assert.ok(p.specs.some(s => s.logs.some(e => e.rank === null)), "the fixture's no-parse spec has no rank");
  assert.deepEqual(p.logs.raids.map(r => r.name), wcl.raids.map(r => r.name));
  assert.equal(p.logs.readOn, wcl.read.on);
  assert.deepEqual(p.logs.measures, { DPS: "damage", Healer: "healing" });
});

/* The 28 build pages Archon's Classes & Specs page linked when it was read on 2026-12-11, in
   its order: one per talent tree, plus Guardian (the same 28 on 2026-12-12). A second copy,
   so a typo in src/archon.mjs cannot pass for Archon's own name. The view is the Hyjal
   Summit one the class page linked on 2026-12-12 (owner decision that day, "Switch to raid
   view"; it was the dungeon view until then). */
const ARCHON_PAGES_READ = [
  "feral/druid", "balance/druid", "guardian/druid", "restoration/druid", "retribution/paladin", "protection/paladin",
  "holy/paladin", "assassination/rogue", "combat/rogue", "subtlety/rogue", "enhancement/shaman", "elemental/shaman",
  "restoration/shaman", "arms/warrior", "fury/warrior", "protection/warrior", "beast-mastery/hunter", "marksmanship/hunter",
  "survival/hunter", "arcane/mage", "fire/mage", "frost/mage", "shadow/priest", "discipline/priest", "holy/priest",
  "affliction/warlock", "demonology/warlock", "destruction/warlock"
];
test("Archon: every roster spec links Archon's own build page for it, the Feral tank goes to Guardian, and a spec with no slug gets none", () => {
  const p = buildPayload(loadData());
  assert.deepEqual(Object.keys(ARCHON_SLUGS).sort(), p.specs.map(s => s.id).sort(), "one slug per roster spec, and none for a spec the roster lacks");
  assert.deepEqual(Object.values(ARCHON_SLUGS).sort(), [...ARCHON_PAGES_READ].sort(), "Archon's 28 pages, each used once");
  assert.equal(ARCHON_SITE, "https://www.archon.gg/wow-forever/");
  assert.equal(ARCHON_VIEW, "20-player/overview/normal/all-bosses", "the Hyjal Summit (20-player) build view");
  for (const s of p.specs) assert.equal(s.archon, `${ARCHON_SITE}builds/${ARCHON_SLUGS[s.id]}/${ARCHON_VIEW}`, s.id);
  assert.match(p.specs.find(s => s.id === "druid-feral-tank").archon, /\/builds\/guardian\/druid\//, "the bear tank is Archon's Guardian");
  assert.match(p.specs.find(s => s.id === "druid-feral-dps").archon, /\/builds\/feral\/druid\//, "the cat is Archon's Feral");
  assert.equal(archonBuildUrl("not-a-spec"), null);
  assert.equal(archonBuildUrl("constructor"), null, "an inherited name is not a slug");
});

test("the rendered page embeds the payload once and round-trips it", () => {
  const p = buildPayload(loadData());
  const html = renderHtml(template, p);
  assert.ok(!html.includes("__PAYLOAD__"));
  const embedded = payloadOf(html);
  const original = JSON.parse(JSON.stringify(p));
  const scopes = embedded.hotfixes.days.flatMap(d => d.scopes.map(s => ({
    date: d.date, url: d.url, classWide: s.everySpec, lines: s.lines, summary: s.summary, edited: s.edited
  })));
  // A day too old for the strip is in no scope to point at, so its entry is embedded whole.
  for (const spec of embedded.specs) spec.hotfixes = spec.hotfixes.map(h => Array.isArray(h) ? { ...scopes[h[0]], direction: h[1] } : h);
  for (const spec of embedded.specs) spec.takes = spec.takes.map(i => {
    const { by, ...take } = embedded.takes[i], c = embedded.creators.creators[by];
    return { ...take, who: c.name, credential: c.credential, general: c.kind === "general" };
  });
  for (const reads of Object.values(embedded.trends)) reads.forEach((read, i) => {
    for (const id in read.rows) read.rows[id] = Object.fromEntries(embedded.trendFields.map((f, n) => [f, read.rows[id][n] ?? null]));
    if (i) read.rows = { ...reads[i - 1].rows, ...read.rows };
  });
  for (const reads of Object.values(original.trends)) for (const read of reads) for (const row of Object.values(read.rows)) {
    if (row.mean !== null) row.mean = Math.round(row.mean * 100) / 100;
    row.changes ??= null; row.held ??= null;
  }
  for (const role in original.trends) {
    const start = pageStart(original.trends[role].at(-1).date, HISTORY_DAYS);
    original.trends[role] = original.trends[role].filter(r => r.date >= start);
  }
  delete embedded.takes;
  delete embedded.trendFields;
  delete embedded.trendsTrimmed;
  for (const spec of original.specs) delete spec.logChange; // printed on the spec's own page only
  assert.deepEqual(embedded, original);
  if (p.specs.some(s => s.hotfixes.length)) assert.ok(embedJson(payloadOf(html)).length < embedJson(p).length);
});

/* The newest read that holds every role. A morning cut short can hold two, and must still publish. */
const wholeRead = reads => reads.filter(r => ROLES.every(role => r.pages?.some(p => p.role === role)))
  .sort((a, b) => a.readOn.localeCompare(b.readOn)).at(-1);

/* 2026-12-15: each daily read added 2 KB whether or not a letter moved, and the page was two
   weeks from its size limit, where the size test would have stopped every deploy. */
test("two months of reads that change nothing add next to nothing to the page", () => {
  const data = structuredClone(loadData());
  const last = wholeRead(data.reads);
  const size = reads => Buffer.byteLength(renderHtml(template, buildPayload({ ...data, reads })));
  const quiet = Array.from({ length: 60 }, (_, i) => ({ ...last, readOn: new Date(Date.UTC(2099, 0, 1 + i)).toISOString().slice(0, 10) }));
  const before = size([...data.reads, quiet[0]]), after = size([...data.reads, ...quiet]);
  assert.ok(after - before < 12 * 1024, `60 quiet reads added ${after - before} bytes`);
  assert.equal(buildPayload({ ...data, reads: [...data.reads, ...quiet] }).trends.DPS.at(-1).date, quiet.at(-1).readOn, "every read keeps its date");
});

/* 2026-12-21: with the history packed, creator takes, hotfixes and real letter changes still
   grew the page by 0.6 KiB compressed a day, about a month from its limit. */
const later = (date, days) => new Date(Date.parse(date) + days * 864e5).toISOString().slice(0, 10);
test("a take older than four weeks leaves the page unless it is one of the spec's newest two", () => {
  const data = structuredClone(loadData());
  const spec = data.specs[0], who = data.creators.creators.find(c => c.kind === "general").id;
  const take = days => ({ id: `t${days}`, creator: who, spec: spec.id, date: later("2099-03-01", -days), url: "https://example.com/", text: `Take ${days}.` });
  const shown = list => { data.creators.takes = list.map(take); return buildPayload(data).specs[0].takes.map(t => t.text); };
  assert.deepEqual(shown([0, 1, PAGE_DAYS, PAGE_DAYS + 1, 90]), ["Take 0.", "Take 1.", `Take ${PAGE_DAYS}.`]);
  assert.deepEqual(shown([0, 40, 50, 60]), ["Take 0.", "Take 40."]);
  data.creators.takes = [...[70, 80, 90].map(take), { ...take(0), id: "other", spec: data.specs[1].id }];
  assert.deepEqual(buildPayload(data).specs[0].takes.map(t => t.text), ["Take 70.", "Take 80."], "a quiet spec keeps two");
});

test("the tracker carries eight weeks of score history, and says so once it leaves a check out", () => {
  const data = structuredClone(loadData());
  const last = wholeRead(data.reads);
  const packed = days => { const p = buildPayload({ ...data, reads: days.map(d => ({ ...last, readOn: later("2099-03-01", -d) })) }); return [packPayload(p), p]; };
  const [some, whole] = packed([HISTORY_DAYS + 1, HISTORY_DAYS, 1, 0]);
  for (const role in some.trends) assert.deepEqual(some.trends[role].map(r => r.date), [later("2099-03-01", -HISTORY_DAYS), "2099-02-28", "2099-03-01"]);
  assert.ok(Object.keys(some.trends.DPS[0].rows).length === data.specs.filter(s => s.role === "DPS").length, "the first check shown carries every row, for the page to build on");
  assert.equal(some.trendsTrimmed, true);
  assert.equal(whole.trends.DPS.length, 4, "the spec pages are written from all of it");
  assert.equal(packed([HISTORY_DAYS, 0])[0].trendsTrimmed, undefined);
});

/* Growth only, never today's size: a morning with one more note must not fail this and stop the
   site. The roster, outlets and scales are real. Everything dated is made up and comes round in a
   fixed order, so no morning's data can move the result: on 2026-12-24 one new take did, when the
   days were drawn from the live takes. The last two months add 3.5 KiB raw, all of it the bug a
   week, and at least 48 with any one of the three windows taken out. */
test("after two busy months the page stops growing", () => {
  const { specs, sources, scales } = structuredClone(loadData());
  let seed = 7;
  const next = n => (seed = seed * 16807 % 2147483647) % n;
  const words = Array.from({ length: 500 }, () => Array.from({ length: 2 + next(7) }, () => "etaoinshrdlucmfw"[next(16)]).join(""));
  const prose = length => { let s = ""; while (s.length < length) s += words[next(words.length)] + " "; return s.slice(0, length); };
  const classes = [...new Set(specs.map(s => s.class))], letters = "SABC";
  const pages = sources.sources.flatMap(s => s.pages.map(p => ({ source: s.id, role: p.role })));
  const votes = sources.sources.flatMap(src => specs.filter(s => Object.hasOwn(s.ratings, src.id)).map(s => [s, src.id]));
  for (const [s, outlet] of votes) s.ratings[outlet] = letters[next(4)];
  const takes = [], days = [], bugs = [], reads = [];
  const data = { specs, sources, scales, reads, warcraftlogs: null, discord: { bugs }, hotfixes: { thread: { url: "https://example.com/hotfixes" }, days },
    creators: { creators: [{ id: "c", name: "A creator", kind: "general", credential: "a test" }], takes } };
  /* Each day at the pace of December 14 to 21, the busiest week on file: five letters, four
     takes of which four in seven replace the spec's last one, a hotfix day every other day
     for half the classes, and a bug a week. */
  const day = i => {
    const date = later("2099-01-01", i);
    for (let j = 0; j < 5; j++) {
      const [s, outlet] = votes[(i * 5 + j) % votes.length];
      s.ratings[outlet] = letters[(letters.indexOf(s.ratings[outlet]) + 1) % 4];
    }
    reads.push({ readOn: date, readBy: "test", pages: pages.map(p => ({ ...p, pageDate: date, listChanged: null })),
      ratings: pages.flatMap(p => specs.filter(s => s.role === p.role).map(s => ({ ...p, class: s.class, spec: s.spec, tier: s.ratings[p.source] ?? null }))) });
    for (let j = 0; j < 4; j++) {
      const n = takes.length, spec = specs[n % specs.length].id, last = takes[n - specs.length];
      if (last && (n + Math.floor(n / specs.length)) % 7 < 4) last.supersededBy = `t${n}`;
      takes.push({ id: `t${n}`, creator: "c", spec, date, url: `https://www.youtube.com/watch?v=${String(next(2147483647)).padStart(11, "0")}`, text: prose(330) });
    }
    if (i % 2) days.unshift({ date, post: 1000 + i, version: 1, general: 2, note: prose(200),
      scopes: classes.filter((_, c) => (c + (i - 1) / 2) % 2).map((cls, c) => ({ class: cls, lines: 4, summary: prose(260), direction: ["up", "down", "mixed", "fix"][(c + i) % 4], summaryVersion: 1 })) });
    if (i % 7 === 0) bugs.push({ id: `b${i}`, spec: specs[i % specs.length].id, title: prose(70), detail: prose(200), reported: date, server: "A server", channel: "#bugs", status: "fixed", fixed: date, fixedNote: "a test" });
  };
  const sizeAfter = (from, to) => {
    for (let i = from; i <= to; i++) day(i);
    for (const s of sources.sources) for (const p of s.pages) p.pageDate = p.snapshot = p.listChanged = later("2099-01-01", to);
    const html = renderHtml(template, buildPayload(data));
    return { raw: Buffer.byteLength(html), gzip: gzipSync(html).length };
  };
  const one = sizeAfter(1, 1), two = sizeAfter(2, 60), four = sizeAfter(61, 120);
  const KiB = bytes => Math.round(bytes / 102.4) / 10;
  assert.ok(two.gzip - one.gzip <= 30 * 1024, `two busy months add ${KiB(two.gzip - one.gzip)} KiB compressed`);
  assert.ok(four.raw - two.raw <= 16 * 1024, `two more add ${KiB(four.raw - two.raw)} KiB raw, so something on the page never leaves it`);
});

test("no data value can close the payload script element", () => {
  const p = buildPayload(loadData());
  p.sources[0].notes = "</script><script>alert(1)</script>" + String.fromCharCode(0x2028);
  const html = renderHtml(template, p);
  assert.equal(html.match(/<\/script>/g).length, template.match(/<\/script>/g).length);
  assert.equal(payloadOf(html).sources[0].notes, p.sources[0].notes);
  assert.ok(!embedJson("<").includes("<"));
});

test("the masthead links the retail tracker once, and shows this page as plain text", () => {
  const nav = template.match(/<nav class="gameswitch"[\s\S]*?<\/nav>/)?.[0] ?? "";
  const hrefs = [...nav.matchAll(/href="([^"]*)"/g)].map(m => m[1]);
  assert.deepEqual(hrefs, ["https://wowspectracker.com/"]);
  assert.match(nav, /<span aria-current="page"[^>]*>Forever<\/span>/);
  /* The switch sits in the bar, on the identity line, as it does on the retail page. */
  const bar = template.match(/<div class="topbar">[\s\S]*?<\/div>/)?.[0] ?? "";
  assert.ok(bar.includes(nav) && bar.indexOf("brandname") < bar.indexOf(nav));
});

/* ---------- the finished page: CSP, icons, link previews ---------- */

const finished = () => finishHtml(renderHtml(template, buildPayload(loadData())), template);
const lastScript = html => { const a = html.lastIndexOf("<script>"); return html.slice(a + 8, html.indexOf("</script>", a)); };
const csp = html => html.match(/<meta http-equiv="Content-Security-Policy" content="([^"]*)">/)?.[1] ?? "";

test("the finished page allows exactly its own script, and nothing but its own fonts and icons and the visit counter", () => {
  const html = finished();
  const csp = html.match(/<meta http-equiv="Content-Security-Policy" content="([^"]*)">/)?.[1] ?? "";
  const hash = createHash("sha256").update(lastScript(html), "utf8").digest("base64");
  const directive = name => csp.split("; ").find(d => d.startsWith(name + " "))?.split(" ").slice(1) ?? null;
  assert.ok(csp.startsWith("default-src 'none'"));
  /* The visit counter (src/analytics.mjs) is the policy's only outside script, its only
     connection and its only outside image, each named in full: no host on its own, no
     wildcard, no unsafe-inline. */
  assert.deepEqual(directive("script-src"), [`'sha256-${hash}'`, VISIT_COUNTER.script], "the page's one script by its hash, and the counter's pinned file");
  assert.deepEqual(directive("img-src"), ["'self'", "data:", VISIT_COUNTER.endpoint], "same-origin and inline icons, and the counter's pixel");
  assert.deepEqual(directive("connect-src"), [VISIT_COUNTER.endpoint], "the only connection is the counter's endpoint");
  assert.deepEqual(directive("style-src"), ["'unsafe-inline'"], "styles are inline: no stylesheet is fetched");
  assert.deepEqual(directive("font-src"), ["'self'"], "fonts come from this site only");
  assert.deepEqual(csp.split("; ").map(d => d.split(" ")[0]), ["default-src", "script-src", "style-src", "font-src", "img-src", "connect-src", "base-uri", "form-action"], "and no other directive");
  assert.ok(!/unsafe-eval|\*/.test(csp) && !/script-src[^;]*unsafe-inline/.test(csp));
  assert.match(csp, /base-uri 'none'; form-action 'none'/);
  assert.ok(html.indexOf("Content-Security-Policy") < html.indexOf("<title>"), "the policy comes before anything it governs");
  assert.ok(!html.includes("\r"), "the page is LF, so the hash is the same on every checkout");
});

/* Visit counting (2026-12-08, owner choice: GoatCounter, on this tracker's own site there).
   What the browser cannot be asked without reaching the counter is pinned here. */
test("the visit counter: a versioned script with its hash, this tracker's own site, and each value written once by the build", () => {
  assert.equal(VISIT_COUNTER.endpoint, "https://wowspectracker-forever.goatcounter.com/count", "the Forever tracker's own GoatCounter site, never the retail one");
  assert.equal(VISIT_COUNTER.script, "https://gc.zgo.at/count.v5.js");
  assert.match(VISIT_COUNTER.script, /^https:\/\/gc\.zgo\.at\/count\.v\d+\.js$/, "a versioned file, so its bytes cannot change under the hash");
  assert.equal(VISIT_COUNTER.integrity, "sha384-atnOLvQb9t+jTSipvd75X2yginT4PjVbqDdlJAmxMm+wYElFmeR6EmLP5bYeoRVQ");
  assert.match(VISIT_COUNTER.integrity, /^sha384-[A-Za-z0-9+/]{64}$/);
  assert.deepEqual([...VISIT_COUNTER_HOSTS].sort(), ["gc.zgo.at", "wowspectracker-forever.goatcounter.com"]);
  assert.deepEqual(Object.values(VISIT_COUNTER_TOKENS), [VISIT_COUNTER.endpoint, VISIT_COUNTER.script, VISIT_COUNTER.integrity]);
  /* The template names no counter value: each is a slot the build fills, once. */
  for (const [token, value] of Object.entries(VISIT_COUNTER_TOKENS)) {
    assert.equal(template.split(token).length, 2, `template.html holds ${token} once`);
    assert.ok(!template.includes(value), `template.html does not write ${value} itself`);
    assert.throws(() => renderHtml(template.replace(token, ""), buildPayload(loadData())), new RegExp(`must contain ${token} exactly once`));
  }
  assert.ok(!/goatcounter\.com\/count|gc\.zgo\.at|sha384-/.test(template));
  const html = finished(), script = lastScript(html);
  for (const value of Object.values(VISIT_COUNTER)) assert.equal(html.split(value).length - 1 - (csp(html).split(value).length - 1), 1, `${value} is written once outside the policy`);
  assert.ok(script.includes(`g.integrity = "${VISIT_COUNTER.integrity}"; g.crossOrigin = "anonymous";`), "pinned, and fetched without credentials");
  assert.ok(script.includes(`g.setAttribute("data-goatcounter", "${VISIT_COUNTER.endpoint}");`));
  assert.ok(script.includes(`g.src = "${VISIT_COUNTER.script}";`));
  assert.ok(script.includes("g.async = true;"), "async, so nothing waits for it");
  assert.equal(html.toLowerCase().split("<script").length, template.toLowerCase().split("<script").length, "injected by the page's own script, not written as a tag");
  /* Both templates end with the same credit block, in the same words and once each: who made it (owner
     decision 2026-12-25), that an AI assistant reads the lists, that visits are counted, whose the game's
     names are and where a correction goes (2026-12-08). Its order and layout are Retail's (2026-12-27). */
  const specTemplate = readFileSync(new URL("../src/spec-page-template.html", import.meta.url), "utf8");
  const credits = [template, specTemplate].map(page => [...page.matchAll(/<(section|div) class="credit"[^>]*>([\s\S]*?)<\/\1>/g)].map(m => m[2].trim().split(/\r?\n/).map(l => l.trim())));
  for (const found of credits) assert.equal(found.length, 1, "one credit block");
  assert.deepEqual(credits[0][0], credits[1][0], "the tracker and the static pages say the same");
  assert.deepEqual(credits[0][0], [
    '<p class="made">Made by <a href="https://github.com/riles22" rel="noopener noreferrer"><b>riles22</b></a> &nbsp;·&nbsp; Forever&nbsp;Spec&nbsp;Tracker &nbsp;·&nbsp; © 2026</p>',
    "<p>An original project. If you share or fork it, please keep the credit.</p>",
    "<p>An AI assistant reads the lists each day and writes the short summaries.</p>",
    '<p>Page visits are counted with <a href="https://www.goatcounter.com/" rel="noopener noreferrer">GoatCounter</a>, which sets no cookies.</p>',
    "<p>World of Warcraft and Blizzard Entertainment are trademarks or registered trademarks of Blizzard Entertainment, Inc. " +
      "This is a fan-made site, not affiliated with or endorsed by Blizzard Entertainment or any outlet listed.</p>",
    '<p>Corrections or removal requests: <a href="https://github.com/riles22/wow-forever-tracker/issues" rel="noopener noreferrer">open an issue on GitHub</a>.</p>'
  ]);
  assert.ok(html.includes('<section class="credit"') && !script.includes("GoatCounter</a>"), "written in the page, not drawn by the script, so it is there with scripts off");
  /* The pixel a script-free page carries: path and title, percent-encoded, out of the flow. */
  assert.equal(visitPixelHTML("/specs/a-b.html", `A "B" <c> & d`),
    `<img src="${VISIT_COUNTER.endpoint}?p=%2Fspecs%2Fa-b.html&amp;t=A%20%22B%22%20%3Cc%3E%20%26%20d" alt="" width="1" height="1" style="position:absolute;top:0;left:0;width:1px;height:1px;border:0;opacity:0;pointer-events:none">`);
  assert.throws(() => visitPixelHTML("specs/a-b.html", "x"), /must start with/);
});

test("a CRLF checkout builds the same page as an LF one", () => {
  const p = buildPayload(loadData());
  const lf = template.replace(/\r\n/g, "\n"), crlf = lf.replace(/\n/g, "\r\n");
  assert.equal(finishHtml(renderHtml(crlf, p), crlf), finishHtml(renderHtml(lf, p), lf));
});

test("finishHtml refuses a page with a script the template did not author, or no charset to anchor on", () => {
  const html = renderHtml(template, buildPayload(loadData()));
  assert.throws(() => finishHtml(html.replace("</body>", "<script>alert(1)</script></body>"), template), /refusing to build/);
  assert.throws(() => finishHtml(html.replace('<meta charset="utf-8">', ""), template.replace('<meta charset="utf-8">', "")), /must contain/);
});

test("every icon the head names is one the build copies, and each is a real PNG", () => {
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  for (const name of ICON_ASSETS) {
    assert.ok(template.includes(`href="${name}"`), `the head links ${name}`);
    const bytes = readFileSync(new URL(`../src/assets/${name}`, import.meta.url));
    assert.ok(bytes.subarray(0, 8).equals(png), `${name} is a PNG`);
  }
  const relative = [...template.matchAll(/<link rel="(?:icon|apple-touch-icon)"[^>]*href="([^"':]+)"/g)].map(m => m[1]);
  assert.deepEqual(relative.sort(), [...ICON_ASSETS].sort(), "no icon link points at a file the build does not ship");
});

test("the build ships /favicon.ico: the mark at 16, 32 and 48px, linked by no page", () => {
  assert.equal(ROOT_ICON, "favicon.ico", "the name crawlers and link-preview tools ask the root for");
  assert.ok(STATIC_ASSETS.includes(ROOT_ICON) && !ICON_ASSETS.includes(ROOT_ICON));
  const ico = readFileSync(new URL(`../src/assets/${ROOT_ICON}`, import.meta.url));
  assert.deepEqual([ico.readUInt16LE(0), ico.readUInt16LE(2)], [0, 1], "an ICO file");
  const images = Array.from({ length: ico.readUInt16LE(4) }, (_, i) => {
    const at = 6 + 16 * i;
    assert.ok(ico.readUInt32LE(at + 12) + ico.readUInt32LE(at + 8) <= ico.length, "every image the directory names is inside the file");
    return `${ico[at]}x${ico[at + 1]}@${ico.readUInt16LE(at + 6)}`;
  });
  assert.deepEqual(images, ["16x16@32", "32x32@32", "48x48@32"]);
  assert.ok(!template.includes(ROOT_ICON), "the head's icon links stay the inline SVG and the PNGs");
});

test("the inline brand marks carry the colours of src/assets/brandmark.svg", () => {
  const svg = readFileSync(new URL("../src/assets/brandmark.svg", import.meta.url), "utf8");
  const colours = [...svg.matchAll(/(?:fill|stroke)="(#[0-9A-Fa-f]{6})"/g)].map(m => m[1]);
  assert.ok(colours.length >= 5);
  const mark = template.match(/<svg class="brandmark"[\s\S]*?<\/svg>/)?.[0] ?? "";
  const tab = template.match(/<link rel="icon" href='data:image\/svg\+xml,[^']*'>/)?.[0] ?? "";
  for (const c of colours) {
    assert.ok(mark.includes(`"${c}"`), `the masthead mark uses ${c}`);
    assert.ok(tab.includes("%23" + c.slice(1)), `the tab icon uses ${c}`);
  }
});

test("link previews and the canonical address name this site, and the page is dark only", () => {
  const site = "https://forever.wowspectracker.com/";
  assert.ok(template.includes(`<link rel="canonical" href="${site}">`));
  assert.ok(template.includes(`<meta property="og:url" content="${site}">`));
  assert.equal(SITE_URL, site);
  // 2026-12-08: the image is the 1200x630 card, shown large. The 192px icon drew a
  // thumbnail on the sites where the link gets pasted.
  const image = template.match(/<meta property="og:image" content="([^"]*)">/)?.[1] ?? "";
  assert.equal(image, site + PREVIEW_CARD, "og:image is the card the build ships, at its absolute address");
  assert.ok(STATIC_ASSETS.includes(PREVIEW_CARD) && ICON_ASSETS.every(name => STATIC_ASSETS.includes(name)));
  const card = readFileSync(new URL(`../src/assets/${PREVIEW_CARD}`, import.meta.url));
  assert.ok(card.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])), "the card is a PNG");
  assert.deepEqual([card.readUInt32BE(16), card.readUInt32BE(20)], [1200, 630], "the card is 1200x630");
  assert.match(template, /<meta property="og:image:width" content="1200">\s*<meta property="og:image:height" content="630">/);
  assert.ok(template.includes('<meta name="twitter:card" content="summary_large_image">'), "the large card");
  const title = template.match(/<title>([^<]*)<\/title>/)[1];
  assert.match(title, /^WoW: Forever .*Tier List.* — Forever Spec Tracker$/, "the title leads with what people search for");
  assert.ok(template.includes(`<meta property="og:title" content="${title}">`), "the preview title is the page title");
  for (const tag of ['property="og:title"', 'property="og:description"', 'name="twitter:card"', 'name="description"', 'name="theme-color"']) {
    assert.ok(template.includes(`<meta ${tag}`), `missing <meta ${tag}>`);
  }
  assert.ok(template.includes('<meta name="color-scheme" content="dark">'));
  assert.ok(!template.includes("prefers-color-scheme"), "one theme: the retail tracker is dark only and so is this one");
});

/* GitHub Pages shows it for any wrong address, at any depth: a relative one would break under /specs/. */
test("the page for a wrong address stands alone and links the main pages from the site's root", () => {
  assert.ok(STATIC_ASSETS.includes(MISSING_PAGE));
  const html = readFileSync(new URL(`../src/assets/${MISSING_PAGE}`, import.meta.url), "utf8");
  assert.doesNotMatch(html, /<script|\son[a-z]+=|@import|url\(/i);
  assert.ok(html.includes(`content="default-src 'none'; style-src 'unsafe-inline'; img-src 'self'; base-uri 'none'; form-action 'none'"`));
  assert.deepEqual([...html.matchAll(/<a href="([^"]*)"/g)].map(m => m[1]), ["/", ...ROLES.map(r => "/" + rolePath(r))]);
  assert.deepEqual([...html.matchAll(/<link [^>]*href="([^"]*)"/g)].map(m => m[1]), ["/" + ICON_ASSETS[0]]);
});

/* The site averages some outlets and leaves others out, so no preview may say it has them all. */
test("the share card and its alt text do not claim every tier list", () => {
  const card = readFileSync(new URL("../src/assets/og-card.html", import.meta.url), "utf8"), pages = readFileSync(new URL("../src/spec-page-template.html", import.meta.url), "utf8");
  for (const text of [card.slice(card.indexOf("<body>")), template, pages]) assert.doesNotMatch(text, /every WoW: Forever tier list/i);
  for (const page of [template, pages]) assert.ok(page.includes('<meta property="og:image:alt" content="Forever Spec Tracker: WoW: Forever tier lists, one consensus">'));
});

test("the template holds no Forever data of its own", () => {
  for (const word of ["Survival", "Retribution", "1.60.1", "2026-11"]) {
    assert.ok(!template.includes(word), `template.html mentions "${word}"; data belongs in data/`);
  }
  assert.throws(() => renderHtml("<p>no marker</p>", {}), /exactly once/);
});

/* 2026-12-08: robots.txt and sitemap.xml returned 404 on the live site. */
test("robots.txt points at the sitemap, and the sitemap gives the tracker its own address, dated by its newest read", () => {
  assert.equal(robotsTxt(), "User-agent: *\nAllow: /\n\nSitemap: https://forever.wowspectracker.com/sitemap.xml\n");
  const payload = buildPayload(loadData());
  assert.match(payload.latestSnapshot, /^\d{4}-\d{2}-\d{2}$/);
  const xml = sitemapXml(["index.html", "specs/a-b.html"], payload.latestSnapshot);
  assert.deepEqual([...xml.matchAll(/<loc>([^<]*)<\/loc>/g)].map(m => m[1]),
    ["https://forever.wowspectracker.com/", "https://forever.wowspectracker.com/specs/a-b.html"]);
  assert.equal(xml.split(`<lastmod>${payload.latestSnapshot}</lastmod>`).length - 1, 2, "every page is drawn from the same lists, so each carries the date");
  const undated = [sitemapXml(["index.html"], null), sitemapXml(["index.html"], "yesterday")];
  assert.ok(undated.every(x => !x.includes("lastmod")), "no date is better than a made-up one");
  /* test/spec-pages.test.mjs holds the sitemap to the pages a build really wrote. */
});
