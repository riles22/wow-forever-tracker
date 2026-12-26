import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { loadData } from "../src/load.mjs";
import { validateData, NOTE_MAX } from "../src/validate.mjs";
import { buildPayload } from "../src/build.mjs";

/* A fixture lane, so these tests do not depend on what the last scan happened to find. */
const lane = () => ({
  scan: { through: "2026-12-05" },
  servers: [
    { name: "Test Warriors", classes: ["Warrior"], counts: ["Theorycrafter"] },
    { name: "Test Druids", classes: ["Druid"], counts: [] }
  ],
  experts: [
    { id: "exa", name: "Exa", class: "Warrior", mark: { server: "Test Warriors", role: "Theorycrafter", verifiedDate: "2026-12-05" } },
    { id: "fury-only", name: "Furia", class: "Warrior", specs: ["warrior-fury-dps"], mark: { server: "Test Warriors", role: "Theorycrafter", verifiedDate: "2026-12-05" } }
  ],
  notes: [
    { id: "exa-arms-1", spec: "warrior-arms-dps", expert: "exa", date: "2026-12-01", channel: "#forever-arms", text: "An older read of Arms, kept for the record.", supersededBy: "exa-arms-2" },
    { id: "exa-arms-2", spec: "warrior-arms-dps", expert: "exa", date: "2026-12-04", channel: "#forever-arms", text: "Arms is held back by rage income before raid gear." },
    { id: "furia-fury-1", spec: "warrior-fury-dps", expert: "fury-only", date: "2026-12-03", channel: "#forever-fury", text: "Fury scales well with weapon upgrades." }
  ],
  bugs: [
    { id: "war-charge", class: "Warrior", title: "Charge sometimes fails to generate rage", reported: "2026-12-02", server: "Test Warriors", channel: "#forever-mechanics", status: "open" },
    { id: "arms-ms", spec: "warrior-arms-dps", title: "Mortal Strike tooltip understates damage", reported: "2026-12-03", server: "Test Warriors", channel: "#forever-arms", expert: "exa", status: "open" },
    { id: "arms-old", spec: "warrior-arms-dps", title: "Overpower could be dodged, fixed since", reported: "2026-12-04", server: "Test Warriors", channel: "#forever-arms", status: "fixed", fixed: "2026-12-05", fixedNote: "Blizzard hotfix notes" }
  ]
});
const fresh = () => ({ ...structuredClone(loadData()), discord: lane() });
/* Only this lane's errors: the clock is pinned for the fixture's dates, and the committed
   hotfix days, list reads and creator approvals all move past it. Unfiltered, the first
   hotfix day after 2026-12-07 would have failed the nightly Action's own `npm test`. */
const errorsOf = d => validateData(d, { today: "2026-12-07" }).filter(e => e.startsWith("discord.json"));
const has = (errors, re) => assert.ok(errors.some(e => re.test(e)), `expected an error matching ${re}, got:\n${errors.join("\n")}`);

test("the committed Discord file and the fixture both validate clean", () => {
  assert.deepEqual(validateData(loadData()), []);
  assert.deepEqual(errorsOf(fresh()), []);
});

test("a note's author must be a registered expert", () => {
  const d = fresh();
  d.discord.notes[1].expert = "some-player";
  has(errorsOf(d), /"some-player" is not a registered expert/);
});

test("an expert needs a role their server counts, on a server for their class", () => {
  let d = fresh();
  d.discord.experts[0].mark.role = "Member";
  has(errorsOf(d), /role "Member" is not on Test Warriors's counts list/);
  d = fresh();
  d.discord.experts[0].mark.server = "Test Druids";
  has(errorsOf(d), /Test Druids is not a Warrior server/);
  d = fresh();
  d.discord.experts[0].mark.server = "Somewhere Else";
  has(errorsOf(d), /not a registered server/);
});

test("a note stays inside its author's class and spec scope", () => {
  let d = fresh();
  d.discord.notes[1].spec = "druid-feral-dps";
  has(errorsOf(d), /Exa is marked for Warrior, not Druid/);
  d = fresh();
  d.discord.notes[2].spec = "warrior-arms-dps";
  has(errorsOf(d), /warrior-arms-dps is outside Furia's specs/);
});

test("a class-wide note reaches every spec of the class, and only from an unscoped expert", () => {
  let d = fresh();
  d.discord.notes.push({ id: "exa-war-1", class: "Warrior", expert: "exa", date: "2026-12-05", channel: "#forever-chat", text: "Every warrior spec wants hit rating first." });
  assert.deepEqual(errorsOf(d), []);
  const p = buildPayload(d);
  for (const id of ["warrior-arms-dps", "warrior-fury-dps", "warrior-protection-tank"]) {
    const n = p.specs.find(s => s.id === id).notes[0];
    assert.deepEqual([n.text, n.classWide], ["Every warrior spec wants hit rating first.", true], id);
  }
  assert.deepEqual(p.specs.find(s => s.id === "druid-feral-dps").notes, []);
  d.discord.notes.at(-1).expert = "fury-only";
  has(errorsOf(d), /class-wide note is outside their scope/);
  d = fresh();
  d.discord.notes[1].class = "Warrior";
  has(errorsOf(d), /exactly one of spec/);
});

test("a note is a distillation: capped in length, dated, never from the future", () => {
  let d = fresh();
  d.discord.notes[1].text = "x".repeat(NOTE_MAX + 1);
  has(errorsOf(d), /distill it to/);
  d = fresh();
  d.discord.notes[1].date = "2026-12-08";
  has(errorsOf(d), /is in the future/);
  d = fresh();
  d.discord.notes[1].channel = "forever-arms";
  has(errorsOf(d), /channel must look like/);
});

test("supersession stays within one author and one spec, and points forward", () => {
  let d = fresh();
  d.discord.notes[0].supersededBy = "furia-fury-1";
  has(errorsOf(d), /same author's note on the same spec/);
  d = fresh();
  d.discord.notes[0].date = "2026-12-05";
  has(errorsOf(d), /superseded by an older note/);
  d = fresh();
  d.discord.notes[0].supersededBy = "nothing";
  has(errorsOf(d), /which is not another note/);
});

test("a bug names one spec or one class, a registered server, and a marked reporter or none", () => {
  let d = fresh();
  d.discord.bugs[0].spec = "warrior-arms-dps";
  has(errorsOf(d), /exactly one of spec/);
  d = fresh();
  d.discord.bugs[0].server = "Test Druids";
  has(errorsOf(d), /Test Druids is not a Warrior server/);
  d = fresh();
  d.discord.bugs[1].expert = "some-player";
  has(errorsOf(d), /unmarked reporter is cited by server and channel only/);
});

test("only a fixed bug carries a fix date and who said so, never before the report", () => {
  let d = fresh();
  delete d.discord.bugs[2].fixedNote;
  has(errorsOf(d), /needs fixedNote/);
  d = fresh();
  d.discord.bugs[2].fixed = "2026-12-01";
  has(errorsOf(d), /is before reported/);
  d = fresh();
  d.discord.bugs[0].fixed = "2026-12-05";
  has(errorsOf(d), /only a fixed bug carries/);
});

test("the payload hangs notes and bugs on their spec; a class bug reaches every spec of the class", () => {
  const p = buildPayload(fresh());
  const spec = id => p.specs.find(s => s.id === id);
  const arms = spec("warrior-arms-dps");
  assert.deepEqual(arms.notes.map(n => n.text), ["Arms is held back by rage income before raid gear."], "the superseded note is left off");
  assert.equal(arms.notes[0].who, "Exa");
  assert.equal(arms.notes[0].classWide, false);
  assert.equal(arms.notes[0].role, "Theorycrafter");
  assert.deepEqual(arms.bugs.map(b => b.status), ["open", "open", "fixed"], "open bugs first");
  assert.deepEqual(arms.bugs.map(b => b.reported), ["2026-12-03", "2026-12-02", "2026-12-04"], "newest first within a status");
  assert.equal(arms.bugs[0].where, "Exa, Test Warriors #forever-arms");
  assert.equal(arms.bugs[1].where, "Test Warriors #forever-mechanics", "an unmarked reporter is not named");
  for (const id of ["warrior-fury-dps", "warrior-protection-tank"]) {
    assert.deepEqual(spec(id).bugs.map(b => [b.title, b.classWide]), [["Charge sometimes fails to generate rage", true]]);
  }
  assert.deepEqual(spec("druid-feral-dps").bugs, []);
  assert.deepEqual(spec("druid-feral-dps").notes, []);
  /* `landed` is the servers with something on file: a live note's author marked there, or a
     bug citing it. Test Druids was read and has neither, so the footer must not count it. */
  assert.deepEqual(p.discord, { servers: ["Test Warriors", "Test Druids"], landed: ["Test Warriors"], through: "2026-12-05", hotfixesThrough: null, hotfixesPending: [], hotfixesRecheck: [] });
});

/* A made-up hotfix file, so these tests do not depend on which days the feed holds. */
const hotfixDays = (...dates) => ({ thread: { topic: 1, url: "https://us.forums.blizzard.com/en/wow/t/1" }, days: dates.map((date, i) => ({ date, post: i + 2, version: 1, general: 1, scopes: [] })) });

test("hotfix days that arrived after the open bugs were last checked are pending, newest first", () => {
  const d = fresh();
  d.hotfixes = hotfixDays("2026-12-06", "2026-12-06", "2026-12-04", "2026-12-01");
  assert.deepEqual(buildPayload(d).discord.hotfixesPending, [], "no check on file: nothing is claimed either way");
  d.discord.scan.hotfixesThrough = "2026-12-01";
  const p = buildPayload(d).discord;
  assert.equal(p.hotfixesThrough, "2026-12-01");
  assert.deepEqual(p.hotfixesPending, ["2026-12-06", "2026-12-04"]);
  d.discord.scan.hotfixesThrough = "2026-12-06";
  assert.deepEqual(buildPayload(d).discord.hotfixesPending, []);
});

/* Move the scan's cursor and say every open bug was compared through the same day. */
const checkedThrough = (d, date) => {
  d.discord.scan.hotfixesThrough = date;
  for (const b of d.discord.bugs) if (b.status === "open") b.hotfixesChecked = date;
};

test("the checked-through date is a real day and never ahead of the hotfix days on file", () => {
  let d = fresh();
  d.hotfixes = hotfixDays("2026-12-04", "2026-12-01");
  checkedThrough(d, "2026-12-04");
  assert.deepEqual(errorsOf(d), []);
  checkedThrough(d, "2026-12-02");
  assert.deepEqual(errorsOf(d), [], "a date between two days is allowed: every day through it was compared");
  checkedThrough(d, "2026-12-05");
  has(errorsOf(d), /scan\.hotfixesThrough 2026-12-05 is after the newest hotfix day on file \(2026-12-04\)/);
  has(errorsOf(d), /bug "war-charge": hotfixesChecked 2026-12-05 is after the newest hotfix day on file/);
  checkedThrough(d, "December 4");
  has(errorsOf(d), /scan\.hotfixesThrough must be a real YYYY-MM-DD date/);
  has(errorsOf(d), /bug "war-charge": hotfixesChecked must be a real YYYY-MM-DD date/);
  d = fresh();
  d.hotfixes = hotfixDays();
  checkedThrough(d, "2026-12-04");
  has(errorsOf(d), /holds no day to have checked/);
});

/* The cursor alone could not say a bug was compared with the days between its report and
   the cursor: a bug filed after the cursor had moved, with an older report date, never was.
   Owner request 2026-12-09: look back through every hotfix to the bug's reported date. */
test("each open bug is compared back to its own reported date, through the scan's day", () => {
  let d = fresh();
  assert.deepEqual(errorsOf(d), [], "no cursor on file: nothing is asked of a bug");
  d.hotfixes = hotfixDays("2026-12-06", "2026-12-04", "2026-12-01");
  d.discord.scan.hotfixesThrough = "2026-12-04";
  const errors = errorsOf(d);
  has(errors, /bug "war-charge": hotfixesChecked must equal scan\.hotfixesThrough \(2026-12-04\)\. Compare this bug with every hotfix day dated on or after its reported date \(2026-12-02\) through 2026-12-04, then set it \(it has never been compared\)/);
  has(errors, /bug "arms-ms": hotfixesChecked must equal/);
  assert.ok(!errors.some(e => e.includes('"arms-old"')), "a fixed bug is not held to the cursor");
  checkedThrough(d, "2026-12-04");
  assert.deepEqual(errorsOf(d), []);
  d.discord.scan.hotfixesThrough = "2026-12-06";
  has(errorsOf(d), /bug "arms-ms": hotfixesChecked must equal scan\.hotfixesThrough \(2026-12-06\).*\(it reads 2026-12-04\)/);
  checkedThrough(d, "2026-12-06");
  d.discord.bugs.push({ id: "war-late", class: "Warrior", title: "A bug that lands after the cursor moved", reported: "2026-12-01", server: "Test Warriors", channel: "#forever-mechanics", status: "open" });
  has(errorsOf(d), /bug "war-late": .*its reported date \(2026-12-01\) through 2026-12-06, then set it \(it has never been compared\)/);
  d.discord.bugs.at(-1).hotfixesChecked = "2026-12-06";
  assert.deepEqual(errorsOf(d), []);
});

test("the committed file: every open bug was compared through the same hotfix day, and that day is on file", () => {
  const data = loadData();
  const open = data.discord.bugs.filter(b => b.status === "open");
  if (open.length === 0) return;
  const through = data.discord.scan.hotfixesThrough;
  assert.ok(through, "open bugs are on file, so scan.hotfixesThrough says how far they were checked");
  assert.ok(data.hotfixes.days.some(day => day.date <= through), "at least one hotfix day is covered by the check");
  for (const b of open) assert.equal(b.hotfixesChecked, through, b.id);
});

test("a bug filed on some specs of a class reaches those rows only", () => {
  let d = fresh();
  delete d.discord.bugs[0].class;
  d.discord.bugs[0].specs = ["warrior-fury-dps", "warrior-protection-tank"];
  assert.deepEqual(errorsOf(d), []);
  const p = buildPayload(d);
  const bugsOf = id => p.specs.find(s => s.id === id).bugs.map(b => [b.title, b.classWide]);
  for (const id of ["warrior-fury-dps", "warrior-protection-tank"]) assert.deepEqual(bugsOf(id), [["Charge sometimes fails to generate rage", false]], id);
  assert.ok(!bugsOf("warrior-arms-dps").some(([t]) => t.startsWith("Charge")), "Arms is left out");
  const cases = [
    [["warrior-fury-dps"], /specs must list two or more different spec ids of one class/],
    [["warrior-fury-dps", "warrior-fury-dps"], /specs must list two or more different/],
    [["warrior-fury-dps", "warrior-nope-dps"], /specs must list two or more different/],
    [["warrior-fury-dps", "druid-feral-dps"], /specs must list two or more different spec ids of one class/],
    ["warrior-fury-dps", /specs must list two or more/],
    [["warrior-arms-dps", "warrior-fury-dps", "warrior-protection-tank"], /specs names every Warrior spec; file it on class instead/],
    [["druid-feral-dps", "druid-feral-tank"], /Test Warriors is not a Druid server/]
  ];
  for (const [specs, want] of cases) {
    d = fresh();
    delete d.discord.bugs[0].class;
    d.discord.bugs[0].specs = specs;
    has(errorsOf(d), want);
  }
  d = fresh();
  d.discord.bugs[0].specs = ["warrior-fury-dps", "warrior-protection-tank"];
  has(errorsOf(d), /needs exactly one of spec \(one spec\), specs \(some specs of one class\) or class/);
});

test("a server lands on a bug alone, or on a live note alone, and not on a superseded note", () => {
  const bugOnly = fresh();
  bugOnly.discord.notes = [];
  bugOnly.discord.bugs = [{ id: "bear-x", class: "Druid", title: "A bear bug", reported: "2026-12-02", server: "Test Druids", channel: "#forever-bear", status: "open" }];
  assert.deepEqual(buildPayload(bugOnly).discord.landed, ["Test Druids"]);
  const noteOnly = fresh();
  noteOnly.discord.bugs = [];
  assert.deepEqual(buildPayload(noteOnly).discord.landed, ["Test Warriors"]);
  const stale = fresh();
  stale.discord.bugs = [];
  stale.discord.notes = stale.discord.notes.filter(n => n.supersededBy);
  assert.deepEqual(buildPayload(stale).discord.landed, []);
  const committed = buildPayload(loadData()).discord;
  assert.ok(committed.landed.every(n => committed.servers.includes(n)));
});

test("nothing from Discord moves a letter, a score or a rank", () => {
  const data = loadData();
  const strip = p => p.specs.map(s => [s.id, s.consensus, s.rank, s.ratings]);
  const empty = { scan: { through: null }, servers: [], experts: [], notes: [], bugs: [] };
  assert.deepEqual(strip(buildPayload({ ...data, discord: lane() })), strip(buildPayload({ ...data, discord: empty })));
  assert.deepEqual(strip(buildPayload({ ...data, discord: undefined })), strip(buildPayload({ ...data, discord: empty })));
});

test("the template names no server, expert or bug of its own", () => {
  const template = readFileSync(new URL("../src/template.html", import.meta.url), "utf8");
  const d = loadData().discord;
  for (const word of [...d.servers.map(s => s.name), ...d.experts.map(e => e.name)]) {
    assert.ok(!template.includes(word), `template.html mentions "${word}"; it belongs in data/discord.json`);
  }
});
