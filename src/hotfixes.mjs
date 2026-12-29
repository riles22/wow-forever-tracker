/* The hotfix feed's pure half: read one post of Blizzard's Forever hotfix thread, or a tuning
   post it made outside the thread, merge what it says into data/hotfixes.json, and shape the
   feed for the page. No network and no clock here; src/fetch-hotfixes.mjs does the fetching.

   What is taken from a post is deliberately small: its date, and for its "Classes" section
   which classes and talent trees it names and how many change lines each has. None of
   Blizzard's wording is stored. The one-line summary of a change is written separately, in
   this tracker's own words, and the merge below carries it across re-reads. */

const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
const VOID = new Set(["br", "hr", "img", "wbr"]);
const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
const decode = s => s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
  if (e[0] !== "#") return ENTITIES[e.toLowerCase()] ?? m;
  const n = e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
  return Number.isFinite(n) && n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : m;
});

/* A small tolerant HTML reader: enough for a forum post's paragraphs, lists and emphasis.
   A close tag with no open one is ignored; an unclosed element ends with its parent. */
export function parseHtml(html) {
  const root = { tag: "#root", children: [] };
  const stack = [root];
  const re = /<(\/?)([a-zA-Z][a-zA-Z0-9]*)\b[^>]*>|([^<]+)/g;
  let m;
  while ((m = re.exec(String(html ?? "")))) {
    if (m[3] !== undefined) { stack.at(-1).children.push({ text: decode(m[3]) }); continue; }
    const tag = m[2].toLowerCase();
    if (m[1]) {
      for (let i = stack.length - 1; i > 0; i--) if (stack[i].tag === tag) { stack.length = i; break; }
    } else {
      const node = { tag, children: [] };
      stack.at(-1).children.push(node);
      if (!VOID.has(tag) && !m[0].endsWith("/>")) stack.push(node);
    }
  }
  return root;
}

const squash = s => s.replace(/\s+/g, " ").trim();
const isList = n => n.tag === "ul" || n.tag === "ol";
const textOf = (n, skipLists = false) => n.text !== undefined ? n.text
  : skipLists && isList(n) ? "" : n.children.map(c => textOf(c, skipLists)).join("");
const kids = n => n.children.filter(c => c.tag || squash(c.text));
const items = list => list.children.filter(c => c.tag === "li");

/* "December 7, 2026" -> "2026-12-07"; anything else is not a date heading. */
export function parseHeadingDate(text) {
  const m = /^([A-Za-z]+)\s+(\d{1,2}),\s*(\d{4})$/.exec(squash(text));
  if (!m) return null;
  const month = MONTHS.indexOf(m[1].toLowerCase());
  if (month === -1) return null;
  const iso = `${m[3]}-${String(month + 1).padStart(2, "0")}-${String(Number(m[2])).padStart(2, "0")}`;
  return new Date(iso + "T00:00:00Z").toISOString().slice(0, 10) === iso ? iso : null;
}

/* A heading is an <h1>..<h6>, or a paragraph that is nothing but bold text. */
function headingText(n) {
  if (/^h[1-6]$/.test(n.tag ?? "")) return squash(textOf(n));
  if (n.tag !== "p") return null;
  const k = kids(n);
  return k.length && k.every(c => c.tag === "strong" || c.tag === "b") ? squash(textOf(n)) : null;
}
/* A change line in a loose list is wrapped in a paragraph; read through it. */
const ownText = li => squash(textOf(li, true));
/* A list item that only names something: bold text (bare, or in its own paragraph, as a
   "loose" list writes it), then at most a nested list. */
const isBold = n => n.tag === "strong" || n.tag === "b";
function leadName(li) {
  const k = kids(li);
  if (!k.length || !(isBold(k[0]) || (k[0].tag === "p" && headingText(k[0]) !== null))) return null;
  const name = squash(textOf(k[0]));
  return name && ownText(li) === name ? name : null;
}
const nested = li => li.children.find(isList) ?? null;
/* Blizzard's commentary on a change, not a change: left out of the line counts. */
const isDevNote = li => /^developers?[’']?\s*notes?\b/i.test(ownText(li));
const changeLines = list => list ? items(list).filter(li => !isDevNote(li)).length : 0;

/* The roster as the parser needs it: class name -> (tree name or alias, lowercased -> the
   roster's spelling of that tree). Both Feral rows share the tree "Feral". */
export function rosterOf(specs) {
  const classes = new Map();
  for (const s of specs) {
    if (!classes.has(s.class)) classes.set(s.class, new Map());
    for (const n of [s.spec, ...(s.aliases ?? [])]) classes.get(s.class).set(n.toLowerCase(), s.spec);
  }
  return classes;
}

/* "Classes", and the near misses a person would read the same way. */
const isClassesHeading = h => /^class(es)?( (changes|updates|tuning|adjustments))?$/i.test(h);

/* The words of a change line, for telling whether two posts list the same change. */
const wordsOf = text => new Set(text.toLowerCase().match(/[a-z]+|\d+(?:\.\d+)?%?/g) ?? []);

/* One post -> { date, hasClasses, scopes, general, warnings, unread, said }.
   scopes: [{ class, spec?, lines }] in the post's order, one per class (lines under the
   class itself) and one per talent tree it names. general counts Classes lines filed under
   no class. said holds each class line's words for notInThread, and is never written down.
   Only the first dated block is read, so the rolling first post of the thread, which stacks
   every day, would yield just its newest. */
export function parseHotfixPost(cooked, roster) {
  const out = { date: null, hasClasses: false, scopes: [], general: 0, warnings: [], unread: [], said: [] };
  const classByLower = new Map([...roster.keys()].flatMap(c => [[c.toLowerCase(), c], [c.toLowerCase() + "s", c]]));
  const add = (cls, spec, li) => {
    out.said.push({ class: cls, words: wordsOf(ownText(li)) });
    const hit = out.scopes.find(s => s.class === cls && s.spec === spec);
    if (hit) hit.lines++;
    else out.scopes.push(spec === undefined ? { class: cls, lines: 1 } : { class: cls, spec, lines: 1 });
  };
  const classList = (cls, list) => {
    for (const li of items(list)) {
      const name = leadName(li);
      if (name) {
        let tree = roster.get(cls).get(name.toLowerCase());
        if (!tree) out.warnings.push(`${cls}: "${name}" is not a talent tree in the roster; its lines are counted for the whole class`);
        /* A plain line that is exactly another tree's name starts that tree: Blizzard has
           left a tree heading unbolded inside the list of the tree before it. */
        for (const sub of nested(li) ? items(nested(li)) : []) {
          const other = roster.get(cls).get(ownText(sub).toLowerCase());
          if (other && !nested(sub)) { tree = other; continue; }
          if (!isDevNote(sub)) add(cls, tree, sub);
        }
      } else if (!isDevNote(li)) add(cls, undefined, li);
    }
  };
  let inClasses = false, cls = null, section = null;
  for (const n of parseHtml(cooked).children) {
    if (!n.tag) continue;
    const h = headingText(n);
    if (h !== null) {
      const date = parseHeadingDate(h);
      if (date) {
        if (out.date) break;
        out.date = date; inClasses = false; cls = null; section = null;
      } else if (isClassesHeading(h)) { inClasses = true; cls = null; out.hasClasses = true; section = null; }
      else if (inClasses && classByLower.has(h.toLowerCase())) cls = classByLower.get(h.toLowerCase());
      else { inClasses = false; cls = null; section = h; }
      continue;
    }
    /* A class filed under a heading this reader does not know would otherwise vanish. PvP
       and dungeon sections name classes as a matter of course, and are not PvE tuning. */
    if (!inClasses && isList(n) && section && !/player versus player|pvp|dungeon|raid/i.test(section)) {
      const named = [section, ...items(n).map(leadName)].find(x => x && classByLower.has(x.toLowerCase()));
      if (named) out.unread.push(`"${classByLower.get(named.toLowerCase())}" is named under a heading other than Classes, and those lines were not read`);
    }
    if (!inClasses || !isList(n)) continue;
    if (cls) { classList(cls, n); continue; }
    for (const li of items(n)) {
      const name = leadName(li);
      const named = name ? classByLower.get(name.toLowerCase()) : null;
      if (named) { if (nested(li)) classList(named, nested(li)); }
      else if (name) out.general += changeLines(nested(li));
      else if (!isDevNote(li)) out.general += 1;
    }
  }
  return out;
}

/* The calendar day, US Pacific, of an ISO instant: the day Blizzard's own headings use. */
export const pacificDate = iso => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Los_Angeles", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(iso));

/* Thread posts -> day records. Only staff posts after the first are read (the first is a
   rolling copy of the rest). A post with a Classes section and no date heading takes the
   Pacific day it was posted, and says so. A dated heading more than a week from its post
   is refused: that is a misread or a typo, and either way not something to publish. Only
   that post is left out, and `errors` names it for a person; every other day still goes
   through. `dates` (post number -> date, from data/hotfixes.json) is how the person
   answers: a date replaces what the heading says, and null means a person has dealt with
   the post, so it is passed over (a day written by hand for it stays on file).
   `known` is the days already on file. The merge keeps a day the thread no longer gives, so
   one whose post has lost its class changes, or is gone, is named here for a person too. */
export function daysFromPosts(posts, roster, dates = {}, known = []) {
  const days = [], warnings = [], errors = [];
  for (const p of posts) {
    if (!p || p.post_number <= 1 || p.staff !== true || typeof p.cooked !== "string") continue;
    if (dates[p.post_number] === null) continue;
    const r = parseHotfixPost(p.cooked, roster);
    // A post with a Classes section names classes elsewhere too (a Paladin quest, say).
    if (!r.hasClasses) for (const u of r.unread) errors.push(`post ${p.post_number}: ${u}`);
    if (!r.hasClasses || (r.scopes.length === 0 && r.general === 0)) continue;
    const posted = pacificDate(p.created_at);
    const date = dates[p.post_number] ?? r.date ?? posted;
    const gap = Math.abs(Date.parse(date + "T00:00:00Z") - Date.parse(posted + "T00:00:00Z")) / 864e5;
    if (gap > 7 && !dates[p.post_number]) { errors.push(`post ${p.post_number}: heading date ${date} is ${gap} days from the day it was posted (${posted})`); continue; }
    for (const w of r.warnings) warnings.push(`post ${p.post_number}: ${w}`);
    days.push({ date, post: p.post_number, version: Number.isInteger(p.version) ? p.version : 1, ...(r.date ? {} : { dateFrom: "posted" }), general: r.general, scopes: r.scopes });
  }
  for (const d of known) {
    if (d.topic !== undefined || dates[d.post] === null || days.some(x => x.post === d.post) || errors.some(e => e.startsWith(`post ${d.post}:`))) continue;
    errors.push(`post ${d.post}: ${posts.some(p => p?.post_number === d.post) ? "it no longer lists" : "it is gone from the thread, and with it"} the class changes on file for ${d.date}, which the page still shows`);
  }
  return { days, warnings, errors };
}

/* ---------- tuning posts outside the thread ---------- */

/* Which classes of a separate post the thread has not repeated (owner request 2026-12-24).
   Blizzard put its first three separate tuning posts into the thread on the day each went
   live, one of them split over two days and one mostly reworded. So this goes class by class:
   the thread has a class once an entry carries at least half its lines, each paired with a line
   of its own. On those posts a real repeat carried 80% or more, and an unrelated entry none.
   Only entries from the post's own time to six days after `day` count, because the next
   week's tuning may use the same words with other numbers. */
const ALIKE = 0.7;
/* How alike two change lines are: the share of the lighter line's words that the other has, so
   a longer rewording still counts. The more lines use a word, the less it weighs: tuning posts
   repeat one stock phrase on every line, and it is the spell's name and the number that tell
   the lines apart. */
function likeness(lines) {
  const uses = new Map();
  for (const l of lines) for (const w of l.words) uses.set(w, (uses.get(w) ?? 0) + 1);
  const weight = words => words.reduce((n, w) => n + Math.log((lines.length + 1) / uses.get(w)), 0);
  return (a, b) => weight([...a.words].filter(w => b.words.has(w))) / Math.min(weight([...a.words]), weight([...b.words]));
}
/* How many of `mine` have a line in `theirs`, the closest pairs first and no line used twice. */
function pairs(mine, theirs, alike) {
  const left = new Set(mine), free = new Set(theirs);
  const close = mine.flatMap(a => theirs.map(b => ({ a, b, how: alike(a, b) }))).filter(x => x.how >= ALIKE).sort((x, y) => y.how - x.how);
  for (const { a, b } of close) if (left.has(a) && free.has(b)) { left.delete(a); free.delete(b); }
  return mine.length - left.size;
}
export function notInThread(p, day, threadPosts, roster) {
  const until = Date.parse(day) + 7 * 864e5;
  const thread = threadPosts.filter(t => t?.staff === true && t.post_number > 1 && typeof t.cooked === "string")
    .map(t => ({ at: t.created_at, said: parseHotfixPost(t.cooked, roster).said }));
  const entries = thread.filter(t => Date.parse(t.at) >= Date.parse(p.created_at) && Date.parse(pacificDate(t.at)) < until);
  const { said } = parseHotfixPost(p.cooked, roster);
  const alike = likeness([...said, ...thread.flatMap(t => t.said)]);
  return [...new Set(said.map(s => s.class))].filter(cls => {
    const mine = said.filter(s => s.class === cls);
    return !entries.some(e => pairs(mine, e.said.filter(s => s.class === cls), alike) * 2 >= mine.length);
  });
}

/* A post the maintainer approved (data/hotfixes.json, "posts") -> its day, without the classes the
   thread has since repeated. `day` is null when none is left: the thread's own entry stands
   in its place. The date is the reviewed one, because Blizzard announces a change before it
   is live. */
export function dayFromPost(p, { topic, post, date }, threadPosts, roster) {
  const r = parseHotfixPost(p.cooked, roster);
  if (!r.scopes.length) return { day: null, warnings: [], error: "it lists no class changes this reader can count" };
  const left = new Set(notInThread(p, date, threadPosts, roster));
  const scopes = r.scopes.filter(s => left.has(s.class));
  return { day: scopes.length ? { date, post, topic, version: p.version, general: r.general, scopes } : null, warnings: r.warnings, error: null };
}

/* A day is known by its post in the thread, or by topic and post outside it. */
export const dayKey = d => d.topic === undefined ? String(d.post) : `${d.topic}/${d.post}`;
const dayName = d => d.topic === undefined ? `post ${d.post}` : `topic ${d.topic}, post ${d.post}`;

const scopeKey = s => `${s.class}|${s.spec ?? ""}`;
export const scopeLabel = s => s.spec ? `${s.spec} ${s.class}` : s.class;
const WRITTEN = ["summary", "direction", "summaryVersion", "reach"];
export const byNewest = (a, b) => b.date.localeCompare(a.date) || b.post - a.post || (b.topic ?? 0) - (a.topic ?? 0);

/* Fold freshly read days into the file. The counted fields are replaced; what was written
   by hand is carried across: a day's note, and a scope's summary, direction,
   summaryVersion and reach, matched by class and tree. A day the thread no longer returns is
   kept. `repeated` holds the keys of separate posts the thread now carries in full: those
   days go, so a change is never listed twice.
   Returns the new file and what changed, in words. */
export function mergeHotfixes(existing, readDays, repeated = []) {
  const changes = [];
  const prior = new Map((existing.days ?? []).map(d => [dayKey(d), d]));
  const seen = new Set(repeated);
  const days = readDays.map(d => {
    seen.add(dayKey(d));
    const old = prior.get(dayKey(d));
    const oldScopes = new Map((old?.scopes ?? []).map(s => [scopeKey(s), s]));
    const scopes = d.scopes.map(s => {
      const o = oldScopes.get(scopeKey(s));
      return o ? { ...s, ...Object.fromEntries(WRITTEN.filter(k => o[k] !== undefined).map(k => [k, o[k]])) } : s;
    });
    const { scopes: _counted, ...meta } = d;
    const next = { ...meta, ...(old?.note !== undefined ? { note: old.note } : {}), scopes };
    if (!old) changes.push(`new: ${d.date} (${dayName(d)}): ${d.scopes.map(scopeLabel).join(", ") || "no class named"}`);
    else {
      const now = new Set(d.scopes.map(scopeKey));
      for (const o of old.scopes ?? []) if (!now.has(scopeKey(o))) changes.push(`${d.topic === undefined ? "removed by Blizzard" : "removed by Blizzard, or now in the thread"}: ${old.date} ${scopeLabel(o)}${o.summary ? " (its summary went with it)" : ""}`);
      if (JSON.stringify(old) !== JSON.stringify(next)) changes.push(`updated: ${d.date} (${dayName(d)}), version ${old.version} to ${d.version}`);
    }
    return next;
  });
  for (const [key, d] of prior) {
    if (!seen.has(key)) days.push(d);
    else if (repeated.includes(key)) changes.push(`now in the thread, so its own day is dropped: ${d.date} (${dayName(d)})`);
  }
  days.sort(byNewest);
  return { file: { ...existing, days }, changes };
}

/* The file as text: one scope per line, so a diff reads as a table, and each day's date and
   post on a line of their own. That line is what lets git merge a new day above one whose
   note and summaries an open morning pull request is still adding (2026-12-15: with the day
   on one line, the two edits touched and the next morning's run stopped at the conflict).
   JSON.parse of the result gives the file back. */
const inlineObj = o => "{ " + Object.entries(o).map(([k, v]) => `${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(", ") + " }";
export function formatHotfixes(file) {
  const { days = [], ...rest } = file;
  const head = JSON.stringify(rest, null, 2).replace(/\n\}$/, "");
  const day = d => {
    const { scopes = [], date, post, ...meta } = d;
    const pair = ([k, v]) => `${JSON.stringify(k)}: ${JSON.stringify(v)}`;
    return `    {\n      "date": ${JSON.stringify(date)}, "post": ${JSON.stringify(post)},\n` +
      Object.entries(meta).map(e => `      ${pair(e)},\n`).join("") +
      `      "scopes": [` + (scopes.length ? "\n" + scopes.map(s => "        " + inlineObj(s)).join(",\n") + "\n      " : "") + "]\n    }";
  };
  return head + `,\n  "days": [` + (days.length ? "\n" + days.map(day).join(",\n") + "\n  " : "") + "]\n}\n";
}

/* ---------- for the page ---------- */

/* "fix" is a bug or tooltip repair. "leveling" changes characters below 60 and leaves level
   60 play alone (2026-12-15: the Dec 11 change was shown as a buff five specs never got). */
export const HOTFIX_DIRECTIONS = ["up", "down", "mixed", "fix", "leveling"];
const QUIET = new Set(["fix", "leveling"]);
/* Whether a hotfix may have changed where a spec stands. One nobody has summarised may. */
export const changesPlay = direction => !QUIET.has(direction);

/* The rows a reach map names, as the page words them: the spec's name, with its role when
   two rows of the class share that name (Feral DPS and Feral Tank). */
function reachWords(reach, specs) {
  const rows = (specs ?? []).filter(s => Object.hasOwn(reach, s.id));
  const shared = name => (specs ?? []).filter(s => s.class === rows[0]?.class && s.spec === name).length > 1;
  return rows.map(s => shared(s.spec) ? `${s.spec} ${s.role}` : s.spec);
}

/* The feed for the page, and each spec's share of it. A scope reaches a spec when it names
   the spec's class and either no tree or the spec's own, unless the scope carries a hand-
   written `reach` (spec id -> direction): then it reaches exactly those rows, each with its
   own direction. Blizzard files a line under a class or a talent tree; `reach` says whose
   play it actually changes (owner request 2026-12-09: a Shadow Focus or Vampiric Embrace
   line sits under "Priest" but is about Shadow priests). `newer` answers one question per
   spec: which outlets dated their list before the newest hotfix that changed how the spec
   plays at 60 (a "fix" and a "leveling" change are not counted; a line nobody has
   summarised yet is). Display only: nothing here reaches a letter. */
/* How far back the pages go for hotfixes and creator takes, counted from the newest of each
   on file, since the build reads no clock. The files keep everything. Without a window these
   grew every week toward the page's size limit (audit 2026-12-21). */
export const PAGE_DAYS = 28;
const reaches = (scope, spec) => scope.class === spec.class &&
  (scope.reach ? Object.hasOwn(scope.reach, spec.id) : ((scope.spec ?? null) === null || scope.spec === spec.spec));
/* The days Blizzard's tuning reached one spec between two reads, oldest first: from the day of
   the first to the day before the second. The file holds days and not hours, so a day that may have
   come between them counts. (2026-12-25: the Rogue buffs of December 7 were confirmed at 5:19 pm
   Pacific, the lists had been read by 12:37 pm, and the page said no Rogue was tuned.) The second
   read's own day cannot: an evening read is filed under the UTC day that starts at 4 pm Pacific,
   hours before Blizzard's day of that date begins. It ignores the page's window: a dated comparison
   must not lose its reasons later. */
export function tuningBetween(hotfixes, spec, first, second) {
  const days = new Map();
  for (const d of hotfixes?.days ?? []) {
    if (d.date < first || d.date >= second) continue;
    for (const s of d.scopes.filter(s => reaches(s, spec))) {
      const direction = (s.reach ? s.reach[spec.id] : s.direction) ?? null;
      if (changesPlay(direction)) days.set(d.date, days.has(d.date) && days.get(d.date) !== direction ? "mixed" : direction);
    }
  }
  return [...days].map(([date, direction]) => ({ date, direction })).sort((a, b) => a.date.localeCompare(b.date));
}
export const pageStart = (newest, days = PAGE_DAYS) => newest ? new Date(Date.parse(newest) - days * 86400000).toISOString().slice(0, 10) : "";
export function hotfixFeed(hotfixes, specs, tierSources) {
  const h = hotfixes ?? {};
  const url = h.thread?.url ?? null;
  const days = [...(h.days ?? [])].sort(byNewest).map(d => ({
    date: d.date, url: url ? `${d.topic === undefined ? url : url.replace(/\d+$/, d.topic)}/${d.post}` : null, general: d.general ?? 0, note: d.note ?? null,
    scopes: d.scopes.map(s => {
      const reach = s.reach && typeof s.reach === "object" ? s.reach : null;
      /* A tree scope whose reach leaves its own tree names the tree it was filed under, so
         Twilight Focus (a Holy talent, about Shadowform) does not read as a Shadow line. */
      const offTree = reach && s.spec !== undefined && (specs ?? []).some(r => Object.hasOwn(reach, r.id) && r.spec !== s.spec);
      const named = reach ? reachWords(reach, specs) : null;
      return {
        class: s.class, spec: s.spec ?? null, lines: s.lines,
        summary: s.summary ?? null, direction: s.direction ?? null,
        edited: s.summary !== undefined && Number.isInteger(s.summaryVersion) && s.summaryVersion < d.version,
        reach,
        who: named ? `${named.join(", ")} ${s.class}${offTree ? ` (${s.spec} tree)` : ""}` : scopeLabel(s),
        everySpec: !reach && s.spec === undefined
      };
    })
  }));
  const start = pageStart(days[0]?.date);
  const forSpec = spec => {
    const all = days.flatMap(d => d.scopes
      .filter(s => reaches(s, spec))
      .map(s => ({ date: d.date, url: d.url, classWide: s.everySpec, lines: s.lines, summary: s.summary, direction: s.reach ? s.reach[spec.id] : s.direction, edited: s.edited })));
    /* Past the window, a spec still keeps its newest hotfix, its newest tuning change and its
       newest change that was not class-wide: the lines that say how current it is. */
    const tuning = all.find(e => changesPlay(e.direction));
    const lasting = new Set([all[0], tuning, all.find(e => !e.classWide)].map(e => e?.date));
    const list = all.filter(e => e.date >= start || lasting.has(e.date));
    let newer = null;
    if (tuning) {
      const behind = tierSources.filter(src => {
        const page = src.pages.find(p => p.role === spec.role);
        return page?.pageDate && spec.ratings?.[src.id] != null && page.pageDate < tuning.date;
      }).map(src => src.id);
      /* A day can reach a spec twice, through its class and through its tree. */
      const dirs = new Set(list.filter(e => e.date === tuning.date && changesPlay(e.direction)).map(e => e.direction));
      const direction = dirs.size === 1 ? [...dirs][0] : dirs.has(null) ? null : "mixed";
      if (behind.length) newer = { date: tuning.date, direction, sources: behind };
    }
    return { list, older: all.length - list.length, newer };
  };
  // A day some list has not caught up with stays too, however old: its note explains the change.
  const waiting = new Set((specs ?? []).map(s => forSpec(s).newer?.date));
  const shown = days.filter(d => d.date >= start || waiting.has(d.date));
  // The page says where its days come from, so it has to know when one is not from the thread.
  const separate = (h.days ?? []).some(d => d.topic !== undefined);
  return { summary: { url, newest: days[0]?.date ?? null, days: shown, window: PAGE_DAYS, older: days.length - shown.length, ...(separate && { separate }) }, forSpec };
}
