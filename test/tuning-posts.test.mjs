/* Blizzard's tuning posts outside its hotfix thread: the ones the maintainer approved, read by the feed,
   and the morning look for new ones. The posts are made up, in the shapes Blizzard has used;
   none is Blizzard's text, and no test touches the network. */
import test from "node:test";
import assert from "node:assert/strict";
import { loadData } from "../src/load.mjs";
import { validateData } from "../src/validate.mjs";
import { buildPayload } from "../src/build.mjs";
import { dayFromPost, dayKey, daysFromPosts, formatHotfixes, hotfixFeed, mergeHotfixes, notInThread, rosterOf } from "../src/hotfixes.mjs";
import { fetchPost, readApproved } from "../src/fetch-hotfixes.mjs";
import { lookForTuning, lookLines, LOOK_BACK } from "../src/tuning-posts.mjs";

const data = loadData();
const roster = rosterOf(data.specs);
const clone = v => structuredClone(v);
const THREAD = { topic: 42, url: "https://us.forums.blizzard.com/en/wow/t/42" };
const list = classes => "<p><strong>Classes</strong></p><ul>" + Object.entries(classes).map(([c, lines]) =>
  `<li><strong>${c}</strong><ul>${lines.map(l => `<li>${l}</li>`).join("")}</ul></li>`).join("") + "</ul>";
const post = (n, classes, at, extra = {}) => ({ post_number: n, staff: true, version: 1, created_at: at, cooked: typeof classes === "string" ? classes : list(classes), ...extra });

const MAGE = ["Ember Lance base damage increased by 11%.", "Rune Bolt base damage increased by 14%.", "Cinder Wave (non-periodic) base damage increased by 9%."];
const ROGUE = ["Shadow Cut now costs 35 Energy (was 40).", "Quiet Step cooldown reduced to 20 seconds (was 30)."];
const SEPARATE = post(1, { Mage: MAGE, Rogue: ROGUE }, "2026-12-21T18:54:00Z", { version: 2 });
const APPROVED = { topic: 77, post: 1, date: "2026-12-22", decided: "2026-12-24" };
const left = (...entries) => notInThread(SEPARATE, APPROVED.date, entries, roster);

test("a class counts as in the thread once an entry lists the same changes, reworded or split over two days", () => {
  assert.deepEqual(left(), ["Mage", "Rogue"]);
  assert.deepEqual(left(post(30, { Mage: MAGE, Rogue: ROGUE }, "2026-12-22T21:00:00Z")), [], "word for word");
  assert.deepEqual(left(post(30, { Mage: MAGE }, "2026-12-22T21:00:00Z")), ["Rogue"], "the first of two days");
  assert.deepEqual(left(post(30, { Mage: MAGE }, "2026-12-22T21:00:00Z"), post(31, { Rogue: ROGUE }, "2026-12-25T21:00:00Z")), []);
  const reworded = ["Ember Lance’s base damage has been increased by 11%.", "Rune Bolt’s base damage has been increased by 14%.", "Something new about a cooldown."];
  assert.deepEqual(left(post(30, { Mage: reworded, Rogue: ROGUE }, "2026-12-22T21:00:00Z")), [], "two lines of three, in other words");
});

test("an unrelated fix, an older entry, next week's tuning and a player's copy never stand in for it", () => {
  const at = "2026-12-22T21:00:00Z";
  assert.deepEqual(left(post(30, { Mage: ["Fixed a bug with a gnome's hat.", "Portals no longer hum.", "Tooltips read correctly."] }, at)), ["Mage", "Rogue"], "as many lines, other changes");
  assert.deepEqual(left(post(30, { Rogue: MAGE }, at)), ["Mage", "Rogue"], "the same words under another class");
  assert.deepEqual(left(post(29, { Mage: MAGE }, "2026-12-18T01:00:00Z")), ["Mage", "Rogue"], "posted before it");
  assert.deepEqual(left(post(31, { Mage: MAGE }, "2026-12-29T21:00:00Z")), ["Mage", "Rogue"], "a week later");
  assert.deepEqual(left(post(30, { Mage: MAGE }, at, { staff: false })), ["Mage", "Rogue"]);
  assert.deepEqual(left(post(1, { Mage: MAGE }, at)), ["Mage", "Rogue"], "the thread's first post is a rolling copy");
});

/* Tuning posts say the same thing about every spell, so the stock phrase must not count as a match. */
test("other spells of the class in the same stock phrase do not stand in for it, however many", () => {
  const spells = ["Pyre", "Ember Lance", "Cinder Wave", "Scald", "Rune Bolt", "Rune Volley", "Star Wrath"], by = [11, 9, 13, 12, 14, 13, 19];
  const stock = (names, numbers) => names.map((s, i) => `${s} base damage increased by ${numbers[i]}%.`);
  const seven = post(1, { Mage: stock(spells, by) }, SEPARATE.created_at);
  const older = post(20, { Mage: stock(["Hail", "Rime"], [5, 6]), Warrior: stock(["Cleave", "Slam"], [7, 8]), Druid: stock(["Maul", "Swipe"], [4, 3]) }, "2026-12-10T21:00:00Z");
  const others = ["Icicle", "Frost Orb", "Glacier", "Snowdrift", "Sleet", "Cold Ray", "Whiteout"];
  const named = lines => notInThread(seven, APPROVED.date, [older, post(30, { Mage: lines }, "2026-12-22T21:00:00Z")], roster);
  assert.deepEqual(named(stock(["Icicle"], [10])), ["Mage"], "one line cannot answer for seven");
  assert.deepEqual(named(stock(others, [2, 3, 4, 5, 6, 7, 8])), ["Mage"]);
  assert.deepEqual(named(stock(["Ember Lance"], [9])), ["Mage"], "one of the seven is not the seven");
  assert.deepEqual(named(stock(spells, by)), []);
  assert.deepEqual(named(spells.map((s, i) => `The base damage of ${s} has been raised by ${by[i]}%.`)), [], "all seven, reworded");
});

test("an approved post becomes a day under its reviewed date, and holds none of Blizzard's words", () => {
  const { day, error } = dayFromPost(SEPARATE, APPROVED, [], roster);
  assert.equal(error, null);
  assert.deepEqual(day, { date: "2026-12-22", post: 1, topic: 77, version: 2, general: 0, scopes: [{ class: "Mage", lines: 3 }, { class: "Rogue", lines: 2 }] });
  assert.doesNotMatch(formatHotfixes(mergeHotfixes({ thread: THREAD, posts: [APPROVED], days: [] }, [day]).file), /ember|rune|shadow|energy/i);
  assert.match(dayFromPost(post(1, "<p>Withdrawn.</p>", SEPARATE.created_at), APPROVED, [], roster).error, /no class changes/);
});

/* A filed day of each kind with the same post number, so a key made of the number alone fails. */
const written = { summary: "Ours, by hand.", direction: "up", summaryVersion: 2 };
const FILE = {
  thread: THREAD, posts: [APPROVED, { topic: 78, post: 1, date: null, decided: "2026-12-24" }],
  days: [
    { date: "2026-12-22", post: 1, topic: 77, version: 2, general: 0, note: "Our own words about the day.", scopes: [{ class: "Mage", lines: 3, ...written }, { class: "Rogue", lines: 2, ...written }] },
    { date: "2026-12-18", post: 29, version: 1, general: 0, scopes: [{ class: "Warrior", lines: 1 }] }
  ]
};
const json = body => Response.json(body);
const forum = (posts, asked = []) => async url => {
  asked.push(url);
  const [, topic, n] = /\/t\/(\d+)\/(\d+)\.json$/.exec(url) ?? [];
  const found = posts[`${topic}/${n}`];
  return typeof found === "number" ? new Response(null, { status: found }) : json({ id: Number(topic), post_stream: { posts: found ? [found] : [] } });
};
const approved = (file, posts, thread = [], today = "2026-12-24", asked) =>
  readApproved(file, thread, daysFromPosts(thread, roster, file.dates).days, roster, today, forum(posts, asked), () => {});

test("the feed reads the approved posts and no other, and reading one again changes nothing", async () => {
  const asked = [];
  const r = await approved(FILE, { "77/1": SEPARATE }, [], "2026-12-24", asked);
  assert.deepEqual(asked, ["https://us.forums.blizzard.com/en/wow/t/77/1.json"], "the post the maintainer left out is never asked for");
  assert.deepEqual([r.errors, r.repeated, r.days.map(dayKey)], [[], [], ["77/1"]]);
  const { file, changes } = mergeHotfixes(clone(FILE), r.days, r.repeated);
  assert.deepEqual([file, changes], [FILE, []], "the hand-written half is carried across");
});

test("a post approved ahead of time waits for its day", async () => {
  const early = await approved({ ...FILE, days: [] }, {}, [], "2026-12-21");
  assert.deepEqual([early.days, early.errors], [[], []]);
  assert.match(early.warnings.join(), /topic 77, post 1: waits for 2026-12-22/);
});

test("once the thread lists the changes, its entry takes the place of the separate post's day", async () => {
  const entry = { date: "2026-12-22", post: 30, version: 1, general: 0, scopes: [{ class: "Mage", lines: 3 }, { class: "Rogue", lines: 2 }] };
  const all = await approved(FILE, { "77/1": SEPARATE }, [post(30, { Mage: MAGE, Rogue: ROGUE }, "2026-12-22T21:00:00Z")]);
  assert.deepEqual([all.days, all.repeated, all.errors], [[], ["77/1"], []]);
  const whole = mergeHotfixes(clone(FILE), [entry, ...all.days], all.repeated);
  assert.deepEqual(whole.file.days.map(dayKey), ["30", "29"]);
  assert.ok(whole.changes.some(c => /^now in the thread, so its own day is dropped: 2026-12-22 \(topic 77, post 1\)/.test(c)));
  assert.deepEqual(mergeHotfixes(clone(whole.file), [entry], all.repeated).changes, [], "and the next night is quiet");

  const half = await approved(FILE, { "77/1": SEPARATE }, [post(30, { Mage: MAGE }, "2026-12-22T21:00:00Z")]);
  const { file } = mergeHotfixes(clone(FILE), [{ ...entry, scopes: [entry.scopes[0]] }, ...half.days], half.repeated);
  assert.deepEqual(file.days.slice(0, 2).map(d => [dayKey(d), d.scopes.map(s => s.class)]), [["30", ["Mage"]], ["77/1", ["Rogue"]]], "each class is listed once");
  assert.equal(file.days[1].scopes[0].summary, written.summary);
});

test("a thread post the feed left out never takes the approved day away", async () => {
  const at = "2026-12-22T21:00:00Z", copy = { Mage: MAGE, Rogue: ROGUE };
  const misdated = post(30, "<p><strong>November 2, 2026</strong></p>" + list(copy), at);
  assert.equal(daysFromPosts([misdated], roster).days.length, 0, "the feed cannot place it");
  for (const [file, entry] of [[FILE, misdated], [{ ...FILE, dates: { 30: null } }, post(30, copy, at)]]) {
    const r = await approved(file, { "77/1": SEPARATE }, [entry]);
    assert.deepEqual([r.days.map(dayKey), r.repeated], [["77/1"], []]);
  }
  const filed = { ...FILE, days: [{ date: "2026-12-22", post: 30, version: 1, general: 0, scopes: [{ class: "Mage", lines: 3 }, { class: "Rogue", lines: 2 }] }] };
  assert.deepEqual((await approved(filed, { "77/1": SEPARATE }, [misdated])).repeated, ["77/1"], "a thread day already on the page still counts");
});

test("an approved post that cannot be read is named and keeps its day, and a rate limit ends the round", async () => {
  for (const [answer, why] of [[404, /HTTP 404/], [undefined, /the post is gone/], [{ ...SEPARATE, staff: false }, /not a Blizzard post/],
    [{ ...SEPARATE, version: 1 }, /invalid or older version/], [post(1, "<p>Withdrawn.</p>", SEPARATE.created_at, { version: 3 }), /still shows its changes for 2026-12-22/]]) {
    const r = await approved(FILE, { "77/1": answer });
    assert.equal(r.errors.length, 1);
    assert.match(r.errors[0], why);
    assert.match(r.errors[0], /^topic 77, post 1: /);
    assert.deepEqual(mergeHotfixes(clone(FILE), r.days, r.repeated).file, FILE, "the page keeps what is on file");
  }
  const asked = [], two = { ...FILE, posts: [APPROVED, { ...APPROVED, topic: 79 }] };
  await approved(two, { "77/1": 429, "79/1": SEPARATE }, [], "2026-12-24", asked);
  assert.equal(asked.length, 1);
  await assert.rejects(fetchPost({ topic: "77/../9", post: 1 }, 1, () => assert.fail("no request")), /expected a topic/);
  await assert.rejects(fetchPost({ topic: 77, post: 1 }, 1, async () => json({ id: 9, post_stream: { posts: [SEPARATE] } })), /asked for topic 77, got 9/);
});

const errorsFor = hotfixes => validateData({ ...data, hotfixes }, { today: "2026-12-24" }).filter(e => e.startsWith("hotfixes.json"));
test("validation: a separate day needs the maintainer's entry, and each rule catches its own mistake", () => {
  assert.deepEqual(errorsFor(FILE), []);
  assert.deepEqual(errorsFor({ ...FILE, posts: [...FILE.posts, { topic: 80, post: 2, date: "2027-01-05", decided: "2026-12-24" }] }), [], "a change may be approved before it is live");
  for (const [mutate, want] of [
    [f => { f.posts = {}; }, /posts must be a list/],
    [f => { f.posts[0].topic = "77"; }, /needs the forum topic's number/],
    [f => { f.posts[0].topic = 42; }, /is in the hotfix thread/],
    [f => { f.posts[0].date = "soon"; }, /date must be the day/],
    [f => { delete f.posts[1].date; }, /date must be the day/],
    [f => { f.posts[0].decided = "2026-12-25"; }, /decided must be the day/],
    [f => { f.posts[1].topic = 77; }, /is listed twice/],
    [f => { f.posts.shift(); }, /needs an entry in posts/],
    [f => { f.posts[0].date = null; }, /needs an entry in posts/],
    [f => { f.days[0].date = "2026-12-23"; }, /needs an entry in posts/],
    [f => { f.days.splice(1, 0, clone(f.days[0])); }, /the post is listed twice/],
    [f => { delete f.days[0].topic; }, /post must be a reply's number/]
  ]) {
    const f = clone(FILE);
    mutate(f);
    assert.ok(errorsFor(f).some(e => want.test(e)), `${want} from ${JSON.stringify(errorsFor(f))}`);
  }
});

/* The nightly job validates before it publishes. If the thread's own entry carries an earlier
   date than the day it replaces, the bug check already made may not turn into an error. */
test("a bug check through a separate day still stands after the thread's entry replaces that day", () => {
  const d = clone(data);
  d.hotfixes = { ...clone(FILE), days: [{ date: "2026-12-21", post: 30, version: 1, general: 0, scopes: [{ class: "Mage", lines: 3 }] }] };
  d.discord.scan.hotfixesThrough = "2026-12-22";
  for (const b of d.discord.bugs) if (b.status === "open") b.hotfixesChecked = "2026-12-22";
  const about = () => validateData(d).filter(e => /after the newest hotfix day/.test(e));
  assert.deepEqual(about(), []);
  d.hotfixes.posts = [];
  assert.ok(about().length, "without the entry it is a mistake");
});

test("on the page a separate day links to its own post, and only then does the feed say it has one", () => {
  const feed = hotfixes => hotfixFeed(hotfixes, data.specs, []).summary;
  assert.deepEqual(feed(FILE).days.map(d => d.url), ["https://us.forums.blizzard.com/en/wow/t/77/1", "https://us.forums.blizzard.com/en/wow/t/42/29"]);
  assert.equal(feed(FILE).separate, true);
  assert.equal("separate" in feed({ ...FILE, days: FILE.days.slice(1) }), false);
  const ranks = p => p.specs.map(s => [s.id, s.rank, s.consensus?.tier, s.consensus?.score]);
  assert.deepEqual(ranks(buildPayload({ ...data, hotfixes: FILE })), ranks(buildPayload({ ...data, hotfixes: null })), "display only");
});

/* The morning look, against a stand-in for the forum. */
const NOW = "2026-12-24T15:00:00Z";
const staff = (topic, n, at, title, category_id = 347) => ({ topic_id: topic, post_number: n, created_at: at, topic_title: title, category_id });
function blizzard({ tracker, posts = {}, thread = [] }) {
  const asked = [];
  const stream = [post(1, "<p>Rolling copy.</p>", "2026-11-06T00:00:00Z"), ...thread].map((p, i) => ({ ...p, id: i + 1 }));
  const fetchImpl = async url => {
    asked.push(url);
    if (url.endsWith("/site.json")) return json({ categories: [{ id: 346 }, { id: 347, parent_category_id: 346 }, { id: 353, parent_category_id: 23 }] });
    if (url.includes("/blizzard-tracker/")) {
      const before = new URL(url).searchParams.get("before");
      return json({ posts: tracker.filter(p => !before || p.created_at < before).slice(0, 2) });
    }
    if (url.endsWith("/t/42.json")) return json({ id: 42, post_stream: { stream: stream.map(p => p.id), posts: stream } });
    return forum(posts)(url);
  };
  return { asked, look: (hotfixes = { thread: THREAD, days: [] }) => lookForTuning({ hotfixes, specs: data.specs }, NOW, fetchImpl, () => {}) };
}
const TUNING = staff(77, 1, "2026-12-21T18:54:00Z", "Mage and Rogue Tuning");
const OLD = staff(60, 1, "2026-12-01T18:00:00Z", "Class Tuning");

test("the look names a tuning post the thread lacks, with its classes, and reads only the Forever forums", async () => {
  const b = blizzard({ tracker: [staff(90, 1, "2026-12-23T18:00:00Z", "Mage Tuning", 353), staff(42, 29, "2026-12-22T01:00:00Z", "Hotfixes"), TUNING, staff(61, 5, "2026-12-20T18:00:00Z", "Mage lockout question"), OLD],
    posts: { "77/1": SEPARATE, "61/5": post(5, "<p>Thanks, we are looking.</p>", "2026-12-20T18:00:00Z") } });
  const r = await b.look();
  assert.deepEqual([r.since, r.read, r.decided], ["2026-12-10", 2, 0]);
  assert.deepEqual(r.found, [{ topic: 77, post: 1, title: "Mage and Rogue Tuning", posted: "2026-12-21", classes: [{ class: "Mage", lines: 3 }, { class: "Rogue", lines: 2 }], url: "https://us.forums.blizzard.com/en/wow/t/77/1" }]);
  assert.match(lookLines(r).join("\n"), /1 for the maintainer to decide on:\n- Posted 2026-12-21, topic 77, post 1: Mage 3 lines, Rogue 2 lines\. .*\/t\/77\/1$/);
  assert.ok(!b.asked.some(u => /\/t\/(90|60)\//.test(u)), "not another game's forum, and nothing older than the look goes back");
  assert.equal(LOOK_BACK, 14);
});

test("the look is quiet about a post the thread repeated or the maintainer ruled on, and names only the classes still missing", async () => {
  const posts = { "77/1": SEPARATE }, tracker = [TUNING, OLD];
  const both = post(30, { Mage: MAGE, Rogue: ROGUE }, "2026-12-22T21:00:00Z"), one = post(30, { Mage: MAGE }, "2026-12-22T21:00:00Z");
  assert.deepEqual((await blizzard({ tracker, posts, thread: [both] }).look()).found, []);
  assert.deepEqual((await blizzard({ tracker, posts, thread: [one] }).look()).found[0].classes, [{ class: "Rogue", lines: 2 }]);
  for (const entry of FILE.posts.map(p => ({ ...p, topic: 77 }))) {
    const b = blizzard({ tracker });
    const r = await b.look({ thread: THREAD, posts: [entry], days: [] });
    assert.deepEqual([r.read, r.decided, r.found], [0, 1, []], `date ${entry.date}`);
    assert.match(lookLines(r)[0], /0 read, 1 already decided\. None lists class changes the thread lacks\.$/);
  }
});

test("a tuning post in a shape the reader does not know is named, not passed over", async () => {
  for (const [title, body] of [["Class Tuning Incoming", "<p>Rune Bolt deals 5% more damage.</p>"], ["Balance Druid Adjustments", "<p>Soon.</p>"],
    ["Notes", "<p><strong>Balance</strong></p><ul><li><strong>Mage</strong><ul><li>A.</li></ul></li></ul>"]]) {
    const r = await blizzard({ tracker: [{ ...TUNING, topic_title: title }, OLD], posts: { "77/1": post(1, body, TUNING.created_at) } }).look();
    assert.deepEqual(r.found.map(f => f.classes), [[]], title);
    assert.match(lookLines(r)[1], /could not count its changes\. Read it/);
  }
});

test("a look that did not finish never reads as nothing found", async () => {
  const tracker = [TUNING, OLD];
  await assert.rejects(blizzard({ tracker: [] }).look(), /no list of Blizzard posts/);
  await assert.rejects(blizzard({ tracker, posts: { "77/1": 429 } }).look(), /HTTP 429/);
  const busy = Array.from({ length: 60 }, (_, i) => staff(100 + i, 1, new Date(Date.parse(NOW) - i * 60000).toISOString(), "Notes"));
  await assert.rejects(blizzard({ tracker: busy }).look(), /more than 12 pages/);
  await assert.rejects(lookForTuning({ hotfixes: { thread: THREAD, days: [] }, specs: data.specs }, NOW, async () => json({ categories: [] }), () => {}), /not where it was/);
});
