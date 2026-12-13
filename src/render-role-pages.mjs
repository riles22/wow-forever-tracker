/* A permanent address for each comparison. The tracker and these pages use the
   same ranks and scores, including ties, omitted lists and separate Feral roles. */
import { ROLES } from "./normalize.mjs";
import { dayText, esc, historyReason, letterChip, readSpecPageTemplate, recentChecks, renderStaticPage, roleDateNotes, specPagePlan } from "./render-spec-page.mjs";

export const ROLE_DIR = "roles";
export const rolePath = role => `${ROLE_DIR}/${role.toLowerCase()}.html`;
const roleTitle = role => `${role} tier list`;
export const roleLinks = (prefix = "", except) => ROLES.filter(r => r !== except)
  .map(r => `<a href="${prefix}${rolePath(r)}">${roleTitle(r)}</a>`).join(" ");

function raidContext(role, rows, logs) {
  if (role === "Tank") return `<h2>How to compare tanks</h2>
<p class="note">The rankings above use tank tier lists. Warcraft Logs ranks tanks by damage dealt, which does not measure damage prevented or survival. Those numbers are left out here.</p>`;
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
  if (!leaders.length) return "";
  return `<h2>Who leads the raid logs?</h2>
<p class="note">Highest median ${role === "DPS" ? "damage" : "healing"} scores by raid in Warcraft Logs, checked ${esc(dayText(logs.readOn))}. These are normalized scores over two weeks. They do not set the tier grades. Open a spec for its results and links to the original logs.</p>
<ul class="note">${leaders.join("")}</ul>`;
}

/* A quiet check should not hide the last score change. Stay within the dates
   linked spec pages display, skip unpaired scores, and include all tied moves. */
function roleHistory(role, rows, payload) {
  const dates = recentChecks(payload, role);
  if (dates.length < 2) return "";
  const title = `<h2 id="changes">Recent ${role} score changes</h2>`;
  let paired = false;
  for (let i = dates.length - 1; i > 0; --i) {
    const prior = dates[i - 1], read = dates[i];
    const differences = rows.flatMap(({ spec, label, name }) => {
      const a = prior.rows[spec.id], b = read.rows[spec.id];
      if (a.score == null || b.score == null) return [];
      paired = true;
      return a.score === b.score ? [] : [{ label, name, a, b, delta: b.score - a.score }];
    });
    if (!differences.length) continue;
    const scores = differences.map(d => d.delta);
    const high = Math.max(0, ...scores), low = Math.min(0, ...scores);
    const leaders = differences.filter(d => d.delta === high || d.delta === low).sort((a, b) => b.delta - a.delta);
    const items = leaders.map(({ label, name, a, b, delta }) =>
      `<li><a href="../${esc(name)}#history">${esc(label)}</a><b>${esc(a.score)} → ${esc(b.score)} (${delta > 0 ? "+" : ""}${esc(delta)})</b><span>${historyReason(b, read, payload)}</span></li>`);
    return `${title}
<p class="note">Largest rises and falls between ${esc(dayText(prior.date))} and ${esc(dayText(read.date))}, the latest checks with a score change.${read.added.length ? " A new list can shift the average even if other outlets keep their grades." : ""}</p>
<ul class="readings">${items.join("\n")}</ul>`;
  }
  return `${title}<p class="note">${paired ? "No score changes among paired checks" : "No paired scores"} from ${esc(dayText(dates[0].date))} to ${esc(dayText(dates.at(-1).date))}.</p>`;
}

function rankingRow({ spec, name, label }, sources) {
  const votes = sources.map(({ source }) =>
    `<span class="vote">${esc(source.name)} <b>${esc(spec.ratings[source.id] ?? "—")}</b></span>`).join(" ");
  const grade = spec.consensus;
  return `<tr data-spec="${esc(spec.id)}"><td>${spec.rank ?? "—"}</td>` +
    `<th scope="row"><a href="../${esc(name)}">${esc(label)}</a>${grade?.split ? "<small>Lists disagree by two or more tiers</small>" : ""}</th>` +
    `<td>${letterChip(grade?.tier, spec.id)}${grade ? `<small>${grade.score}/100</small>` : ""}</td><td>${votes}</td></tr>`;
}

export function renderRolePages(payload, { siteUrl, template = readSpecPageTemplate() }) {
  const plan = specPagePlan(payload);
  return ROLES.map(role => {
    const name = rolePath(role), trackerHref = "../index.html#" + role.toLowerCase();
    const rows = plan.filter(p => p.spec.role === role).sort((a, b) =>
      (a.spec.rank ?? Infinity) - (b.spec.rank ?? Infinity) || a.label.localeCompare(b.label, "en"));
    const sources = payload.sources.map(source => ({ source, page: source.pages.find(p => p.role === role) })).filter(x => x.page);
    const top = rows.filter(r => r.spec.rank === 1);
    const names = top.map(r => esc(r.label)).join(", ");
    const intro = top.length === 1 ? `<b>${names}</b> leads the ${role} rankings at tier ${esc(top[0].spec.consensus.tier)}.`
      : top.length ? `Tied for first among ${role} specs — <b>${names}</b>.` : "No grades are available yet.";
    const checked = sources.map(({ source, page }) => {
      const outlet = /^https:\/\//i.test(page.url) ? `<a href="${esc(page.url)}" rel="noopener noreferrer">${esc(source.name)}</a>` : esc(source.name);
      return `<li>${outlet} · checked ${esc(dayText(page.snapshot) ?? "date unavailable")}${page.pageDate ? " · page dated " + esc(dayText(page.pageDate)) : ""} · last letter change ${esc(dayText(page.listChanged) ?? "not stated")}</li>`;
    });
    const history = roleHistory(role, rows, payload);
    const meta = {
      name: "WoW Forever",
      title: `WoW Forever ${role} Tier List | PvE Spec Rankings`,
      previewTitle: `WoW Forever · ${role} tier list · Patch ${payload.patch.label}`,
      previewDescription: (top.length === 1 ? `${top[0].label} leads at tier ${top[0].spec.consensus.tier}. `
        : top.length ? `${top.length} specs share first place. ` : "") +
        `Compare ${rows.length} specs across ${sources.length} PvE lists with grades and source dates.`,
      url: siteUrl + name, trackerHref,
      description: `Compare ${rows.length} WoW Forever ${role} specs across ${sources.length} PvE tier lists. See ranks, scores, ${history ? "recent changes, " : ""}individual grades and source dates for patch ${payload.patch.label}.`
    };
    const body = `<p class="lede">${intro}</p>
<p class="note">${roleDateNotes(role, payload)}</p>
<nav class="speclinks" aria-label="PvE lists">${history ? '<a href="#changes">Recent changes</a>' : ""}${roleLinks("../",role)}</nav>
<table class="rank-list" aria-label="${role} PvE rankings">
<thead><tr><th scope="col">Rank</th><th scope="col">Spec</th><th scope="col">Tier</th><th scope="col">Each list</th></tr></thead>
<tbody>${rows.map(r => rankingRow(r, sources)).join("\n")}</tbody></table>
<p class="note">Every outlet that rates a spec gets one vote. A dash means no rating. Ranks use the exact average before rounding, so equal averages share a rank. A plus is a half step between grades.</p>
<p class="cta"><a class="open" href="${trackerHref}">Open ${role} comparisons</a> Check hotfixes, bugs and notes in the tracker.</p>
${history}
${raidContext(role, rows, payload.logs)}
<h2>Where the grades come from</h2>
<ul class="note">${checked.join("")}</ul>`;
    return { name, html: renderStaticPage(template, siteUrl, payload, meta, roleTitle(role), role, body) };
  });
}
