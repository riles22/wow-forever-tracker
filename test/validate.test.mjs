import test from "node:test";
import assert from "node:assert/strict";
import { loadData } from "../src/load.mjs";
import { validateData, specId, READ_BY_MAX, READ_NOTE_MAX } from "../src/validate.mjs";
import { creatorFixture } from "./fixtures/creators.mjs";
import { logsFixture } from "./fixtures/warcraftlogs.mjs";

const fresh = () => structuredClone(loadData());
const errorsOf = (data, opts) => validateData(data, opts);
const has = (errors, re) => assert.ok(errors.some(e => re.test(e)), `expected an error matching ${re}, got:\n${errors.join("\n")}`);

test("the committed data validates clean", () => {
  assert.deepEqual(errorsOf(fresh()), []);
});

test("a second id on the same outlet cannot give it a second vote", () => {
  const d = fresh();
  const duplicate = structuredClone(d.sources.sources[0]);
  duplicate.id += "-extra";
  duplicate.host = duplicate.host.replace(/^www\./, "");
  for (const p of duplicate.pages) p.url = p.url.replace("://www.", "://");
  d.sources.sources.push(duplicate);
  has(errorsOf(d), /duplicates outlet host/);
});

test("older movement receipts cannot silently erase, duplicate or misattribute a rating", () => {
  const d = fresh();
  const read = d.reads.find(r => r.ratings.length);
  delete read.ratings[0].tier;
  read.ratings.push({ ...read.ratings[1], spec: "  " + read.ratings[1].spec.toUpperCase() });
  read.pages.pop();
  const errors = errorsOf(d);
  has(errors, /needs an explicit tier or null/);
  has(errors, /invalid or duplicate rating/);
});

test("source identity checks include the patch attribution and the full origin", () => {
  const d = fresh();
  d.sources.patch.readFrom = "unregistered";
  const page = d.sources.sources[0].pages[0];
  page.url = page.url.replace("https://", "https://user@");
  const errors = errorsOf(d);
  has(errors, /patch\.readFrom/);
  has(errors, /credentials or a custom port/);
});

test("validation uses the same whitespace and case rules as refreshes for aliases", () => {
  const d = fresh();
  const balance = d.specs.find(s => s.id === "druid-balance-dps");
  balance.aliases = ["  feral   COMBAT  "];
  has(errorsOf(d), /also matches/);
  balance.aliases = [null];
  has(errorsOf(d), /aliases must be a list of names/);
});

test("a shared letter has one value and all consensus thresholds are numeric", () => {
  const d = fresh();
  d.scales.scales.wowhead.values.A = 74;
  d.scales.consensus.bands[0].min = "93.75";
  const errors = errorsOf(d);
  has(errors, /same value at every outlet/);
  has(errors, /numeric min/);
});

test("specId builds the roster id from class, spec and role", () => {
  assert.equal(specId("Hunter", "Beast Mastery", "DPS"), "hunter-beast-mastery-dps");
  assert.equal(specId("Druid", "Feral", "Tank"), "druid-feral-tank");
});

test("a letter outside the outlet's scale is refused", () => {
  const d = fresh();
  d.specs[0].ratings.mobalytics = "E";
  has(errorsOf(d), /tier "E" is not in scale "mobalytics"/);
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

test("a read's note on a page is ours and short, so a page's own text cannot be filed as one", () => {
  const noteErrors = note => { const d = fresh(); d.reads.at(-1).pages[0].note = note; return errorsOf(d).filter(e => /the note on/.test(e)); };
  for (const fine of [undefined, null, "", "x".repeat(READ_NOTE_MAX)]) assert.deepEqual(noteErrors(fine), []);
  for (const bad of ["x".repeat(READ_NOTE_MAX + 1), 7, ["a list"]]) assert.equal(noteErrors(bad).length, 1);
});

test("who read the pages is short too, with room for the two halves of a raid day", () => {
  const d = fresh();
  for (const [held, key] of [[d.reads.at(-1), "readBy"], [d.warcraftlogs.read, "by"]]) {
    const errors = by => { held[key] = by; return errorsOf(d).filter(e => e.startsWith("reads/") === (key === "readBy") && e.endsWith(`must be a text of ${READ_BY_MAX} characters or fewer`)); };
    for (const fine of [undefined, "x".repeat(134) + " / " + "y".repeat(96), "x".repeat(READ_BY_MAX)]) assert.deepEqual(errors(fine), []);
    for (const bad of ["x".repeat(READ_BY_MAX + 1), ["a list"]]) assert.equal(errors(bad).length, 1);
  }
});

/* Raw text under a name nothing reads would be on GitHub and in no review (audit 2026-12-25). */
test("a field that is not listed is refused, wherever a morning's files could hold one", () => {
  const d = fresh(), read = d.reads.at(-1), day = `reads/${read.readOn}`;
  read.patch = { label: "Fixture", readFrom: "wowhead" };
  const { discord } = d, made = d.creators = creatorFixture(d.specs), logs = d.warcraftlogs = logsFixture(d.specs);
  const places = d.logPlaces = { _comment: "Fixture", reads: [{ on: "2026-12-01", raids: ["test-hall"], places: {} }] };
  const unlisted = () => errorsOf(d).filter(e => e.includes("does not list"));
  assert.deepEqual(unlisted(), []);
  for (const [label, held] of [
    ["discord.json", discord], ["discord.json: scan", discord.scan], ["discord.json: a server", discord.servers.at(-1)],
    ["discord.json: an expert", discord.experts.at(-1)], ["discord.json: an expert's mark", discord.experts.at(-1).mark],
    ["discord.json: a note", discord.notes.at(-1)], ["discord.json: a bug", discord.bugs.at(-1)],
    ["creators.json", made], ["creators.json: watch", made.watch], ["creators.json: a creator", made.creators.at(-1)],
    ["creators.json: a take", made.takes.at(-1)], ["creators.json: a video record", made.seen.at(-1)],
    ["warcraftlogs.json", logs], ["warcraftlogs.json: read", logs.read], ["warcraftlogs.json: a raid", logs.raids.at(-1)],
    ["warcraftlogs.json: a row", logs.medians.at(-1)], ["log-places.json", places], ["log-places.json: a read", places.reads.at(-1)],
    [day, read], [`${day}: patch`, read.patch], [`${day}: a page`, read.pages.at(-1)], [`${day}: a rating`, read.ratings.at(-1)]
  ]) {
    held.raw = "Fixture";
    assert.deepEqual(unlisted(), [`${label} has a field that validate.mjs does not list: raw`]);
    delete held.raw;
  }
  d.logPlaces = null;
  assert.deepEqual(unlisted(), [], "a missing file is fine");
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
  /* Only the floor may be shared: D and F at 0 pass, two letters at 25 do not. */
  const tie = fresh();
  assert.equal(tie.scales.scales.icyveins.values.F, 0);
  assert.deepEqual(errorsOf(tie).filter(e => /fall from best to worst/.test(e)), []);
  tie.scales.scales.icyveins.values.D = 25;
  has(errorsOf(tie), /"C" then "D"/);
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

/* ---------- Warcraft Logs (made-up numbers: test/fixtures/warcraftlogs.mjs) ---------- */

// The places filed beside a read have tests of their own (test/log-places.test.mjs).
const withLogs = () => { const d = fresh(); d.warcraftlogs = logsFixture(d.specs); d.logPlaces = null; return d; };
const logErrors = (d, opts) => errorsOf(d, opts).filter(e => e.startsWith("warcraftlogs.json"));

test("warcraftlogs is optional, and a complete read with a spec that has no parses validates clean", () => {
  const without = fresh();
  without.warcraftlogs = null;
  assert.deepEqual(errorsOf(without), []);
  /* The live data with no clock, and the clock only on the lane under test, set to the
     fixture's own read day. Pinned to a fixed day over the live data, this failed the
     morning any committed date passed it (2026-12-11), and deploy.yml and hotfixes.yml
     both run the tests. */
  const d = withLogs();
  assert.deepEqual(errorsOf(d), []);
  assert.deepEqual(logErrors(d, { today: d.warcraftlogs.read.on }), [], "a read dated today is not in the future");
});

test("warcraftlogs: a tank row, an unknown spec or raid, a duplicate and a missing row are each refused", () => {
  const d = withLogs();
  const tank = d.specs.find(s => s.role === "Tank");
  d.warcraftlogs.medians.push({ raid: "test-hall", spec: tank.id, score: 50, parses: 10 });
  d.warcraftlogs.medians.push({ raid: "test-hall", spec: "druid-moonkin-dps", score: 50, parses: 10 });
  d.warcraftlogs.medians.push({ raid: "test-attic", spec: d.warcraftlogs.medians[0].spec, score: 50, parses: 10 });
  d.warcraftlogs.medians.push(structuredClone(d.warcraftlogs.medians[1]));
  const gone = d.warcraftlogs.medians.splice(2, 1)[0];
  const errors = logErrors(d);
  has(errors, new RegExp(`${tank.id}: Tank specs carry no log numbers`));
  has(errors, /druid-moonkin-dps: spec is not in the roster/);
  has(errors, /raid "test-attic" is not in raids/);
  has(errors, new RegExp(`test-hall ${d.warcraftlogs.medians[1].spec} is listed twice`));
  has(errors, new RegExp(`test-hall has no row for ${gone.spec}`));
});

test("warcraftlogs: scores and parse counts are WCL's numbers as printed, and no parses means no score", () => {
  const d = withLogs();
  const [a, b, c, e] = d.warcraftlogs.medians;
  a.score = 250;
  b.score = "61.2";
  c.parses = 12.5;
  e.parses = 0;
  const errors = logErrors(d);
  has(errors, new RegExp(`${a.spec}: score must be WCL's number as printed`));
  has(errors, new RegExp(`${b.spec}: score must be WCL's number as printed`));
  has(errors, new RegExp(`${c.spec}: parses must be WCL's parse count`));
  has(errors, new RegExp(`${e.spec}: a spec with no parses has score null`));
  const d2 = withLogs();
  d2.warcraftlogs.medians[0].score = null;
  has(logErrors(d2), /score must be WCL's number as printed/);
});

test("warcraftlogs: the read date is real and not in the future, the reader is named, and raids are unique", () => {
  const d = withLogs();
  has(logErrors(d, { today: "2026-11-30" }), /read\.on 2026-12-01 is in the future/);
  assert.deepEqual(logErrors(d), [], "without a clock nothing reads one");
  d.warcraftlogs.read = { on: "2026-02-30", by: " " };
  d.warcraftlogs.raids.push({ id: "test-hall", zone: 9002, name: "" });
  d.warcraftlogs.raids.push({ id: "Bad Id", zone: 1, name: "x" });
  const errors = logErrors(d);
  has(errors, /read\.on must be a real/);
  has(errors, /read\.by must say who read/);
  has(errors, /raid "test-hall" is listed twice/);
  has(errors, /zone 9002 is listed twice/);
  has(errors, /needs its name/);
  has(errors, /raid id "Bad Id" must be lowercase/);
});

/* Readers see these words in the footer, so they say why and not who decided it. */
test("the footer's words about the lists carry no notes to ourselves", () => {
  const { sources } = loadData();
  for (const s of [...sources.sources.map(x => ({ name: x.name, text: x.notes })), ...sources.notListed.map(x => ({ name: x.name, text: x.reason }))])
    assert.doesNotMatch(s.text ?? "", /owner decision|\bv1\b|\d{4}-\d{2}-\d{2}/i, s.name);
});

test("every notListed entry carries a reason and a date", () => {
  const d = fresh();
  d.sources.notListed.push({ name: "x", reason: "" , asOf: "soon" });
  const errors = errorsOf(d);
  has(errors, /needs a name and a reason/);
  has(errors, /needs an asOf date/);
});

test("the hand-written fields of December 15: a pre-raid mark, a post's settled date, a leveling label", () => {
  const d = fresh();
  d.sources.sources[0].pages[0].preRaidChange = "2026-02-30";
  d.hotfixes.dates = { 2: "soon" };
  has(errorsOf(d), /preRaidChange must be null or a real/);
  /* A post-raid review counts only from the unlock on, and only up to the day we read it. */
  const page = d.sources.sources[0].pages[0], reviewed = day => { page.raidReviewed = day; return errorsOf(d); };
  has(reviewed("2026-02-30"), /raidReviewed must be null or a real/);
  has(reviewed("2026-12-08"), /raidReviewed 2026-12-08 must be on or after the raid unlock/);
  has(reviewed("2099-01-01"), /raidReviewed 2099-01-01 is after the day the page was read/);
  assert.deepEqual(reviewed(page.snapshot).filter(e => /raidReviewed/.test(e)), []);
  has(errorsOf(d), /dates maps a post number/);
  const ok = fresh();
  ok.hotfixes.dates = { 2: "2026-11-01", 3: null };
  const day = ok.hotfixes.days[0];
  day.scopes = [{ class: "Mage", lines: 1, summary: "Lower ranks only.", direction: "leveling", summaryVersion: day.version }];
  assert.deepEqual(errorsOf(ok), []);
  day.scopes[0].direction = "sideways";
  has(errorsOf(ok), /direction/);
});
