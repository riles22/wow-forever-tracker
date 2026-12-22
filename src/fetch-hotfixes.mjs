/* Read Blizzard's WoW: Forever hotfix thread and update data/hotfixes.json.

     node src/fetch-hotfixes.mjs          read the thread, write the file if anything changed
     node src/fetch-hotfixes.mjs --dry    read and report, write nothing

   The thread is a public Discourse topic, served as JSON to a plain request: no browser, no
   login and no key. This is the one fetch in the project that runs unattended
   (.github/workflows/hotfixes.yml), which is safe because of what it may write: dates, post
   numbers, class and tree names that are already in the roster, and counts. No sentence
   from the thread reaches the repo, so nothing a post says can end up on the page.

   Exit codes: 0 read (changed or not), 1 the thread could not be read or parsed. A failure
   writes nothing, so the file on disk stays the last good read. One post this reader cannot
   place is left out and the rest still lands: the workflow's last step then fails the run,
   after publishing, so a person looks (a wrong date is answered in hotfixes.json's "dates").
   The same goes for a day on file whose post no longer has the changes: it stays on the page
   and is named, because this reader never deletes one. */
import { appendFileSync, readFileSync, writeFileSync } from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { DATA } from "./load.mjs";
import { rosterOf, daysFromPosts, mergeHotfixes, formatHotfixes } from "./hotfixes.mjs";

const HEADERS = { "user-agent": "Mozilla/5.0 (compatible; hotfix-feed-reader)", accept: "application/json" };
const CHUNK = 20;
const FORUM = "https://us.forums.blizzard.com";
const positiveId = id => Number.isSafeInteger(id) && id > 0;

async function readJson(url, fetchImpl) {
  const opts = { headers: HEADERS, redirect: "manual", signal: AbortSignal.timeout(30_000) };
  let res = await fetchImpl(url, opts);
  // Allow Discourse to canonicalize a short topic link on the same forum only.
  for (let i = 0; i < 3 && res.status >= 300 && res.status < 400; i++) {
    const location = res.headers.get("location");
    if (!location) throw new Error("forum redirect without a destination");
    const next = new URL(location, url);
    if (next.origin !== FORUM || next.username || next.password) throw new Error("unexpected forum redirect");
    url = next.href;
    res = await fetchImpl(url, opts);
  }
  const type = res.headers.get("content-type") ?? "";
  if (!res.ok) {
    const error = new Error(`${url} returned HTTP ${res.status}`);
    // Leave rate limits, challenges and explicit server pauses alone.
    error.retryable = [500, 502, 503, 504].includes(res.status) && !/html/i.test(type) &&
      !res.headers.get("retry-after") && !res.headers.get("cf-mitigated");
    await res.body?.cancel();
    throw error;
  }
  if (!type.includes("json")) throw new Error(`${url} returned ${type || "no content type"}, not JSON`);
  return res.json();
}

const TRANSIENT = new Set(["ECONNRESET", "ETIMEDOUT", "EAI_AGAIN", "UND_ERR_CONNECT_TIMEOUT", "UND_ERR_SOCKET"]);
async function getJson(url, fetchImpl, wait) {
  for (let attempt = 0; ; attempt++) {
    try { return await readJson(url, fetchImpl); }
    catch (error) {
      const transient = error.retryable || error.name === "TimeoutError" || TRANSIENT.has(error.cause?.code ?? error.code);
      if (!transient || attempt >= 2) throw error;
      await wait(1000 * 2 ** attempt);
    }
  }
}

/* Every post of the topic. Discourse sends the first 20 with the topic and lists the rest
   by id; those are fetched in chunks. */
export async function fetchThreadPosts(thread, fetchImpl = fetch, previousDays = [], wait = sleep) {
  if (!positiveId(thread?.topic) || thread.url !== `${FORUM}/en/wow/t/${thread.topic}`) {
    throw new Error("expected the Blizzard US hotfix topic URL");
  }
  const topic = await getJson(`${thread.url}.json`, fetchImpl, wait);
  if (topic.id !== thread.topic) throw new Error(`asked for topic ${thread.topic}, got ${topic.id}`);
  const ids = topic.post_stream?.stream;
  if (!Array.isArray(ids) || !ids.length) throw new Error("the thread returned no posts or no stream");
  if (!ids.every(positiveId) || new Set(ids).size !== ids.length) throw new Error("invalid or duplicate post IDs in the stream");

  // A partial page can still contain valid class changes. Require every advertised
  // post exactly once before the parser sees any of them.
  const versions = new Map(previousDays.map(day => [day.post, day.version]));
  const posts = new Map();
  const numbers = new Set();
  function collect(page, expected) {
    if (!Array.isArray(page)) throw new Error("missing post list");
    for (const post of page) {
      if (!expected.has(post?.id) || posts.has(post.id)) throw new Error("unexpected or duplicate post ID");
      if (post.topic_id !== undefined && post.topic_id !== thread.topic) throw new Error("post from another topic");
      if (!positiveId(post.post_number) || numbers.has(post.post_number)) throw new Error("invalid or duplicate post number");
      if (post.staff === true && typeof post.cooked !== "string") throw new Error("missing staff post body");
      // Never let a missing version fall back to 1 or a stale copy clear an edit warning.
      if (post.staff === true && post.post_number > 1 &&
          (!positiveId(post.version) || post.version < (versions.get(post.post_number) ?? 1))) {
        throw new Error(`invalid or older version for staff post ${post.post_number}`);
      }
      posts.set(post.id, post);
      numbers.add(post.post_number);
    }
  }
  collect(topic.post_stream.posts, new Set(ids));
  const missing = ids.filter(id => !posts.has(id));
  for (let i = 0; i < missing.length; i += CHUNK) {
    const batch = missing.slice(i, i + CHUNK);
    const q = batch.map(id => `post_ids[]=${id}`).join("&");
    const more = await getJson(`${thread.url}/posts.json?${q}`, fetchImpl, wait);
    collect(more.post_stream?.posts, new Set(batch));
    if (batch.some(id => !posts.has(id))) throw new Error("incomplete page of hotfix posts");
  }
  return ids.map(id => posts.get(id));
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const dry = process.argv.includes("--dry");
  const path = join(DATA, "hotfixes.json");
  const existing = JSON.parse(readFileSync(path, "utf8"));
  const specs = JSON.parse(readFileSync(join(DATA, "specs.json"), "utf8"));
  try {
    const posts = await fetchThreadPosts(existing.thread, fetch, existing.days);
    const { days, warnings, errors } = daysFromPosts(posts, rosterOf(specs), existing.dates, existing.days);
    for (const w of warnings) console.log("note: " + w);
    for (const e of errors) console.log((process.env.GITHUB_ACTIONS ? "::warning::" : "needs a person: ") + e);
    if (errors.length && process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, "attention=true\n");
    if (days.length === 0) throw new Error("no post with a Classes section was found; the thread's layout may have changed");
    const { file, changes } = mergeHotfixes(existing, days);
    const text = formatHotfixes(file);
    const changed = text !== formatHotfixes(existing);
    console.log(`${posts.length} posts read, ${days.length} hotfix days with class changes, newest ${file.days[0].date}`);
    for (const c of changes) console.log("  " + c);
    if (!changed) console.log("no change");
    else if (dry) console.log("dry run: data/hotfixes.json not written");
    else { writeFileSync(path, text); console.log("data/hotfixes.json written"); }
  } catch (e) {
    console.error("hotfix thread not read: " + (e?.message ?? e));
    process.exit(1);
  }
}
