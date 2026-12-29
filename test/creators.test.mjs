/* Creator takes: validation, what reaches the page, and the promise that none of it reaches
   a letter. The creators and takes here are made up; none is a real person or a real video. */
import test from "node:test";
import assert from "node:assert/strict";
import { loadData } from "../src/load.mjs";
import { validateData, TAKE_MAX } from "../src/validate.mjs";
import { buildPayload } from "../src/build.mjs";
import { creatorFixture } from "./fixtures/creators.mjs";

const data = loadData();
const clone = v => JSON.parse(JSON.stringify(v));
const hunter = data.specs.filter(s => s.class === "Hunter");
const mage = data.specs.find(s => s.class === "Mage");

const FIXTURE = creatorFixture(data.specs);
const withCreators = c => ({ ...data, creators: c });
const errs = c => validateData(withCreators(c), { today: "2026-12-07" }).filter(e => e.startsWith("creators.json"));

test("the committed creators file validates, and so does the fixture", () => {
  assert.deepEqual(validateData(data, { today: "2099-01-01" }).filter(e => e.startsWith("creators.json")), []);
  assert.deepEqual(errs(FIXTURE), []);
});

/* The page prints this line beside every take and in the footer. Only a reviewed edit changes it. */
test("a creator's credit line speaks to readers, not to the owner", () => {
  const privateCredit = /\b(?:owner|maintainer|riles22|approved by|picked by|our pick|we (?:chose|picked|approved))\b/i;
  for (const c of data.creators.creators) assert.doesNotMatch(c.credential, privateCredit, c.name);
});

test("validation refuses what the lane promises not to hold", () => {
  const cases = [
    [f => { delete f.creators[0].approved; }, /approved .* must be a real/],
    [f => { f.creators[0].approved = "2026-12-08"; }, /in the future/],
    [f => { f.creators[0].kind = "expert"; }, /kind must be one of/],
    [f => { f.creators[0].class = "Monk"; }, /needs a class from the roster/],
    [f => { f.creators[0].specs = [mage.id]; }, /specs must be spec ids of class Hunter/],
    [f => { f.creators[1].class = "Mage"; }, /only a specialist carries class/],
    [f => { f.creators[0].credential = "x"; }, /credential must say/],
    [f => { f.creators[0].links = {}; }, /at least one link/],
    [f => { f.creators[0].links.youtube = "http://www.youtube.com/@example"; }, /https address on www\.youtube\.com/],
    [f => { f.creators[0].links.guide = "https://boosts.example/guide"; }, /https address on www\.icy-veins\.com or www\.wowhead\.com/],
    [f => { f.creators[0].links.discord = "https://discord.gg/x"; }, /link "discord" is not one of/],
    [f => { delete f.creators[0].channelId; }, /needs its channelId/],
    [f => { f.creators.push(clone(f.creators[0])); }, /listed twice/],
    [f => { f.takes[1].creator = "nobody"; }, /not an approved creator/],
    [f => { f.takes[1].spec = hunter[1].id; delete f.takes[0].supersededBy; }, /outside Test Hunter's specs/],
    [f => { f.takes[1].spec = mage.id; delete f.takes[0].supersededBy; }, /tracked for Hunter, not Mage/],
    [f => { delete f.takes[1].spec; f.takes[1].class = "Hunter"; delete f.takes[0].supersededBy; }, /class-wide take is outside their scope/],
    [f => { f.takes[2].spec = hunter[0].id; }, /exactly one of spec/],
    [f => { f.takes[1].url = "https://example.com/video"; }, /url must be the https address/],
    [f => { f.takes[1].text = "x".repeat(TAKE_MAX + 1); }, /never a transcript/],
    [f => { f.takes[1].date = "2026-12-08"; }, /in the future/],
    [f => { f.takes[0].supersededBy = "general-hunter"; }, /same creator's take on the same spec/],
    [f => { f.takes[1].date = "2026-12-01"; }, /superseded by an older take/],
    [f => { f.seen[0].video = "short"; }, /11-character video id/],
    [f => { f.seen[1].outcome = "maybe"; }, /outcome must be one of/],
    [f => { f.seen.push(clone(f.seen[0])); }, /listed twice/],
    [f => { f.takes[0].date = "2026-12-03"; }, /take "hunter-old" is dated 2026-12-03, but its video came out on 2026-12-02/],
    [f => { f.takes[0].url += "&t=95s"; f.seen[0].date = "2026-12-01"; }, /take "hunter-old" is dated 2026-12-02, but its video came out on 2026-12-01/],
    [f => { f.seen.push({ video: "ccccccccccc", creator: "test-general", date: "2026-12-05", outcome: "takes" }); }, /take "general-hunter" is dated 2026-12-06, but its video/],
    [f => { f.watch.since = "soon"; }, /watch\.since must be a real/]
  ];
  for (const [mutate, want] of cases) {
    const f = clone(FIXTURE);
    mutate(f);
    const e = errs(f);
    assert.ok(e.some(x => want.test(x)), `${want} not in: ${e.join(" | ") || "(no errors)"}`);
  }
});

test("a spec gets its creators' live takes, newest first; a superseded take stays off the page", () => {
  const P = buildPayload(withCreators(FIXTURE));
  const first = P.specs.find(s => s.id === hunter[0].id);
  assert.deepEqual(first.takes.map(t => [t.who, t.date, t.classWide, t.general]), [["Test General", "2026-12-06", true, true], ["Test Hunter", "2026-12-05", false, false]]);
  assert.ok(first.takes.every(t => t.url && t.credential && t.text));
  const other = P.specs.find(s => s.id === hunter[1].id);
  assert.deepEqual(other.takes.map(t => t.who), ["Test General"], "the class-wide take reaches every spec of the class");
  assert.deepEqual(P.specs.find(s => s.id === mage.id).takes.map(t => t.url), ["https://www.wowhead.com/forever/guide/example"]);
  assert.deepEqual(P.creators.creators.map(c => [c.name, c.kind, c.class, c.url]), [["Test Hunter", "specialist", "Hunter", "https://www.youtube.com/@example"], ["Test General", "general", null, "https://www.youtube.com/@example2"]]);
  assert.ok(!JSON.stringify(P).includes("ddddddddddd"), "the seen list stays out of the page");
});

test("takes never reach a letter, a score or a rank", () => {
  const letters = P => P.specs.map(s => [s.id, s.ratings, s.consensus, s.rank, s.moved]);
  assert.deepEqual(letters(buildPayload(withCreators(FIXTURE))), letters(buildPayload(withCreators(null))));
  assert.deepEqual(letters(buildPayload(data)), letters(buildPayload(withCreators(null))));
});

test("with no creators file the page payload still builds, with an empty lane", () => {
  const P = buildPayload(withCreators(null));
  assert.deepEqual(P.creators, { since: null, creators: [] });
  assert.ok(P.specs.every(s => s.takes.length === 0));
});
