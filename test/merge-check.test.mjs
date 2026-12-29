/* The morning run may merge an ordinary day by itself. Everything else waits for the maintainer. */
import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { applyRatings } from "../src/apply-ratings.mjs";
import { loadData, ROOT, saveData } from "../src/load.mjs";
import { check, LETTER_LIMIT, LOG_JUMP, mergeHolds, movedLetters } from "../src/merge-check.mjs";
import { filePlaces, placesEntry } from "../src/log-places.mjs";

const today = "2099-01-01";
const full = n => ({ checked: n, total: n });
const page = (d, source, role) => d.sources.sources.find(s => s.id === source).pages.find(p => p.role === role);
// The letter one place away on the outlet's own scale.
const step = (d, source, tier, by = 1) => {
  const { tiers } = d.scales.scales[d.sources.sources.find(s => s.id === source).scale];
  const i = tiers.indexOf(tier);
  return tiers[i + by] ?? tiers[i - by];
};
const move = (d, source) => { const s = d.specs.find(s => s.ratings[source]); s.ratings[source] = step(d, source, s.ratings[source]); return s; };
const live = d => d.creators.takes.find(t => t.supersededBy === undefined);
const VIDEO = "fixture0001", NOREPLY = "1+test@users.noreply.github.com", LOG = ".claude/skills/watch-creators/log.md";

// An ordinary morning: letters at the limit, a take, a summary, a bug check, new dates and logs.
function morning() {
  const base = loadData();
  // A spec nobody logged has no score to move. Give it one here, or that day's own tests would stop the site.
  for (const r of base.warcraftlogs.medians) if (r.score === null) Object.assign(r, { score: 50, parses: 100 });
  base.discord.notes.push({ id: "fixture-note", text: "Fixture" });
  base.discord.bugs.push({ id: "fixture-open", status: "open", title: "Fixture", hotfixesChecked: "2026-12-01" },
    { id: "fixture-fixed", status: "fixed", title: "Fixture", fixed: "2026-12-01", hotfixesChecked: "2026-12-01" });
  const scoped = d => d.hotfixes.days.filter(x => x.scopes.length);
  delete base.hotfixes.days[0].note;
  for (const key of ["summary", "direction", "summaryVersion", "reach"]) delete scoped(base)[0].scopes[0][key];
  Object.assign(scoped(base)[1], { note: "Fixture", version: 2 });
  for (const s of scoped(base)[1].scopes) Object.assign(s, { summary: "Fixture", direction: "up", summaryVersion: 2 });

  const head = structuredClone(base);
  let left = LETTER_LIMIT;
  for (const s of head.specs) if (left && s.ratings.wowhead) { s.ratings.wowhead = step(head, "wowhead", s.ratings.wowhead); left--; }
  for (const s of head.sources.sources) for (const p of s.pages) Object.assign(p, { snapshot: today, pageDate: today });
  head.sources.patch.asOf = today;
  const old = live(head);
  head.creators.takes.unshift({ ...old, id: "fixture-take", url: `https://www.youtube.com/watch?v=${VIDEO}&t=5s` });
  old.supersededBy = "fixture-take";
  head.creators.seen.unshift({ video: VIDEO, creator: old.creator, date: today, outcome: "takes" });
  head.hotfixes.days[0].note = "Fixture";
  Object.assign(scoped(head)[0].scopes[0], { summary: "Fixture", direction: "mixed", summaryVersion: scoped(head)[0].version });
  head.discord.bugs.find(b => b.id === "fixture-open").hotfixesChecked = today;
  head.discord.scan.through = today;
  head.warcraftlogs.read.on = today;
  for (const r of head.warcraftlogs.medians) { r.score += 2; r.parses = Math.ceil(r.parses * 1.5); }
  head.logPlaces = filePlaces(head.logPlaces, placesEntry(head.warcraftlogs, head.specs));
  return {
    base, head, today,
    commits: [{ sha: "abc0001", emails: [NOREPLY, "noreply@github.com"], paths: ["data/specs.json", LOG] }],
    files: [{ status: "M", path: "data/specs.json" }, { status: "A", path: `data/reads/${today}.json` },
      { status: "M", path: "data/log-places.json" },
      { status: "M", path: ".claude/skills/watch-creators/log.md" }],
    review: { tiers: full(11), wcl: full(6), creators: { ...full(7), pending: 2, outcome: "partial" } }
  };
}

test("an ordinary morning may be merged", () => {
  const m = morning();
  assert.equal(movedLetters(m.base.specs, m.head.specs).length, LETTER_LIMIT);
  assert.deepEqual(mergeHolds(m), []);
});

// Two days read from posts outside the thread. Both are post 1, each of its own topic.
const separate = m => { for (const d of [m.base, m.head]) for (const topic of [901, 902])
  d.hotfixes.days.push({ date: "2026-11-01", post: 1, topic, version: 1, general: 0, note: `Fixture ${topic}`,
    scopes: [{ class: "Mage", lines: 1, summary: `Fixture ${topic}`, direction: "up", summaryVersion: 1 }] }); };
// `today` is a Thursday, so the last Discord scan day was the Wednesday before it.
const WEDNESDAY = "2098-12-31";
const scanned = (m, through) => { for (const d of [m.base, m.head]) d.discord.scan.through = through; };
const allowed = {
  "Archon letters under an unchanged page date": m => {
    m.head.specs = structuredClone(m.base.specs);
    move(m.head, "archon");
    for (const p of m.head.sources.sources.find(s => s.id === "archon").pages) p.pageDate = page(m.base, "archon", p.role).pageDate;
  },
  "a summary rewritten because Blizzard edited the post": m => {
    const post = m.base.hotfixes.days.filter(d => d.scopes.length)[1].post;
    for (const d of [m.base, m.head]) d.hotfixes.days.find(x => x.post === post).version = 3;
    const day = m.head.hotfixes.days.find(x => x.post === post);
    day.note = "Rewritten";
    for (const s of day.scopes) Object.assign(s, { summary: "Rewritten", summaryVersion: 3 });
  },
  "two tuning posts of their own that are both a topic's first post": m => { separate(m); },
  "a morning with no Discord scan due": m => { scanned(m, WEDNESDAY); },
  "a new note and a new bug from a scan finished today": m => {
    m.head.discord.notes.push({ id: "fixture-new", text: "Fixture" });
    m.head.discord.bugs.push({ id: "fixture-new", status: "open", title: "Fixture" });
  },
  "a changelog date that moved with its letters": m => {
    for (const { role } of movedLetters(m.base.specs, m.head.specs)) page(m.head, "wowhead", role).listChanged = today;
  },
  "lines replaced in a data file, and only added to a run log": m => { for (const f of m.files) f.lost = f.path === LOG ? 0 : 9; }
};
for (const [name, change] of Object.entries(allowed)) test(`${name}: no reason to wait`, () => {
  const m = morning();
  change(m);
  assert.deepEqual(mergeHolds(m), []);
});

const touch = (path, status = "M") => m => { m.files.push({ status, path }); };
const letter = (source, from, to) => m => {
  const s = m.head.specs.find(s => s.ratings[source] !== undefined && s.ratings.wowhead === m.base.specs.find(b => b.id === s.id).ratings.wowhead);
  m.base.specs.find(b => b.id === s.id).ratings[source] = from;
  s.ratings[source] = to;
};
const edit = (list, id, change) => m => { Object.assign(list(m.head).find(x => (x.id ?? x.video) === id), change); };
const settled = d => d.hotfixes.days.filter(x => x.scopes.length)[1];
const cases = {
  "one letter past the limit": [m => { move(m.head, "icyveins"); }, /letters move/],
  "a letter two steps down": [letter("icyveins", "S", "B"), /jumps more than one step: .*S to B/],
  "a letter two steps up": [letter("mobalytics", "C", "A"), /jumps more than one step: .*C to A/],
  "a letter that skips one worth the same": [letter("icyveins", "C", "F"), /jumps more than one step: .*C to F/],
  "a letter that vanishes": [letter("archon", "A", null), /A letter vanishes: .*A to none/],
  "a letter that appears": [letter("archon", null, "A"), /A letter appears: .*none to A/],
  "letters moved under an old page date": [m => { for (const p of m.head.sources.sources[0].pages) p.pageDate = page(m.base, "wowhead", p.role).pageDate; }, /Letters moved on the wowhead \w+ page but its date did not/],
  "an old copy of a page": [m => { page(m.head, "icyveins", "DPS").pageDate = "2026-01-01"; }, /icyveins DPS page went back in time: pageDate/],
  "a changelog that goes back": [m => { page(m.base, "icyveins", "Tank").listChanged = "2026-12-10"; page(m.head, "icyveins", "Tank").listChanged = "2026-12-01"; }, /icyveins Tank page went back in time: listChanged 2026-12-10 to 2026-12-01/],
  "a changelog that is lost": [m => { page(m.base, "icyveins", "Tank").listChanged = "2026-12-10"; page(m.head, "icyveins", "Tank").listChanged = null; }, /listChanged 2026-12-10 to none/],
  "a changelog date with no letter behind it": [m => { page(m.head, "icyveins", "DPS").listChanged = today; }, /icyveins DPS changelog says letters moved on 2099-01-01, but none did/],
  "a changelog that starts with no letter behind it": [m => { page(m.base, "mobalytics", "Tank").listChanged = null; page(m.head, "mobalytics", "Tank").listChanged = today; }, /mobalytics Tank changelog says letters moved on 2099-01-01, but none did/],
  "a bug marked fixed": [edit(d => d.discord.bugs, "fixture-open", { status: "fixed", fixed: today }), /marks a bug as fixed: fixture-open/],
  "a new bug filed as fixed": [m => { m.head.discord.bugs.push({ id: "y", status: "fixed" }); }, /marks a bug as fixed: y/],
  "a fixed bug opened again": [edit(d => d.discord.bugs, "fixture-fixed", { status: "open" }), /edits a bug already on file: fixture-fixed/],
  "an open bug reworded": [edit(d => d.discord.bugs, "fixture-open", { title: "Other" }), /edits a bug already on file: fixture-open/],
  "an expert note reworded": [edit(d => d.discord.notes, "fixture-note", { text: "Other" }), /edits a Discord note already on file: fixture-note/],
  "a take reworded": [m => { m.head.creators.takes.find(t => t.supersededBy === undefined && t.id !== "fixture-take").text = "Other"; }, /edits a creator take already on file/],
  "a superseded take brought back": [m => { m.base.creators.takes.push({ id: "z", supersededBy: "a" }); m.head.creators.takes.push({ id: "z" }); }, /edits a creator take already on file: z/],
  "a video record changed": [m => { m.head.creators.seen.at(-1).outcome = "other"; }, /edits a video record already on file/],
  "a finished summary edited": [m => { settled(m.head).scopes[0].summary = "Other"; }, /edits a hotfix summary already on file/],
  "a finished summary's direction flipped": [m => { settled(m.head).scopes[0].direction = "down"; }, /edits a hotfix summary already on file/],
  "a finished day note edited": [m => { settled(m.head).note = "Other"; }, /edits a hotfix day's note already on file/],
  "a take from a video nobody read": [m => { m.head.creators.takes[0].url = "https://www.youtube.com/watch?v=unread00001"; }, /no record of its video being read: fixture-take/],
  "a take credited to the wrong creator": [m => { m.head.creators.seen[0].creator = "someone-else"; }, /no record of its video being read: fixture-take/],
  "a take from a video that had none": [m => { m.head.creators.seen[0].outcome = "none"; }, /no record of its video being read: fixture-take/],
  "a log score that leaps": [m => { m.head.warcraftlogs.medians[0].score = m.base.warcraftlogs.medians[0].score - LOG_JUMP - 1; }, /Check these Warcraft Logs numbers \(1\)/],
  "a parse count that collapses": [m => { m.head.warcraftlogs.medians[0].parses = 1; }, /Check these Warcraft Logs numbers \(1\): .* parses /],
  "a log score moved on the same parses": [m => { m.head.warcraftlogs.medians[0].parses = m.base.warcraftlogs.medians[0].parses; }, /on the same \d+ parses/],
  "log scores that all read a little high": [m => { for (const r of m.head.warcraftlogs.medians) r.score += 2; }, /scores moved 4\.0 points on average/],
  "one log page of six that reads too high": [m => { for (const r of m.head.warcraftlogs.medians) if (r.raid === m.head.warcraftlogs.raids[0].id && r.spec.endsWith("-healer")) r.score += 4; },
    /^The \S+ Healer log scores moved 6\.0 points on average/],
  "log scores that are off both ways": [m => { m.head.warcraftlogs.medians.forEach((r, i) => { r.score += i % 2 ? 2 : -6; }); }, /scores moved 4\.0 points on average/],
  "a log table filed one row off": [m => {
    const rows = m.head.warcraftlogs.medians.filter(r => r.raid === m.head.warcraftlogs.raids[0].id && r.spec.endsWith("-dps"));
    const values = rows.map(({ score, parses }) => ({ score, parses }));
    rows.forEach((r, i) => Object.assign(r, values[(i + 1) % values.length]));
  }, /Check these Warcraft Logs numbers/],
  "an earlier day's log places changed": [m => { m.head.logPlaces.reads[0].on = "2026-12-01"; }, /changes data\/log-places\.json other than to file today's places/],
  "a log row that vanishes": [m => { m.head.warcraftlogs.medians.pop(); }, /Warcraft Logs rows appear or vanish/],
  "a tier page left unread": [m => { m.review.tiers.checked = 10; }, /tier lists were read today \(10\/11\)/],
  "a log page left unread": [m => { m.review.wcl.checked = 5; }, /Warcraft Logs pages were read today \(5\/6\)/],
  "a creator feed that did not answer": [m => { m.review.creators.checked = 6; }, /creator feeds were read today \(6\/7\)/],
  "no creator scan": [m => { m.review.creators = null; }, /creator feeds were read today \(no record\)/],
  "a Discord scan that was missed or left half read": [m => { scanned(m, "2098-12-30"); }, /Discord scan due since 2098-12-31 was not finished today \(through 2098-12-30\)/],
  "a Discord date moved with no scan due": [m => { m.base.discord.scan.through = WEDNESDAY; }, /Discord scan date moved from 2098-12-31 to 2099-01-01 with no scan due/],
  "a note on a morning with no Discord scan due": [m => { scanned(m, WEDNESDAY); m.head.discord.notes.push({ id: "x" }); }, /Discord notes or bugs without a scan finished today: x\./],
  "a bug after today's scan is already on main": [m => { scanned(m, today); m.head.discord.bugs.push({ id: "x", status: "open" }); }, /Discord notes or bugs without a scan finished today: x\./],
  "a run log that loses lines": [m => { m.files.find(f => f.path === LOG).lost = 3; }, /A run log loses lines: \.claude\/skills\/watch-creators\/log\.md \(3\)/],
  "a file that a later commit takes out": [m => { m.commits.push({ sha: "abc0000", emails: [NOREPLY, NOREPLY], paths: ["data/raw.txt"] }); }, /still in the branch's history: data\/raw\.txt \(commit abc0000\)/],
  "a private author address": [m => { m.commits[0].emails[0] = "someone@example.invalid"; }, /Commit abc0001 has an author or committer address that is not a GitHub noreply one/],
  "a private committer address": [m => { m.commits[0].emails[1] = "someone@example.invalid"; }, /Commit abc0001 has an author or committer address that is not a GitHub noreply one/],
  "a code change": [touch("src/build.mjs"), /src\/build\.mjs/],
  "a change to the procedure": [touch(".claude/skills/watch-creators/SKILL.md"), /SKILL\.md/],
  "a scale change": [touch("data/scales.json"), /scales/],
  "an earlier day's read": [touch("data/reads/2026-12-19.json"), /2026-12-19/],
  "a deleted file": [touch("data/creators.json", "D"), /creators\.json \(D\)/],
  "no change at all": [m => { m.files = []; }, /Nothing/],
  "a new spec": [m => { m.head.specs.push({ ...m.head.specs[0], id: "x", ratings: {} }); }, /roster/],
  "a dropped outlet page": [m => { m.head.sources.sources[0].pages.pop(); }, /outlets/],
  "a pre-raid ruling": [m => { m.head.sources.sources[0].pages[0].preRaidChange = today; }, /outlets/],
  "a new patch label": [m => { m.head.sources.patch.label = "9.9.9"; }, /patch label/],
  "a new creator": [m => { m.head.creators.creators.push({ id: "x" }); }, /list of creators/],
  "a new named expert": [m => { m.head.discord.experts.push({ id: "x" }); }, /named experts/],
  "a hotfix day the feed did not write": [m => { m.head.hotfixes.days.unshift({ date: today, scopes: [] }); }, /hotfix feed/],
  "a separate tuning post's summary edited": [m => { separate(m); m.head.hotfixes.days.find(d => d.topic === 901).scopes[0].summary = "Fixture 902"; }, /edits a hotfix summary already on file/],
  "a tuning post approved without the maintainer": [m => { m.head.hotfixes.posts = [...(m.base.hotfixes.posts ?? []), { topic: 903, post: 1, date: today, decided: today }]; }, /hotfix feed/],
  "a settled hotfix date": [m => { m.head.hotfixes.dates = { 30: today }; }, /hotfix feed/],
  "a deleted note": [m => { m.base.discord.notes.push({ id: "x" }); }, /deletes a Discord note: x/],
  "a deleted take": [m => { m.base.creators.takes.push({ id: "x" }); }, /deletes a creator take: x/]
};
for (const [name, [change, reason]] of Object.entries(cases)) test(`${name} waits for the maintainer`, () => {
  const m = morning();
  change(m);
  assert.match(mergeHolds(m).join("\n"), reason);
});

/* The half that asks git, in a repository of its own: a published main, a clone standing in
   for this computer, and an ordinary morning committed on the clone's branch. */
test("the check reads the real branch before any push: it fetches main, sees every file and commit, and needs a clean tree", t => {
  const dir = mkdtempSync(join(tmpdir(), "merge-check-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const run = cwd => (...args) => execFileSync("git", ["-c", "user.name=Test", "-c", `user.email=${NOREPLY}`,
    "-c", "commit.gpgsign=false", "-c", "core.autocrlf=false", ...args], { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
  const [origin, here, robot] = ["origin.git", "here", "robot"].map(n => join(dir, n));
  run(dir)("init", "-q", "--bare", "-b", "main", origin);
  run(dir)("clone", "-q", origin, here);
  const git = run(here), now = `${today}T12:00:00.000Z`;
  const commit = message => { git("add", "-A"); git("commit", "-q", "-m", message); };
  const log = text => { mkdirSync(join(here, LOG, ".."), { recursive: true }); writeFileSync(join(here, LOG), text); };
  cpSync(join(ROOT, "data"), join(here, "data"), { recursive: true });
  cpSync(join(ROOT, "src"), join(here, "src"), { recursive: true });
  log("# Log\n\nyesterday\n");
  git("checkout", "-q", "-B", "main");
  commit("published");
  git("push", "-q", "origin", "main");
  run(dir)("clone", "-q", origin, robot);

  git("checkout", "-q", "-b", "morning");
  const data = loadData(join(here, "data")), write = (path, value) => writeFileSync(join(here, "data", path), JSON.stringify(value));
  const pages = data.sources.sources.flatMap(s => s.pages.map(p => ({ source: s.id, role: p.role, pageDate: today, listChanged: p.listChanged })));
  const read = { readOn: today, readBy: "Test", pages, ratings: pages.flatMap(p => data.specs.filter(s => s.role === p.role)
    .map(s => ({ source: p.source, role: s.role, class: s.class, spec: s.spec, tier: s.ratings[p.source] }))) };
  const land = dated => {
    const applied = applyRatings(data, dated, { today });
    assert.deepEqual(applied.errors, []);
    saveData(applied.data, join(here, "data"));
    write(`reads/${today}.json`, dated);
  };
  land(read);
  data.discord.scan.through = data.warcraftlogs.read.on = today;
  write("discord.json", data.discord);
  write("warcraftlogs.json", data.warcraftlogs);
  write("log-places.json", filePlaces(data.logPlaces, placesEntry(data.warcraftlogs, data.specs)));
  const feeds = data.creators.creators.filter(c => c.approved && c.channelId).length;
  mkdirSync(join(here, "data", "reviews"), { recursive: true });
  write(`reviews/${today}.json`, { recordedAt: now, tiers: full(pages.length), wcl: full(data.warcraftlogs.raids.length * 2),
    creators: { checkedAt: now, ...full(feeds), pending: 0, outcome: "complete" } });
  log("# Log\n\ntoday\n\nyesterday\n");
  const holds = () => check(here, now).holds.join("\n");
  assert.match(holds(), /uncommitted changes/);
  commit("morning");
  const ready = git("rev-parse", "HEAD");
  assert.deepEqual(check(here, now), { holds: [], commit: ready });
  assert.equal(git("ls-remote", "--heads", "origin", "morning"), "", "asked and answered with nothing pushed");

  // A lost letter and a moved file, which only the comparison with main can show.
  const lost = read.ratings.find(r => r.source === "wowhead" && r.tier);
  land({ ...read, ratings: read.ratings.map(r => r === lost ? { ...r, tier: null } : r) });
  commit("letter");
  assert.match(holds(), /A letter vanishes: \S+ \(wowhead\)/);
  git("reset", "-q", "--hard", ready);
  git("mv", "src/serve.mjs", "src/other.mjs");
  commit("moved file");
  assert.match(holds(), /src\/serve\.mjs \(D\)/);
  assert.match(holds(), /src\/other\.mjs \(A\)/);
  git("reset", "-q", "--hard", ready);

  // What a push would publish although the last commit looks ordinary.
  writeFileSync(join(here, "data", "raw.txt"), "raw text");
  commit("stray file");
  git("rm", "-q", "data/raw.txt");
  git("-c", "user.email=someone@example.invalid", "commit", "-q", "-m", "taken out again");
  const [stray, taken] = ["HEAD~1", "HEAD"].map(ref => git("rev-parse", "--short", ref));
  assert.deepEqual(check(here, now).holds, [`A file outside the morning's own is still in the branch's history: data/raw.txt (commit ${stray}).`,
    `Commit ${taken} has an author or committer address that is not a GitHub noreply one.`]);
  writeFileSync(join(here, "notes.txt"), "not added yet");
  assert.match(holds(), /uncommitted changes[^]*data\/raw\.txt[^]*GitHub noreply/, "a check that stops early still names them");
  git("clean", "-qf");
  git("reset", "-q", "--hard", ready);
  log("# Log\n\ntoday\n");
  commit("log cut short");
  assert.match(holds(), /A run log loses lines: \S+ \(1\)/);
  git("reset", "-q", "--hard", ready);
  log("# Log\n\ntoday\n\nyesterday");
  commit("log without its last line break");
  assert.deepEqual(check(here, now).holds, [], "every line is still there");
  git("reset", "-q", "--hard", ready);

  // The hotfix job publishes while this computer still holds yesterday's copy of main.
  writeFileSync(join(robot, "data", "late.txt"), "late");
  run(robot)("add", "-A");
  run(robot)("commit", "-q", "-m", "late hotfix");
  run(robot)("push", "-q", "origin", "main");
  assert.match(holds(), /main has moved on/);
  git("merge", "-q", "origin/main");
  assert.deepEqual(check(here, now).holds, [], "merged in, the branch is ordinary again");

  // The command itself: a real clock finds no reading for today, and says HOLD with a failing exit.
  const command = spawnSync(process.execPath, [join(here, "src", "merge-check.mjs")], { cwd: here, encoding: "utf8" });
  assert.equal(command.status, 1);
  assert.match(command.stdout, /^HOLD: leave this pull request to the maintainer\.\n- /);

  // Data it cannot read is a HOLD too, never a crash that looks like an answer.
  writeFileSync(join(here, "data", "specs.json"), "{");
  commit("broken file");
  const broken = spawnSync(process.execPath, [join(here, "src", "merge-check.mjs")], { cwd: here, encoding: "utf8" });
  assert.equal(broken.status, 1);
  assert.match(broken.stdout, /^HOLD: [^\n]+\n- The check itself failed: /);

  git("remote", "set-url", "origin", join(dir, "nowhere"));
  assert.match(holds(), /main could not be fetched/);
});
