/* Read Blizzard's WoW: Forever hotfix thread and update data/hotfixes.json.

     node src/fetch-hotfixes.mjs          read the thread, write the file if anything changed
     node src/fetch-hotfixes.mjs --dry    read and report, write nothing

   The thread is a public Discourse topic, served as JSON to a plain request: no browser, no
   login and no key. This is the one fetch in the project that runs unattended
   (.github/workflows/hotfixes.yml), which is safe because of what it may write: dates, post
   numbers, class and tree names that are already in the roster, and counts. No sentence
   from the thread reaches the repo, so nothing a post says can end up on the page.

   Exit codes: 0 read (changed or not), 1 the thread could not be read or parsed. A failure
   writes nothing, so the file on disk stays the last good read. */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { DATA } from "./load.mjs";
import { rosterOf, daysFromPosts, mergeHotfixes, formatHotfixes } from "./hotfixes.mjs";

const HEADERS = { "user-agent": "Mozilla/5.0 (compatible; hotfix-feed-reader)", accept: "application/json" };
const CHUNK = 20;

async function getJson(url, fetchImpl) {
  const res = await fetchImpl(url, { headers: HEADERS, redirect: "follow", signal: AbortSignal.timeout(30_000) });
  if (!res.ok) throw new Error(`${url} returned HTTP ${res.status}`);
  const type = res.headers.get("content-type") ?? "";
  if (!type.includes("json")) throw new Error(`${url} returned ${type || "no content type"}, not JSON`);
  return res.json();
}

/* Every post of the topic. Discourse sends the first 20 with the topic and lists the rest
   by id; those are fetched in chunks. */
export async function fetchThreadPosts(thread, fetchImpl = fetch) {
  const topic = await getJson(`${thread.url}.json`, fetchImpl);
  if (topic.id !== thread.topic) throw new Error(`asked for topic ${thread.topic}, got ${topic.id}`);
  const posts = [...(topic.post_stream?.posts ?? [])];
  const have = new Set(posts.map(p => p.id));
  const missing = (topic.post_stream?.stream ?? []).filter(id => !have.has(id));
  for (let i = 0; i < missing.length; i += CHUNK) {
    const q = missing.slice(i, i + CHUNK).map(id => `post_ids[]=${id}`).join("&");
    const more = await getJson(`${thread.url}/posts.json?${q}`, fetchImpl);
    posts.push(...(more.post_stream?.posts ?? []));
  }
  if (posts.length === 0) throw new Error("the thread returned no posts");
  return posts;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const dry = process.argv.includes("--dry");
  const path = join(DATA, "hotfixes.json");
  const existing = JSON.parse(readFileSync(path, "utf8"));
  const specs = JSON.parse(readFileSync(join(DATA, "specs.json"), "utf8"));
  try {
    const posts = await fetchThreadPosts(existing.thread);
    const { days, warnings, errors } = daysFromPosts(posts, rosterOf(specs));
    for (const w of warnings) console.log("note: " + w);
    if (errors.length) throw new Error(errors.join("; "));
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
