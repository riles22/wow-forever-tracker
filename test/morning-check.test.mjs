import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { reviewDate, pendingReview } from "../src/check-morning.mjs";
import { loadData } from "../src/load.mjs";
import { raidBenchmark } from "../src/raid-benchmark.mjs";

const repo = "example/tracker", day = "2026-12-13";
const pr = {
  number: 27, state: "open",
  base: { ref: "main", repo: { full_name: repo } },
  head: { ref: "claude/creator-watch", repo: { full_name: repo }, sha: "a".repeat(40) }
};
const response = (body, status = 200) => ({ ok: status === 200, status, json: async () => body });
const file = { type: "file", path: "data/reviews/" + day + ".json", size: 2, content: "e30=", encoding: "base64" };

test("scheduled runs check the last 16:37 UTC deadline, while manual runs check today", () => {
  const daily = "37 16 * * *", early = "7 9 6 1 *";
  assert.equal(reviewDate(day + "T16:37:00Z", daily), day);
  assert.equal(reviewDate("2026-12-14T01:50:00Z", daily), day);
  assert.equal(reviewDate("2026-12-15T15:06:24Z", daily), "2026-12-14");
  assert.equal(reviewDate("2027-01-01T16:36:59Z", daily), "2026-12-31");
  for (const byHand of ["", undefined]) assert.equal(reviewDate("2026-12-14T01:50:00Z", byHand), "2026-12-14");
  assert.equal(reviewDate("2027-01-06T09:07:00Z", early), "2027-01-06", "each schedule has its own deadline");
  assert.equal(reviewDate("2027-01-07T00:20:00Z", early), "2027-01-06");
});

test("read evidence only from the pinned head of the same repository's open morning PR", async () => {
  for (const other of [{ state: "closed" }, { head: { ...pr.head, repo: { full_name: "other/tracker" } } },
    { base: { ...pr.base, ref: "other" } }, { head: { ...pr.head, ref: "other" } }]) {
    const urls = [];
    assert.deepEqual(await pendingReview(repo, day, url => {
      urls.push(url);
      return response([{ ...pr, ...other }]);
    }), {});
    assert.equal(urls.length, 1);
  }
  const urls = [];
  const result = await pendingReview(repo, day, url => {
    urls.push(url);
    return response(urls.length === 1 ? [pr] : file);
  });
  assert.deepEqual(result, { number: 27, bytes: Buffer.from("{}"), evidence: {} });
  assert.deepEqual(urls, [
    "https://api.github.com/repos/example/tracker/pulls?state=open&base=main&head=example%3Aclaude%2Fcreator-watch",
    "https://api.github.com/repos/example/tracker/contents/" + file.path + "?ref=" + pr.head.sha
  ]);
});

test("missing receipt, API outage and malformed file are distinct", async () => {
  const check = result => pendingReview(repo, day, url => url.includes("/pulls?") ? response([pr]) : result);
  assert.deepEqual(await check(response(null, 404)), { number: 27 });
  await assert.rejects(check(response(null, 503)), /inspect/);
  await assert.rejects(pendingReview(repo, day, () => response(null, 403)), /open reviews/);
  for (const changes of [{ type: "symlink" }, { size: 0 }, { content: "x".repeat(6001) }, { path: "other" }])
    await assert.rejects(check(response({ ...file, ...changes })), /Unexpected/);
});

test("the post-morning check runs separately with read-only permissions on main", () => {
  const yaml = readFileSync(new URL("../.github/workflows/morning-review.yml", import.meta.url), "utf8");
  /* Each raid comparison day has an early check: GitHub starts these hours late,
     and the day ends at 00:00 UTC. The dates come from the data, so a moved unlock fails here. */
  const [first, ...early] = [...yaml.matchAll(/- cron: "(.+?)"/g)].map(m => m[1]);
  assert.equal(first, "37 16 * * *");
  const guide = readFileSync(new URL("../CLAUDE.md", import.meta.url), "utf8"), [minute, hour] = first.split(" ");
  assert.equal(guide.split(`${hour}:${minute} UTC`).length, 3, "the guide gives the same time in both places");
  const d = loadData();
  assert.deepEqual(early.map(c => c.split(" ").slice(2)), raidBenchmark(d, d.sources.raids.unlock).checkpoints
    .map(c => [String(+c.date.slice(8)), String(+c.date.slice(5, 7)), "*"]));
  for (const c of early) assert.ok(+c.split(" ")[1] <= 17, "early enough to read a page before the day ends");
  for (const token of ["SCHEDULE: ${{ github.event.schedule }}", "workflow_dispatch:", "pull-requests: read", "contents: read",
    "github.ref == 'refs/heads/main'", "persist-credentials: false", "ref: main", "timeout-minutes: 5",
    "run: node src/check-morning.mjs"]) assert.ok(yaml.includes(token), token);
  assert.doesNotMatch(yaml, /: write|secrets\.|pull_request_target|continue-on-error|--record/);
});
