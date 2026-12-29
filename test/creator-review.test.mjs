import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { collectOne, feedEntries, pendingVideos, review, translated, yt } from "../src/creator-review.mjs";

const now = Date.parse("2026-12-12T12:00:00Z"), day = 86400000;
const iso = t => new Date(t).toISOString(), pause = 20 * 3600000;
const creator = { id: "one", channelId: "UC" + "a".repeat(22), approved: "2026-12-01" };
const other = { ...creator, id: "two", channelId: "UC" + "b".repeat(22) };
const data = { watch: { since: "2026-12-01" }, creators: [creator], seen: [] };
const video = i => ({ id: "example" + String(i).padStart(4, "0"), creator: creator.id, published: iso(now - i * 3600000) });
const xml = (videos, channel = creator.channelId) => `<feed><yt:channelId>${channel.slice(2)}</yt:channelId>${videos.map(v =>
  `<entry><yt:videoId>${v.id}</yt:videoId><yt:channelId>${channel}</yt:channelId><published>${v.published}</published></entry>`
).join("")}</feed>`;
const response = text => ({ ok: true, text: async () => text });
function scratch(t) {
  const dir = mkdtempSync(join(tmpdir(), "forever-creator-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}
const saved = dir => JSON.parse(readFileSync(join(dir, "pending.json"), "utf8"));

test("only approved channels are fetched; invalid feed identities, entries and saved candidates are rejected", async t => {
  const v = video(0);
  assert.deepEqual(feedEntries(xml([v]), creator), [v]);
  for (const body of ["<html/>", xml([v], other.channelId), xml([v]).replace(creator.channelId, other.channelId),
    xml([{ ...v, id: "bad" }]), xml([{ ...v, published: "invalid" }])]) assert.throws(() => feedEntries(body, creator));
  assert.deepEqual(pendingVideos(data, [v, v, null, { ...video(1), published: 12 }, { ...video(2), creator: "unknown" },
    { ...video(3), published: iso(now+1) }, video(999), { ...video(4), id: "invalid" }], now), [v]);
  const requests = [];
  const result = await review({ ...data, creators: [creator, { ...other, approved: null }, { ...other, channelId: "bad" }] },
    { dir: scratch(t), now, get: async (url, options) => { requests.push([url, options]); return response("invalid"); } });
  assert.deepEqual(result.errors, [creator.id]);
  assert.equal(result.checked, 0);
  assert.equal(requests.length, 1);
  assert.equal(requests[0][0], "https://www.youtube.com/feeds/videos.xml?channel_id=" + creator.channelId);
  assert.equal(requests[0][1].redirect, "error");
  assert.ok(requests[0][1].signal instanceof AbortSignal);
  assert.equal(requests[0][1].headers, undefined);
});

test("newest 12 in order, with the full backlog kept across feed changes and reviewed IDs removed", async t => {
  const dir = scratch(t), list = Array.from({ length: 15 }, (_, i) => video(i));
  const get = async () => response(xml([...list].reverse()));
  const download = v => { assert.ok(list.some(x => x.id === v.id)); return "ready"; };
  const scan = await review(data, { dir, now, get, download: () => assert.fail("scan only") });
  assert.equal(scan.pending, 15);
  assert.deepEqual(scan.outcomes, []);
  const run = await review(data, { dir, now, get, download, collect: true });
  assert.deepEqual(run.outcomes.map(v => v.id), list.slice(0, 12).map(v => v.id));
  assert.deepEqual(saved(dir).pending, list);
  const seen = list.slice(0, 12).map(v => ({ video: v.id }));
  await review({ ...data, seen }, { dir, now, get: async () => response(xml([list[0]])), download, collect: true });
  assert.deepEqual(saved(dir).pending, list.slice(12));
  assert.deepEqual(data.seen, []);
});

for (const [code, status] of [[429, "rate-limited"], [403, "blocked"]]) {
  test(`HTTP ${code} at either stage stops requests until the next morning's run`, async t => {
    for (const stage of ["feed", "captions"]) {
      const dir = scratch(t), calls = [];
      const get = async () => {
        calls.push("feed");
        return stage === "feed" ? { ok: false, status: code } : response(xml([video(0), video(1)]));
      };
      const download = () => { calls.push("captions"); return status; };
      const result = await review({ ...data, creators: stage === "feed" ? [creator, other] : [creator] },
        { dir, now, get, download, collect: true });
      assert.deepEqual(calls, stage === "feed" ? ["feed"] : ["feed", "captions"]);
      assert.equal(result.pausedUntil, iso(now + pause));
      const held = await review(data, { dir, now: now + pause - 1, get, download, collect: true });
      assert.equal(held.pausedUntil, result.pausedUntil);
      assert.deepEqual(calls, stage === "feed" ? ["feed"] : ["feed", "captions"]);
      const resumed = await review(data, { dir, now: now + day - 10 * 60000, get: async () => response(xml([])), download });
      assert.equal(resumed.checked, 1);
      assert.equal(resumed.pausedUntil, null);
      assert.equal(resumed.pending, stage === "feed" ? 0 : 2);
    }
  });
}

test("yt-dlp ignores config and cookies, suppresses retries and detects blocks even on exit zero", () => {
  for (const [stderr, status] of [["HTTP Error 429", "rate-limited"], ["HTTP Error 403", "blocked"], ["Sign in", "blocked"]]) {
    const result = yt(["--dump-single-json"], "https://example.invalid/", (exe, args, options) => {
      assert.equal(exe, "yt-dlp");
      assert.ok(args.includes("--ignore-config") && args.includes("--skip-download") && args.includes("--no-playlist"));
      assert.doesNotMatch(args.join(" "), /cookie|password/i);
      for (const key of ["--retries", "--extractor-retries"]) assert.equal(args[args.indexOf(key)+1], "0");
      assert.ok(options.timeout > 0);
      return { status: 0, stderr, stdout: "ignored" };
    });
    assert.deepEqual(result, { status });
  }
});

test("one private, age-restricted or removed video is skipped; a bot check still stops the run", async t => {
  const fail = stderr => yt(["--dump-single-json"], "https://example.invalid/", () => ({ status: 1, stderr, stdout: "" })).status;
  for (const stderr of ["ERROR: [youtube] x: Private video. Sign in if you've been granted access to this video",
    "ERROR: [youtube] x: Sign in to confirm your age. This video may be inappropriate for some users.",
    "ERROR: [youtube] x: Join this channel to get access to members-only content like this video",
    "ERROR: [youtube] x: Video unavailable. This video has been removed by the uploader"]) assert.equal(fail(stderr), "unavailable", stderr);
  assert.equal(fail("ERROR: [youtube] x: Sign in to confirm you’re not a bot. Use --cookies"), "blocked");
  const dir = scratch(t), closed = () => ({ status: "unavailable" });
  assert.equal(collectOne(video(0), creator.channelId, dir, now, closed), "wait", "it may still open within two days");
  assert.equal(collectOne({ ...video(0), published: iso(now - 2 * day) }, creator.channelId, dir, now, closed), "unavailable");
  const list = [video(0), video(1)];
  const run = await review(data, { dir, now, get: async () => response(xml(list)), collect: true,
    download: v => v.id === list[0].id ? "unavailable" : "ready" });
  assert.deepEqual(run.outcomes.map(v => v.status), ["unavailable", "ready"]);
  assert.equal(run.pausedUntil, null);
});

test("the video a block was met on is tried last the next morning", async t => {
  const dir = scratch(t), list = [video(0), video(1), video(2)], tried = [];
  const get = async () => response(xml(list));
  const download = v => { tried.push(v.id); return v.id === list[0].id ? "blocked" : "ready"; };
  await review(data, { dir, now, get, download, collect: true });
  assert.deepEqual(tried.splice(0), [list[0].id]);
  await review(data, { dir, now: now + day, get, download, collect: true });
  assert.deepEqual(tried, [list[1].id, list[2].id, list[0].id]);
});

const metadata = { id: video(0).id, channel_id: creator.channelId, live_status: "not_live", duration: 60,
  subtitles: {}, automatic_captions: {} };
test("wait for live and processing videos, defer empty tracks for 48h, skip only long former streams", t => {
  const dir = scratch(t);
  const read = (patch, age = 2 * day) => collectOne({ ...video(0), published: iso(now - age) }, creator.channelId,
    dir, now, () => ({ stdout: JSON.stringify({ ...metadata, ...patch }) }));
  for (const live_status of ["is_live", "is_upcoming", "post_live"]) assert.equal(read({ live_status }), "wait");
  assert.equal(read({ live_status: "was_live", duration: 3601 }), "stream");
  assert.equal(read({ live_status: "was_live", duration: 3600 }), "no-captions");
  assert.equal(read({ duration: 5000 }), "no-captions");
  assert.equal(read({}, 2 * day - 1), "wait");
  for (const patch of [{ id: "wrong" }, { channel_id: "wrong" }, { duration: 0 }, { live_status: "unknown" },
    { subtitles: null }, { subtitles: { en: {} } }, { automatic_captions: { en: [{ ext: "json3" }] } }])
    assert.equal(read(patch), "unverified");
  assert.equal(collectOne(video(0), creator.channelId, dir, now, () => ({ stdout: "{" })), "fetch-failed");
});

test("request exactly one preferred English VTT, replace incomplete files and reuse complete captions", t => {
  const v = video(0), tracks = [{ ext: "vtt" }];
  for (const [manual, lang, flag] of [[{ en: tracks }, "en", "--write-subs"], [{}, "en-orig", "--write-auto-subs"]]) {
    const dir = scratch(t), calls = [];
    const file = join(dir, v.id + "." + lang + ".vtt");
    writeFileSync(file, "WEBVTT\n\n");
    const run = (args, url) => {
      calls.push(args);
      assert.equal(url, "https://www.youtube.com/watch?v=" + v.id);
      if (args.includes("--dump-single-json")) return { stdout: JSON.stringify({ ...metadata, subtitles: manual,
        automatic_captions: { en: tracks, "en-orig": tracks, es: tracks } }) };
      assert.equal(args[0], flag);
      assert.equal(args[args.indexOf("--sub-langs")+1], lang);
      assert.equal(args[args.indexOf("--sleep-subtitles")+1], "4");
      assert.doesNotMatch(args.join(" "), /cookie|password/i);
      writeFileSync(file, "WEBVTT\r\n\r\n00:00:01.000 --> 00:00:02.000\r\nExample\r\n");
      return {};
    };
    assert.equal(collectOne(v, creator.channelId, dir, now, run), "ready");
    assert.equal(calls.length, 2);
    assert.equal(collectOne(v, creator.channelId, dir, now, () => assert.fail("already cached")), "ready");
  }
});

// The addresses follow the shape YouTube used on 2026-12-28, without their signatures.
const captions = query => [{ ext: "json3", url: "https://www.youtube.com/api/timedtext?" + query + "&fmt=json3" },
  { ext: "vtt", url: "https://www.youtube.com/api/timedtext?" + query + "&fmt=vtt" }];
const original = captions("v=example0000&kind=asr&lang=en");
const dub = ["ar", "uk"].flatMap(lang => captions("v=example0000&kind=asr&lang=" + lang + "&tlang=en"));

test("a dub's captions translated back into English are told apart from the creator's own words", () => {
  assert.ok(dub.every(translated));
  assert.ok(!original.some(translated));
  assert.ok(!captions("v=example0000&lang=en-GB&tlang=en").some(translated), "English to English changes nothing");
  assert.ok(captions("v=example0000&kind=asr&tlang=en").every(translated), "a translation from an unnamed language");
  for (const track of [undefined, null, {}, { ext: "vtt" }, { ext: "vtt", url: "not an address" }]) assert.equal(translated(track), false);
});

test("a translated track is never fetched: the original is, or the video waits like one without captions", t => {
  const collect = (automatic_captions, { age = 0, subtitles = {} } = {}) => {
    const dir = scratch(t), asked = [];
    const status = collectOne({ ...video(0), published: iso(now - age) }, creator.channelId, dir, now, args => {
      if (args.includes("--dump-single-json")) return { stdout: JSON.stringify({ ...metadata, subtitles, automatic_captions }) };
      const lang = args[args.indexOf("--sub-langs") + 1];
      asked.push(lang);
      writeFileSync(join(dir, video(0).id + "." + lang + ".vtt"), "WEBVTT\n\n00:00:01.000 --> 00:00:02.000\nExample\n");
      return {};
    });
    return [status, ...asked];
  };
  assert.deepEqual(collect({ en: dub, "en-orig": original, ar: captions("kind=asr&lang=ar") }), ["ready", "en-orig"]);
  assert.deepEqual(collect({ en: original }), ["ready", "en"], "a plain automatic English track still counts");
  assert.deepEqual(collect({ en: dub, "en-US": original }), ["ready", "en-US"], "a later original beats an earlier translation");
  // yt-dlp would take the last track of the list, wherever the original stands in it.
  const [first, last] = [[...original, ...dub], [...dub, ...original]];
  assert.deepEqual(collect({ en: first, "en-orig": original }), ["ready", "en-orig"]);
  assert.deepEqual(collect({ en: first }, { age: 2 * day }), ["unverified"], "an original that would not be the one fetched");
  assert.deepEqual(collect({ en: last }), ["ready", "en"]);
  assert.deepEqual(collect({ en: dub }, { subtitles: { en: captions("lang=en") } }), ["ready", "en"], "the creator's own subtitles");
  assert.deepEqual(collect({ en: dub }), ["wait"], "YouTube may still caption the original");
  assert.deepEqual(collect({ en: dub }, { age: 2 * day }), ["no-captions"]);
  assert.deepEqual(collect({ en: dub, "en-orig": [{ ext: "json3" }] }, { age: 2 * day }), ["unverified"], "an original in another shape");
});

test("a sign-in interstitial stops the entire pass, including existing pending downloads", async t => {
  const dir = scratch(t);
  await review(data, { dir, now, get: async () => response(xml([video(0)])) });
  const result = await review({ ...data, creators: [creator, other] }, { dir, now, collect: true,
    get: async () => response("<html>Sign in</html>"), download: () => assert.fail("blocked") });
  assert.deepEqual(result.errors, [creator.id]);
  assert.equal(result.pending, 1);
  assert.equal(result.pausedUntil, iso(now + pause));
});

test("a failed caption tool preserves the checked feed count without exposing diagnostics", async t => {
  const dir = scratch(t);
  await assert.rejects(review(data, { dir, now, collect: true, get: async () => response(xml([video(0)])),
    download: () => { throw Error("diagnostic"); } }), /diagnostic/);
  assert.deepEqual(JSON.parse(readFileSync(join(dir, "scan.json"), "utf8")), {
    checkedAt: iso(now), checked: 1, total: 1, pending: 1, outcome: "partial"
  });
});
