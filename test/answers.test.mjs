/* The opening words of the home and role pages, and every search description (src/answers.mjs).
   All of it on made-up letters and dates, so no later day can fail a morning run here. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { loadData } from "../src/load.mjs";
import { buildPayload, renderHtml, SITE_URL } from "../src/build.mjs";
import { homeDescription, homeLine, roleDescription, roleLede, roleTitle } from "../src/answers.mjs";
import { renderRolePages } from "../src/render-role-pages.mjs";
import { specPageMeta, specPagePlan, renderSpecPage, readSpecPageTemplate, roleDateNotes, esc } from "../src/render-spec-page.mjs";

const data = loadData();
const template = readFileSync(new URL("../src/template.html", import.meta.url), "utf8");
/* These lines hold no tag but <b>, and no entity but the apostrophe's. */
const plain = html => html.replaceAll("<b>", "").replaceAll("</b>", "").replaceAll("&#39;", "'");
const nameOf = s => `${s.spec} ${s.class}`;
const of = (d, role) => d.specs.filter(s => s.role === role);

/* Every list read on one day and nothing rated, for a test to fill in. */
function blank(day = "2027-03-05") {
  const d = structuredClone(data);
  for (const spec of d.specs) spec.ratings = {};
  for (const page of d.sources.sources.flatMap(s => s.pages)) Object.assign(page, { snapshot: day, pageDate: day, listChanged: null });
  return { ...d, reads: [], warcraftlogs: null };
}
const everyList = (d, spec, tier) => { for (const s of d.sources.sources) if (s.pages.some(p => p.role === spec.role)) spec.ratings[s.id] = tier; };

test("a role page opens with the best-rated spec, the day the lists were read and the lists it rests on", () => {
  const d = blank(), [first, second] = of(d, "Healer");
  everyList(d, first, "S"); everyList(d, second, "A");
  const p = buildPayload(d), names = d.sources.sources.filter(s => s.pages.some(pg => pg.role === "Healer")).map(s => s.name);
  assert.equal(plain(roleLede(p, "Healer")), `${nameOf(first)} is the best-rated healer in WoW: Forever PvE as of Mar 5, 2027. It scores S, 100 of 100, averaged across ${names.slice(0, -1).join(", ")} and ${names.at(-1)}.`);
  assert.equal(roleDescription(p, "Healer"), `Best-rated healer in WoW Forever: ${nameOf(first)} (S), then ${nameOf(second)}. ${of(d, "Healer").length} healers, ${names.length} tier lists averaged. Read Mar 5, 2027.`);
  assert.equal(roleLede(p, "DPS"), "No grades are available yet.");
  assert.match(roleDescription(p, "DPS"), /^WoW Forever DPS tier list\. \d+ DPS specs, \d+ tier lists averaged\. Read Mar 5, 2027\.$/);
  const page = renderRolePages(p, { siteUrl: SITE_URL }).find(x => x.name === "roles/healer.html").html;
  assert.ok(page.includes(`<p class="lede">${roleLede(p, "Healer")}</p>`));
  assert.ok(page.includes(`<meta name="description" content="${esc(roleDescription(p, "Healer"))}">`));
  assert.ok(page.includes(`<title>${roleTitle("Healer")}</title>`));
});

test("a tie, a list that leaves the leader out, a single list and lists read on different days each read true", () => {
  const d = blank(), [a, b, c] = of(d, "DPS"), lists = d.sources.sources.filter(s => s.pages.some(p => p.role === "DPS"));
  everyList(d, a, "S"); everyList(d, b, "S"); everyList(d, c, "S");
  assert.match(plain(roleLede(buildPayload(d), "DPS")), /^Tied for first among DPS specs in WoW: Forever PvE as of Mar 5, 2027: .+ and .+\. All score S, 100 of 100, averaged across /);
  c.ratings = {};
  const two = plain(roleLede(buildPayload(d), "DPS"));
  assert.ok(two.includes("Both score S") && [a, b].every(s => two.includes(nameOf(s))) && !two.includes(nameOf(c)));
  assert.match(homeLine(buildPayload(d)), /DPS: .+ and .+ \(tied\)\./);
  /* Two lists each, but not the same two. */
  a.ratings = { [lists[0].id]: "S", [lists[1].id]: "S" }; b.ratings = { [lists[0].id]: "S", [lists[2].id]: "S" };
  assert.match(plain(roleLede(buildPayload(d), "DPS")), /averaged across the lists that rate each one\.$/);
  /* One of the two is on one list only: the sentence may not claim every list for both. */
  b.ratings = { [lists[0].id]: "S" };
  assert.match(plain(roleLede(buildPayload(d), "DPS")), /averaged across the lists that rate each one\.$/);
  b.ratings = {}; a.ratings = { [lists[0].id]: "S" };
  assert.ok(plain(roleLede(buildPayload(d), "DPS")).endsWith(`It scores S, 100 of 100, on ${lists[0].name}'s list alone.`));
  lists[0].pages.find(p => p.role === "DPS").snapshot = "2027-03-02";
  const late = buildPayload(d);
  assert.match(plain(roleLede(late, "DPS")), /in WoW: Forever PvE, on lists read Mar 2 to Mar 5, 2027\. It scores/);
  assert.match(homeLine(late), /^Best rated in WoW: Forever PvE, on lists read Mar 2 to Mar 5, 2027\. DPS: /);
  /* One late healer list dates the healers and the home page, and nobody else. */
  const h = blank(); for (const role of ["DPS", "Healer"]) everyList(h, of(h, role)[0], "S");
  h.sources.sources[0].pages.find(p => p.role === "Healer").snapshot = "2027-03-02";
  const apart = buildPayload(h), span = /, on lists read Mar 2 to Mar 5, 2027\./;
  assert.ok(span.test(homeLine(apart)) && span.test(plain(roleLede(apart, "Healer"))));
  assert.match(plain(roleLede(apart, "DPS")), / as of Mar 5, 2027\./);
  /* A page whose day is missing gets no date at all, never someone else's. */
  lists[0].pages.find(p => p.role === "DPS").snapshot = null;
  const undated = buildPayload(d);
  assert.match(plain(roleLede(undated, "DPS")), /is the best-rated DPS spec in WoW: Forever PvE\. It scores/);
  assert.doesNotMatch(roleDescription(undated, "DPS"), /Read/);
});

test("a spec's description is dated by the lists that rate it, not by every list of its role", () => {
  const d = blank(), [spec, other] = of(d, "DPS"), lists = d.sources.sources.filter(s => s.pages.some(p => p.role === "DPS"));
  spec.ratings = { [lists[0].id]: "S" }; everyList(d, other, "A");
  lists[1].pages.find(p => p.role === "DPS").snapshot = "2027-03-02";
  const p = buildPayload(d), said = s => specPageMeta(specPagePlan(p).find(e => e.spec.id === s.id), p, { siteUrl: SITE_URL }).description;
  assert.match(said(spec), /Based on 1 tier list, read Mar 5, 2027\.$/);
  assert.match(said(other), new RegExp(`Based on ${lists.length} tier lists, read Mar 2 to Mar 5, 2027\\.$`));
});

test("an outlet put on file before its first read counts nowhere, and hides nobody's date", () => {
  const d = { ...blank(), warcraftlogs: data.warcraftlogs };
  everyList(d, of(d, "DPS")[0], "S");
  const lists = d.sources.sources.filter(s => s.pages.some(p => p.role === "DPS")).length;
  d.sources.sources.push({ ...structuredClone(d.sources.sources[0]), id: "unread", name: "Unread Outlet", short: "Un",
    pages: [{ role: "DPS", url: "https://example.com/x", snapshot: null, pageDate: null, listChanged: null }] });
  const p = buildPayload(d), page = renderRolePages(p, { siteUrl: SITE_URL }).find(x => x.name === "roles/dps.html").html;
  assert.ok(roleDescription(p, "DPS").endsWith(`, ${lists} tier lists averaged. Read Mar 5, 2027.`), roleDescription(p, "DPS"));
  assert.match(plain(roleLede(p, "DPS")), / as of Mar 5, 2027\./);
  assert.match(homeLine(p), /^Best rated in WoW: Forever PvE as of Mar 5, 2027\./);
  assert.doesNotMatch(roleDateNotes("DPS", p), /Unread Outlet/);
  assert.ok(page.includes(`one of the ${lists} that count`));
});

test("every search description fits in 160 characters, over New Year and with long names on top", () => {
  const long = role => of(data, role).sort((a, b) => nameOf(b).length - nameOf(a).length).map(s => s.id);
  for (const tied of [1, 2, 3, 5]) for (const next of [0, 1, 2, 4]) {
    const d = blank("2027-01-02");
    for (const role of ["DPS", "Tank", "Healer"]) {
      long(role).slice(0, tied).forEach(id => everyList(d, d.specs.find(s => s.id === id), "S"));
      long(role).slice(tied, tied + next).forEach(id => everyList(d, d.specs.find(s => s.id === id), "A"));
      d.sources.sources[0].pages.find(p => p.role === role).snapshot = "2026-12-30";
    }
    const p = buildPayload(d), at = `${tied} first, ${next} next`;
    for (const role of ["DPS", "Tank", "Healer"]) {
      const text = roleDescription(p, role);
      assert.ok(text.length <= 160, `${at}: ${text.length} ${text}`);
      assert.match(text, /Read Dec 30 to Jan 2, 2027\.$/, at);
    }
    assert.ok(homeDescription(p).length <= 160, `${at}: ${homeDescription(p)}`);
    for (const entry of specPagePlan(p).filter(e => e.spec.consensus)) {
      const { description } = specPageMeta(entry, p, { siteUrl: SITE_URL });
      assert.ok(description.length <= 160, `${at}: ${description.length} ${description}`);
      assert.match(description, /, read Dec 30 to Jan 2, 2027\.$/, "a spec's own role dates it");
    }
  }
  /* Who shares first place, and who shares the next one, is said in full where there is room. */
  const d = blank(), [a, b, c] = of(d, "Healer"), both = (...s) => s.map(nameOf).sort((x, y) => x.localeCompare(y, "en")).join(" and ");
  const text = () => roleDescription(buildPayload(d), "Healer").split(/\. \d/)[0];
  everyList(d, a, "S"); everyList(d, b, "A"); everyList(d, c, "A");
  assert.equal(text(), `Best-rated healer in WoW Forever: ${nameOf(a)} (S), then ${both(b, c)}`);
  everyList(d, b, "S");
  assert.equal(text(), `Best-rated healer in WoW Forever: ${both(a, b)}, tied (S), then ${nameOf(c)}`);
});

test("a rank other specs share is called tied, on the page, in its description and in its preview", () => {
  const d = blank(), [a, b, c] = of(d, "DPS");
  everyList(d, a, "S"); everyList(d, b, "A"); everyList(d, c, "A");
  const p = buildPayload(d), said = spec => {
    const entry = specPagePlan(p).find(e => e.spec.id === spec.id), meta = specPageMeta(entry, p, { siteUrl: SITE_URL });
    return { meta, lede: plain(renderSpecPage(entry, p, { template: readSpecPageTemplate(), siteUrl: SITE_URL }).match(/<p class="lede">([^\n]*)/)[1]) };
  };
  const alone = said(a), shared = said(b);
  for (const text of [alone.lede, alone.meta.description]) assert.ok(text.includes("ranked 1 of 3 DPS specs"), text);
  for (const text of [shared.lede, shared.meta.description]) assert.ok(text.includes("tied for 2nd of 3 DPS specs"), text);
  assert.ok(alone.meta.previewDescription.includes("Ranked 1 of 3 DPS specs · ") && shared.meta.previewDescription.includes("Tied for 2nd of 3 DPS specs · "));
});

test("the home page opens with the three leaders, and its title and description carry no spec that could go stale", () => {
  const d = blank();
  for (const role of ["DPS", "Tank", "Healer"]) everyList(d, of(d, role)[0], "S");
  const p = buildPayload(d), html = renderHtml(template, p), top = role => nameOf(of(d, role)[0]);
  const line = `Best rated in WoW: Forever PvE as of Mar 5, 2027. DPS: ${top("DPS")}. Tank: ${top("Tank")}. Healer: ${top("Healer")}.`;
  assert.equal(homeLine(p), line);
  assert.equal(plain(html.match(/<p class="note" id="leaders">(.*?)<\/p>/)[1]), line);
  assert.ok(html.includes(`<meta name="description" content="${esc(homeDescription(p))}">`) && homeDescription(p) === `${line} Several tier lists, one grade per spec.`);
  const title = html.match(/<title>([^<]*)<\/title>/)[1];
  for (const s of data.specs) assert.ok(!title.includes(s.class), title);
  for (const role of ["DPS", "Tank", "Healer"]) for (const s of data.specs) assert.ok(!roleTitle(role).includes(s.class) && roleTitle(role).length <= 60);
  /* Nothing rated: no line, and still a description. */
  const none = buildPayload(blank()), empty = renderHtml(template, none);
  assert.ok(!empty.includes('id="leaders">') && homeDescription(none).startsWith("WoW Forever PvE tier lists from "));
  /* Google shows the parent domain's name for a subdomain without this, and reads it on the home page only. */
  assert.ok(html.includes(`<div itemscope itemtype="https://schema.org/WebSite"><link itemprop="url" href="${SITE_URL}"><meta itemprop="name" content="Forever Spec Tracker"></div>`));
  for (const page of renderRolePages(p, { siteUrl: SITE_URL })) assert.ok(!page.html.includes("schema.org/WebSite"));
});

test("a role page says what the raid logs feed: never a grade themselves, but one of the lists", () => {
  const d = { ...structuredClone(data) }, page = (p, role) => renderRolePages(p, { siteUrl: SITE_URL }).find(x => x.name === `roles/${role}.html`).html;
  const p = buildPayload(d), count = role => d.sources.sources.filter(s => s.pages.some(pg => pg.role === role)).length;
  for (const [role, name] of [["dps", "DPS"], ["healer", "Healer"]]) {
    const html = page(p, role);
    assert.doesNotMatch(html, /Logs do not affect grades/);
    assert.ok(html.includes(`These medians never change a grade, but Archon's list, one of the ${count(name)} that count, is built from the same Hyjal Summit logs.`));
    assert.equal(html.includes("Specs less than a point apart can swap places from one check to the next."), name === "DPS");
  }
  p.sources = p.sources.filter(s => s.id !== "archon");
  assert.ok(page(p, "dps").includes("These medians never change a grade. Specs less"), "no Archon, no claim about it");
});
