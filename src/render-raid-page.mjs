/* How the pre-raid tier lists held up: one permanent page, written from the readings the raid
   benchmark grades (src/raid-benchmark.mjs), so it can never disagree with `npm run status`.
   Display only. It reads no clock: the newest read on file says what day it is. */
import { meanChange } from "./normalize.mjs";
import { gradesOn, mainLetter, raidBenchmark } from "./raid-benchmark.mjs";
import { tuningBetween } from "./hotfixes.mjs";
import { specPagePlan } from "./spec-page-plan.mjs";
import { roleLinks } from "./render-role-pages.mjs";
import { dayText, esc, joinWords, letterChip, plural, readSpecPageTemplate, renderStaticPage, tierClass } from "./render-spec-page.mjs";

export const RAID_DIR = "raids";
export const RAID_PAGE = `${RAID_DIR}/pre-raid-lists.html`;
const WEEKS = { 14: "two weeks", 28: "four weeks" };
const TUNED = { up: "Buffed", down: "Nerfed", mixed: "Adjusted" };
const NUMBERS = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine"];
const word = n => NUMBERS[n] ?? String(n);
const shortDay = d => dayText(d).replace(/, \d{4}$/, "");

/** What the page says, or null until one of the two raid readings is graded. */
export function raidReport(data) {
  const { specs, sources, reads = [], hotfixes } = data;
  const newest = reads.map(r => r.readOn).sort().at(-1);
  const bench = newest ? raidBenchmark(data, newest) : null;
  const latest = bench?.checkpoints.filter(c => c.status === "observed").at(-1);
  if (!latest) return null;
  const before = gradesOn(data, bench.cutoff), after = gradesOn(data, latest.date);
  const rows = specs.flatMap(spec => {
    const from = before.get(spec.id), to = after.get(spec.id);
    if (!(from?.count >= 2 && to?.count >= 2)) return [];
    const delta = meanChange(from.mean, to.mean);
    const move = mainLetter(from.tier) === mainLetter(to.tier) ? "kept" : delta > 0 ? "up" : "down";
    return [{ id: spec.id, class: spec.class, from, to, delta, move, tuned: tuningBetween(hotfixes, spec, bench.cutoff, latest.date) }];
  });
  const vote = (cell, id) => cell.perSource.find(v => v.source === id)?.tier ?? null;
  const cut = reads.find(r => r.readOn === bench.cutoff);
  const lists = sources.sources.filter(o => latest.comparisons.some(c => c.id === o.id)).map(o => {
    const rated = rows.filter(r => vote(r.from, o.id) !== null), pages = cut.pages.filter(p => p.source === o.id);
    return {
      id: o.id, name: o.name, total: rated.length,
      changed: rated.filter(r => vote(r.from, o.id) !== vote(r.to, o.id)).length,
      dates: pages.map(p => p.listChanged).filter(Boolean).sort(),
      pageDate: pages.map(p => p.pageDate).filter(Boolean).sort().at(-1) ?? null
    };
  });
  /* An outlet's later pre-raid list is named, never graded: the start was set before any result was
     known, and both readings need the same one (owner decision 2026-12-25). Pre-raid on the site's
     usual grounds: changed before the unlock, or called so by the outlet (preRaidChange). */
  const next = reads.filter(r => r.readOn > bench.cutoff && r.ratings?.length).sort((a, b) => a.readOn.localeCompare(b.readOn))[0];
  const later = next && gradesOn(data, next.readOn);
  const newer = lists.flatMap(l => {
    const own = sources.sources.find(o => o.id === l.id).pages;
    const pages = (next?.pages ?? []).filter(p => {
      const was = cut.pages.find(q => q.source === p.source && q.role === p.role);
      return p.source === l.id && was && p.listChanged > (was.listChanged ?? "") &&
        (p.listChanged < bench.unlock || p.listChanged === own.find(q => q.role === p.role)?.preRaidChange);
    });
    if (!pages.length) return [];
    const roles = new Set(pages.map(p => p.role));
    const matched = rows.filter(r => {
      const cell = roles.has(specs.find(s => s.id === r.id).role) ? later.get(r.id) : r.from, tier = cell && vote(cell, l.id);
      return tier && mainLetter(tier) === mainLetter(r.to.tier);
    }).length;
    return [{ name: l.name, roles: [...roles], date: pages.map(p => p.listChanged).sort().at(-1), matched, of: l.total }];
  });
  const joined = sources.sources.filter(o => o.kind === "tier-list" && !lists.some(l => l.id === o.id) &&
    rows.some(r => vote(r.to, o.id) !== null)).map(o => o.name);
  return { cutoff: bench.cutoff, unlock: bench.unlock, date: latest.date, days: latest.days, rows, lists, joined, newer,
    kept: rows.filter(r => r.move === "kept").length, readings: bench.checkpoints };
}

/* "Buffed Dec 15 · nerfed Dec 21": Blizzard's own changes between the two readings. */
const tuningText = tuned => tuned.map((t, i) => {
  const how = TUNED[t.direction] ?? "Tuned";
  return `${i ? how.toLowerCase() : how} ${shortDay(t.date).replace(" ", "\u00a0")}`;
}).join(" · ");

/* The track is drawn from the same two averages the letters come from. The words beside it
   say the move for a reader who cannot see it. */
function specRow(r, page) {
  const cell = (c, key) => `<td>${letterChip(c.tier, key)}<small>${esc(c.score)}</small></td>`;
  const at = mean => Number(mean.toFixed(1));
  const how = r.delta === 0 ? "no change" : `${r.delta > 0 ? "up" : "down"} ${plural(Math.max(1, Math.round(Math.abs(r.delta))), "point")}`;
  const tuned = r.tuned.length ? `<small>${esc(tuningText(r.tuned))}</small>` : "";
  return `<tr data-spec="${esc(r.id)}" data-move="${r.move}"><th scope="row"><a href="../${esc(page.name)}">${esc(page.label)}</a>${tuned}</th>${cell(r.from, "before")}` +
    `<td class="move"><span class="trk${tierClass(r.to.tier)}" style="--a:${at(r.from.mean)};--b:${at(r.to.mean)}"><i></i></span><span class="vh">${how}</span></td>${cell(r.to, "after")}</tr>`;
}

/* The biggest move one way, naming every spec that shares it. */
function furthest(rows, way, name) {
  const best = Math.max(0, ...rows.map(r => r.delta * way));
  if (!best) return "";
  const tied = rows.filter(r => r.delta * way === best), verb = way > 0 ? "rose" : "dropped";
  const step = r => `${r.from.tier} to ${r.to.tier}`;
  if (tied.some(r => step(r) !== step(tied[0]))) return `${joinWords(tied.map(r => `${name(r)} (${step(r)})`))} ${verb} the most.`;
  return `${joinWords(tied.map(name))} ${verb} the most, ${["", "", "both ", "all "][Math.min(tied.length, 3)]}from ${step(tied[0])}.`;
}

function listTable(report, graded) {
  const rows = report.lists.map(l => {
    const [first, last] = [l.dates[0], l.dates.at(-1)].map(d => d && esc(shortDay(d)));
    const dated = first ? (first === last ? first : `${first} to ${last}`)
      : `not stated${l.pageDate ? `<small>page dated ${esc(shortDay(l.pageDate))}</small>` : ""}`;
    const matched = graded.map(c => c.comparisons.find(x => x.id === l.id)?.list);
    return `<tr data-list="${esc(l.id)}"><th scope="row">${esc(l.name)}</th><td>${dated}</td>` +
      `${matched.map(m => `<td>${m ? `${m.main} of ${m.total}` : "—"}</td>`).join("")}<td>${l.changed} of ${l.total}</td></tr>`;
  });
  return `<table class="bylist" aria-label="Each pre-raid list against the later average">
<thead><tr><th scope="col">List</th><th scope="col">Its letters from</th>${graded.map(c => `<th scope="col">Matched ${esc(shortDay(c.date))}</th>`).join("")}<th scope="col">Changed since</th></tr></thead>
<tbody>${rows.join("\n")}
<tr class="consrow"><th scope="row">Average of the ${word(rows.length)}</th><td class="none">—</td>${graded.map(c => `<td>${c.consensus.main} of ${c.consensus.total}</td>`).join("")}<td class="none">—</td></tr></tbody></table>`;
}

/* A count and nothing more: the page never says which outlet was right. */
function newerLists({ newer }, then, now) {
  if (!newer.length) return "";
  const many = newer.length > 1 || newer[0].roles.length > 1, first = newer[0];
  const roles = joinWords([...new Set(newer.flatMap(n => n.roles))]);
  const scores = joinWords(newer.map((n, i) => `${n.name} ${i ? n.matched : `would have matched ${n.matched} of ${n.of} on ${now}`}`));
  return `<p class="note" data-newer>${esc(joinWords(newer.map(n => n.name)))} put out ${many ? "" : "a "}newer pre-raid ${esc(roles)} ${many ? "lists" : "list"} on ` +
    `${esc(joinWords([...new Set(newer.map(n => shortDay(n.date)))]))}, after our ${esc(then)} reading. With those letters, ${esc(scores)}.</p>\n`;
}

export function renderRaidPage(report, payload, { siteUrl, template = readSpecPageTemplate() }) {
  if (!report) return null;
  const pages = new Map(specPagePlan(payload).map(p => [p.spec.id, p]));
  const label = r => pages.get(r.id).label;
  const rows = [...report.rows].sort((a, b) => b.delta - a.delta || label(a).localeCompare(label(b), "en"));
  const count = move => rows.filter(r => r.move === move).length;
  const then = shortDay(report.cutoff), now = shortDay(report.date), when = `${WEEKS[report.days]} into the raids`;
  // "Dec 7 and Jan 6, 2027" would put both days in 2027.
  const since = report.cutoff.slice(0, 4) === report.date.slice(0, 4) ? then : dayText(report.cutoff);
  const graded = report.readings.filter(c => c.status === "observed");
  const waiting = report.readings.find(c => c.status === "pending");
  const lost = report.readings.filter(c => !["observed", "pending"].includes(c.status));

  const groups = [["up", "Went up", ""], ["kept", "Kept their letter", ", give or take a plus"], ["down", "Went down", ""]].filter(([k]) => count(k));
  const table = groups.map(([k, title, but]) => `<tbody>
<tr class="grp"><th colspan="4" scope="rowgroup">${title} <span>${plural(count(k), "spec")}${but}</span></th></tr>
${rows.filter(r => r.move === k).map(r => specRow(r, pages.get(r.id))).join("\n")}
</tbody>`).join("\n");

  const tuned = rows.filter(r => r.tuned.length);
  const untouched = [...new Set(rows.map(r => r.class))].filter(c => !tuned.some(r => r.class === c)).sort();
  const gap = (Date.parse(report.unlock) - Date.parse(report.cutoff)) / 86400000;
  const dated = report.lists.some(l => Date.parse(report.cutoff) - Date.parse(l.dates[0]) >= 14 * 86400000);
  const fewest = Math.min(...report.lists.map(l => l.changed)), steady = report.lists.filter(l => l.changed === fewest);
  const moves = name => [furthest(rows, 1, name), furthest(rows, -1, name)].filter(Boolean).join(" ");
  const movers = moves(r => `<b>${esc(label(r))}</b>`);

  const body = `<p class="lede"><b>${report.kept} of ${rows.length} specs</b> still had their pre-raid letter ${when}. ${count("up")} had gone up and ${count("down")} had gone down.</p>
${movers && `<p class="lede">${movers}</p>\n`}<p class="note"><b>This shows how far the lists moved, not who was right.</b> Blizzard tuned ${tuned.length} of these specs in between, and those rows say when.${untouched.length ? ` No ${esc(joinWords(untouched, "or"))} spec was tuned.` : ""}${dated ? ` Some lists were already weeks old on ${esc(then)}, so earlier tuning can show in these moves too. It isn't marked.` : ""}</p>
<p class="note key" aria-hidden="true"><span><i class="was"></i>${esc(then)}, before the raids</span><span><i class="is"></i>${esc(now)}</span></p>
<table class="held" aria-label="Each spec's average grade on ${esc(then)} and on ${esc(now)}">
<thead><tr><th scope="col">Spec</th><th scope="col">${esc(then)}</th><th scope="col" class="move"><span class="vh">Move</span><span class="axis" aria-hidden="true">${["D", "C", "B", "A", "S"].map(t => `<i>${t}</i>`).join("")}</span></th><th scope="col">${esc(now)}</th></tr></thead>
${table}</table>
<h2 id="lists">List by list</h2>
<p class="note">How many of each list's ${esc(then)} letters matched the later average, and how many of its own letters it has changed since.</p>
${listTable(report, graded)}
<p class="note">Don't read this as a ranking. Each list is part of the later average, so one that changed little partly agrees with itself. ${esc(joinWords(steady.map(l => l.name)))} changed the fewest, ${plural(fewest, "letter")}${steady.length > 1 ? " each" : ""}.</p>
${newerLists(report, then, now)}<h2 id="method">How it's worked out</h2>
<p class="note">The ${esc(then)} grade is the average of the tier lists from ${esc(joinWords(report.lists.map(l => l.name)))}, ${word(gap)} ${gap === 1 ? "day" : "days"} before the raids opened. The ${esc(now)} grade is the average on that day${report.joined.length ? `, when ${esc(joinWords(report.joined))} counted too` : ""}. A spec keeps its letter even if it gains or loses a plus.</p>
${lost.map(c => `<p class="note">The lists weren't all read on ${esc(shortDay(c.date))}, so that day isn't counted.</p>\n`).join("")}${waiting ? `<p class="note">A second reading follows on ${esc(dayText(waiting.date))}, ${WEEKS[waiting.days]} after the raids opened.</p>\n` : ""}<p class="cta"><a class="open" href="../">Open today's rankings</a> See where every spec stands now.</p>
<nav class="speclinks" aria-label="PvE lists">${roleLinks("../")}</nav>`;

  const meta = {
    name: "Pre-raid tier lists", subject: "how they held up",
    kicker: `lists read ${esc(since)} and <time datetime="${esc(report.date)}">${esc(dayText(report.date))}</time>`,
    title: "WoW Forever Pre-Raid Tier Lists | How They Held Up",
    previewTitle: `WoW Forever · ${report.kept} of ${rows.length} specs kept their pre-raid tier`,
    previewDescription: `${moves(label)} See every spec's grade before the raids and on ${now}.`.trim(),
    description: `How the pre-raid WoW Forever tier lists held up: ${report.kept} of ${rows.length} specs kept their letter ${when}. See every grade on ${since} and ${dayText(report.date)}.`,
    url: siteUrl + RAID_PAGE, trackerHref: "../",
    foot: `Both grades come from the tier lists read on those days, scored the way <a href="../">the interactive tracker</a> scores them. Letters belong to their outlets, and each role's tier list page links to them.`
  };
  return { name: RAID_PAGE, html: renderStaticPage(template, siteUrl, payload, meta, "Pre-raid lists", null, body) };
}
