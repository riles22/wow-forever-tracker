/* One static page per spec, dist/specs/<spec>-<class>.html (2026-12-08; modeled on the
   retail tracker's render-spec-page.mjs).

   Why: the tracker is one address, so a search for one spec had no page to land on. Each
   of these is a plain document a crawler reads whole: no script, so its
   Content-Security-Policy is default-src 'none' plus styles, fonts and same-origin icons.

   Where the content comes from: the payload, the same object build.mjs serialises into the
   tracker page and makes the static table from. A letter here is read off
   spec.consensus.tier or spec.ratings[outlet], which is what the grid draws, so the two
   cannot disagree. Nothing is recomputed, and nothing reads a clock.

   A bounded history, the expert notes and the creator takes since the raids use the same
   role, scope and attribution as the drawer. Bug reports show the same status and fix evidence.

   src/spec-page-template.html is presentation only (hard rule 4): every name, letter and
   date on a page is injected here, and everything data-driven passes through esc(). */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { ROOT } from "./load.mjs";
import { VISIT_PIXEL_IMG_SRC, visitPixelHTML } from "./analytics.mjs";
import { closestPeer, specPagePlan } from "./spec-page-plan.mjs";
import { LOG_DAYS } from "./log-places.mjs";
import { staticFontsHTML } from "./fonts.mjs";
import { changesPlay } from "./hotfixes.mjs";

export { specPagePlan, SPEC_PAGE_DIR, SPEC_PAGE_SLUG } from "./spec-page-plan.mjs";

export const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const scriptTagCount = html => html.toLowerCase().split("<script").length - 1;

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const validDay = d => ISO_DAY.test(String(d ?? "")) && MONTHS[Number(d.slice(5, 7)) - 1] !== undefined;
/* "Dec 7, 2026", as the tracker prints a date. Written out by hand, so the build needs no
   locale data and gives the same page on every machine. */
export const dayText = d => validDay(d) ? `${MONTHS[Number(d.slice(5, 7)) - 1]} ${Number(d.slice(8, 10))}, ${d.slice(0, 4)}` : null;
const time = d => validDay(d) ? `<time datetime="${d}">${dayText(d)}</time>` : "";
const safeHref = url => /^https:\/\//i.test(String(url ?? "")) ? String(url) : null;
const link = (url, html) => { const href = safeHref(url); return href ? `<a href="${esc(href)}" rel="noopener noreferrer">${html}</a>` : html; };
export const plural = (n, one, many = one + "s") => `${n} ${n === 1 ? one : many}`;
export const joinWords = (list, last = "and") => list.length < 3 ? list.join(` ${last} `) : `${list.slice(0, -1).join(", ")} ${last} ${list.at(-1)}`;
const ROLE_GROUP = { DPS: "DPS specs", Tank: "tanks", Healer: "healers" };
const roleGroup = role => ROLE_GROUP[role] ?? `${role} specs`;

/* Shared spec addresses, also pinned in the retail tracker's src/sister-site.mjs.
   Only the DPS Feral page has a retail namesake. Other specs fall back to the
   matching role list, without guessing at a different specialization. */
const RETAIL_SPEC_SLUGS = new Set([
  "affliction-warlock", "arcane-mage", "arms-warrior", "assassination-rogue", "balance-druid",
  "beast-mastery-hunter", "demonology-warlock", "destruction-warlock", "discipline-priest",
  "elemental-shaman", "enhancement-shaman", "fire-mage", "frost-mage", "fury-warrior",
  "holy-paladin", "holy-priest", "marksmanship-hunter", "protection-paladin",
  "protection-warrior", "restoration-druid", "restoration-shaman", "retribution-paladin",
  "shadow-priest", "subtlety-rogue", "survival-hunter",
]);

export function retailPath(slug, role) {
  const peer = slug === "feral-druid-dps" ? "feral-druid" : RETAIL_SPEC_SLUGS.has(slug) ? slug : null;
  return peer ? `specs/${peer}.html` : `roles/${role.toLowerCase()}.html`;
}

function gameSwitch({ slug, name }, role) {
  if (role !== null && !Object.hasOwn(ROLE_GROUP, role)) return "";
  const path = role === null ? "" : retailPath(slug, role), peer = path.startsWith("specs/");
  const text = slug && !peer ? `Retail ${role}` : "Retail";
  const label = role === null ? "Retail rankings" : peer ? `Retail · ${name}` : `Retail ${role} rankings`;
  return `<nav class="gameswitch" aria-label="Game version">` +
    `<a href="https://wowspectracker.com/${esc(path)}" rel="noopener" aria-label="${esc(label)}" title="${esc(label)}">${esc(text)}</a>` +
    `<span aria-current="page">Forever</span></nav>`;
}

export function comparisonLink(entry, plan, compact = false) {
  const { spec } = entry;
  const peer = closestPeer(entry, plan);
  if (!peer) return "";
  const title = `Compare ${entry.label} with ${peer.label}`;
  const text = compact ? "Compare" : `Compare with ${peer.label}`;
  const label = compact ? title : `${text} · ${entry.label}`;
  return `<a class="pair-link" href="../#compare=${esc(spec.id)},${esc(peer.spec.id)}" aria-label="${esc(label)}" title="${esc(title)}">${esc(text)}</a>`;
}

/* "A+" -> t-Ap: the template's letter colours, the same ones the tracker uses. An unknown
   letter gets the plain chip rather than another letter's colour. */
export const tierClass = tier => { const s = String(tier), key = s[0] + (s.endsWith("+") ? "p" : ""); return /^[A-Z]p?$/.test(key) ? ` t-${key}` : ""; };
/* data-letter is what the tests read a letter by: "lede", "cons", or an outlet's id. It
   carries the letter's identity, never the letter. */
export const letterChip = (tier, key) => tier == null
  ? `<span class="none" data-letter="${esc(key)}"><span aria-hidden="true">—</span><span class="vh">not rated</span></span>`
  : `<span class="tier${tierClass(tier)}" data-letter="${esc(key)}">${esc(tier)}</span>`;

/* The outlets that publish a list for this spec's role, each with that list's page. */
export const listsFor = (spec, payload) => (payload.sources ?? [])
  .map(source => ({ source, page: (source.pages ?? []).find(p => p.role === spec.role) }))
  .filter(x => x.page);
const ordinal = n => n + (n % 100 > 10 && n % 100 < 14 ? "th" : ["th", "st", "nd", "rd"][n % 10] ?? "th");
/* Equal averages share a rank (1, 1, 3), so a shared one says so. */
const placeText = (spec, payload) => payload.specs.filter(s => s.role === spec.role && s.rank === spec.rank).length > 1
  ? `tied for ${ordinal(spec.rank)}` : `ranked ${spec.rank}`;
const rankedIn = (payload, role) => (payload.specs ?? []).filter(s => s.role === role && s.rank != null).length;

// Only the outlet's own letter changelog can date a revision. The page date
// can move without changing a letter, and one outlet can have three different cuts.
export function roleDateNotes(role, payload) {
  const lists = readLists(role, payload);
  const early = lists.filter(({ page }) => page.raid === "before");
  const missing = lists.filter(({ page }) => !page.listChanged && page.raid !== "before").map(({ source }) => esc(source.name));
  const parts = [];
  for (const { source, page } of early) {
    const age = page.ageAtCheck == null ? "" : `, ${plural(page.ageAtCheck, "day")} before the ${time(page.snapshot)} check`;
    parts.push(page.raidBasis === "page" ? `${esc(source.name)} last updated its page on ${time(page.pageDate)}.`
      : page.raidBasis === "stated" ? `${esc(source.name)} calls its ${time(page.listChanged)} letter change pre-raid.`
      : `${esc(source.name)} last reported a letter change on ${time(page.listChanged)}${age}.`);
  }
  if (early.length && payload.raids) {
    parts.push(`Raid unlock was ${time(payload.raids.unlock)} (${link(payload.raids.url, esc(payload.raids.name))}).`);
  }
  for (const { source, page } of lists.filter(x => x.page.reviewed && x.page.listChanged)) {
    parts.push(`${esc(source.name)} last reported a letter change on ${time(page.listChanged)} and says it reviewed the list on ${time(page.reviewed)}, after raids opened.`);
  }
  if (missing.length) parts.push(`${joinWords(missing)} ${missing.length === 1 ? "doesn't say when it" : "don't say when they"} last changed a letter.`);
  return parts.join(" ");
}

// An outlet on file that nobody has read yet, and that rates nobody, counts nowhere.
export const readLists = (role, payload) => listsFor({ role }, payload).filter(({ source, page }) =>
  page.snapshot || (payload.specs ?? []).some(s => s.role === role && s.ratings?.[source.id] != null));
// A successful read for one role cannot date the other roles or a held list.
export const listDates = (role, payload) => readLists(role, payload).map(({ page }) => page.snapshot);
function listCheckDates(spec, payload, format = time) {
  const dates = listDates(spec.role, payload).sort();
  if (!dates.length || !dates.every(validDay)) return "";
  return dates[0] === dates.at(-1) ? ` Lists checked ${format(dates[0])}.`
    : ` List checks span ${format(dates[0])} to ${format(dates.at(-1))}.`;
}
/* "Dec 25, 2026", or "Dec 22 to Dec 25, 2026" when the lists were read on different days. The year
   comes once, over New Year too: a search description has no room for two. */
export function daySpan(days) {
  const dates = [...days].sort();
  if (!dates.length || !dates.every(validDay)) return "";
  return dates[0] === dates.at(-1) ? dayText(dates[0]) : `${dayText(dates[0]).replace(/, \d{4}$/, "")} to ${dayText(dates.at(-1))}`;
}

export const publishedContext = (role, payload) =>
  `Published grades.${listCheckDates({ role }, payload, dayText) || " List check dates incomplete."}`;

// A recorded transition dates our observation. The publisher may have edited
// its list earlier, or revised a different spec in the same list since then.
function observedChange(spec, source, payload) {
  const check = payload.trends?.[spec.role]?.findLast(read => read.rows[spec.id]?.changes?.[source.id]);
  if (!check || check.added.includes(source.id)) return "";
  const [from, to] = check.rows[spec.id].changes[source.id];
  if (to !== (spec.ratings[source.id] ?? null)) return "";
  return `This spec · We first saw ${esc(from ?? "unrated")} → ${esc(to ?? "unrated")} on ${time(check.date)}`;
}

function ratingsSection(spec, payload) {
  const c = spec.consensus, dateNotes = roleDateNotes(spec.role, payload);
  const alternate = payload.withoutPreRaid?.[spec.id];
  const result = alternate?.consensus;
  const impact = alternate && (c?.score !== result?.score || c?.tier !== result?.tier || spec.rank !== alternate.rank ||
    c?.singleSource !== result?.singleSource)
    ? `<p class="note" data-list-impact><b>What if you exclude pre-raid lists?</b> ${result
      ? `${esc(spec.spec)} ${esc(spec.class)} would be ${esc(result.tier)} (${esc(result.score)}/100), ranked #${esc(alternate.rank)} in this role.` +
        (result.singleSource ? ` <strong>1 source · ${esc(result.singleSource)}</strong>.` : "")
      : "No ratings would remain."} Use “Exclude pre-raid lists” in the tracker to compare.</p>` : "";
  const consRow = `<tr class="consrow"><th scope="row">Consensus</th><td>${letterChip(c?.tier, "cons")}` +
    (c ? `<span class="score">${esc(c.score)}</span>${c.split ? `<span class="flag"><span aria-hidden="true">⚑</span><span class="vh">outlets split</span></span>` : ""}` : "") +
    `</td><td class="when">${c ? `${esc(c.scoreNote)}<br>${c.singleSource ? "1 source · " + esc(c.singleSource) : plural(c.count, "list")}` : "no list rates this spec"}</td></tr>`;
  const rows = listsFor(spec, payload).map(({ source, page }) => {
    const tier = spec.ratings?.[source.id] ?? null;
    const dates = [
      page.pageDate ? `Page dated ${time(page.pageDate)}` : "",
      `Last list change · ${time(page.listChanged) || "not stated"}`,
      observedChange(spec, source, payload),
      page.snapshot ? `We checked ${time(page.snapshot)}` : ""
    ].filter(Boolean).join("<br>");
    return `<tr data-list="${esc(source.id)}"><th scope="row">${esc(source.name)}` +
      (safeHref(page.url) ? `<span class="when">${link(page.url, esc(page.label ?? "the list"))}</span>` : "") + `</th>` +
      `<td>${letterChip(tier, source.id)}${tier == null ? `<span class="when">not on this list</span>` : ""}` +
      (page.raid === "before" ? `<span class="pretag">pre-raid</span>` : "") + `</td>` +
      `<td class="when">${dates}</td></tr>`;
  }).join("\n");

  const scale = {};
  for (const s of payload.sources ?? []) for (const t of s.tiers ?? []) scale[t] = s.values[t];
  const scaleLine = Object.entries(scale).sort((a, b) => b[1] - a[1]).map(([t, v]) => `${esc(t)} ${esc(v)}`).join(" · ");
  const hn = spec.hotfixNewer;
  const dated = id => {
    const hit = listsFor(spec, payload).find(x => x.source.id === id);
    return `${esc(hit?.source.name ?? id)}${hit?.page.pageDate ? ` (${time(hit.page.pageDate)})` : ""}`;
  };
  return `<section aria-labelledby="h-ratings">
<h2 id="h-ratings">Consensus and each list's letter</h2>
<p class="note">Compare ${esc(spec.spec)} ${esc(spec.class)} with other ${esc(roleGroup(spec.role))}. Each outlet has one vote on the same scale (${scaleLine}). The grade is the average, rounded to the nearest half letter, and up when it is exactly half-way. Ranks use the exact average.</p>
<table class="ratings" aria-labelledby="h-ratings">
<thead><tr><th scope="col">List</th><th scope="col">Letter</th><th scope="col">Dates</th></tr></thead>
<tbody>
${consRow}
${rows}
</tbody>
</table>
${impact}
<p class="note">A plus marks a half step toward the next higher tier. No outlet prints a plus.${payload.spreadThreshold != null ? ` <span class="flag">⚑</span> marks outlets ${esc(payload.spreadThreshold)} or more points apart.` : ""} “Last list change” is the latest letter change the outlet reports for any spec in this role. We date a change for this spec when we first see it, which may be later.</p>` +
    (dateNotes ? `\n<p class="note" data-list-dates>${dateNotes}</p>` : "") +
    (hn && hn.sources?.length ? `\n<p class="note" data-hotfix><b>Blizzard hotfix on ${time(hn.date)}</b> after the page dates for ${joinWords(hn.sources.map(dated))}. Check the tracker for the affected abilities and ranks.</p>` : "") + `
</section>`;
}

/* A rank can move even when an outlet's grade hasn't. Use the recorded changes
   for explanations, never a coincident hotfix or a creator's opinion. */
export function historyReason(point, read, payload) {
  const outlet = id => esc(payload.sources.find(s => s.id === id)?.name ?? id);
  const reasons = Object.entries(point.changes ?? {}).map(([id, [from, to]]) => {
    const verb = read.added.includes(id) ? `joined at ${esc(to)}`
      : from == null ? `started rating at ${esc(to)}`
      : to == null ? "stopped rating" : `${esc(from)} → ${esc(to)}`;
    return `${outlet(id)} ${verb}`;
  });
  if (point.held?.length) reasons.push(`Carried forward from ${joinWords(point.held.map(outlet))}`);
  return reasons.join(" · ");
}

export const recentChecks = (payload, role) => payload.trends?.[role]?.slice(-5) ?? [];

// Explain the published result from the same counted votes as the tracker.
// Date changes by the check that observed them, never an inferred patch date.
function gradeSummary({ spec, label }, payload) {
  const grade = spec.consensus;
  if (!grade) return "";
  const groups = new Map();
  for (const { source } of listsFor(spec, payload)) {
    const tier = spec.ratings?.[source.id];
    if (tier == null) continue;
    if (!groups.has(tier)) groups.set(tier, []);
    groups.get(tier).push(esc(source.name));
  }
  const votes = [...groups].map(([tier, outlets]) =>
    `${joinWords(outlets)} ${outlets.length === 1 ? "rates" : "rate"} it ${esc(tier)}.`);
  if (grade.count > 1 && grade.check) votes.push(esc(grade.check));
  const checks = recentChecks(payload, spec.role);
  const changed = checks.findLast(read => read.rows[spec.id]?.changes);
  if (changed) {
    votes.push(`Latest change observed ${time(changed.date)} · ${historyReason(changed.rows[spec.id], changed, payload)}.`);
  } else if (checks.length > 1 && checks.every(read => read.rows[spec.id]?.tier === grade.tier)) {
    votes.push(`The consensus held at ${esc(grade.tier)} over the last ${checks.length} checks.`);
  }
  return `<p class="note" id="grade"><b>Why ${esc(label)} is ${esc(grade.tier)}</b> ${votes.join(" ")}</p>`;
}

/* A place beside the grade, never a verdict on it: the logs and the lists measure different things. */
function logLine(spec, payload) {
  const placed = (spec.logs ?? []).filter(e => e.rank != null);
  if (!placed.length || !payload.logs) return "";
  const said = placed.map((e, i) => ordinal(e.rank) + (e.of === placed[i - 1]?.of ? "" : ` of ${esc(e.of)}`) + ` in ${esc(e.raid)}`);
  return `\n<p class="note" data-log-line><b>In raid logs:</b> ${joinWords(said)}, by median ${esc(payload.logs.measures[spec.role])} (${time(payload.logs.readOn)}).</p>`;
}

/* The lists are read every day, so a row for each check said "No grade change" over and over. The
   newest check keeps its row, because a spec's rank also moves when others do. */
const CHANGES_SHOWN = 5;
function historySection(spec, payload) {
  const checks = payload.trends?.[spec.role] ?? [];
  if (checks.length < 2) return "";
  const changed = checks.filter(read => read.rows[spec.id].changes);
  const since = `No letter change since ${changed.length ? "" : "our first check on "}${time((changed.at(-1) ?? checks[0]).date)}`;
  const rows = [...new Set([checks.at(-1), ...changed.slice(-CHANGES_SHOWN).reverse()])].map(read => {
    const point = read.rows[spec.id], reason = historyReason(point, read, payload);
    const score = point.rank == null ? "Unrated" : `#${esc(point.rank)} · ${esc(point.tier)} · ${esc(point.score)}/100`;
    return `<li>${time(read.date)}<b>${score}</b><span>${point.changes ? reason : [since, reason].filter(Boolean).join(" · ")}</span></li>`;
  });
  return `<section aria-labelledby="history">
<h2 id="history">Ranking history</h2>
<p class="note">Where this spec stands now, and the last times a list changed its letter or joined. Its rank among ${esc(roleGroup(spec.role))} also moves when others do.</p>
<ol class="readings">${rows.join("\n")}</ol>
</section>`;
}

/* The words the tracker labels a hotfix with. */
const HOTFIX_KIND = { up: "buff", down: "nerf", mixed: "mixed", fix: "fix", leveling: "leveling only" };
const TAKES_SHOWN = 4;
/* The payload has already applied spec scope and removed superseded notes.
   A later class-wide fix should not bury the last spec-specific change, and no fix should
   bury the last change to how the spec plays. */
function updatesSection(spec, payload) {
  const scope = e => e.classWide ? `All ${esc(spec.class)} specs` : `${esc(spec.spec)} ${esc(spec.class)} (${esc(spec.role)})`;
  const byline = e => `${time(e.date)} · ${scope(e)}` +
    (e.date < payload.raids?.unlock ? " · Before raid launch" : "");
  const hotfixes = spec.hotfixes ?? [];
  /* The tracker's own label: one day proves no order, so only a later one counts. */
  const overtaken = e => {
    const later = hotfixes.find(h => h.date > e.date && changesPlay(h.direction));
    return later ? ` · Later hotfix on ${time(later.date)}` : "";
  };
  const targeted = hotfixes.find(h => !h.classWide)?.date, tuned = hotfixes.find(h => changesPlay(h.direction))?.date;
  const recent = hotfixes.filter(h => h.date === hotfixes[0].date || (!h.classWide && h.date === targeted) ||
    (h.date === tuned && changesPlay(h.direction)));
  /* The newest take whatever its age, then what others have said since the raids opened. */
  const takes = (spec.takes ?? []).filter((t, i) => !i || !payload.raids || t.date >= payload.raids.unlock).slice(0, TAKES_SHOWN);
  const notes = spec.notes ?? [];
  if (!recent.length && !takes.length && !notes.length) return "";
  const hotfix = h => {
    const summary = h.edited ? "Blizzard edited this post. Check the original for the latest wording."
      : h.summary ? esc(h.summary) : `${esc(plural(h.lines, "change"))} awaiting review. See the original notes.`;
    const kind = h.edited ? null : HOTFIX_KIND[h.direction];
    return `<li><b>${link(h.url, "Blizzard hotfix")}</b>${kind ? ` · ${kind}` : ""} · ${byline(h)}<p>${summary}</p></li>`;
  };
  return `<section aria-labelledby="updates">
<h2 id="updates">Recent updates and commentary</h2>
<p class="note">These reports give context. Only the tier lists contribute to the score.</p>
<ul class="updates">
${recent.map(hotfix).join("\n")}
${takes.map(take => `<li><b>Creator · ${link(take.url, esc(take.who))}</b> · ${byline(take)}${overtaken(take)}<p>${esc(take.text)}</p>${esc(take.credential)}</li>`).join("\n")}
${notes.map(note => `<li><b>Expert · ${esc(note.who)}</b> · ${byline(note)}${overtaken(note)}<p>${esc(note.text)}</p>${esc(note.role)} · ${esc(note.server)} ${esc(note.channel)}</li>`).join("\n")}
</ul>
</section>`;
}

/* What the logs can say about Blizzard's newest change to the spec. src/log-places.mjs decides which
   of the two lines it is. Places and dates only: never a past score, a letter or a verdict. */
const TUNED = { up: "buffed", down: "nerfed" };
const tunedAs = c => TUNED[c.direction] ?? "changed";
const dayOnly = d => time(d).replace(/, \d{4}(?=<)/, "");
function logChangeLine({ role, logChange }, lg) {
  if (!logChange) return "";
  const { changes, older, before, after, raids } = logChange, last = changes.at(-1);
  const line = text => `\n<p class="note" data-tuned>${text}</p>`;
  if (older) {
    const part = older === LOG_DAYS ? "all or nearly all of the logs here are"
      : `about ${older} of the ${LOG_DAYS} days of logs here ${older === 1 ? "is" : "are"}`;
    return line(`Blizzard ${tunedAs(last)} this spec on ${time(last.date)}, so ${part} from before that.`);
  }
  const year = c => c?.date.slice(0, 4);
  const tuned = changes.map((c, i) => {
    const how = i === 0 ? `${tunedAs(c)} this spec` : tunedAs(c) === tunedAs(changes[i - 1]) ? "again" : `${tunedAs(c)} it`;
    // "Dec 29 and Jan 5, 2027" would put both days in 2027.
    return `${how} on ${year(c) === year(changes[i + 1]) ? dayOnly(c.date) : time(c.date)}`;
  });
  const moved = raids.filter(r => r.from !== r.to).map(r => `from ${ordinal(r.from)} to ${ordinal(r.to)} in ${esc(r.raid)}`);
  const stayed = [...Map.groupBy(raids.filter(r => r.from === r.to), r => r.to)].map(([place, same]) => `${ordinal(place)} in ${joinWords(same.map(r => esc(r.raid)))}`);
  const places = [moved.length && `went ${joinWords(moved)}`, stayed.length && `stayed ${joinWords(stayed)}`].filter(Boolean).join(", and ");
  const them = changes.length === 1 ? "the change" : "the changes";
  return line(`After Blizzard ${joinWords(tuned)}, its place by median ${esc(lg.measures?.[role] ?? "")} ${places} (logs read ${dayOnly(before)} and ${dayOnly(after)}). ` +
    (moved.length ? `Other specs moved too, so this does not prove ${them} did it.`
      : `A place also depends on how other specs do, so this does not prove ${them} did nothing.`));
}

/* Warcraft Logs medians for this spec, a raid per row, read off the payload exactly as the
   tracker's drawer draws them. Numbers, never letters (hard rule 7). A tank page says why it
   has none; with no log file on record the section is left out. */
const LOG_ROLE = { DPS: "DPS specs", Healer: "healers" };
const logScore = v => v == null ? "—" : Number(v).toFixed(2);
function logsSection(spec, payload) {
  const lg = payload.logs;
  if (!lg) return "";
  const head = `<section aria-labelledby="h-logs">\n<h2 id="h-logs">Warcraft Logs</h2>\n`;
  if (!spec.logs?.length) {
    const why = spec.role === "Tank"
      ? `Warcraft Logs ranks tanks on the damage they deal, which says little about how they tank, so this page shows no log numbers for ${esc(spec.spec)} ${esc(spec.class)}.`
      : `No Warcraft Logs numbers are on file for ${esc(spec.spec)} ${esc(spec.class)}.`;
    return head + `<p class="note" data-logs="none">${why}</p>\n</section>`;
  }
  const rows = spec.logs.map(e => `<tr data-wcl-raid="${esc(e.raid)}"><th scope="row">${link(e.url, esc(e.raid))}</th>` +
    `<td class="n" data-log="score">${esc(logScore(e.score))}</td><td class="n" data-log="parses">${esc(Number(e.parses).toLocaleString("en-US"))}</td>` +
    `<td class="n" data-log="rank">${e.rank == null ? "—" : `${esc(e.rank)} of ${esc(e.of)}`}</td></tr>`).join("\n");
  return head +
    `<p class="note">The median ${esc(lg.measures?.[spec.role] ?? "")} score of ${esc(spec.spec)} ${esc(spec.class)} in each raid: Warcraft Logs' normalized score at the ${esc(lg.percentile)}th percentile of the parses logged over its last two weeks, counting each boss once 50 public kills of it are logged. Read ${time(lg.readOn)}.</p>
<table class="logs" aria-labelledby="h-logs">
<thead><tr><th scope="col">Raid</th><th scope="col" class="n">Median score</th><th scope="col" class="n">Parses</th><th scope="col" class="n">Rank</th></tr></thead>
<tbody>
${rows}
</tbody>
</table>${logChangeLine(spec, lg)}
<p class="note">Rank compares ${esc(LOG_ROLE[spec.role] ?? roleGroup(spec.role))} in the same raid. A log number sits beside the letters above and never changes one.${spec.ratings?.archon != null ? " Archon's own letter is built from the same Hyjal Summit logs." : ""}</p>
</section>`;
}

/* The spec's build page on Archon (src/archon.mjs), read off the payload as the drawer draws
   it. A link, never a letter: the build page is not Archon's tier list (since 2026-12-12
   that list is an outlet, read through data/sources.json like the others). With no address
   on file the section is left out. */
function buildsSection(spec) {
  if (!safeHref(spec.archon)) return "";
  return `<section aria-labelledby="h-builds">
<h2 id="h-builds">Builds</h2>
<p class="note" data-archon>${link(spec.archon, "Archon's Hyjal Summit build page")} for ${esc(spec.spec)} ${esc(spec.class)}: the most-played talents, consumables and gear in Hyjal Summit, from Warcraft Logs data. It is not Archon's tier list, so it changes no letter here.</p>
</section>`;
}

function relatedSection(spec, plan, payload) {
  const others = plan.filter(p => p.spec !== spec);
  const list = items => items.map(p => `<li><a href="${esc(p.slug)}.html">${esc(p.label)}</a></li>`).join("");
  const sameClass = others.filter(p => p.spec.class === spec.class);
  const sameRole = others.filter(p => p.spec.role === spec.role && p.spec.class !== spec.class);
  if (!sameClass.length && !sameRole.length) return "";
  return `<section aria-labelledby="h-related">
<h2 id="h-related">Other specs</h2>
${sameClass.length ? `<h3>${esc(spec.class)}</h3>\n<ul class="speclinks">${list(sameClass)}</ul>` : ""}
${sameRole.length ? `<h3>Other ${esc(roleGroup(spec.role))}</h3>\n<ul class="speclinks">${list(sameRole)}</ul>` : ""}${payload.raids?.report ? `\n<ul class="speclinks"><li><a href="../${esc(payload.raids.report.path)}">How the pre-raid tier lists held up</a></li></ul>` : ""}
</section>`;
}

function bugSection(spec, { discord }) {
  if (!spec.bugs?.length) return "";
  const open = spec.bugs.some(b => b.status === "open");
  const checked = open && discord?.hotfixesThrough;
  const pending = checked && discord.hotfixesPending?.[0];
  const recheck = checked ? discord.hotfixesRecheck ?? [] : [];
  const reports = spec.bugs.map(b => {
    const status = b.status === "fixed" ? `Fixed ${time(b.fixed)}` : "Open";
    const scope = b.classWide ? ` · All ${esc(spec.class)} specs` : "";
    return `<li data-bug="${esc(b.status)}"><b>${status}</b>${scope}
<p><strong>${esc(b.title)}</strong>${b.detail ? "<br>" + esc(b.detail) : ""}</p>
Reported ${time(b.reported)} · ${esc(b.where)}${b.fixedNote ? "<br>Fix confirmed by " + esc(b.fixedNote) : ""}</li>`;
  });
  return `<section aria-labelledby="bugs">
<h2 id="bugs">Known bugs and fixes</h2>
<p class="note">These community reports do not affect tier scores.${open && discord?.through ? ` Latest Discord review ${time(discord.through)}.` : ""}${checked ? ` We checked open reports against Blizzard hotfixes through ${time(checked)}.` : ""}${pending ? ` Newer hotfixes through ${time(pending)} still need review.` : ""}${recheck.length ? ` Hotfix notes for ${joinWords(recheck.map(time))} need another look.` : ""}</p>
<ul class="updates">${reports.join("\n")}</ul>
</section>`;
}

/* Counts for the complete drawer, including the recent summaries on this page. */
function onTheTracker(spec) {
  const openBugs = (spec.bugs ?? []).filter(b => b.status === "open").length;
  return [
    spec.hotfixes?.length ? plural(spec.hotfixes.length, "Blizzard hotfix", "Blizzard hotfixes") : "",
    openBugs ? plural(openBugs, "open bug") : "",
    spec.notes?.length ? plural(spec.notes.length, "expert note") : "",
    spec.takes?.length ? plural(spec.takes.length, "creator take") : ""
  ].filter(Boolean);
}

/** Title, description and address of one spec's page. Like the tracker's own, the title
    names no patch, so nothing in it goes stale; the description states the letter and the days
    the lists behind it were read, because a search engine shows its copy for weeks. */
export function specPageMeta(entry, payload, { siteUrl }) {
  const { spec } = entry, c = spec.consensus;
  const name = `${spec.spec} ${spec.class}`;
  const place = spec.rank != null ? `${placeText(spec, payload)} of ${rankedIn(payload, spec.role)} ${roleGroup(spec.role)}` : "";
  const read = daySpan(listsFor(spec, payload).filter(l => spec.ratings?.[l.source.id] != null).map(l => l.page.snapshot));
  return {
    name, slug: entry.slug,
    title: `${name} ${spec.role} Tier List | WoW: Forever PvE`,
    previewTitle: `${name} · ${spec.role} · ${c ? c.tier + " tier · " + c.score + "/100" : "Unrated"}`,
    previewDescription: `WoW: Forever PvE · Patch ${payload.patch?.label ?? "unknown"} · ${publishedContext(spec.role, payload)} ` +
      (c ? (place && `${place[0].toUpperCase()}${place.slice(1)} · `) +
        (c.singleSource ? `1 source · ${c.singleSource}.` : `Consensus across ${plural(c.count, "tier list")}.`) +
        (c.split ? " Lists disagree by at least two tiers." : "")
      : "No tracked tier list rates this spec yet."),
    description: `${name} (${spec.role}) in WoW: Forever PvE — ` +
      (c ? `consensus ${c.tier}, ${c.score} of 100${place && `, ${place}`}. Based on ${plural(c.count, "tier list")}${read && `, read ${read}`}.`
        : "no tracked tier list rates this spec yet. See the lists checked for this role."),
    url: `${siteUrl}${entry.name}`,
    trackerHref: `../${entry.hash}`
  };
}

export function renderSpecPage(entry, payload, { template, siteUrl, plan = specPagePlan(payload) }) {
  if (!siteUrl) throw new Error("render-spec-page: siteUrl is required");
  const { spec } = entry, c = spec.consensus;
  const meta = specPageMeta(entry, payload, { siteUrl });
  const more = onTheTracker(spec);
  const pair = comparisonLink(entry, plan);
  const lede = `<p class="lede">${esc(meta.name)} is ` +
    (c ? `${letterChip(c.tier, "lede")} on the WoW: Forever PvE consensus, ${esc(c.score)} of 100` +
         (c.singleSource ? ` · <strong>1 source · ${esc(c.singleSource)}</strong>` : "") +
         (spec.rank != null ? `, ${esc(placeText(spec, payload))} of ${rankedIn(payload, spec.role)} ${esc(roleGroup(spec.role))}` : "")
       : `not rated by any tier list yet`) +
    `.${listCheckDates(spec, payload)}</p>
${gradeSummary(entry, payload)}${logLine(spec, payload)}
<p class="cta"><a class="open" href="${esc(meta.trackerHref)}">Open ${esc(meta.name)} in the tracker</a>` +
    `<span>${more.length ? `for its ${esc(joinWords(more))}.` : `to star it or compare it with other specs.`}</span></p>` +
    (pair ? `<p class="cta">${pair}<span>Closest consensus score among ${esc(roleGroup(spec.role))}.</span></p>` : "");

  const history = historySection(spec, payload), updates = updatesSection(spec, payload);
  const bugs = bugSection(spec, payload);
  /* What stands now comes before what changed, and the links keep the sections' order. */
  const nav = `<nav class="speclinks" aria-label="On this page"><a href="#h-ratings">Grades by outlet</a>${spec.logs?.length ? '<a href="#h-logs">Raid logs</a>' : ""}
${history ? '<a href="#history">History</a>' : ""}${bugs ? '<a href="#bugs">Bugs and fixes</a>' : ""}${updates ? '<a href="#updates">Updates and commentary</a>' : ""}
${safeHref(spec.archon) ? '<a href="#h-builds">Builds</a>' : ""}</nav>`;
  const body = [lede, nav, ratingsSection(spec, payload), logsSection(spec, payload), history, bugs, updates, buildsSection(spec), relatedSection(spec, plan, payload)].filter(Boolean).join("\n\n");
  return renderStaticPage(template, siteUrl, payload, meta, entry.label, spec.role, body);
}

/** Every static page shares the same navigation, privacy settings and script-free policy. */
export function renderStaticPage(template, siteUrl, payload, meta, label, role, body) {
  const parent = meta.slug ? `roles/${role.toLowerCase()}.html` : null;
  // The days this role's own lists were read: the patch label can be newer than all of them.
  const read = daySpan(listDates(role, payload));
  const tokens = {
    __TITLE__: esc(meta.title),
    __PREVIEW_TITLE__: esc(meta.previewTitle),
    __PREVIEW_DESCRIPTION__: esc(meta.previewDescription),
    __DESCRIPTION__: esc(meta.description),
    __URL__: esc(meta.url),
    __SITE__: esc(siteUrl),
    __GAME_SWITCH__: gameSwitch(meta, role),
    __SPEC__: esc(meta.name),
    __BREADCRUMB__: esc(label),
    __PARENT__: parent ? `<span itemprop="itemListElement" itemscope itemtype="https://schema.org/ListItem">
      <a href="../${esc(parent)}"><span itemprop="name">${esc(role)} tier list</span></a>
      <link itemprop="item" href="${esc(siteUrl + parent)}"><meta itemprop="position" content="2">
    </span><span aria-hidden="true">›</span>` : "",
    __POSITION__: parent ? "3" : "2",
    __SUBJECT__: esc(meta.subject ?? `${role} tier list`),
    __PATCH__: esc(payload.patch?.label ?? ""),
    __KICKER__: meta.kicker ?? `patch ${esc(payload.patch?.label ?? "")} · ${read ? `checked ${esc(read)}` : "check date not stated"}`,
    __FOOT__: meta.foot ?? `This page is built from the same data as <a href="${esc(meta.trackerHref)}">the interactive tracker</a>, so a letter here is the letter there. Letters belong to their outlets; follow the links for their reasoning.`,
    /* Every static page sits one folder below the site root. */
    __FONTS__: staticFontsHTML("../"),
    /* The page has no script, so its visit is counted by a 1x1 image (src/analytics.mjs):
       this page's own path on the site, and for the dashboard the name its links show,
       which carries the role where a spec has two pages. */
    __VISIT_PIXEL__: visitPixelHTML(new URL(meta.url).pathname, label),
    __BODY__: body
  };
  for (const token of Object.keys(tokens)) {
    if (!template.includes(token)) throw new Error(`spec-page-template.html is missing the ${token} placeholder`);
  }
  /* One pass over the TEMPLATE: an inserted value is never scanned again, so page text that
     happens to spell a token stays text. */
  let html = template.replace(/__[A-Z_]+__/g, token => {
    if (!(token in tokens)) throw new Error(`spec-page-template.html holds an unknown placeholder ${token}`);
    return tokens[token];
  }).replace(/\r\n?/g, "\n");
  /* Script-free, so there is no hash to compute: default-src 'none' refuses script outright.
     The one outside image is the visit counter's pixel. */
  const csp = "default-src 'none'; style-src 'unsafe-inline'; " +
    `font-src 'self'; img-src 'self' data: ${VISIT_PIXEL_IMG_SRC}; base-uri 'none'; form-action 'none'`;
  const charset = '<meta charset="utf-8">';
  if (!html.includes(charset)) throw new Error(`spec-page-template.html must contain ${charset}`);
  html = html.replace(charset, `${charset}\n<meta http-equiv="Content-Security-Policy" content="${csp}">`);
  if (scriptTagCount(html) !== 0) throw new Error(`render-spec-page: a script tag reached ${meta.name}'s page; these pages are script-free`);
  return html;
}

export const readSpecPageTemplate = (root = ROOT) => readFileSync(join(root, "src", "spec-page-template.html"), "utf8");

/** Every spec's page: [{ name: "specs/frost-mage.html", html }]. */
export function renderSpecPages(payload, { siteUrl, template = readSpecPageTemplate() } = {}) {
  const plan = specPagePlan(payload);
  return plan.map(entry => ({ name: entry.name, html: renderSpecPage(entry, payload, { template, siteUrl, plan }) }));
}

/** The tracker's folded list of every spec page, by role in roster order. Unlike the static
    table's links, it is still in the page once the script has drawn the grid. */
export function specPageLinksHtml(payload) {
  const plan = specPagePlan(payload);
  if (!plan.length) return "";
  const group = role => {
    const items = plan.filter(p => p.spec.role === role);
    return items.length ? `<li><b>${esc(role)}</b><ul>${items.map(p => `<li><a href="${esc(p.name)}">${esc(p.label)}</a></li>`).join("")}</ul></li>` : "";
  };
  const roles = [...new Set([...(payload.roles ?? []), ...plan.map(p => p.spec.role)])];
  return `<details class="specpages" id="specpages"><summary>Spec pages <span>one page per spec: its consensus and each list's letter</span></summary>` +
    `<ul class="sp-roles">${roles.map(group).join("")}</ul></details>`;
}
