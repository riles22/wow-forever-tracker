import test from "node:test";
import assert from "node:assert/strict";
import { fetchThreadPosts } from "../src/fetch-hotfixes.mjs";

const thread = { topic: 42, url: "https://us.forums.blizzard.com/en/wow/t/42" };
const post = id => ({ id, topic_id: 42, post_number: id, version: 1, staff: true, cooked: "<p>Example</p>" });
const topic = (stream, posts = [post(1)]) => Response.json({ id: 42, post_stream: { stream, posts } });
const page = posts => Response.json({ post_stream: { posts } });

test("transient errors retry only the failed request with a bounded backoff", async () => {
  const waits = [], requests = [];
  const posts = await fetchThreadPosts(thread, async url => {
    requests.push(url);
    if (requests.length === 1) return topic([1, 2]);
    if (requests.length === 2) throw new TypeError("fetch failed", { cause: { code: "ECONNRESET" } });
    if (requests.length === 3) return new Response(null, { status: 503 });
    return page([post(2)]);
  }, [], ms => waits.push(ms));
  assert.equal(posts.length, 2);
  assert.deepEqual(waits, [1000, 2000]);
  assert.equal(requests.length, 4);
  assert.equal(new Set(requests.slice(1)).size, 1);
  let calls = 0;
  await assert.rejects(fetchThreadPosts(thread, async () => {
    calls++;
    return new Response(null, { status: 502 });
  }, [], () => {}), /HTTP 502/);
  assert.equal(calls, 3);
});

test("a dropped request is tried again over HTTP/1.1 and over HTTP/2, and an unknown error is not", async () => {
  const tried = async code => {
    let calls = 0;
    const read = fetchThreadPosts(thread, async () => {
      if (++calls === 1) throw new TypeError("fetch failed", { cause: { code } });
      return topic([1]);
    }, [], () => {});
    await read.catch(() => {});
    return calls;
  };
  for (const code of ["ECONNRESET", "UND_ERR_SOCKET", "UND_ERR_INFO", "ERR_HTTP2_STREAM_ERROR"]) assert.equal(await tried(code), 2, code);
  assert.equal(await tried("ERR_INVALID_URL"), 1);
});

test("rate limits, access blocks, server pauses, challenges and malformed responses never retry", async () => {
  for (const reply of [
    new Response(null, { status: 429 }), new Response(null, { status: 403 }),
    new Response(null, { status: 503, headers: { "retry-after": "300" } }),
    new Response(null, { status: 503, headers: { "cf-mitigated": "challenge" } }),
    new Response("blocked", { status: 503, headers: { "content-type": "text/html" } }),
    new Response("{", { headers: { "content-type": "application/json" } })
  ]) {
    let calls = 0;
    await assert.rejects(fetchThreadPosts(thread, async () => { calls++; return reply; }, [], () => {}));
    assert.equal(calls, 1);
  }
});

test("every requested post is accounted for across full and partial batches in topic order", async () => {
  const ids = Array.from({ length: 43 }, (_, i) => i + 1);
  const sizes = [];
  const posts = await fetchThreadPosts(thread, async (url, opts) => {
    assert.equal(opts.redirect, "manual");
    if (url === thread.url + ".json") return topic(ids);
    const batch = new URL(url).searchParams.getAll("post_ids[]").map(Number);
    sizes.push(batch.length);
    return page(batch.reverse().map(post));
  });
  assert.deepEqual(sizes, [20, 20, 2]);
  assert.deepEqual(posts.map(p => p.id), ids);
});

test("an unreadable stream or partial page never becomes a successful read", async () => {
  for (const [stream, posts, error] of [
    [undefined, [], /no stream/],
    [[1, 1], [], /duplicate post IDs/],
    [[1, "2"], [], /invalid/],
    [[1, 2, 3], [post(2)], /incomplete page/],
    [[1, 2], undefined, /missing post list/],
    [[1, 2], [post(2), post(2)], /duplicate post ID/],
    [[1, 2], [post(3)], /unexpected/],
    [[1, 2], [{ ...post(2), post_number: 1 }], /duplicate post number/],
    [[1, 2], [{ ...post(2), topic_id: 43 }], /another topic/],
    [[1, 2], [{ ...post(2), cooked: null }], /staff post body/]
  ]) {
    const fetch = async url => url.endsWith("/42.json") ? topic(stream) : page(posts);
    await assert.rejects(fetchThreadPosts(thread, fetch), error);
  }
});

test("an absent or older post version cannot make an edited summary look reviewed", async () => {
  const prior = [{ post: 2, version: 3 }];
  for (const version of [undefined, 2, 3, 4]) {
    const read = fetchThreadPosts(thread, async () => topic([1, 2], [post(1), { ...post(2), version }]), prior);
    if (version >= 3) assert.equal((await read)[1].version, version);
    else await assert.rejects(read, /invalid or older version/);
  }
});

test("only the configured Blizzard endpoint and same-forum redirects may be read", async () => {
  await assert.rejects(fetchThreadPosts({ ...thread, url: thread.url + "?other" }, () => assert.fail("unexpected fetch")), /topic URL/);
  const redirect = location => new Response(null, { status: 302, headers: { location } });
  let requests = 0;
  await assert.rejects(fetchThreadPosts(thread, async () => {
    requests++;
    return redirect("https://example.org/elsewhere");
  }), /unexpected forum redirect/);
  assert.equal(requests, 1);
  const canonical = "https://us.forums.blizzard.com/en/wow/t/hotfixes/42.json";
  const posts = await fetchThreadPosts(thread, async url => url === canonical ? topic([1]) : redirect("/en/wow/t/hotfixes/42.json"));
  assert.deepEqual(posts, [post(1)]);
  await assert.rejects(fetchThreadPosts(thread, async () => redirect(canonical)), /HTTP 302/);
});
