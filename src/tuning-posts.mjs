/* Has Blizzard posted class tuning outside its hotfix thread?  (owner request 2026-12-24)

     npm run hotfixes:look      or  node src/tuning-posts.mjs

   Blizzard put its first three separate tuning posts into the thread as well, so the feed had
   them. The fourth, the Mage buffs of December 22, stayed out of it, and the page went without.
   This reads Blizzard's own posts of the last two weeks in the Forever forums and names each one
   that lists class changes the thread does not have and the maintainer has not ruled on. It writes
   nothing: the maintainer decides, and the answer goes in data/hotfixes.json under "posts".

   Exit codes: 0 looked (whatever it found), 1 it could not look, so nothing is known. */
import { readFileSync } from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { DATA } from "./load.mjs";
import { dayKey, notInThread, pacificDate, parseHotfixPost, rosterOf } from "./hotfixes.mjs";
import { fetchPost, fetchThreadPosts, FORUM, getJson } from "./fetch-hotfixes.mjs";

const FOREVER = 346; // the "WoW: Forever" forum; its sub-forums name it as their parent
export const LOOK_BACK = 14;
/* Far above an ordinary two weeks (three pages, 16 posts). Past it the look is incomplete. */
const PAGES = 12, POSTS = 40;

export async function lookForTuning({ hotfixes, specs }, now, fetchImpl = fetch, wait = sleep) {
  const roster = rosterOf(specs);
  const since = new Date(Date.parse(now) - LOOK_BACK * 864e5).toISOString();
  const { categories } = await getJson(`${FORUM}/en/wow/site.json`, fetchImpl, wait);
  const forums = new Set((categories ?? []).filter(c => c.id === FOREVER || c.parent_category_id === FOREVER).map(c => c.id));
  if (!forums.has(FOREVER)) throw new Error("the Forever forum is not where it was");

  // Blizzard's posts, newest first, from every forum it writes in.
  const recent = [];
  for (let page = 0, before = ""; ; page++) {
    if (page === PAGES) throw new Error(`more than ${PAGES} pages of Blizzard posts since ${since.slice(0, 10)}`);
    const { posts } = await getJson(`${FORUM}/en/wow/groups/blizzard-tracker/posts.json${before && `?before=${encodeURIComponent(before)}`}`, fetchImpl, wait);
    if (!Array.isArray(posts) || (!page && !posts.length)) throw new Error("no list of Blizzard posts");
    recent.push(...posts.filter(p => p.created_at >= since));
    if (!posts.length || posts.at(-1).created_at < since) break;
    before = posts.at(-1).created_at;
  }
  const decided = new Set((hotfixes.posts ?? []).map(dayKey));
  const separate = recent.filter(p => forums.has(p.category_id) && p.topic_id !== hotfixes.thread.topic)
    .map(p => ({ topic: p.topic_id, post: p.post_number, title: p.topic_title }));
  const open = separate.filter(p => !decided.has(dayKey(p)));
  if (open.length > POSTS) throw new Error(`${open.length} Blizzard posts to read, more than ${POSTS}`);

  const found = [];
  const thread = open.length ? await fetchThreadPosts(hotfixes.thread, fetchImpl, hotfixes.days, wait) : [];
  for (const entry of open) {
    await wait(1000);
    const p = await fetchPost(entry, 1, fetchImpl, wait);
    const { hasClasses, scopes, unread } = parseHotfixPost(p.cooked, roster), posted = pacificDate(p.created_at);
    const missing = new Set(notInThread(p, posted, thread, roster));
    const classes = [...missing].map(c => ({ class: c, lines: scopes.filter(s => s.class === c).reduce((n, s) => n + s.lines, 0) }));
    /* A post that calls itself tuning, or names a class in its title, in a shape the reader
       does not know. A topic's title says nothing about the replies in it. */
    const titled = entry.post === 1 && (/\btuning\b/i.test(entry.title) || [...roster.keys()].some(c => new RegExp(`\\b${c}s?\\b`, "i").test(entry.title)));
    if (classes.length || (!hasClasses && unread.length) || (titled && !scopes.length))
      found.push({ ...entry, posted, classes, url: `${FORUM}/en/wow/t/${entry.topic}/${entry.post}` });
  }
  return { since: since.slice(0, 10), read: open.length, decided: separate.length - open.length, found };
}

export function lookLines({ since, read, decided, found }) {
  return [
    `Blizzard's Forever posts outside the hotfix thread since ${since}: ${read} read${decided ? `, ${decided} already decided` : ""}. ` +
      (found.length ? `${found.length} for the maintainer to decide on:` : "None lists class changes the thread lacks."),
    ...found.map(f => `- Posted ${f.posted}, topic ${f.topic}, post ${f.post}: ` +
      (f.classes.map(c => `${c.class} ${c.lines} line${c.lines === 1 ? "" : "s"}`).join(", ") || "about a class, but this reader could not count its changes. Read it") +
      `. "${f.title}" ${f.url}`)
  ];
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const load = name => JSON.parse(readFileSync(join(DATA, `${name}.json`), "utf8"));
  try {
    console.log(lookLines(await lookForTuning({ hotfixes: load("hotfixes"), specs: load("specs") }, new Date().toISOString())).join("\n"));
  } catch (e) {
    console.error("Blizzard's posts were not all read, so a tuning post may be missing: " + (e?.message ?? e));
    process.exitCode = 1;
  }
}
