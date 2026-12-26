/* The history of raid-log places (src/log-places.mjs): what is filed, what is refused, what a morning
   may change, and the one line a spec's page makes of it. Every place, day and change here is made
   up, so nothing depends on what Warcraft Logs or Blizzard printed. */
import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadData, ROOT } from "../src/load.mjs";
import { validateData } from "../src/validate.mjs";
import { mergeHolds } from "../src/merge-check.mjs";
import { buildPayload, renderHtml, SITE_URL } from "../src/build.mjs";
import { readSpecPageTemplate, renderSpecPage, renderSpecPages, specPagePlan } from "../src/render-spec-page.mjs";
import { filePlaces, fileRead, formatPlaces, LOG_DAYS, logChange, placesEntry } from "../src/log-places.mjs";
import { logsFixture } from "./fixtures/warcraftlogs.mjs";

const data = loadData();
const clone = structuredClone;
const addDays = (day, n) => new Date(Date.parse(day) + n * 864e5).toISOString().slice(0, 10);

/* ---------- filing ---------- */

const HALL = { id: "test-hall", zone: 9001, name: "Test Hall" }, KEEP = { id: "test-keep", zone: 9002, name: "Test Keep" }, VAULT = { id: "test-vault", zone: 9003, name: "Test Vault" };
/* A log file from each spec's medians, one per raid. null is a spec with no logs there. */
const logFile = (on, medians, raids = [HALL, KEEP]) => ({ read: { on, by: "a test" }, raids,
  medians: raids.flatMap((r, i) => Object.entries(medians).map(([spec, scores]) => ({ raid: r.id, spec, score: scores[i], parses: scores[i] === null ? 0 : 100 }))) });

test("a read is filed as each spec's place in its role, raid by raid, with no score and no tank", () => {
  const specs = [["one", "DPS"], ["two", "DPS"], ["three", "DPS"], ["four", "Healer"], ["five", "Healer"], ["six", "Tank"]].map(([id, role]) => ({ id, role }));
  const wcl = logFile("2099-01-01", { one: [50, null], two: [61.5, 40], three: [61.5, 45], four: [30, 70], five: [31, 60] });
  assert.deepEqual(placesEntry(wcl, specs), { on: "2099-01-01", raids: ["test-hall", "test-keep"],
    places: { one: [3, null], two: [1, 2], three: [1, 1], four: [2, 1], five: [1, 2] } });
});

const entry = (on, places = { "mage-frost-dps": [1, 1] }, raids = ["test-hall", "test-keep"]) => ({ on, raids, places });

test("reads are kept oldest first, one line each, and a second read on a day replaces the first", () => {
  const history = { _comment: "a note", reads: [entry("2099-01-01"), entry("2099-01-03")] };
  const added = filePlaces(history, entry("2099-01-02", { "mage-frost-dps": [null, 1] }));
  assert.deepEqual(added.reads.map(r => r.on), ["2099-01-01", "2099-01-02", "2099-01-03"]);
  assert.equal(added._comment, "a note");
  const again = filePlaces(added, entry("2099-01-02", { "mage-frost-dps": [1, null] }));
  assert.deepEqual(again.reads.map(r => r.places["mage-frost-dps"]), [[1, 1], [1, null], [1, 1]]);
  assert.equal(history.reads.length, 2, "the history given is left alone");
  const text = formatPlaces(added);
  assert.deepEqual(JSON.parse(text), added);
  assert.equal(text.split("\n").filter(l => l.includes('"on"')).length, 3);
  assert.ok(text.includes('    { "on": "2099-01-02", "raids": ["test-hall", "test-keep"], "places": { "mage-frost-dps": [null, 1] } },\n'), text);
});

test("the command files the read on file, says what it did, and changes nothing the second time", t => {
  const root = mkdtempSync(join(tmpdir(), "log-places-")), dir = join(root, "data"), at = name => join(dir, name + ".json");
  t.after(() => rmSync(root, { recursive: true, force: true }));
  for (const name of ["src", "data"]) cpSync(join(ROOT, name), join(root, name), { recursive: true });
  const wcl = logsFixture(data.specs), read = on => { wcl.read.on = on; writeFileSync(at("warcraftlogs"), JSON.stringify(wcl)); };
  const text = () => readFileSync(at("log-places"), "utf8"), run = () => fileRead(dir, "2099-01-01"), valid = () => validateData(loadData(dir));
  read("2026-12-01");
  rmSync(at("log-places"));
  assert.equal(loadData(dir).logPlaces, null);
  assert.deepEqual(valid(), [], "a missing file is no fault");
  assert.deepEqual(run(), { ok: true, text: "Filed the places of 2026-12-01. Days on file: 1, from 2026-12-01." });
  assert.deepEqual(JSON.parse(text()).reads, [placesEntry(wcl, data.specs)]);
  assert.deepEqual(valid(), []);
  const first = text();
  assert.deepEqual(run(), { ok: true, text: "The places of 2026-12-01 are already on file. Nothing changed." });
  assert.equal(text(), first);
  wcl.medians[1].score = 99;
  read("2026-12-01");
  assert.match(run().text, /^Replaced the places of 2026-12-01\. Days on file: 1,/);
  assert.notEqual(text(), first);
  read("2026-12-02");
  assert.match(run().text, /^Filed the places of 2026-12-02\. Days on file: 2, from 2026-12-01\./);
  assert.deepEqual(valid(), []);

  // The command itself, then what it refuses: an older read put back, one from the future, one with a row missing, a broken history.
  const two = text(), command = () => { const r = spawnSync(process.execPath, [join(root, "src", "log-places.mjs")], { encoding: "utf8" }); return [r.status, r.stdout]; };
  assert.deepEqual(command(), [0, "The places of 2026-12-02 are already on file. Nothing changed.\n"]);
  read("2026-12-01");
  assert.deepEqual(command(), [1, "Nothing filed.\n  - log-places.json already holds 2026-12-02, but warcraftlogs.json is the older read of 2026-12-01. Restore the two files together.\n"]);
  read("2099-01-02");
  assert.deepEqual(run(), { ok: false, text: "Nothing filed.\n  - warcraftlogs.json: read.on 2099-01-02 is in the future" });
  wcl.medians.pop();
  read("2026-12-03");
  assert.match(run().text, /^Nothing filed\.\n {2}- warcraftlogs\.json: test-keep has no row for /);
  assert.equal(text(), two);
  wcl.medians = logsFixture(data.specs).medians;
  read("2026-12-03");
  writeFileSync(at("log-places"), '{ "reads": {} }');
  assert.deepEqual(run(), { ok: false, text: "Nothing filed.\n  - log-places.json: reads must be a list, one entry per day the logs were read" });
  rmSync(at("warcraftlogs"));
  rmSync(at("log-places"));
  assert.deepEqual(run(), { ok: false, text: "Nothing filed.\n  - There is no warcraftlogs.json." });
});

/* ---------- validation ---------- */

/* Two older reads, one naming a raid and a spec that have since left, and the fixture's own. */
const filed = () => {
  const d = clone(data);
  d.warcraftlogs = logsFixture(d.specs);
  const old = { _comment: "made up", reads: [entry("2026-11-01", { "monk-windwalker-dps": [1], "mage-frost-dps": [null] }, ["an-older-raid"]), entry("2026-11-02", { "mage-frost-dps": [2, 1], "mage-fire-dps": [1, 2] })] };
  d.logPlaces = filePlaces(old, placesEntry(d.warcraftlogs, d.specs));
  return d;
};
const errorsOf = (d, opts) => validateData(d, opts).filter(e => /^(log-places|warcraftlogs)\.json/.test(e));

test("the history may be missing, and may name a raid or a spec that has since left", () => {
  const d = filed();
  assert.deepEqual(errorsOf(d), []);
  assert.deepEqual(errorsOf(d, { today: d.warcraftlogs.read.on }), [], "a read made today is not in the future");
  assert.deepEqual(errorsOf({ ...d, logPlaces: null }), []);
  assert.deepEqual(errorsOf({ ...d, logPlaces: undefined }), []);
  assert.deepEqual(errorsOf({ ...d, warcraftlogs: null }), [], "with no log file there is nothing to compare it with");
});

const old = d => d.logPlaces.reads[1], FIX = /Run node src\/log-places\.mjs and commit data\/log-places\.json with the read$/;
const refused = {
  "no list of reads": [d => { d.logPlaces.reads = {}; }, /reads must be a list/],
  "a date that does not exist": [d => { old(d).on = "2026-02-30"; }, /read 2026-02-30: on must be a real/],
  "a day listed twice": [d => { old(d).on = "2026-11-01"; }, /read 2026-11-01 is listed twice/],
  "the newest first": [d => { d.logPlaces.reads.splice(0, 2, d.logPlaces.reads[1], d.logPlaces.reads[0]); }, /read 2026-11-01 is listed after 2026-11-02: the oldest goes first/],
  "a score kept beside the places": [d => { old(d).scores = { "mage-frost-dps": [58.27, 41.1] }; }, /a read has a field that validate\.mjs does not list: scores/],
  "a score filed as a place": [d => { old(d).places["mage-frost-dps"] = [58, 1]; }, /mage-frost-dps needs a place for each raid, a whole number from 1 to 2/],
  "a place of 0": [d => { old(d).places["mage-frost-dps"] = [0, 1]; }, /mage-frost-dps needs a place/],
  "a place and a half": [d => { old(d).places["mage-frost-dps"] = [1.5, 1]; }, /mage-frost-dps needs a place/],
  "a place written as text": [d => { old(d).places["mage-frost-dps"] = ["1", 1]; }, /mage-frost-dps needs a place/],
  "a raid with no place given": [d => { old(d).places["mage-frost-dps"] = [1]; }, /mage-frost-dps needs a place/],
  "no places at all": [d => { delete old(d).places; }, /places must map each spec's id/],
  "no raids": [d => { old(d).raids = []; }, /raids must list each raid's id once/],
  "a raid listed twice": [d => { old(d).raids = ["test-hall", "test-hall"]; }, /raids must list each raid's id once/],
  "a raid by its name": [d => { old(d).raids[0] = "Test Hall"; }, /raids must list each raid's id once/],
  "a read whose places were not filed": [d => { d.logPlaces.reads.pop(); }, /the newest entry \(2026-11-02\) does not hold the places in warcraftlogs\.json \(read 2026-12-01\)/, FIX],
  "an empty history": [d => { d.logPlaces.reads = []; }, /the newest entry \(none\) does not hold/, FIX],
  "a log number corrected afterwards": [d => { d.warcraftlogs.medians[1].score = 99; }, /the newest entry \(2026-12-01\) does not hold/, FIX],
  "places newer than the log file": [d => { d.logPlaces.reads.push(entry("2026-12-02")); }, /the newest entry \(2026-12-02\) does not hold/, FIX]
};
for (const [name, [change, ...reasons]] of Object.entries(refused)) test(`refused: ${name}`, () => {
  const d = filed();
  change(d);
  const errors = errorsOf(d);
  assert.equal(errors.length, 1, errors.join("\n"));
  for (const reason of reasons) assert.match(errors[0], reason);
});

test("a read dated after today is refused, and a broken log file is reported once, as itself", () => {
  const d = filed();
  assert.ok(errorsOf(d, { today: "2026-11-01" }).includes("log-places.json: read 2026-11-02 is in the future"));
  d.warcraftlogs.medians.pop();
  assert.deepEqual(errorsOf(d).map(e => e.split(":")[0]), ["warcraftlogs.json"]);
});

/* ---------- what the morning run may change ---------- */

test("a morning may file today's places and nothing else in the history", () => {
  const today = "2099-01-03", before = { _comment: "made up", reads: [entry("2099-01-01"), entry("2099-01-02")] };
  const other = { "mage-frost-dps": [1, null] }, withToday = filePlaces(before, entry(today));
  const holds = (was, is) => mergeHolds({ base: { ...data, logPlaces: was }, head: { ...data, logPlaces: is }, files: [{ status: "M", path: "data/log-places.json" }], review: null, today })
    .filter(h => h.includes("log-places"));
  assert.deepEqual(holds(before, withToday), [], "added");
  assert.deepEqual(holds(withToday, filePlaces(before, entry(today, other))), [], "filed again");
  assert.deepEqual(holds(before, clone(before)), [], "no logs were read");
  assert.deepEqual(holds(withToday, clone(withToday)), [], "read the evening before, under today's date");
  const wrong = {
    "an old entry changed": filePlaces(withToday, entry("2099-01-01", other)),
    "an old entry deleted": { ...withToday, reads: withToday.reads.slice(1) },
    "an earlier day added": filePlaces(withToday, entry("2098-12-31")),
    "the order changed": { ...withToday, reads: [before.reads[1], before.reads[0], withToday.reads[2]] },
    "the note on top changed": { ...withToday, _comment: "other" },
    "the file emptied": { ...before, reads: [] },
    "the file gone": null
  };
  for (const [name, is] of Object.entries(wrong)) assert.deepEqual(holds(before, is), ["It changes data/log-places.json other than to file today's places."], name);
  assert.equal(holds(withToday, before).length, 1, "today's own places deleted");
});

test("the procedures the morning follows file the places and commit them", () => {
  const skill = name => readFileSync(join(ROOT, ".claude", "skills", name, "SKILL.md"), "utf8");
  const scheduled = skill("refresh-tiers").split("\n## Scheduled run")[1];
  assert.ok(scheduled.includes("`node src/log-places.mjs`") && scheduled.includes("`data/log-places.json` on the branch"));
  assert.ok(skill("watch-creators").includes("`data/log-places.json`"));
});

/* ---------- the line on a spec's page ---------- */

const OPENED = "2026-12-09"; // these made-up raids opened the day the real ones did
const template = readSpecPageTemplate();
const dps = data.specs.find(s => s.role === "DPS"), healer = data.specs.find(s => s.role === "Healer"), tank = data.specs.find(s => s.role === "Tank");
const hotfixes = (spec, changes) => ({ thread: { url: "https://example.com/t/1" }, days: changes.map(([date, direction], i) => ({
  date, post: 100 + i, version: 1, general: 0, scopes: [{ class: spec.class, lines: 1, ...(direction && { summary: "Made up.", direction, summaryVersion: 1, reach: { [spec.id]: direction } }) }] })) });
const P = buildPayload({ ...data, warcraftlogs: logsFixture(data.specs), logPlaces: null });
const unesc = s => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&");
const words = html => [...html.matchAll(/<p class="note" data-tuned>([\s\S]*?)<\/p>/g)].map(m => unesc(m[1].split(/<[^>]*>/).join(""))).join(" | ");
/* `changes` is [[day, direction]], `reads` is { day: [a place per raid] }, and the page's own logs are
   from the last of those days unless `on` names another. */
const facts = (spec, { changes, reads = {}, on = Object.keys(reads).sort().at(-1), raids = [HALL, KEEP] }) => ({
  hotfixes: hotfixes(spec, changes), opened: OPENED, warcraftlogs: logFile(on, { [spec.id]: raids.map(() => 50) }, raids),
  logPlaces: { reads: Object.keys(reads).sort().map(day => entry(day, { [spec.id]: reads[day] }, raids.map(r => r.id))) }
});
const show = (spec, change) => {
  const plan = specPagePlan(P), page = plan.find(p => p.spec.id === spec.id);
  return words(renderSpecPage({ ...page, spec: { ...page.spec, logChange: change } }, P, { template, siteUrl: SITE_URL, plan }));
};
const lineOn = (spec, made) => show(spec, logChange(spec, facts(spec, made)));

test("while the newest change is inside the two weeks of logs, the line says how many of the days are older", () => {
  const line = (on, direction = "up") => lineOn(dps, { on, changes: [["2026-12-22", direction]] });
  assert.equal(line("2026-12-25"), "Blizzard buffed this spec on Dec 22, 2026, so about 11 of the 14 days of logs here are from before that.");
  assert.match(line("2026-12-25", "down"), /^Blizzard nerfed this spec on Dec 22, 2026, so about 11 /);
  assert.match(line("2026-12-25", "mixed"), /^Blizzard changed this spec on Dec 22, 2026, so about 11 /);
  const all = "Blizzard buffed this spec on Dec 22, 2026, so all or nearly all of the logs here are from before that.";
  assert.equal(line("2026-12-20"), all, "logs last read before the change");
  assert.equal(line("2026-12-22"), all, "logs read that day");
  assert.match(line("2026-12-23"), /about 13 of the 14 days of logs here are from/);
  assert.match(line("2027-01-03"), /about 2 of the 14 days of logs here are from/);
  assert.match(line("2027-01-04"), /about 1 of the 14 days of logs here is from before that\.$/);
  assert.equal(line("2027-01-05"), "", "none of them are older, and no place is on file from before");
});

test("once every day of logs is from after the change, the line gives the places before and after it", () => {
  const reads = { "2026-12-14": [19, 18, 2], "2026-12-15": [20, 16, 3], "2026-12-28": [8, 8, 4], "2026-12-29": [7, 7, 3], "2027-01-05": [12, 1, 9] };
  const made = { changes: [["2026-12-15", "up"]], reads, raids: [HALL, KEEP, VAULT] };
  const said = "After Blizzard buffed this spec on Dec 15, 2026, its place by median damage went from 20th to 7th in Test Hall and from 16th to 7th in Test Keep, " +
    "and stayed 3rd in Test Vault (logs read Dec 15 and Dec 29). Other specs moved too, so this does not prove the change did it.";
  assert.match(lineOn(dps, { ...made, on: "2026-12-28" }), /^Blizzard buffed this spec .* about 1 of the 14 days of logs here is from/, "the day before");
  assert.equal(lineOn(dps, { ...made, on: "2026-12-29" }), said, "the first day");
  assert.equal(lineOn(dps, made), said, "and it stays the answer: what came later is in the table");
  assert.match(lineOn(healer, made), /its place by median healing went from/);
  assert.match(lineOn(dps, { ...made, changes: [["2026-12-15", "down"]] }), /^After Blizzard nerfed this spec on Dec 15, 2026,/);
  assert.match(lineOn(dps, { ...made, changes: [["2026-12-15", "mixed"]] }), /^After Blizzard changed this spec on Dec 15, 2026,/);
  /* The other pair of days the audit worked out: a change on December 22 is clear on January 5. */
  assert.match(lineOn(dps, { changes: [["2026-12-22", "up"]], reads: { "2026-12-22": [9, 9], "2027-01-05": [8, 10] } }),
    /on Dec 22, 2026, .* from 9th to 8th in Test Hall and from 9th to 10th in Test Keep \(logs read Dec 22 and Jan 5\)\./);
  const { "2026-12-15": _day, "2026-12-29": _missed, ...others } = reads;
  assert.match(lineOn(dps, { ...made, reads: others }), /from 19th to 12th .*\(logs read Dec 14 and Jan 5\)/, "without those two reads, the nearest ones outside the window");
});

test("the line leaves out a raid with no place on one side, and is not there with nothing to compare", () => {
  const changes = [["2026-12-15", "up"]], line = (before, after, more) => lineOn(dps, { changes, reads: { "2026-12-15": before, "2026-12-29": after }, ...more });
  assert.match(line([4, null], [2, 5]), /damage went from 4th to 2nd in Test Hall \(logs/);
  assert.match(line([4, 6], [null, 5]), /damage went from 6th to 5th in Test Keep \(logs/);
  assert.equal(line([4, null], [null, 5]), "");
  assert.equal(lineOn(dps, { changes, reads: { "2026-12-16": [4, 4], "2026-12-29": [2, 2] } }), "", "no read from before the change");
  assert.equal(lineOn(dps, { changes, reads: { "2026-12-09": [4, 4], "2026-12-29": [2, 2] } }), "", "the only one is from the day the raids opened");
  /* A raid is found by its id, wherever it stood that day. One that joined later has no place before. */
  const made = facts(dps, { changes, reads: { "2026-12-15": [4, 6], "2026-12-29": [2, 5] }, raids: [HALL, KEEP] });
  made.logPlaces.reads[0] = entry("2026-12-15", { [dps.id]: [6, 9, 4] }, ["test-keep", "a-raid-that-left", "test-hall"]);
  made.warcraftlogs.raids.push(VAULT);
  assert.match(show(dps, logChange(dps, made)), /damage went from 4th to 2nd in Test Hall and from 6th to 5th in Test Keep \(logs/);
  made.logPlaces = null;
  assert.equal(show(dps, logChange(dps, made)), "", "no history on file");
});

test("places are said the way a reader would: ordinals, and a spec that did not move", () => {
  const changes = [["2026-12-15", "up"]], line = (before, after) => lineOn(dps, { changes, raids: [HALL, KEEP, VAULT], reads: { "2026-12-15": before, "2026-12-29": after } });
  assert.match(line([1, 2, 3], [4, 11, 12]), /from 1st to 4th in .* from 2nd to 11th in .* from 3rd to 12th in/);
  assert.match(line([13, 21, 22], [20, 23, 24]), /from 13th to 20th in .* from 21st to 23rd in .* from 22nd to 24th in/);
  assert.match(line([5, 3, 4], [5, 2, 3]), /damage went from 3rd to 2nd in Test Keep and from 4th to 3rd in Test Vault, and stayed 5th in Test Hall \(/);
  assert.match(line([5, 3, 4], [4, 3, 4]), /damage went from 5th to 4th in Test Hall, and stayed 3rd in Test Keep and 4th in Test Vault \(/);
  assert.match(line([16, 20, 20], [20, 20, 20]), /damage went from 16th to 20th in Test Hall, and stayed 20th in Test Keep and Test Vault \(/);
  assert.match(line([20, 20, 20], [20, 20, 20]), /damage stayed 20th in Test Hall, Test Keep and Test Vault \(logs read Dec 15 and Dec 29\)\. A place also depends on how other specs do, so this does not prove the change did nothing\.$/);
  assert.match(lineOn(dps, { changes: [["2026-12-15", "up"], ["2026-12-22", "up"]], reads: { "2026-12-15": [2, 2], "2027-01-05": [2, 2] } }), /does not prove the changes did nothing\.$/);
});

test("a comparison never crosses a second change without naming it", () => {
  const reads = days => Object.fromEntries(days.map((day, i) => [day, [10 - i, 20 - i]]));
  const line = (changes, days) => lineOn(dps, { changes, reads: reads(days) });
  /* Buffed on the 15th, nerfed on the 22nd. The read of the 22nd is half of each, so the only clean
     read before is from before both, and what followed belongs to both. */
  const both = [["2026-12-15", "up"], ["2026-12-22", "down"]];
  assert.equal(line(both, ["2026-12-15", "2026-12-22", "2027-01-05"]),
    "After Blizzard buffed this spec on Dec 15 and nerfed it on Dec 22, 2026, its place by median damage went from 10th to 8th in Test Hall and from 20th to 18th in Test Keep " +
    "(logs read Dec 15 and Jan 5). Other specs moved too, so this does not prove the changes did it.");
  assert.match(line(both, ["2026-12-15", "2026-12-22", "2026-12-25"]), /^Blizzard nerfed this spec on Dec 22, 2026, so about 11 of/, "inside the two weeks, the newest one is enough");
  assert.equal(line(both, ["2026-12-22", "2027-01-05"]), "", "with no read from before both, there is nothing clean to compare");
  assert.match(line([["2026-12-15", "up"], ["2026-12-22", "up"]], ["2026-12-15", "2027-01-05"]), /^After Blizzard buffed this spec on Dec 15 and again on Dec 22, 2026, its/);
  assert.match(line([["2026-12-15", "up"], ["2026-12-22", "up"], ["2026-12-29", "mixed"]], ["2026-12-15", "2027-01-12"]),
    /^After Blizzard buffed this spec on Dec 15, again on Dec 22 and changed it on Dec 29, 2026, its .*\(logs read Dec 15 and Jan 12\)/);
  /* Two weeks apart, a read on the day of the second is all from after the first. */
  const apart = [["2026-12-15", "up"], ["2026-12-29", "down"]];
  assert.match(line(apart, ["2026-12-15", "2026-12-29", "2027-01-12"]), /^After Blizzard nerfed this spec on Dec 29, 2026, its .*\(logs read Dec 29 and Jan 12\)/);
  assert.match(line(apart, ["2026-12-15", "2026-12-28", "2027-01-12"]), /^After Blizzard buffed this spec on Dec 15 and nerfed it on Dec 29, 2026, its .*\(logs read Dec 15 and Jan 12\)/, "a day short of that");
});

/* The hotfix job files a post's classes before anyone has read it. It may turn out to be a bug fix, or
   about another spec of the class. */
test("a post nobody has read yet is never named, and no places are compared across it", () => {
  const read = ["2026-12-29", "up"], reads = { "2026-12-29": [9, 9], "2027-01-12": [7, 8], "2027-01-19": [1, 1] };
  const line = (...changes) => lineOn(dps, { changes, reads }), unread = day => [day, null], said = line(read);
  assert.match(said, /^After Blizzard buffed this spec on Dec 29, 2026, its .*\(logs read Dec 29 and Jan 12\)/);
  assert.equal(line(unread("2027-01-18")), "", "it is all there is");
  for (const day of ["2026-12-16", "2026-12-28", "2026-12-30", "2027-01-11"]) assert.equal(line(read, unread(day)), "", day + " may be why the place moved");
  // As old in both reads, or in neither: a read counts as from before a change dated the same day.
  for (const day of ["2026-12-15", "2027-01-12", "2027-01-18"]) assert.equal(line(read, unread(day)), said, day);
  assert.match(lineOn(dps, { changes: [read, unread("2027-01-05")], on: "2027-01-08" }), /^Blizzard buffed this spec on Dec 29, 2026, so about 4 of/, "the change before it keeps its own line");
  assert.match(line(read, unread("2026-12-29")), /^After Blizzard changed this spec on Dec 29, 2026, its /, "two posts that day, and one of them was a buff");
});

test("changes on both sides of New Year each keep their own year", () => {
  const line = (...changes) => lineOn(dps, { changes, reads: { "2026-12-15": [9, 9], "2027-01-26": [7, 8] } });
  assert.match(line(["2026-12-29", "up"], ["2027-01-05", "down"]), /^After Blizzard buffed this spec on Dec 29, 2026 and nerfed it on Jan 5, 2027, its /);
  assert.match(line(["2026-12-22", "up"], ["2026-12-29", "up"], ["2027-01-05", "down"]), /^After Blizzard buffed this spec on Dec 22, again on Dec 29, 2026 and nerfed it on Jan 5, 2027, its /);
  assert.match(line(["2026-12-29", "up"], ["2027-01-05", "up"], ["2027-01-12", "down"]), /^After Blizzard buffed this spec on Dec 29, 2026, again on Jan 5 and nerfed it on Jan 12, 2027, its /);
});

test("a change that is not tuning, or came before the raids, is not one the logs can speak of", () => {
  const reads = { "2026-12-10": [5, 5], "2026-12-15": [5, 5], "2026-12-29": [3, 3] };
  const line = (changes, on) => lineOn(dps, { changes, reads, ...(on && { on }) });
  for (const quiet of ["fix", "leveling"]) assert.equal(line([["2026-12-15", quiet]]), "", quiet);
  assert.match(line([["2026-12-15", "up"], ["2026-12-18", "fix"]]), /^After Blizzard buffed this spec on Dec 15, 2026,/, "a later fix changes nothing");
  for (const early of ["2026-12-08", OPENED]) assert.equal(line([[early, "up"]], "2026-12-12"), "", "no raid log is older than " + early);
  assert.match(line([["2026-12-08", "down"], ["2026-12-15", "up"]]), /^After Blizzard buffed this spec on Dec 15, 2026,/, "nor does one before the raids muddy what follows");
  assert.equal(line([]), "", "a spec nobody touched");
  assert.equal(logChange(tank, { ...facts(dps, { changes: [], reads }), hotfixes: hotfixes(tank, [["2026-12-22", "up"]]) }), null, "tanks have no logs here");
  const none = facts(dps, { changes: [["2026-12-22", "up"]], on: "2026-12-25" });
  for (const m of none.warcraftlogs.medians) Object.assign(m, { score: null, parses: 0 });
  assert.equal(logChange(dps, none), null, "nor has a spec nobody logged");
});

test("any schedule of changes and reads: the days compared are clean of every change the line does not name", () => {
  let seed = 11, compared = 0;
  const next = n => (seed = seed * 16807 % 2147483647) % n;
  const later = (day, other) => (Date.parse(other) - Date.parse(day)) / 864e5;
  for (let run = 0; run < 400; run++) {
    const days = (count, span) => [...new Set(Array.from({ length: count }, () => addDays(OPENED, next(span) - 3)))].sort();
    // null is a post nobody has read yet.
    const changes = days(1 + next(5), 60).map(day => [day, ["up", "down", "mixed", null][next(4)]]), readDays = days(2 + next(40), 90);
    const made = facts(dps, { changes, reads: Object.fromEntries(readDays.map(day => [day, [1 + next(20), 1 + next(20)]])) });
    const said = logChange(dps, made), counted = changes.filter(([day]) => day > OPENED), on = readDays.at(-1), what = JSON.stringify({ changes, readDays, said });
    if (!said) continue;
    const known = counted.filter(([, direction]) => direction).map(([day]) => day), named = said.changes.map(c => c.date);
    assert.equal(named.at(-1), known.at(-1), "the newest change somebody has read is always named: " + what);
    assert.ok(named.every(day => known.includes(day)), "a post nobody has read never is: " + what);
    if (said.older) { assert.ok(later(known.at(-1), on) < LOG_DAYS, what); continue; }
    compared++;
    assert.ok(readDays.includes(said.before) && readDays.includes(said.after) && said.before > OPENED, what);
    for (const day of named) assert.ok(day >= said.before && later(day, said.after) >= LOG_DAYS, "both reads are clean of it: " + what);
    for (const [day] of counted.filter(([day]) => !named.includes(day))) assert.ok(later(day, said.before) >= LOG_DAYS || day >= said.after, "one left out is as old in both, or in neither: " + what);
  }
  assert.ok(compared > 50, `only ${compared} schedules led to a comparison`);
});

test("the line sits under the log table of its own page, and says places only", () => {
  const wcl = logsFixture(data.specs), spec = wcl.medians[1].spec, row = data.specs.find(s => s.id === spec);
  const bad = 'Hall <img src=x onerror="alert(1)">';
  wcl.read.on = "2026-12-29";
  wcl.raids[0].name = bad;
  const then = placesEntry(wcl, data.specs);
  const logPlaces = { reads: [{ ...then, on: "2026-12-15", places: { ...then.places, [spec]: [1, 1] } }, { ...then, places: { ...then.places, [spec]: [2, 1] } }] };
  /* The change from before the raids is not named, and does not spoil the read of December 15. The post
     of the 30th names the whole class, and nobody has read it. */
  const sources = { ...data.sources, raids: { ...data.sources.raids, unlock: OPENED } };
  const payload = buildPayload({ ...data, sources, warcraftlogs: wcl, logPlaces, hotfixes: hotfixes(row, [["2026-12-08", "up"], ["2026-12-15", "down"], ["2026-12-30", null]]) });
  const pages = renderSpecPages(payload, { siteUrl: SITE_URL }), own = specPagePlan(payload).find(p => p.spec.id === spec).name;
  assert.deepEqual(pages.filter(p => p.html.includes("data-tuned")).map(p => p.name), [own], "one spec is known to be tuned");
  const { html } = pages.find(p => p.name === own);
  assert.match(html, /<\/table>\n<p class="note" data-tuned>After Blizzard nerfed this spec on <time datetime="2026-12-15">Dec 15, 2026<\/time>, .*\(logs read <time datetime="2026-12-15">Dec 15<\/time> and <time datetime="2026-12-29">Dec 29<\/time>\)\..*<\/p>\n<p class="note">Rank compares/);
  assert.ok(!html.includes("<img src=x") && words(html).includes(`from 1st to 2nd in ${bad}, and stayed 1st in Test Keep`));
  assert.doesNotMatch(words(html).replace(bad, ""), /\d\.\d|\/100|better|worse|stronger|weaker|\b[SABCDF]\+?\b/, "no score, letter or verdict");
});

test("the history changes no letter, score or rank, and the tracker page does not carry it", () => {
  const wcl = logsFixture(data.specs), tracker = readFileSync(new URL("../src/template.html", import.meta.url), "utf8");
  wcl.read.on = "2026-12-29";
  const long = { reads: Array.from({ length: 300 }, (_, i) => ({ ...placesEntry(wcl, data.specs), on: addDays("2026-12-29", i - 299) })) };
  const made = { ...data, warcraftlogs: wcl, hotfixes: hotfixes(dps, [["2026-12-15", "up"]]) };
  const [without, with_] = [null, long].map(logPlaces => buildPayload({ ...made, logPlaces }));
  assert.ok(with_.specs.find(s => s.id === dps.id).logChange, "the spec's own page has a comparison to print");
  const strip = p => ({ ...p, specs: p.specs.map(({ logChange: _own, ...rest }) => rest) });
  assert.deepEqual(strip(with_), strip(without));
  assert.equal(renderHtml(tracker, with_), renderHtml(tracker, without));
  assert.ok(!renderHtml(tracker, with_).includes("logChange"));
});
