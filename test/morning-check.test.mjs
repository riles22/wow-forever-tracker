import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { reviewDate, pendingReview } from "../src/check-morning.mjs";

const repo = "example/tracker", day = "2026-12-13";
const pr = {
  number: 27, state: "open",
  base: { ref: "main", repo: { full_name: repo } },
  head: { ref: "claude/creator-watch", repo: { full_name: repo }, sha: "a".repeat(40) }
};
const response = (body, status = 200) => ({ ok: status === 200, status, json: async () => body });
const file = { type: "file", path: "data/reviews/" + day + ".json", size: 2, content: "e30=", encoding: "base64" };

test("scheduled runs check the last 20:37 UTC deadline, while manual runs check today", () => {
  assert.equal(reviewDate(day + "T20:37:00Z", true), day);
  assert.equal(reviewDate("2026-12-14T01:50:00Z", true), day);
  assert.equal(reviewDate("2026-12-15T15:06:24Z", true), "2026-12-14");
  assert.equal(reviewDate("2027-01-01T20:36:59Z", true), "2026-12-31");
  assert.equal(reviewDate("2026-12-14T01:50:00Z", false), "2026-12-14");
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
  for (const token of ['cron: "37 20 * * *"', "workflow_dispatch:", "pull-requests: read", "contents: read",
    "github.ref == 'refs/heads/main'", "persist-credentials: false", "ref: main", "timeout-minutes: 5",
    "run: node src/check-morning.mjs"]) assert.ok(yaml.includes(token), token);
  assert.doesNotMatch(yaml, /: write|secrets\.|pull_request_target|continue-on-error|--record/);
});
