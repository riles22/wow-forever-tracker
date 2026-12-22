import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { loadData, saveData } from "../src/load.mjs";
import { review } from "../src/creator-review.mjs";
import { statusCommand } from "../src/daily-status.mjs";
import { checkMorning } from "../src/check-morning.mjs";
import { logsFixture } from "./fixtures/warcraftlogs.mjs";
import { creatorFixture } from "./fixtures/creators.mjs";

const today = "2099-01-01", now = today + "T16:30:00.000Z";
const json = path => JSON.parse(readFileSync(path, "utf8"));
const write = (path, data) => writeFileSync(path, JSON.stringify(data));

// Only temporary files, fake feeds and an unchanged set of grades.
function fixture(t, pageLimit = Infinity, wcl = true, unlock = null) {
  const root = mkdtempSync(join(tmpdir(), "forever-review-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const dir = join(root, "data");
  mkdirSync(join(dir, "reads"), { recursive: true });
  const data = loadData();
  if (unlock) {
    // Raids that opened two weeks before the fixture's day, with one full read just before them.
    data.sources.raids.unlock = unlock;
    for (const p of data.sources.sources.flatMap(s => s.pages)) delete p.raidReviewed;
    const pages = data.sources.sources.flatMap(s => s.pages.map(p => ({ source: s.id, role: p.role, pageDate: null, listChanged: null })));
    write(join(dir, "reads", "2098-12-01.json"), { readOn: "2098-12-01", readBy: "Fixture", pages, ratings: pages.flatMap(({ source, role }) =>
      data.specs.filter(s => s.role === role).map(s => ({ source, role, class: s.class, spec: s.spec, tier: s.ratings[source] ?? null }))) });
  }
  const read = { readOn: today, readBy: "Fixture", pages: [], ratings: [] };
  for (const { id: source, pages } of data.sources.sources) {
    for (const p of pages) {
      if (read.pages.length >= pageLimit) continue;
      p.snapshot = today;
      const { role, pageDate, listChanged } = p;
      read.pages.push({ source, role, pageDate, listChanged });
      for (const s of data.specs.filter(s => s.role === role))
        read.ratings.push({ source, role, class: s.class, spec: s.spec, tier: s.ratings[source] ?? null });
    }
  }
  const record = join(dir, "reads", today + ".json");
  if (read.pages.length) write(record, read);
  data.warcraftlogs = logsFixture(data.specs);
  if (wcl) data.warcraftlogs.read.on = today;
  data.creators = creatorFixture(data.specs);
  saveData(data, dir);
  for (const name of ["creators", "scales", "warcraftlogs", "discord", "hotfixes"])
    write(join(dir, name + ".json"), data[name]);
  const scan = (options = {}) => review(data.creators, {
    now: Date.parse(now) - 1000, collect: true, dir: join(root, "scratch", "creator-review"),
    get: async url => ({ ok: true, text: async () =>
      "<feed><yt:channelId>" + new URL(url).searchParams.get("channel_id") + "</yt:channelId></feed>" }),
    download: () => assert.fail("No videos"), ...options
  });
  const run = (...args) => statusCommand(args, root, now);
  const receipt = join(dir, "reviews", today + ".json");
  return { root, dir, scan, run, record, receipt };
}

test("unchanged grades, full log batch and no new videos still prove a review on main", async t => {
  const { run, scan, receipt, dir } = fixture(t);
  const before = loadData(dir);
  const missing = run("--watch");
  assert.equal(missing.ok, false);
  assert.match(missing.text, /Creator scan — missing/);
  assert.ok(!existsSync(receipt));
  await scan({ collect: false });
  assert.match(run("--record").text, /No creator scan recorded/);
  assert.equal(json(receipt).creators, null);
  await scan();
  const recorded = run("--record");
  assert.match(recorded.text, /2\/2 feeds checked at .*complete, 0 queued/);
  assert.deepEqual(json(receipt).creators, {
    checkedAt: today + "T16:29:59.000Z", checked: 2, total: 2, pending: 0, outcome: "complete"
  });
  assert.doesNotMatch(readFileSync(receipt, "utf8"), /youtube|test-hunter|test-general|Fixture/);
  const checked = run("--watch", "--today", today);
  assert.ok(checked.ok);
  assert.equal(checked.text.match(/verified on main/g).length, 3);
  assert.deepEqual(loadData(dir), before);
  assert.deepEqual(run(), recorded);
});

test("an open review covers only the lanes it checked, and never becomes main", async t => {
  const main = fixture(t, 1, false), branch = fixture(t);
  branch.run("--record");
  main.run("--record", "--wcl-checked", "3");
  let state = main.run("--watch");
  assert.equal(state.ok, false);
  assert.match(state.text, /Tier lists — partial on main \(1\//);
  assert.match(state.text, /Warcraft Logs — partial on main \(3\/4\)/);
  const wait = () => main.run("--watch", "--pending", branch.receipt);
  assert.equal(wait().ok, false);
  await branch.scan();
  branch.run("--record");
  state = wait();
  assert.ok(state.ok);
  assert.equal(state.text.match(/pending review/g).length, 3);
  assert.doesNotMatch(state.text, /verified on main/);
  assert.throws(() => main.run("--record", "--wcl-checked", "4"), /partial/);
  assert.throws(() => branch.run("--record", "--wcl-checked", "1"), /partial/);
  assert.equal(json(join(main.dir, "warcraftlogs.json")).read.on, "2026-12-01");
  assert.equal(main.run("--watch").ok, false);
});

test("the scheduled check reports pending work, rejects untrusted text and avoids API calls once merged", async t => {
  const main = fixture(t, 0, false), branch = fixture(t);
  await branch.scan();
  branch.run("--record");
  const repo = "example/forever", project = { full_name: repo };
  const pr = { number: 17, state: "open", base: { ref: "main", repo: project },
    head: { ref: "claude/creator-watch", sha: "a".repeat(40), repo: project } };
  const files = new Map(), requests = [];
  const get = async url => {
    if (url.includes("/pulls?")) return { ok: true, json: async () => [pr] };
    requests.push(url);
    const path = new URL(url).pathname.split("/contents/")[1];
    const local = join(branch.root, path);
    const body = files.has(path) ? files.get(path) : existsSync(local) ? readFileSync(local) : null;
    if (!body) return { ok: false, status: 404 };
    return { ok: true, json: async () => ({
      type: "file", path, encoding: "base64", size: body.length, content: body.toString("base64")
    }) };
  };
  const request = { repo, now, get, root: main.root };
  const report = await checkMorning(request);
  assert.equal(report.ok, true);
  assert.equal(report.text.match(/pending review/g).length, 3);
  assert.match(report.text, /example\/forever\/pull\/17/);
  const record = `data/reads/${today}.json`;
  assert.deepEqual(requests, [`data/reviews/${today}.json`, record, "data/sources.json", "data/specs.json",
    "data/warcraftlogs.json"].map(name => `https://api.github.com/repos/${repo}/contents/${name}?ref=${pr.head.sha}`));
  const late = await checkMorning({ ...request, now: "2099-01-02T15:06:24.000Z", schedule: "37 20 * * *" });
  assert.deepEqual(late, report);
  files.set(`data/reviews/${today}.json`, Buffer.from('{"note":"untrusted string"}'));
  const invalid = await checkMorning(request);
  assert.equal(invalid.ok, false);
  assert.doesNotMatch(invalid.text, /untrusted string/);
  assert.match(invalid.text, /Could not verify/);
  files.clear();
  const read = json(branch.record);
  const { specs, sources, warcraftlogs } = loadData(branch.dir);
  specs[0].ratings.wowhead = specs[0].ratings.wowhead === "A" ? "B" : "A";
  sources.sources[0].pages[0].snapshot = "2098-12-31";
  for (const [path, value] of [
    [record, null], [record, { ...read, readOn: "2098-12-31" }],
    [record, { ...read, pages: read.pages.slice(1), ratings: read.ratings.filter(r =>
      r.source !== read.pages[0].source || r.role !== read.pages[0].role) }],
    [record, { ...read, ratings: read.ratings.slice(1) }], [record, "x".repeat(65537)],
    ["data/specs.json", specs], ["data/sources.json", sources],
    ["data/warcraftlogs.json", { ...warcraftlogs, medians: warcraftlogs.medians.slice(1) }],
    ["data/warcraftlogs.json", { ...warcraftlogs, read: { ...warcraftlogs.read, on: "2098-12-31" } }]
  ]) {
    files.set(path, value && Buffer.from(JSON.stringify(value)));
    const failed = await checkMorning(request);
    assert.equal(failed.ok, false, path);
    assert.match(failed.text, /Could not verify pending coverage/);
    files.clear();
  }
  const merged = await checkMorning({ ...request, root: branch.root, get: null });
  assert.equal(merged.ok, true);
  assert.equal(merged.text.match(/verified on main/g).length, 3);
  // Today's merge already replaced yesterday's snapshots before the next deadline.
  assert.deepEqual(await checkMorning({ ...request, root: branch.root, get: null, schedule: "37 20 * * *" }), merged);
});

test("the early check on a raid comparison day looks at the lists alone, and only on that day", async t => {
  const early = "17 16 1 1 *", unlock = "2098-12-18", repo = "example/forever", project = { full_name: repo };
  const total = loadData().sources.sources.flatMap(s => s.pages).length;
  const open = branch => async url => {
    if (url.includes("/pulls?")) return { ok: true, json: async () => !branch ? [] : [{ number: 17, state: "open",
      base: { ref: "main", repo: project }, head: { ref: "claude/creator-watch", sha: "a".repeat(40), repo: project } }] };
    const path = new URL(url).pathname.split("/contents/")[1], local = join(branch.root, path);
    if (!existsSync(local)) return { ok: false, status: 404 };
    const body = readFileSync(local);
    return { ok: true, json: async () => ({ type: "file", path, encoding: "base64", size: body.length, content: body.toString("base64") }) };
  };
  const check = (at, get, schedule = early, time = now) => checkMorning({ repo, now: time, schedule, get, root: at.root });

  // All lists on main, no logs and no creator scan yet: the raid check passes, the daily one does not.
  const read = fixture(t, Infinity, false, unlock);
  const passed = await check(read, null);
  assert.equal(passed.ok, true, passed.text);
  assert.match(passed.text, new RegExp(`all ${total} lists are on file`));
  assert.doesNotMatch(passed.text, /Warcraft|Creator/);
  const daily = await check(read, open(null), "37 20 * * *", today + "T20:40:00.000Z");
  assert.equal(daily.ok, false);
  assert.match(daily.text, /RAID COMPARISON DAY/, "the daily check carries the line too");

  // One list short: it fails by name, with the hour the day ends, however late GitHub starts it.
  const short = fixture(t, total - 1, false, unlock);
  for (const time of [now, "2099-01-01T23:10:00.000Z"]) {
    const failed = await check(short, open(null), early, time);
    assert.equal(failed.ok, false);
    assert.match(failed.text, new RegExp(`${total - 1} of ${total} lists on file\\. Still due: archon Healer\\. Read them before 4 pm Pacific on January 1`));
  }
  // The evening's read still waiting in its pull request counts as read.
  const branch = fixture(t, Infinity, false, unlock);
  branch.run("--record");
  const waiting = await check(short, open(branch));
  assert.equal(waiting.ok, true, waiting.text);
  assert.match(waiting.text, /every list is read and waiting in the open review/);

  // The same date a year on is an ordinary day.
  const ordinary = await check(fixture(t, 0, false), null);
  assert.deepEqual([ordinary.ok, /not a raid comparison day/.test(ordinary.text)], [true, true]);
});

test("partial and paused scans are visible even with zero new videos", async t => {
  const { scan, run, receipt } = fixture(t);
  for (const [status, outcome] of [[500, "partial"], [429, "paused"]]) {
    await scan({ get: async () => ({ ok: false, status }) });
    run("--record");
    assert.equal(json(receipt).creators.outcome, outcome);
    const check = run("--watch");
    assert.equal(check.ok, false);
    assert.match(check.text, /Creator scan — partial.*0\/2/);
    assert.match(check.text, /Warcraft Logs — verified/);
  }
});

test("check applied reads, deny forged full logs and do not reuse stale creator scans", async t => {
  const { run, scan, record, receipt } = fixture(t);
  await scan({ now: Date.parse("2098-12-31T23:59:59Z") });
  run("--record");
  assert.equal(json(receipt).creators, null);
  const forged = json(receipt);
  forged.wcl.checked = 0;
  write(receipt, forged);
  assert.throws(() => run("--watch"), /differs from the applied/);
  const read = json(record);
  read.ratings[0].tier = read.ratings[0].tier === "A" ? "B" : "A";
  write(record, read);
  assert.throws(() => run("--record"), /applied grades/);
  const empty = fixture(t, 0, false);
  assert.throws(() => empty.run("--record"), /No review evidence/);
  assert.throws(() => empty.run("--record", "--today", today), /Usage/);
  assert.throws(() => empty.run("--watch", "--today", "2099-01-02"), /Usage/);
  assert.ok(!existsSync(empty.receipt));
});

test("reject stale, future, oversized or unsafe PR receipts without printing untrusted content", async t => {
  const { root, run, receipt, scan } = fixture(t);
  await scan();
  run("--record");
  const good = json(receipt);
  const unsafe = join(root, "pending.json");
  for (const value of [
    "untrusted", JSON.stringify(good) + " ".repeat(4096),
    { ...good, comment: "untrusted" }, { ...good, recordedAt: "2098-12-31T23:00:00.000Z" },
    { ...good, recordedAt: today + "T16:31:00.000Z" }, { ...good, tiers: { checked: 1, total: 1 } },
    { ...good, wcl: { ...good.wcl, checked: -1 } }, { ...good, creators: { ...good.creators, checked: 1 } },
    { ...good, creators: { ...good.creators, outcome: "untrusted" } },
    { ...good, creators: { ...good.creators, checkedAt: "2098-12-31T23:00:00.000Z" } }
  ]) {
    writeFileSync(unsafe, typeof value === "string" ? value : JSON.stringify(value));
    assert.throws(() => run("--watch", "--pending", unsafe), e => !e.message.includes("untrusted"));
  }
});

/* ---------- what used to fail when nothing was wrong (2026-12-15) ---------- */

test("approving a creator after the morning receipt makes it partial, not invalid", async t => {
  const { run, scan, dir } = fixture(t);
  await scan();
  run("--record");
  const path = join(dir, "creators.json"), creators = json(path);
  const first = creators.creators.find(c => c.approved && c.channelId);
  creators.creators.push({ ...first, id: "test-late", name: "Test Late", channelId: "UC" + "z".repeat(22), links: { ...first.links } });
  write(path, creators);
  const check = run("--watch");
  assert.equal(check.ok, false);
  assert.match(check.text, /Creator scan — partial on main \(2\/3/);
  assert.match(check.text, /Tier lists — verified/);
});

test("a late check of yesterday survives an evening refresh dated the next UTC day", async t => {
  const { run, scan, dir, root } = fixture(t);
  await scan();
  run("--record");
  const next = "2099-01-02", sources = json(join(dir, "sources.json")), read = json(join(dir, "reads", today + ".json"));
  for (const s of sources.sources) for (const p of s.pages) p.snapshot = next;
  write(join(dir, "sources.json"), sources);
  write(join(dir, "reads", next + ".json"), { ...read, readOn: next });
  const late = statusCommand(["--watch", "--today", today], root, next + "T01:50:00.000Z");
  assert.equal(late.ok, true, late.text);
  assert.equal(late.text.match(/verified on main/g).length, 3);
});

test("a review left open overnight is judged by its newest day", async t => {
  const main = fixture(t, 0, false), branch = fixture(t);
  await branch.scan();
  branch.run("--record");
  const repo = "example/forever", project = { full_name: repo }, asked = [];
  const pr = { number: 17, state: "open", base: { ref: "main", repo: project },
    head: { ref: "claude/creator-watch", sha: "a".repeat(40), repo: project } };
  const get = async url => {
    if (url.includes("/pulls?")) return { ok: true, json: async () => [pr] };
    const path = new URL(url).pathname.split("/contents/")[1], local = join(branch.root, path);
    asked.push(path);
    if (!existsSync(local)) return { ok: false, status: 404 };
    const body = readFileSync(local);
    return { ok: true, json: async () => ({ type: "file", path, encoding: "base64", size: body.length, content: body.toString("base64") }) };
  };
  // The deadline being checked is the day before; the branch now holds only today's read.
  const report = await checkMorning({ repo, now, schedule: "37 20 * * *", get, root: main.root });
  assert.equal(report.ok, true, report.text);
  assert.equal(asked[0], `data/reviews/${today}.json`);
});
