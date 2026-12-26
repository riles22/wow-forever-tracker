/* A permanent address for each comparison. The tracker and these pages use the
   same ranks and scores, including ties, omitted lists and separate Feral roles. */
import { roleDescription, roleLede, roleTitle } from "./answers.mjs";
import { ROLES, meanChange } from "./normalize.mjs";
import { specPagePlan } from "./spec-page-plan.mjs";
import { comparisonLink, dayText, esc, historyReason, letterChip, publishedContext, readLists, readSpecPageTemplate, renderStaticPage, roleDateNotes } from "./render-spec-page.mjs";

export const ROLE_DIR = "roles";
export const rolePath = role => `${ROLE_DIR}/${role.toLowerCase()}.html`;
const roleName = role => `${role} tier list`;
export const roleLinks = (prefix = "", except) => ROLES.filter(r => r !== except)
  .map(r => `<a href="${prefix}${rolePath(r)}">${roleName(r)}</a>`).join(" ");

/* No other site has this page, and a link from every page is how a search engine finds it. */
const raidPageLink = payload => payload.raids?.report ? ` <a href="../${esc(payload.raids.report.path)}">Pre-raid lists</a>` : "";

function raidTable(raid, role, rows, open) {
  const entries = rows.map(({ spec, name, label }) => ({
    spec, name, label, log: spec.logs.find(l => l.raid === raid.name)
  })).filter(e => e.log);
  if (!entries.length) return "";
  entries.sort((a, b) => (a.log.rank ?? Infinity) - (b.log.rank ?? Infinity));
  const body = entries.map(({ spec, name, label, log }) => {
    const median = log.score == null ? "—" : esc(log.score.toFixed(2));
    return `<tr data-log="${esc(spec.id)}"><th scope="row"><a href="../${esc(name)}#h-logs">${esc(label)}</a>` +
      `<small>List rank ${spec.rank == null ? "—" : "#" + esc(spec.rank)}</small></th>` +
      `<td>${log.rank == null ? "—" : "#" + esc(log.rank)}</td><td>${median}</td><td>${esc(log.parses.toLocaleString("en-US"))}</td></tr>`;
  });
  const url = entries[0].log.url;
  const source = /^https:\/\//i.test(url) ? `<p class="note"><a href="${esc(url)}" rel="noopener noreferrer">${esc(raid.name)} on Warcraft Logs</a></p>` : "";
  return `<details class="raid"${open ? " open" : ""}><summary>${esc(raid.name)} · ${role} comparison</summary>
<table class="raid-results" aria-label="${esc(raid.name)} ${role} rankings by median score">
<thead><tr><th scope="col">Spec</th><th scope="col">Log rank</th><th scope="col">Median</th><th scope="col">Parses</th></tr></thead>
<tbody>${body.join("\n")}</tbody></table>${source}</details>`;
}

function raidContext(role, rows, logs, sources) {
  if (role === "Tank") return `<h2>How to compare tanks</h2>
<p class="note">The rankings above use tank tier lists. Warcraft Logs ranks tanks by damage dealt, which does not measure damage prevented or survival. Those numbers are left out here. For simulated threat and survival, see <a href="https://swingtimer.com/tank-comparison/" rel="noopener noreferrer">Swing Timer's tank comparison</a>. It is a model, not raid results, and never changes a grade here.</p>`;
  if (!logs) return "";
  const leaders = logs.raids.flatMap(raid => {
    const top = rows.filter(({ spec }) => spec.logs.some(l => l.raid === raid.name && l.rank === 1));
    if (!top.length) return [];
    const names = top.map(({ spec, name, label }) => {
      const l = spec.logs.find(x => x.raid === raid.name);
      return `<a href="../${esc(name)}">${esc(label)}</a> (${esc(l.score.toFixed(2))} from ${esc(l.parses.toLocaleString("en-US"))} parses)`;
    });
    return [`<li><b>${esc(raid.name)}</b> · ${names.join(" and ")}</li>`];
  });
  /* The raid most people log is the one most readers came for. */
  const parses = raid => rows.reduce((sum, { spec }) => sum + (spec.logs.find(l => l.raid === raid.name)?.parses ?? 0), 0);
  const busiest = [...logs.raids].sort((a, b) => parses(b) - parses(a))[0];
  const tables = logs.raids.map(raid => raidTable(raid, role, rows, raid === busiest)).join("\n");
  if (!tables) return "";
  return `<h2 id="raid-logs">Compare Warcraft Logs by raid</h2>
<p class="note">Median ${role === "DPS" ? "damage" : "healing"} scores over two weeks, checked ${esc(dayText(logs.readOn))}. Log rank compares normalized scores within each raid. List rank shows the PvE consensus above. These medians never change a grade${sources.some(({ source }) => source.id === "archon") ? `, but Archon's list, one of the ${sources.length} that count, is built from the same Hyjal Summit logs` : ""}.${role === "DPS" ? " Specs less than a point apart can swap places from one check to the next." : ""} A dash means no rank or score.</p>
${leaders.length ? `<h3>Highest medians</h3><ul class="note">${leaders.join("")}</ul>` : ""}
${tables}`;
}

/* A quiet week should not hide the last score change, so look back as far as it takes. The linked
   spec pages show it too. Skip unpaired scores, and include all tied moves. */
function roleHistory(role, rows, payload) {
  const dates = payload.trends?.[role] ?? [];
  if (dates.length < 2) return "";
  const title = `<h2 id="changes">Recent ${role} score changes</h2>`;
  let paired = false;
  for (let i = dates.length - 1; i > 0; --i) {
    const prior = dates[i - 1], read = dates[i];
    const differences = rows.flatMap(({ spec, label, name }) => {
      const a = prior.rows[spec.id], b = read.rows[spec.id];
      if (a.score == null || b.score == null) return [];
      paired = true;
      const delta = meanChange(a.mean, b.mean);
      return delta === 0 ? [] : [{ label, name, a, b, delta }];
    });
    if (!differences.length) continue;
    const scores = differences.map(d => d.delta);
    const high = Math.max(0, ...scores), low = Math.min(0, ...scores);
    const leaders = differences.filter(d => d.delta === high || d.delta === low).sort((a, b) => b.delta - a.delta);
    const items = leaders.map(({ label, name, a, b, delta }) =>
      `<li><a href="../${esc(name)}#history">${esc(label)}</a><b>${esc(a.score)} → ${esc(b.score)} (average ${delta > 0 ? "+" : "−"}${esc(Number(Math.abs(delta).toFixed(1)))})</b><span>${historyReason(b, read, payload)}</span></li>`);
    return `${title}
<p class="note">Largest rises and falls between ${esc(dayText(prior.date))} and ${esc(dayText(read.date))}, the latest checks with a score change. Point changes use unrounded averages. Scores are shown as whole numbers.${read.added.length ? " A new list can shift the average even if other outlets keep their grades." : ""}</p>
<ul class="readings">${items.join("\n")}</ul>`;
  }
  return `${title}<p class="note">${paired ? "No score changes among paired checks" : "No paired scores"} from ${esc(dayText(dates[0].date))} to ${esc(dayText(dates.at(-1).date))}.</p>`;
}

function rankingRow({ spec, name, label }, sources, pair) {
  const votes = sources.map(({ source }) =>
    `<span class="vote">${esc(source.name)} <b>${esc(spec.ratings[source.id] ?? "—")}</b></span>`).join(" ");
  const grade = spec.consensus;
  return `<tr data-spec="${esc(spec.id)}"><td>${spec.rank ?? "—"}</td>` +
    `<th scope="row"><div class="rank-spec"><span><a href="../${esc(name)}">${esc(label)}</a>${grade?.split ? "<small>Lists disagree by two or more tiers</small>" : ""}</span>${pair}</div></th>` +
    `<td>${letterChip(grade?.tier, spec.id)}${grade ? `<small>${grade.score}/100</small>` +
      `<a class="why" href="../${esc(name)}#grade" aria-label="Why? ${esc(label)} · ${esc(grade.tier)}">Why?</a>` : ""}` +
    `${grade?.singleSource ? `<small>1 source · ${esc(grade.singleSource)}</small>` : ""}</td><td>${votes}</td></tr>`;
}

export function renderRolePages(payload, { siteUrl, template = readSpecPageTemplate() }) {
  const plan = specPagePlan(payload);
  return ROLES.map(role => {
    const name = rolePath(role), trackerHref = "../#" + role.toLowerCase();
    const rows = plan.filter(p => p.spec.role === role).sort((a, b) =>
      (a.spec.rank ?? Infinity) - (b.spec.rank ?? Infinity) || a.label.localeCompare(b.label, "en"));
    const sources = payload.sources.map(source => ({ source, page: source.pages.find(p => p.role === role) })).filter(x => x.page);
    const top = rows.filter(r => r.spec.rank === 1);
    const pairs = rows.map(row => comparisonLink(row, rows, true));
    const checked = sources.map(({ source, page }) => {
      const outlet = /^https:\/\//i.test(page.url) ? `<a href="${esc(page.url)}" rel="noopener noreferrer">${esc(source.name)}</a>` : esc(source.name);
      return `<li>${outlet} · checked ${esc(dayText(page.snapshot) ?? "date unavailable")}${page.pageDate ? " · page dated " + esc(dayText(page.pageDate)) : ""} · last letter change ${esc(dayText(page.listChanged) ?? "not stated")}</li>`;
    });
    const history = roleHistory(role, rows, payload);
    const raids = raidContext(role, rows, payload.logs, readLists(role, payload));
    const hasLogs = role !== "Tank" && !!raids;
    const meta = {
      name: "WoW Forever",
      title: roleTitle(role),
      previewTitle: `WoW Forever · ${role} tier list · Patch ${payload.patch.label}`,
      previewDescription: publishedContext(role, payload) + " " + (top.length === 1 ? `${top[0].label} leads at tier ${top[0].spec.consensus.tier}. `
        : top.length ? `${top.length} specs share first place. ` : "") +
        `Compare ${rows.length} specs across ${sources.length} PvE lists with grades and source dates.`,
      url: siteUrl + name, trackerHref,
      description: roleDescription(payload, role)
    };
    const body = `<p class="lede">${roleLede(payload, role)}</p>
<p class="note">${roleDateNotes(role, payload)}</p>
<nav class="speclinks" aria-label="PvE lists">${history ? '<a href="#changes">Recent changes</a>' : ""}${hasLogs ? '<a href="#raid-logs">Compare raid logs</a>' : ""}${roleLinks("../",role)}${raidPageLink(payload)}</nav>
${pairs.some(Boolean) ? '<p class="note"><b>Compare</b> shows a spec alongside the one closest in consensus score for this role.</p>' : ""}
<table class="rank-list" aria-label="${role} PvE rankings">
<thead><tr><th scope="col">Rank</th><th scope="col">Spec</th><th scope="col">Tier</th><th scope="col">Each list</th></tr></thead>
<tbody>${rows.map((r, i) => rankingRow(r, sources, pairs[i])).join("\n")}</tbody></table>
<p class="note">Every outlet that rates a spec gets one vote. A dash means no rating. Letters and ranks use the exact average, so equal averages share a rank. A plus is a half step between grades. The score is the nearest whole number inside the letter's range.</p>
<p class="cta"><a class="open" href="${trackerHref}">Open ${role} comparisons</a> Check hotfixes, bugs and notes in the tracker.</p>
${history}
${raids}
<h2>Where the grades come from</h2>
<ul class="note">${checked.join("")}</ul>`;
    return { name, html: renderStaticPage(template, siteUrl, payload, meta, roleName(role), role, body) };
  });
}
