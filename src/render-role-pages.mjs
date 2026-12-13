/* A permanent address for each comparison. The tracker and these pages use the
   same ranks and scores, including ties, omitted lists and separate Feral roles. */
import { ROLES } from "./normalize.mjs";
import { dayText, esc, letterChip, readSpecPageTemplate, renderStaticPage, roleDateNotes, specPagePlan } from "./render-spec-page.mjs";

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
    const meta = {
      name: "WoW Forever",
      title: `WoW Forever ${role} Tier List | PvE Spec Rankings`,
      previewTitle: `WoW Forever · ${role} tier list · Patch ${payload.patch.label}`,
      previewDescription: (top.length === 1 ? `${top[0].label} leads at tier ${top[0].spec.consensus.tier}. `
        : top.length ? `${top.length} specs share first place. ` : "") +
        `Compare ${rows.length} specs across ${sources.length} PvE lists with grades and source dates.`,
      url: siteUrl + name, trackerHref,
      description: `Compare ${rows.length} WoW Forever ${role} specs across ${sources.length} PvE tier lists. See each spec’s rank, score, individual grades and source dates for patch ${payload.patch.label}.`
    };
    const body = `<p class="lede">${intro}</p>
<p class="note">${roleDateNotes(role, payload)}</p>
<table class="rank-list" aria-label="${role} PvE rankings">
<thead><tr><th scope="col">Rank</th><th scope="col">Spec</th><th scope="col">Tier</th><th scope="col">Each list</th></tr></thead>
<tbody>${rows.map(r => rankingRow(r, sources)).join("\n")}</tbody></table>
<p class="note">Every outlet that rates a spec gets one vote. A dash means no rating. Ranks use the exact average before rounding, so equal averages share a rank. A plus is a half step between grades.</p>
<p class="cta"><a class="open" href="${trackerHref}">Open ${role} comparisons</a> Check hotfixes, bugs and notes in the tracker.</p>
${raidContext(role, rows, payload.logs)}
<h2>Where the grades come from</h2>
<ul class="note">${checked.join("")}</ul>
<nav class="speclinks" aria-label="Other PvE tier lists">${roleLinks("../",role)}</nav>`;
    return { name, html: renderStaticPage(template, siteUrl, payload, meta, roleTitle(role), role, body) };
  });
}
