/* The static table in the grid's mount and the page per spec (both 2026-12-08). Each is
   made from the payload the build serialises for the page's script, and these tests hold
   them to it: one row and one page per spec, every letter and date the payload's, the
   sitemap exactly the pages a build wrote, and a hostile name printed as text. No test
   here asserts a particular letter or count of letters: those belong to the data. */
import test from "node:test";
import assert from "node:assert/strict";
import { gzipSync } from "node:zlib";
import { readFileSync, readdirSync, mkdtempSync, mkdirSync, writeFileSync, rmSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, posix } from "node:path";
import { loadData } from "../src/load.mjs";
import { buildPayload, renderHtml, finishHtml, writeSite, staticGridRows, staticGridHtml, sitemapXml, sitemapDates, SITE_URL,
  PAYLOAD_TOKEN, STATIC_GRID_TOKEN, SPEC_PAGE_LINKS_TOKEN, stripTemplateNotes, PAGE_LIMIT } from "../src/build.mjs";
import { comparisonLink, specPagePlan, specPageMeta, renderSpecPage, renderSpecPages, specPageLinksHtml, readSpecPageTemplate, roleDateNotes, esc, dayText,
  SPEC_PAGE_DIR, SPEC_PAGE_SLUG } from "../src/render-spec-page.mjs";
import { renderRolePages } from "../src/render-role-pages.mjs";
import { RAID_PAGE, raidReport, renderRaidPage } from "../src/render-raid-page.mjs";
import { VISIT_COUNTER, visitPixelHTML } from "../src/analytics.mjs";
import { logsFixture } from "./fixtures/warcraftlogs.mjs";
import { FONT_ASSETS, FONT_FILES } from "../src/fonts.mjs";

const template = readFileSync(new URL("../src/template.html", import.meta.url), "utf8");
const pageTemplate = readSpecPageTemplate();
const data = loadData();
const P = buildPayload(data);
/* The retail tracker links to these pages by name (its src/sister-site.mjs),
   plus the separate DPS page for Feral. Keep those destinations in sync. */
const RETAIL_LINKED_PAGES = [
  "affliction-warlock", "arcane-mage", "arms-warrior", "assassination-rogue", "balance-druid",
  "beast-mastery-hunter", "demonology-warlock", "destruction-warlock", "discipline-priest",
  "elemental-shaman", "enhancement-shaman", "fire-mage", "frost-mage", "fury-warrior",
  "holy-paladin", "holy-priest", "marksmanship-hunter", "protection-paladin",
  "protection-warrior", "restoration-druid", "restoration-shaman", "retribution-paladin",
  "shadow-priest", "subtlety-rogue", "survival-hunter",
];
const page = finishHtml(renderHtml(template, P), template);
const payloadOf = html => JSON.parse(html.match(/<script id="payload" type="application\/json">([\s\S]*?)<\/script>/)[1]);
const unesc = s => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&");

/* The table as it sits in the finished page: the rows of the one table inside #tables. */
const tableIn = html => html.match(/<div id="tables">(<table class="sgrid">[\s\S]*?<\/table>)<\/div>/)?.[1] ?? "";
const tableRows = html => [...tableIn(html).matchAll(
  /<tr><th scope="row"><a href="([^"]*)" aria-label="([^"]*)">([^<]*)<\/a><\/th><td>([^<]*)<\/td><td>([^<]*)<\/td><td><b class="sg-t">([^<]*)<\/b>(?: <span class="sg-n">([^<]*)<\/span>)?<\/td><\/tr>/g
)].map(m => ({ href: unesc(m[1]), label: unesc(m[2]), spec: unesc(m[3]), class: unesc(m[4]), role: unesc(m[5]), tier: unesc(m[6]), score: m[7] === undefined ? null : Number(m[7]) }));

/* The letters a spec page prints, by what each one is: "lede", "cons", or an outlet's id.
   A dash (not rated) reads as null. */
const lettersOn = html => {
  const out = {};
  for (const m of html.matchAll(/<span class="tier[^"]*" data-letter="([^"]*)">([^<]*)<\/span>/g)) out[m[1]] = unesc(m[2]);
  for (const m of html.matchAll(/<span class="none" data-letter="([^"]*)">/g)) out[m[1]] = null;
  return out;
};
const listRow = (html, id) => html.match(new RegExp(`<tr data-list="${id}">[\\s\\S]*?</tr>`))?.[0] ?? "";

/* ---------- the static table ---------- */

test("static table: one row per spec in the page's default order, and every letter and score is the payload's", () => {
  const rows = tableRows(page);
  assert.equal(rows.length, P.specs.length, "one row per spec");
  const embedded = payloadOf(page);
  const plan = new Map(specPagePlan(P).map(p => [p.spec.id, p]));
  /* The default view: every role in order, consensus mean highest first, then by name. */
  const name = s => `${s.spec} ${s.class}`;
  const expected = P.roles.flatMap(role => embedded.specs.filter(s => s.role === role)
    .sort((a, b) => (b.consensus?.mean ?? -1) - (a.consensus?.mean ?? -1) || name(a).localeCompare(name(b), "en")));
  assert.deepEqual(staticGridRows(P).map(r => r.id), expected.map(s => s.id));
  rows.forEach((row, i) => {
    const s = expected[i];
    assert.deepEqual({ spec: row.spec, class: row.class, role: row.role }, { spec: s.spec, class: s.class, role: s.role }, `row ${i + 1}`);
    assert.equal(row.tier, s.consensus?.tier ?? "—", `${s.id}: the letter in the table is the letter the script draws`);
    assert.equal(row.score, s.consensus?.score ?? null, `${s.id}: the score`);
    assert.equal(row.href, plan.get(s.id).name, `${s.id}: the name links to its own page`);
    assert.equal(row.label, plan.get(s.id).label);
  });
});

test("static table: the caption carries the patch, the outlets and the read date from the payload, and the template holds only the slot", () => {
  const table = tableIn(page);
  const caption = table.match(/<caption>([\s\S]*?)<\/caption>/)[1];
  assert.ok(caption.includes(`patch ${esc(P.patch.label)}`));
  for (const s of P.sources) assert.ok(caption.includes(esc(s.name)), `the caption names ${s.name}`);
  assert.ok(caption.includes(`<time datetime="${P.latestSnapshot}">${dayText(P.latestSnapshot)}</time>`));
  assert.ok(!template.includes("sgrid\">"), "the template writes no table of its own");
  assert.match(template, /<div id="tables">__STATIC_GRID__<\/div>/, "the table goes in the grid's mount, which render() overwrites");
  assert.equal(tableIn(renderHtml(template, P)), staticGridHtml(P));
});

test("the template's three slots are each filled once, from the one payload, and data that spells a slot stays data", () => {
  for (const token of [PAYLOAD_TOKEN, STATIC_GRID_TOKEN, SPEC_PAGE_LINKS_TOKEN]) {
    assert.equal(template.split(token).length, 2, `${token} appears once in the template`);
    assert.throws(() => renderHtml(template.replace(token, ""), P), /exactly once/);
    assert.throws(() => renderHtml(template + token, P), /exactly once/);
  }
  const d = structuredClone(data);
  d.specs[0].spec = "__PAYLOAD__ __STATIC_GRID__";
  const p = buildPayload(d);
  const html = finishHtml(renderHtml(template, p), template);
  assert.equal(payloadOf(html).specs[0].spec, "__PAYLOAD__ __STATIC_GRID__");
  assert.equal(tableRows(html).length, p.specs.length);
  assert.equal(html.split("<table class=\"sgrid\">").length, 2, "the table is written once");
});

test("the page-start hold covers the grid's mount and the list only while scripts are on, and the script lifts it last and on any error", () => {
  const rule = template.match(/@media \(scripting: enabled\) \{([\s\S]*?)\n\}/)?.[1] ?? "";
  assert.match(rule, /html:not\(\.booted\) #tables, html:not\(\.booted\) :is\(\.specnav, \.credit\) \{ visibility: hidden; \}/);
  const script = template.slice(template.lastIndexOf("<script>"));
  assert.match(script, /window\.addEventListener\("error", booted\);/);
  assert.match(script.replace(/\r\n/g, "\n"), /\n {2}booted\(\);\n {2}revealSpec\(arrived\);\n {2}focusLink\(returned\?\.link\);\n\}\)\(\);\n<\/script>/, "the hold lifts once everything is drawn, just before a spec named in the address, or the link a reader left by, takes focus");
  assert.ok(script.indexOf('addEventListener("error", booted)') < script.indexOf("JSON.parse"), "the error path is in place before anything can fail");
});

/* ---------- a page per spec ---------- */

test("spec pages: exactly one per spec, each name spec first and unique, and a spec listed in two roles gets one per role", () => {
  const plan = specPagePlan(P);
  assert.equal(plan.length, P.specs.length);
  assert.deepEqual(plan.map(p => p.spec.id), P.specs.map(s => s.id), "every spec, in roster order");
  assert.equal(new Set(plan.map(p => p.name)).size, plan.length, "no two specs share a page");
  const slug = t => t.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  for (const p of plan) {
    assert.match(p.slug, SPEC_PAGE_SLUG);
    assert.equal(p.name, `${SPEC_PAGE_DIR}/${p.slug}.html`);
    const twins = P.specs.filter(s => s.spec === p.spec.spec && s.class === p.spec.class);
    const base = slug(`${p.spec.spec} ${p.spec.class}`);
    assert.equal(p.slug, twins.length > 1 ? `${base}-${slug(p.spec.role)}` : base, `${p.spec.id}: spec first, the role only where two rows share a name`);
    assert.equal(p.label, `${p.spec.spec} ${p.spec.class}${twins.length > 1 ? ` (${p.spec.role})` : ""}`);
    assert.equal(p.hash, `#spec=${p.spec.id}`);
  }
  const pages = renderSpecPages(P, { siteUrl: SITE_URL });
  assert.deepEqual(pages.map(x => x.name), plan.map(p => p.name));
});

test("spec pages: a name two specs would share, or one that is no file name, stops the build", () => {
  const twin = structuredClone(P);
  twin.specs.push({ ...twin.specs[0], id: "another-id" });
  twin.specs.push({ ...twin.specs[0], id: "a-third-id" });
  assert.throws(() => specPagePlan(twin), /would share/);
  const blank = structuredClone(P);
  blank.specs[0].spec = "!!!"; blank.specs[0].class = "???";
  assert.throws(() => specPagePlan(blank), /no usable page name/);
});

test("spec pages: every letter on a page is the payload's, the consensus and each outlet's own", () => {
  const pages = new Map(renderSpecPages(P, { siteUrl: SITE_URL }).map(x => [x.name, x.html]));
  const grid = new Map(tableRows(page).map(r => [r.href, r]));
  for (const { spec, name } of specPagePlan(P)) {
    const html = pages.get(name), letters = lettersOn(html);
    const alt = P.withoutPreRaid[spec.id];
    const changed = alt && (alt.rank !== spec.rank || alt.consensus?.tier !== spec.consensus?.tier ||
      alt.consensus?.score !== spec.consensus?.score || alt.consensus?.singleSource !== spec.consensus?.singleSource);
    assert.equal(html.includes("data-list-impact"), !!changed);
    if (changed && alt.consensus) assert.ok(html.includes(alt.consensus.tier + " (" + alt.consensus.score + "/100), ranked #" + alt.rank));
    if (changed && alt.consensus?.singleSource) assert.ok(html.includes("1 source · " + esc(alt.consensus.singleSource)));
    const lists = P.sources.filter(s => s.pages.some(pg => pg.role === spec.role));
    const want = { cons: spec.consensus?.tier ?? null, ...Object.fromEntries(lists.map(s => [s.id, spec.ratings[s.id] ?? null])) };
    if (spec.consensus) want.lede = spec.consensus.tier;
    assert.deepEqual(letters, want, `${spec.id}: the page's letters`);
    assert.equal(grid.get(name).tier, spec.consensus?.tier ?? "—", `${spec.id}: the page and the static table agree`);
    if (spec.consensus) {
      assert.ok(html.includes(`data-letter="cons">${esc(spec.consensus.tier)}</span><span class="score">${spec.consensus.score}</span>`), `${spec.id}: the score beside the consensus`);
      assert.equal(html.includes('<span class="vh">outlets split</span>'), spec.consensus.split, `${spec.id}: the split mark`);
      assert.ok(html.includes(esc(spec.consensus.scoreNote)));
    }
  }
});

test("spec pages: each outlet's row carries that list's own dates and link, and says so when the list does not state one", () => {
  const pages = new Map(renderSpecPages(P, { siteUrl: SITE_URL }).map(x => [x.name, x.html]));
  const stamp = d => `<time datetime="${d}">${dayText(d)}</time>`;
  for (const { spec, name } of specPagePlan(P)) {
    const html = pages.get(name);
    const rows = [...html.matchAll(/<tr data-list="([^"]*)">/g)].map(m => m[1]);
    const lists = P.sources.filter(s => s.pages.some(pg => pg.role === spec.role));
    assert.deepEqual(rows, lists.map(s => s.id), `${spec.id}: one row per outlet with a list for the role, in the grid's order`);
    for (const src of lists) {
      const pg = src.pages.find(x => x.role === spec.role), row = listRow(html, src.id);
      assert.ok(row.includes(esc(src.name)), `${spec.id}: names ${src.name}`);
      assert.ok(row.includes(`<a href="${esc(pg.url)}" rel="noopener noreferrer">`), `${spec.id}: links ${src.name}'s ${spec.role} list`);
      assert.ok(row.includes(`Last list change · ${pg.listChanged ? stamp(pg.listChanged) : "not stated"}`), `${spec.id} ${src.id}: letters changed`);
      assert.ok(row.includes(`Page dated ${stamp(pg.pageDate)}`), `${spec.id} ${src.id}: page date`);
      assert.ok(row.includes(`We checked ${stamp(pg.snapshot)}`), `${spec.id} ${src.id}: read date`);
      assert.equal(row.includes("pre-raid"), Boolean(P.raids && P.raids.before > 0 && pg.raid === "before"), `${spec.id} ${src.id}: the pre-raid tag follows the payload`);
      if (spec.ratings[src.id] == null) assert.ok(row.includes("not on this list"));
    }
    const notes = roleDateNotes(spec.role, P);
    assert.equal(html.includes("data-list-dates"), Boolean(notes));
    if (notes) assert.ok(html.includes(notes), `${spec.id}: only this role's dates`);
    assert.equal(html.includes("data-hotfix"), Boolean(spec.hotfixNewer?.sources?.length), `${spec.id}: the hotfix line follows the payload`);
    const dates = lists.map(src => src.pages.find(pg => pg.role === spec.role).snapshot).sort();
    assert.ok(html.includes(dates[0] === dates.at(-1) ? `Lists checked ${stamp(dates[0])}`
      : `List checks span ${stamp(dates[0])} to ${stamp(dates.at(-1))}`));
  }
});

test("an outlet's observed change for one spec survives quiet checks and stays separate from its changelog", () => {
  const p = structuredClone(P);
  const entry = specPagePlan(p).find(e => e.spec.role === "DPS");
  const spec = entry.spec, source = p.sources[0];
  const list = source.pages.find(page => page.role === spec.role);
  Object.assign(list, { pageDate: "2026-12-16", listChanged: null, snapshot: "2026-12-20" });
  spec.ratings[source.id] = "B";
  const change = { date: "2026-12-18", added: [], rows: { [spec.id]: { changes: { [source.id]: ["D", "B"] } } } };
  p.trends.DPS = [change, { date: list.snapshot, added: [], rows: { [spec.id]: {} } }];
  const row = () => listRow(renderSpecPage(entry, p, { template: pageTemplate, siteUrl: SITE_URL }), source.id);
  assert.match(row(), /Page dated <time datetime="2026-12-16"/);
  assert.match(row(), /Last list change · not stated/);
  assert.match(row(), /We first saw D → B on <time datetime="2026-12-18"/);
  assert.match(row(), /We checked <time datetime="2026-12-20"/);
  change.added = [source.id];
  assert.doesNotMatch(row(), /We first saw/, "a new list has no earlier grade to compare");
});

test("letter age uses the role's own check and changelog, never the page date or a newer check elsewhere", () => {
  const d = structuredClone(data);
  d.sources.raids = { unlock: "2026-12-09", name: "Raid post", url: "https://news.blizzard.com/x" };
  const sources = d.sources.sources;
  for (const src of sources) for (const pg of src.pages) {
    Object.assign(pg, { snapshot: "2026-12-12", pageDate: "2026-12-09", listChanged: "2026-12-09", preRaidChange: undefined, raidReviewed: undefined });
  }
  const tank = sources.filter(s => s.pages.some(p => p.role === "Tank"));
  const first = tank[0].pages.find(p => p.role === "Tank");
  Object.assign(first, { snapshot: "2026-12-11", listChanged: "2026-11-13" });
  tank[1].pages.find(p => p.role === "Tank").listChanged = null;
  const payload = buildPayload(d);
  const note = roleDateNotes("Tank", payload);
  assert.ok(note.includes(tank[0].name) && note.includes("28 days before the") && note.includes("Dec 11, 2026"));
  assert.ok(note.includes(`${tank[1].name} doesn't say when it last changed a letter.`));
  assert.equal(roleDateNotes("DPS", payload), "", "unlock day is not pre-raid");
  first.listChanged = "2026-12-09";
  assert.equal(roleDateNotes("Tank", buildPayload(d)), `${tank[1].name} doesn't say when it last changed a letter.`);
  tank[2].pages.find(p => p.role === "Tank").listChanged = null;
  assert.equal(roleDateNotes("Tank", buildPayload(d)), `${tank[1].name} and ${tank[2].name} don't say when they last changed a letter.`);
  tank[2].pages.find(p => p.role === "Tank").listChanged = "2026-12-09";
  first.preRaidChange = "2026-12-09";
  assert.match(roleDateNotes("Tank", buildPayload(d)), /calls its <time[^>]+>Dec 9, 2026<\/time> letter change pre-raid/);
  Object.assign(first, { listChanged: "2026-11-13", raidReviewed: "2026-12-10" });
  const reviewed = roleDateNotes("Tank", buildPayload(d));
  assert.match(reviewed, /last reported a letter change on <time[^>]+>Nov 13, 2026<\/time> and says it reviewed the list on <time[^>]+>Dec 10, 2026<\/time>, after raids opened\./);
  assert.doesNotMatch(reviewed, /Raid unlock was/, "it is no longer a pre-raid list");
  Object.assign(first, { listChanged: "2026-12-09", raidReviewed: undefined });
  tank[1].pages.find(p => p.role === "Tank").pageDate = "2026-12-07";
  const early = roleDateNotes("Tank", buildPayload(d));
  assert.match(early, /last updated its page on <time[^>]+>Dec 7, 2026/);
  assert.doesNotMatch(early, /say when/);
});

test("a boundary mean keeps its grade while explaining the displayed score", () => {
  const d = structuredClone(data);
  const spec = d.specs.find(s => s.role === "DPS");
  spec.ratings = { wowhead: "B", icyveins: "B", mobalytics: "B", archon: "A" };
  const p = buildPayload(d);
  const entry = specPagePlan(p).find(e => e.spec.id === spec.id);
  const c = entry.spec.consensus;
  assert.deepEqual([c.mean, c.tier, c.score], [56.25, "B+", 57]);
  assert.equal(c.scoreNote, "Average 56.25, shown as 57 because 56 would be a B.");
  assert.ok(renderSpecPage(entry, p, { template: pageTemplate, siteUrl: SITE_URL }).includes(c.scoreNote));
  assert.ok(renderSpecPage(entry, p, { template: pageTemplate, siteUrl: SITE_URL }).includes("and up when it is exactly half-way"), "as this one just was");
  const said = letters => { spec.ratings = letters; return buildPayload(d).specs.find(s => s.id === spec.id).consensus.scoreNote; };
  assert.equal(said({ wowhead: "S", icyveins: "S", mobalytics: "A", archon: "B" }), "Average 81.25, shown as 82 because 81 would be an A.");
  assert.equal(said({ wowhead: "A", icyveins: "A", mobalytics: "A", archon: "B" }), "Average 68.75, shown as 69.");
  assert.equal(said({ wowhead: "S", icyveins: "S", mobalytics: "B" }), "Average 83.33, shown as 83.");
  assert.equal(said({ wowhead: "A" }), "Average 75.");
});

test("a spec's list dates describe only its role, including partial refreshes", () => {
  const p = structuredClone(P);
  const entry = specPagePlan(p)[0];
  const pages = p.sources.flatMap(s => s.pages).filter(pg => pg.role === entry.spec.role);
  const intro = () => renderSpecPage(entry, p, { template: pageTemplate, siteUrl: SITE_URL }).match(/<p class="lede">([^]*?)<\/p>/)[1];
  const preview = () => specPageMeta(entry, p, { siteUrl: SITE_URL }).previewDescription;
  const under = () => renderSpecPage(entry, p, { template: pageTemplate, siteUrl: SITE_URL }).match(/<p class="kicker">([^<]*)<\/p>/)[1];
  p.latestSnapshot = p.patch.asOf = "2026-12-12";
  for (const pg of pages) pg.snapshot = "2026-12-10";
  assert.ok(under().endsWith(` · patch ${p.patch.label} · checked Dec 10, 2026`), "the day of the lists, not of the patch label");
  assert.match(intro(), /Lists checked <time datetime="2026-12-10">/);
  assert.ok(preview().startsWith(`WoW: Forever PvE · Patch ${p.patch.label} · Published grades. Lists checked Dec 10, 2026.`));
  pages[0].snapshot = "2026-12-06";
  assert.match(preview(), /List checks span Dec 6, 2026 to Dec 10, 2026/);
  assert.ok(under().endsWith(" · checked Dec 6 to Dec 10, 2026"));
  assert.match(intro(), /List checks span <time datetime="2026-12-06">[^<]+<\/time> to <time datetime="2026-12-10">/);
  delete pages[0].snapshot;
  assert.match(preview(), /List check dates incomplete/);
  assert.ok(under().endsWith(" · check date not stated"));
  assert.doesNotMatch(intro(), /<time/);
});

test("spec pages: every log row is the payload's, a tank page says why it has none, and with no log file the section is left out", () => {
  const d = structuredClone(data);
  d.warcraftlogs = logsFixture(d.specs);
  const LP = buildPayload(d);
  const pages = new Map(renderSpecPages(LP, { siteUrl: SITE_URL }).map(x => [x.name, x.html]));
  for (const { spec, name } of specPagePlan(LP)) {
    const html = pages.get(name);
    assert.equal((html.match(/<h2 id="h-logs">/g) ?? []).length, 1, `${spec.id}: one log section`);
    const rows = [...html.matchAll(/<tr data-wcl-raid="([^"]*)">[\s\S]*?<\/tr>/g)].map(m => {
      const cell = k => unesc(m[0].match(new RegExp(`data-log="${k}">([^<]*)<`))[1]);
      return { raid: unesc(m[1]), score: cell("score"), parses: cell("parses"), rank: cell("rank"), href: unesc(m[0].match(/<a href="([^"]*)"/)[1]) };
    });
    const want = spec.logs.map(e => ({
      raid: e.raid, score: e.score === null ? "—" : e.score.toFixed(2), parses: e.parses.toLocaleString("en-US"),
      rank: e.rank === null ? "—" : `${e.rank} of ${e.of}`, href: e.url
    }));
    assert.deepEqual(rows, want, `${spec.id}: the log rows`);
    assert.equal(html.includes('data-logs="none"'), spec.role === "Tank", `${spec.id}: only a tank page explains an empty section`);
  }
  for (const { html } of renderSpecPages({ ...LP, logs: null, specs: LP.specs.map(s => ({ ...s, logs: [] })) }, { siteUrl: SITE_URL })) {
    assert.ok(!html.includes('id="h-logs"'), "no log file: no section");
  }
});

test("spec pages: one Archon link per page, the payload's own address, and no section when none is on file", () => {
  const pages = new Map(renderSpecPages(P, { siteUrl: SITE_URL }).map(x => [x.name, x.html]));
  for (const { spec, name } of specPagePlan(P)) {
    const html = pages.get(name);
    /* Build pages only: since 2026-12-12 Archon's tier list is an outlet, linked from the
       outlet table of every role it has a list for. */
    const hrefs = [...html.matchAll(/href="(https:\/\/www\.archon\.gg\/wow-forever\/builds\/[^"]*)"/g)].map(m => unesc(m[1]));
    assert.deepEqual(hrefs, spec.archon ? [spec.archon] : [], `${spec.id}: its own build page, once`);
    assert.equal((html.match(/<h2 id="h-builds">/g) ?? []).length, spec.archon ? 1 : 0, `${spec.id}: one builds section`);
    if (spec.archon) assert.ok(html.includes("It is not Archon's tier list, so it changes no letter here."), `${spec.id}: says it is not the tier list`);
  }
  for (const { html } of renderSpecPages({ ...P, specs: P.specs.map(s => ({ ...s, archon: null })) }, { siteUrl: SITE_URL })) {
    assert.ok(!html.includes('id="h-builds"') && !/archon\.gg\/wow-forever\/builds\//.test(html), "no address on file: no section, no build link");
  }
});

test("game switch links each ranking to Retail, with explicit role fallbacks for Combat and Feral tank", () => {
  const plan = specPagePlan(P);
  const pages = [...renderSpecPages(P, { siteUrl: SITE_URL }), ...renderRolePages(P, { siteUrl: SITE_URL })];
  for (const { name, html } of pages) {
    const entry = plan.find(p => p.name === name);
    const fallback = entry && !RETAIL_LINKED_PAGES.includes(entry.slug) && entry.slug !== "feral-druid-dps";
    const path = fallback ? `roles/${entry.spec.role.toLowerCase()}.html` : name.replace("feral-druid-dps", "feral-druid");
    if (entry) assert.equal(entry.spec.retailPath, path, "the tracker and the static page use the same Retail destination");
    const navs = [...html.matchAll(/<nav class="gameswitch" aria-label="Game version">([\s\S]*?)<\/nav>/g)];
    assert.equal(navs.length, 1, name);
    const nav = navs[0][1];
    assert.ok(nav.includes(`href="https://wowspectracker.com/${path}"`), name);
    assert.ok(nav.includes(`>Retail${fallback ? " " + entry.spec.role : ""}</a>`), name);
    assert.ok(nav.includes('<span aria-current="page">Forever</span>'), name);
  }
});

test("spec and role pages open the same two ranked specs at the minimum same-role score gap", () => {
  const plan = specPagePlan(P);
  const pages = renderSpecPages(P, { siteUrl: SITE_URL });
  const roleRows = new Map(renderRolePages(P, { siteUrl: SITE_URL }).flatMap(({ html }) =>
    [...html.matchAll(/<tr data-spec="([^"]+)">([\s\S]*?)<\/tr>/g)].map(m => [m[1], m[2]])));
  const links = html => [...html.matchAll(/class="pair-link" href="\.\.\/#compare=([^,]+),([^"]+)"/g)].map(m => m.slice(1));
  for (const { spec, name } of plan) {
    const html = pages.find(p => p.name === name).html;
    const pairs = links(html);
    assert.deepEqual(links(roleRows.get(spec.id)), pairs, spec.id);
    const others = plan.filter(p => p.spec.role === spec.role && p.spec !== spec && p.spec.rank != null);
    assert.equal(pairs.length, spec.rank == null || !others.length ? 0 : 1, spec.id);
    if (!pairs.length) continue;
    const [[id, peerId]] = pairs;
    assert.equal(id, spec.id);
    const peer = others.find(p => p.spec.id === peerId);
    assert.ok(peer, peerId);
    const gap = p => Math.abs(p.spec.consensus.mean - spec.consensus.mean);
    assert.equal(gap(peer), Math.min(...others.map(gap)));
    assert.ok(html.includes(`>Compare with ${esc(peer.label)}</a>`));
  }
});

test("comparison uses exact means, resolves ties by higher score then slug and skips unusable pairs", () => {
  const row = (id, mean, role = "DPS", rank = 1) => ({
    slug: id, label: id, spec: { id, role, rank, consensus: { tier: "A", mean, score: Math.round(mean) } }
  });
  const self = row("self", 75);
  const unusable = [self, row("tank", 75, "Tank"), row("missing", NaN), row("no-rank", 75, "DPS", null), row("bad,id", 75)];
  assert.equal(comparisonLink(self, unusable), "");
  assert.equal(comparisonLink(unusable[3], [self]), "");
  const choices = [...unusable, row("far", 75.4), row("low", 74.75), row("zulu", 75.25), row("alpha", 75.25)];
  assert.match(comparisonLink(self, choices), /#compare=self,alpha"/);
  assert.match(comparisonLink(self, choices.reverse()), /#compare=self,alpha"/);
  assert.match(comparisonLink(self, [...choices, row("equal", 75)]), /#compare=self,equal"/);
  const rounded = row("rounded", 75);
  delete rounded.spec.consensus.mean;
  assert.match(comparisonLink(rounded, [self]), /#compare=rounded,self"/);
});

test("spec pages: own title, description, canonical address and Open Graph tags, a script-free policy, and a way back to the spec's row", () => {
  const plan = specPagePlan(P);
  const pages = renderSpecPages(P, { siteUrl: SITE_URL });
  const rolePages = renderRolePages(P, { siteUrl: SITE_URL }).map(p => "../" + p.name);
  const tag = (html, re) => html.match(re)?.[1];
  const titles = new Set(), descriptions = new Set();
  pages.forEach(({ name, html }, i) => {
    const { spec } = plan[i], meta = specPageMeta(plan[i], P, { siteUrl: SITE_URL });
    const title = tag(html, /<title>([^<]*)<\/title>/), description = tag(html, /<meta name="description" content="([^"]*)">/);
    assert.equal(unesc(title), meta.title);
    assert.ok(unesc(title).startsWith(`${spec.spec} ${spec.class} ${spec.role} Tier List`), `${name}: the title leads with the spec`);
    assert.ok(unesc(title).endsWith("| WoW: Forever PvE") && unesc(title).length <= 60);
    assert.ok(!title.includes(P.patch.label), "the title names no patch, so it cannot go stale");
    if (spec.consensus) assert.ok(unesc(description).includes(`consensus ${spec.consensus.tier}, ${spec.consensus.score} of 100`), `${name}: the description states the letter`);
    assert.ok(unesc(description).length <= 160, `${name}: the description is ${description.length} characters`);
    /* Dated by this role's own lists: a site-wide check date is not true of every one of them. */
    const days = [...new Set(P.sources.flatMap(s => s.pages.filter(p => p.role === spec.role).map(p => p.snapshot)))];
    if (spec.consensus && days.length === 1) assert.ok(description.endsWith(`, read ${dayText(days[0])}.`), description);
    if (spec.consensus) assert.ok(description.includes(`Based on ${spec.consensus.count} tier list`));
    if (spec.consensus) assert.match(description, new RegExp(`${P.specs.filter(s => s.role === spec.role && s.rank === spec.rank).length > 1 ? `tied for ${spec.rank}(st|nd|rd|th)` : `ranked ${spec.rank}`} of ${P.specs.filter(s => s.role === spec.role && s.consensus).length} `), `${name}: ranked within its role`);
    titles.add(title); descriptions.add(description);
    const url = SITE_URL + name;
    const crumbs = tag(html, /<nav class="crumbs"([^]*?)<\/nav>/);
    assert.ok(crumbs.includes('itemscope itemtype="https://schema.org/BreadcrumbList"'));
    assert.equal(crumbs.split('itemprop="itemListElement" itemscope itemtype="https://schema.org/ListItem"').length, 4);
    assert.deepEqual([...crumbs.matchAll(/<span itemprop="name">([^<]+)<\/span>/g)].map(m => unesc(m[1])), ["All specs", spec.role + " tier list", plan[i].label]);
    assert.deepEqual([...crumbs.matchAll(/<link itemprop="item" href="([^"]+)"><meta itemprop="position" content="(\d+)">/g)].map(m => m.slice(1)),
      [[SITE_URL, "1"], [SITE_URL + "roles/" + spec.role.toLowerCase() + ".html", "2"], [url, "3"]]);
    assert.ok(html.includes('<main class="wrap" id="main" tabindex="-1">'));
    for (const [, kind] of html.matchAll(/<table class="(ratings|logs)"/g)) {
      assert.ok(html.includes(`<table class="${kind}" aria-labelledby="h-${kind}">`));
    }
    assert.equal(tag(html, /<link rel="canonical" href="([^"]*)">/), url);
    assert.equal(tag(html, /<meta property="og:url" content="([^"]*)">/), url);
    assert.equal(spec.sharePath, name);
    const preview = tag(html, /<meta property="og:title" content="([^"]*)">/);
    assert.equal(unesc(preview), meta.previewTitle);
    assert.ok(unesc(preview).startsWith(`${spec.spec} ${spec.class} · ${spec.role} · `));
    if (spec.consensus) assert.ok(preview.endsWith(`${spec.consensus.tier} tier · ${spec.consensus.score}/100`));
    assert.equal(unesc(tag(html, /<meta property="og:description" content="([^"]*)">/)), meta.previewDescription);
    assert.equal(tag(html, /<meta name="twitter:title" content="([^"]*)">/), preview);
    assert.equal(tag(html, /<meta property="og:image" content="([^"]*)">/), SITE_URL + "og-card.png");
    assert.ok(html.includes('<meta name="twitter:card" content="summary_large_image">'));
    assert.equal(html.match(/<link rel="canonical"/g).length, 1);

    const csp = tag(html, /<meta http-equiv="Content-Security-Policy" content="([^"]*)">/);
    assert.equal(csp, `default-src 'none'; style-src 'unsafe-inline'; font-src 'self'; img-src 'self' data: ${VISIT_COUNTER.endpoint}; base-uri 'none'; form-action 'none'`,
      `${name}: the policy admits the visit pixel's endpoint and no other outside image, script or connection`);
    assert.ok(html.indexOf("Content-Security-Policy") < html.indexOf("<title>"), "the policy comes before anything it governs");
    /* Its one image is its own visit pixel (src/analytics.mjs): this page's path and the
       name its links show, the last thing in the body, and the footer says it is counted. */
    const pixel = visitPixelHTML(`/${name}`, plan[i].label);
    assert.equal(html.split("<img").length - 1, 1, `${name} has one image`);
    assert.ok(html.includes(`</main>\n${pixel}\n</body>`), `${name}: the image is the pixel for /${name}`);
    assert.ok(pixel.includes(`?p=${encodeURIComponent(`/${name}`)}&amp;t=`) && pixel.includes("position:absolute"), "its own path, and out of the flow");
    assert.ok(html.includes('Page visits are counted with <a href="https://www.goatcounter.com/" rel="noopener noreferrer">GoatCounter</a>, which sets no cookies.'), `${name} says its visits are counted`);
    assert.equal(html.split('<a href="https://github.com/riles22/wow-forever-tracker/issues" rel="noopener noreferrer">open an issue on GitHub</a>').length, 2, `${name} gives one route for a correction`);
    assert.ok(html.includes("trademarks of Blizzard Entertainment, Inc.") && html.includes("not affiliated with or endorsed by Blizzard Entertainment or any outlet listed."), `${name} carries the fan-site notice`);
    assert.ok(!/<script/i.test(html), `${name} has no script`);
    assert.ok(!/\son[a-z]+=/i.test(html.replace(/<style>[\s\S]*?<\/style>/, "")), `${name} has no inline handler`);
    assert.ok(!html.includes("\r"));
    assert.ok(!/__[A-Z_]+__/.test(html.replace(/<style>[\s\S]*?<\/style>/, "")), `${name}: no placeholder is left`);

    const back = `../#spec=${spec.id}`;
    assert.ok(html.includes(`<a class="open" href="${back}">Open ${esc(`${spec.spec} ${spec.class}`)} in the tracker</a>`), `${name}: the button opens the spec's row`);
    assert.match(spec.id, /^[a-z0-9-]+$/, "an id the tracker's hash reader accepts");
    /* Every other page it links is one the build writes, by a name relative to specs/. */
    const local = [...html.matchAll(/<a[^>]* href="([^"]*)"/g)].map(m => m[1]).filter(h => !/^https:\/\//.test(h) && !h.startsWith("#"));
    const known = new Set(["../", back, ...rolePages, ...plan.map(p => `${p.slug}.html`), ...(P.raids?.report ? ["../" + P.raids.report.path] : [])]);
    for (const { spec: other } of plan) {
      if (other.id !== spec.id && other.role === spec.role && spec.rank != null && other.rank != null)
        known.add(`../#compare=${spec.id},${other.id}`);
    }
    for (const href of local) assert.ok(known.has(href), `${name} links ${href}, which no build writes`);
    assert.ok(!local.includes(`${plan[i].slug}.html`), "a page does not list itself");
  });
  assert.equal(titles.size, pages.length, "every title is its own");
  assert.equal(descriptions.size, pages.length, "every description is its own");
  /* The tracker reads the same address shape the pages write. */
  assert.ok(template.includes("/^#spec=([a-z0-9-]+)$/.exec(location.hash)"), "template.html reads #spec=<id>");
});

test("spec pages: keep drawer counts and show the latest dated, scoped and attributed evidence only", () => {
  const pages = new Map(renderSpecPages(P, { siteUrl: SITE_URL }).map(x => [x.name, x.html]));
  for (const { spec, name } of specPagePlan(P)) {
    const cta = pages.get(name).match(/<p class="cta">[\s\S]*?<\/p>/)[0];
    const open = spec.bugs.filter(b => b.status === "open").length;
    assert.equal(/\d+ Blizzard hotfix/.test(cta), spec.hotfixes.length > 0, `${spec.id}: hotfixes`);
    assert.equal(/\d+ open bug/.test(cta), open > 0, `${spec.id}: open bugs`);
    assert.equal(/\d+ expert note/.test(cta), spec.notes.length > 0, `${spec.id}: notes`);
    assert.equal(/\d+ creator take/.test(cta), spec.takes.length > 0, `${spec.id}: takes`);
    const html = pages.get(name);
    assert.equal(html.includes('href="#bugs"'), spec.bugs.length > 0);
    const reports = [...html.matchAll(/<li data-bug="([^"]+)">([\s\S]*?)<\/li>/g)];
    assert.deepEqual(reports.map(m => m[1]), spec.bugs.map(b => b.status), spec.id);
    spec.bugs.forEach((b, i) => {
      const text = reports[i][2];
      assert.ok(text.includes(esc(b.title)) && text.includes(esc(b.where)));
      if (b.detail) assert.ok(text.includes(esc(b.detail)));
      assert.equal(text.includes(`All ${esc(spec.class)} specs`), b.classWide);
      assert.ok(text.includes(`<time datetime="${b.reported}">`));
      if (b.fixed) assert.ok(text.includes(`Fixed <time datetime="${b.fixed}">`) && text.includes(esc(b.fixedNote)));
    });
    const take = spec.takes[0], note = spec.notes[0];
    const notes = [take, note].filter(Boolean);
    for (const item of notes) {
      assert.ok(html.includes(esc(item.text)) && html.includes(esc(item.who)));
      assert.ok(html.includes(`<time datetime="${item.date}">`));
    }
    if (take) assert.ok(html.includes(esc(take.credential)) && html.includes(`href="${esc(take.url)}"`));
    if (note) assert.ok(html.includes(`${esc(note.role)} · ${esc(note.server)} ${esc(note.channel)}`));
    for (const h of spec.hotfixes.filter(h => h.date === spec.hotfixes[0].date)) {
      assert.ok(html.includes(`href="${esc(h.url)}"`));
      if (h.summary && !h.edited) assert.ok(html.includes(esc(h.summary)));
    }
    for (const [, id] of html.matchAll(/href="#([^"]+)"/g)) assert.ok(html.includes(`id="${id}"`), id);
  }
});

test("spec pages: hotfix review states, omitted older notes, pre-raid context and untrusted text", () => {
  const p = structuredClone(P);
  const e = specPagePlan(p)[0], s = e.spec;
  const render = () => renderSpecPage(e, p, { template: pageTemplate, siteUrl: SITE_URL });
  const bad = '<script>alert("x")</script>', date = "2026-10-02";
  p.raids = { unlock: "2026-10-04" };
  s.takes = [{ date, text: bad, who: bad, credential: bad, classWide: true, url: "javascript:alert(1)" }, { text: "older take" }];
  s.hotfixes = [{ date, lines: 2, classWide: true, url: "javascript:alert(1)" },
    { date, summary: "outdated summary", classWide: true, edited: true },
    { date: "2026-10-01", summary: "specific tuning" }, { date: "2026-09-30", summary: "older summary" }];
  const html = render();
  assert.match(html, /2 changes awaiting review/);
  assert.match(html, /Blizzard edited this post/);
  assert.match(html, /specific tuning/);
  assert.ok(html.includes(`All ${s.class} specs · Before raid launch`));
  assert.ok(html.includes(esc(bad)));
  assert.doesNotMatch(html, /javascript:|<script|outdated summary|older summary|older take/i);
  s.hotfixes = s.takes = s.notes = [];
  p.trends = {};
  assert.doesNotMatch(render(), /(?:id="|href="#)(?:updates|history)"/);
});

test("spec pages: the last change to how a spec plays stays in view behind later fixes, and an older take or note says one came after it", () => {
  const p = structuredClone(P), e = specPagePlan(p)[0], s = e.spec, url = "https://example.com/post";
  const list = () => renderSpecPage(e, p, { template: pageTemplate, siteUrl: SITE_URL }).split('<h2 id="updates">')[1].split("</section>")[0].split("<li>").slice(1);
  const by = (who, date) => ({ who, date, text: who + " said so", credential: "x", role: "x", server: "x", channel: "x", url });
  s.hotfixes = [{ date: "2026-10-09", summary: "newest fix", direction: "fix", classWide: true, url }, { date: "2026-10-08", summary: "own fix", direction: "fix", url },
    { date: "2026-10-05", summary: "the buff", direction: "up", classWide: true, url }, { date: "2026-10-05", summary: "same-day fix", direction: "fix", classWide: true, url },
    { date: "2026-10-04", summary: "older nerf", direction: "down", url }];
  s.takes = [by("Early", "2026-10-04")]; s.notes = [by("Sameday", "2026-10-05"), by("Before", "2026-10-03")];
  let rows = list();
  assert.deepEqual(["newest fix", "own fix", "the buff", "same-day fix", "older nerf"].map(t => rows.filter(r => r.includes(t)).length), [1, 1, 1, 0, 0]);
  assert.match(rows.find(r => r.includes("the buff")), /Blizzard hotfix<\/a><\/b> · buff · /);
  assert.match(rows.find(r => r.includes("newest fix")), /Blizzard hotfix<\/a><\/b> · fix · /);
  for (const who of ["Early", "Before"]) assert.match(rows.find(r => r.includes(who + " said")), /Later hotfix on <time datetime="2026-10-05">/);
  assert.doesNotMatch(rows.find(r => r.includes("Sameday said")), /Later hotfix/, "the same day proves no order, and a later fix is no tuning");
  /* An edited post may say something else by now, so its old direction is not repeated. */
  s.hotfixes[2].edited = true;
  assert.doesNotMatch(list().join(""), / · buff · /);
  s.hotfixes = s.hotfixes.filter(h => h.direction === "fix"); rows = list();
  assert.doesNotMatch(rows.join(""), /Later hotfix/);
  for (const [direction, said] of [["down", "nerf"], ["mixed", "mixed"], ["leveling", "leveling only"]]) {
    s.hotfixes = [{ date: "2026-10-09", summary: "a change", direction, url }];
    assert.ok(list().join("").includes(`Blizzard hotfix</a></b> · ${said} · `), direction);
  }
});

test("spec pages: the newest take, up to three more since the raids, and every expert note", () => {
  const p = structuredClone(P), e = specPagePlan(p)[0], s = e.spec, url = "https://example.com/watch";
  const by = (who, date) => ({ who, date, text: who + " said so", credential: "x", role: "x", server: "x", channel: "x", url });
  const names = () => [...renderSpecPage(e, p, { template: pageTemplate, siteUrl: SITE_URL }).matchAll(/<p>(\w+) said so<\/p>/g)].map(m => m[1]);
  p.raids = { unlock: "2026-10-04" };
  s.notes = [by("Noteone", "2026-10-20"), by("Notetwo", "2026-09-01")];
  s.takes = [by("Newest", "2026-10-09"), by("Second", "2026-10-08"), by("Onday", "2026-10-04"), by("Early", "2026-10-03")];
  assert.deepEqual(names(), ["Newest", "Second", "Onday", "Noteone", "Notetwo"], "the unlock day counts, the day before does not");
  s.takes = ["Aa", "Bb", "Cc", "Dd", "Ee"].map((who, i) => by(who, `2026-10-${20 - i}`));
  assert.deepEqual(names(), ["Aa", "Bb", "Cc", "Dd", "Noteone", "Notetwo"], "four at most");
  s.takes = [by("Early", "2026-10-03"), by("Earlier", "2026-10-02")]; s.notes = [];
  assert.deepEqual(names(), ["Early"], "the newest is shown whatever its age");
});

test("spec pages: what stands now comes before what changed, and one line near the top gives the raid places", () => {
  const p = buildPayload({ ...data, warcraftlogs: logsFixture(data.specs) });
  for (const entry of specPagePlan(p)) {
    const { spec } = entry, html = renderSpecPage(entry, p, { template: pageTemplate, siteUrl: SITE_URL });
    const order = ["h-ratings", "h-logs", "history", "bugs", "updates", "h-builds"];
    const linked = [...html.match(/<nav class="speclinks" aria-label="On this page">([^]*?)<\/nav>/)[1].matchAll(/href="#([^"]+)"/g)].map(m => m[1]);
    assert.deepEqual(linked, order.filter(id => linked.includes(id)), spec.id);
    const at = linked.map(id => html.indexOf(`<h2 id="${id}">`));
    assert.ok(at.every((x, i) => x > (at[i - 1] ?? 0)), `${spec.id}: the sections keep the links' order`);
    const read = p.logs.readOn, day = `<time datetime="${read}">${dayText(read)}</time>`;
    const line = (html.match(/<p class="note" data-log-line>(.*?)<\/p>/)?.[1] ?? "").replace("<b>", "").replace("</b>", "").replace(day, dayText(read));
    const placed = spec.logs.filter(l => l.rank != null);
    assert.equal(Boolean(line), placed.length > 0, spec.id);
    if (!line) continue;
    assert.ok(html.indexOf("data-log-line") < html.indexOf('class="cta"'));
    for (const l of placed) assert.match(line, new RegExp(`\\b${l.rank}(st|nd|rd|th)( of ${l.of})? in ${l.raid}\\b`), spec.id);
    assert.ok(line.endsWith(`, by median ${p.logs.measures[spec.role]} (${dayText(p.logs.readOn)}).`), line);
  }
  /* Each raid can rank a different number of specs, and the line may not carry one raid's count to the next. */
  const entry = specPagePlan(p).find(e => e.spec.role === "DPS"), log = entry.spec.logs[0];
  entry.spec.logs = [{ ...log, raid: "One", rank: 11, of: 20 }, { ...log, raid: "Two", rank: 2, of: 20 }, { ...log, raid: "Three", rank: 3, of: 18 }, { ...log, raid: "Four", rank: null }];
  assert.ok(renderSpecPage(entry, p, { template: pageTemplate, siteUrl: SITE_URL }).includes("</b> 11th of 20 in One, 2nd in Two and 3rd of 18 in Three, by median "));
  /* Archon's letter is built from those logs: said where Archon gives one, and only there. */
  for (const tier of ["A", null]) {
    entry.spec.ratings = { ...entry.spec.ratings, archon: tier };
    assert.equal(renderSpecPage(entry, p, { template: pageTemplate, siteUrl: SITE_URL }).includes("Archon's own letter is built from the same Hyjal Summit logs."), tier !== null);
  }
});

test("grade explanations group the votes, distinguish observed changes and omit unrated specs", () => {
  const p = structuredClone(P), entry = specPagePlan(p).find(x => x.spec.role === "DPS");
  const { spec } = entry;
  const render = () => renderSpecPage(entry, p, { template: pageTemplate, siteUrl: SITE_URL })
    .match(/<p class="note" id="grade">([^]*?)<\/p>/)?.[1];
  const [a, b, c, omitted] = p.sources;
  a.name = "A & B";
  spec.ratings = { [a.id]: "A", [b.id]: "A", [c.id]: "B", [omitted.id]: null };
  spec.consensus = { tier: "A", score: 67, count: 3, check: "Test <vote>" };
  const read = (date, changes) => ({ date, added: [], rows: { [spec.id]: { tier: "A", changes } } });
  p.trends.DPS = [read("2026-12-10"), read("2026-12-11")];
  assert.ok(render().includes(`A &amp; B and ${esc(b.name)} rate it A. ${esc(c.name)} rates it B.`));
  assert.ok(!render().includes(esc(omitted.name)));
  assert.match(render(), /Test &lt;vote&gt;.*held at A over the last 2 checks/);
  p.trends.DPS[0].rows[spec.id].changes = { [a.id]: ["B", "A"] };
  assert.match(render(), /Latest change observed <time datetime="2026-12-10".*A &amp; B B → A/);
  p.trends.DPS[1].rows[spec.id].changes = { [a.id]: ["S", "A"] };
  assert.match(render(), /Latest change observed <time datetime="2026-12-11"/, "the newest of two");
  spec.consensus = null;
  assert.equal(render(), undefined);
});

test("spec pages: the history shows where a spec stands now and its last five letter changes, newest first, with the outlet evidence", () => {
  const history = html => [...(html.match(/<ol class="readings">([^]*?)<\/ol>/)?.[1] ?? "").matchAll(/<li>([^]*?)<\/li>/g)].map(m => m[1]);
  const pages = new Map(renderSpecPages(P, { siteUrl: SITE_URL }).map(x => [x.name, x.html]));
  for (const { spec, name } of specPagePlan(P)) {
    const checks = P.trends[spec.role], lines = history(pages.get(name));
    if (checks.length < 2) { assert.equal(lines.length, 0); continue; }
    const changed = checks.filter(d => d.rows[spec.id].changes).slice(-5).reverse();
    const shown = [checks.at(-1), ...changed.filter(d => d !== checks.at(-1))];
    assert.deepEqual(lines.map(l => l.match(/datetime="([^"]+)"/)[1]), shown.map(d => d.date), spec.id);
    shown.forEach((d, i) => {
      const r = d.rows[spec.id];
      assert.ok(lines[i].includes(r.rank == null ? "Unrated" : `#${r.rank} · ${r.tier} · ${r.score}/100`));
      for (const [id, [from, to]] of Object.entries(r.changes ?? {})) {
        assert.ok(lines[i].includes(esc(P.sources.find(s => s.id === id).name)));
        if (d.added.includes(id)) assert.ok(lines[i].includes(`joined at ${to}`));
        else if (from && to) assert.ok(lines[i].includes(`${from} → ${to}`));
      }
    });
    if (changed.length && changed[0] !== checks.at(-1)) assert.ok(lines[0].includes(`No letter change since <time datetime="${changed[0].date}">`), spec.id);
  }
  /* Made up: no list has ever moved this spec. */
  const p = structuredClone(P), entry = specPagePlan(p)[0], checks = p.trends[entry.spec.role];
  for (const d of checks) { delete d.rows[entry.spec.id].changes; delete d.rows[entry.spec.id].held; }
  const quiet = history(renderSpecPage(entry, p, { template: pageTemplate, siteUrl: SITE_URL }));
  assert.equal(quiet.length, 1);
  assert.match(quiet[0], new RegExp(`No letter change since our first check on <time datetime="${checks[0].date}">`));
  /* Made up: one list could not be read on the newest day, so its letter was carried forward. */
  checks.at(-1).rows[entry.spec.id].held = [p.sources[0].id];
  assert.match(history(renderSpecPage(entry, p, { template: pageTemplate, siteUrl: SITE_URL }))[0], new RegExp(`No letter change since .* · Carried forward from ${esc(p.sources[0].name)}</span>`));
});

test("spec pages: the page template is presentation only, with the tracker's brand mark", () => {
  for (const s of data.specs) {
    for (const word of [s.spec, s.class]) assert.ok(!new RegExp(`\\b${word}\\b`).test(pageTemplate), `spec-page-template.html mentions "${word}"; data belongs in data/`);
  }
  for (const word of [data.sources.patch.label, "2026-", ...data.sources.sources.map(s => s.name)]) {
    assert.ok(!pageTemplate.includes(word), `spec-page-template.html mentions "${word}"`);
  }
  assert.ok(!/<script/i.test(pageTemplate));
  assert.ok(!pageTemplate.includes("prefers-color-scheme"), "dark only, like the tracker");
  const svg = readFileSync(new URL("../src/assets/brandmark.svg", import.meta.url), "utf8");
  const colours = [...svg.matchAll(/(?:fill|stroke)="(#[0-9A-Fa-f]{6})"/g)].map(m => m[1]);
  const mark = pageTemplate.match(/<svg class="brandmark"[\s\S]*?<\/svg>/)?.[0] ?? "";
  const tab = pageTemplate.match(/<link rel="icon" href='data:image\/svg\+xml,[^']*'>/)?.[0] ?? "";
  for (const c of colours) {
    assert.ok(mark.includes(`"${c}"`), `the page's mark uses ${c}`);
    assert.ok(tab.includes("%23" + c.slice(1)), `the page's tab icon uses ${c}`);
  }
  /* The letter colours are the tracker's own. */
  for (const m of template.matchAll(/(--t-[A-Z]p?): (#[0-9A-F]{6})/g)) assert.ok(pageTemplate.includes(`${m[1]}: ${m[2]}`), `${m[1]} is ${m[2]} on both`);
  assert.throws(() => renderSpecPage(specPagePlan(P)[0], P, { template: pageTemplate.replace("__BODY__", ""), siteUrl: SITE_URL }), /missing the __BODY__/);
  assert.throws(() => renderSpecPage(specPagePlan(P)[0], P, { template: pageTemplate + "__NOT_A_SLOT__", siteUrl: SITE_URL }), /unknown placeholder/);
});

/* ---------- how the pages are reached ---------- */

test("the tracker links every spec page twice: from the static table, and from a list the script does not redraw", () => {
  const names = specPagePlan(P).map(p => p.name);
  assert.deepEqual(tableRows(page).map(r => r.href).sort(), [...names].sort());
  const nav = page.match(/<nav class="specnav" aria-label="Spec pages">([\s\S]*?)<\/nav>/)?.[1] ?? "";
  assert.equal(nav, specPageLinksHtml(P));
  const listed = [...nav.matchAll(/<a href="([^"]*)">([^<]*)<\/a>/g)].map(m => ({ href: m[1], text: unesc(m[2]) }));
  assert.deepEqual(listed.map(l => l.href).sort(), [...names].sort(), "the list holds every page once");
  for (const p of specPagePlan(P)) assert.ok(listed.some(l => l.href === p.name && l.text === p.label), `${p.label} is listed by name`);
  assert.match(nav, /^<details class="specpages" id="specpages"><summary>/, "folded, so it costs the page one line");
  /* It sits outside both elements the script overwrites. */
  const mount = page.indexOf('<div id="tables">'), footer = page.indexOf('<footer id="sources"'), at = page.indexOf('<nav class="specnav"');
  assert.ok(mount < footer && footer < at);
  assert.ok(page.includes('<footer id="sources" role="contentinfo"></footer>'), "the footer is still the script's alone");
});

test("only standalone maintainer notes in authored style and script blocks are trimmed", () => {
  const source = [
    "/* visible text */", "<style>", "  /* two", "     lines */", "/*! license */",
    "a {color:red} /* inline */", "</style>", "<script>", "  // explanation",
    'const url = "https://example.org/";', "/* keep */ go();", "return", "/* note */", "42", "</script>"
  ];
  const expected = source.map((line, i) => [2, 3, 8, 12].includes(i) ? "" : line);
  assert.equal(stripTemplateNotes(source.join("\n")), expected.join("\n"));
});

// Leave room for scheduled data growth. Measure the real build on every platform
// without depending on network or device timing.
function checkSize(name, html) {
  const [rawLimit, gzipLimit] = name === "index.html" ? [PAGE_LIMIT.raw, PAGE_LIMIT.gzip] : [80, 16];
  const raw = Math.ceil(Buffer.byteLength(html) / 1024);
  const gzip = Math.ceil(gzipSync(html).length / 1024);
  assert.ok(raw <= rawLimit, `${name} is ${raw} KiB, above ${rawLimit} KiB`);
  assert.ok(gzip <= gzipLimit, `${name} is ${gzip} KiB compressed, above ${gzipLimit} KiB`);
}

test("a build writes one file per spec page, the role pages and the pre-raid page, and the sitemap lists exactly the pages written", () => {
  const out = mkdtempSync(join(tmpdir(), "forever-site-"));
  try {
    mkdirSync(join(out, SPEC_PAGE_DIR), { recursive: true });
    writeFileSync(join(out, SPEC_PAGE_DIR, "a-spec-that-left.html"), "stale");
    const built = writeSite(data, out);
    const onDisk = readdirSync(join(out, SPEC_PAGE_DIR)).sort();
    assert.deepEqual(onDisk, specPagePlan(P).map(p => `${p.slug}.html`).sort(), "one file per spec, and a page from an earlier roster is gone");
    assert.equal(onDisk.length, data.specs.length);
    for (const slug of [...RETAIL_LINKED_PAGES, "feral-druid-dps"]) assert.ok(onDisk.includes(`${slug}.html`), `${slug}: the retail tracker links to this page`);
    const xml = readFileSync(join(out, "sitemap.xml"), "utf8");
    const locs = [...xml.matchAll(/<loc>([^<]*)<\/loc>/g)].map(m => m[1]);
    assert.deepEqual([...built.rolePages].sort(), ["roles/dps.html", "roles/healer.html", "roles/tank.html"]);
    assert.deepEqual(locs.sort(), [SITE_URL, ...onDisk.map(f => `${SITE_URL}${SPEC_PAGE_DIR}/${f}`), ...built.rolePages.map(n => SITE_URL + n), SITE_URL + RAID_PAGE].sort());
    assert.equal(xml.split("<lastmod>").length - 1, locs.length);
    assert.deepEqual(built.pages, ["index.html", ...built.specPages, ...built.rolePages, RAID_PAGE]);
    for (const name of built.pages) {
      const file = join(out, ...name.split("/"));
      assert.ok(existsSync(file), `${name} is on disk`);
      checkSize(name, readFileSync(file));
      /* The typefaces are this site's own files, named from where the page sits. */
      const html = readFileSync(file, "utf8");
      assert.doesNotMatch(html, /fonts\.(?:googleapis|gstatic)\.com|<link[^>]* rel="?stylesheet/, `${name}: no outside font and no stylesheet to wait for`);
      const fonts = [...html.matchAll(/(?:url\(|href=")([^")]+\.woff2)/g)].map(m => posix.join(posix.dirname(name), m[1]));
      assert.deepEqual([...new Set(fonts)].sort(), FONT_FILES.map(f => `fonts/${f}`).sort(), `${name}: names exactly the shipped font files`);
    }
    assert.deepEqual(readdirSync(join(out, "fonts")).sort(), [...FONT_ASSETS].sort());
    for (const name of FONT_ASSETS) {
      const shipped = readFileSync(join(out, "fonts", name));
      assert.deepEqual(shipped, readFileSync(new URL(`../src/assets/fonts/${name}`, import.meta.url)), `${name} is copied byte for byte`);
      if (name.endsWith(".woff2")) assert.equal(shipped.toString("latin1", 0, 4), "wOF2", `${name} is a font`);
      else assert.match(shipped.toString("utf8"), /SIL Open Font License, Version 1\.1/, `${name} is the license`);
    }
    /* What is on disk is what the renderers return, and the tracker page is the same build. */
    for (const { name, html } of renderSpecPages(P, { siteUrl: SITE_URL })) assert.equal(readFileSync(join(out, ...name.split("/")), "utf8"), html);
    for (const { name, html } of [...renderRolePages(P, { siteUrl: SITE_URL }), renderRaidPage(raidReport(data), P, { siteUrl: SITE_URL })])
      assert.equal(readFileSync(join(out, ...name.split("/")), "utf8"), html);
    assert.equal(readFileSync(join(out, "index.html"), "utf8"), page);
    assert.equal(xml, sitemapXml(built.pages, sitemapDates(P)));
  } finally { rmSync(out, { recursive: true, force: true }); }
});

test("bug summaries escape reports and distinguish Discord reviews, hotfix coverage, pending days and confirmed fixes", () => {
  const p = structuredClone(P);
  const [open, closed, clean] = specPagePlan(p);
  const unsafe = '<img src=x onerror="alert(1)">';
  const b = { status: "open", title: unsafe, detail: unsafe, where: unsafe, reported: "2090-01-01" };
  open.spec.bugs = [b];
  closed.spec.bugs = [{ ...b, status: "fixed", fixed: "2090-01-02", fixedNote: unsafe }];
  clean.spec.bugs = [];
  p.discord = { through: "2090-01-04", hotfixesThrough: "2090-01-03", hotfixesPending: ["2090-01-05"] };
  const render = entry => renderSpecPage(entry, p, { template: pageTemplate, siteUrl: SITE_URL });
  const active = render(open), fixed = render(closed);
  assert.ok(!active.includes(unsafe) && !fixed.includes(unsafe));
  assert.ok(active.includes(esc(unsafe)) && fixed.includes(esc(unsafe)));
  assert.match(active, /Latest Discord review .*Jan 4, 2090.*hotfixes through .*Jan 3, 2090.*Jan 5, 2090.*still need review/);
  assert.match(fixed, /Fixed .*Jan 2, 2090/);
  assert.doesNotMatch(fixed, /Latest Discord review|still need review/);
  assert.doesNotMatch(render(clean), /id="bugs"|href="#bugs"/);
  const dates = sitemapDates(p);
  assert.equal(dates.get(open.name), "2090-01-05");
  assert.equal(dates.get(closed.name), "2090-01-02");
  assert.ok(dates.get(clean.name) < "2090-01-01");
  p.discord.hotfixesPending = [];
  assert.equal(sitemapDates(p).get(open.name), "2090-01-04");
});

test("sitemap dates isolate later changes to the roles and specs that display them", () => {
  const p = structuredClone(P);
  const s = p.specs.find(s => s.role === "Tank");
  const other = p.specs.find(x => x.role === "Tank" && x !== s);
  s.hotfixes.unshift({ date: "2090-01-02" });
  p.sources.flatMap(s => s.pages).find(page => page.role === "DPS").snapshot = "2090-01-03";
  const dates = sitemapDates(p);
  assert.equal(dates.get(s.sharePath), "2090-01-02");
  assert.ok(dates.get(other.sharePath) < "2090-01-02");
  assert.ok(dates.get("roles/tank.html") < "2090-01-02");
  assert.equal(dates.get("roles/dps.html"), "2090-01-03");
  assert.equal(dates.get("index.html"), "2090-01-03");
});

/* ---------- hostile data ---------- */

test("a hostile spec, class, outlet, list or raid name prints as text on the table, the list and every spec page", () => {
  const BAD = `<img src=x onerror=alert(1)>"'&</td></table><script>alert(2)</script>`;
  const d = structuredClone(data);
  d.specs[0].spec = `Spec ${BAD}`;
  d.specs[0].class = `Class ${BAD}`;
  d.sources.sources[0].name = `Outlet ${BAD}`;
  for (const pg of d.sources.sources[0].pages) pg.label = `List ${BAD}`;
  d.sources.sources[1].pages[0].url = "javascript:alert(3)";
  d.sources.patch.label = `1.0 ${BAD}`;
  d.sources.raids = { unlock: "2026-12-09", name: `Raid ${BAD}`, url: "https://news.blizzard.com/x", asOf: "2026-12-08" };
  for (const pg of d.sources.sources.flatMap(s => s.pages)) pg.listChanged = "2026-12-01";
  const p = buildPayload(d);
  const html = finishHtml(renderHtml(template, p), template);
  const pages = renderSpecPages(p, { siteUrl: SITE_URL });
  assert.equal(pages.length, p.specs.length);
  /* A spec page's one image is its own visit pixel (src/analytics.mjs). It is taken out by
     its exact text, for this page's path and name, so any other image still fails. */
  const hostilePlan = specPagePlan(p);
  const ownPixel = name => { const e = hostilePlan.find(x => x.name === name); return e ? visitPixelHTML(`/${e.name}`, e.label) : null; };
  for (const [what, full] of [["the tracker page", html], ...pages.map(x => [x.name, x.html])]) {
    const pixel = ownPixel(what);
    if (pixel) assert.equal(full.split(pixel).length, 2, `${what} carries its own pixel once`);
    const text = pixel ? full.replace(pixel, "") : full;
    assert.ok(!/<img/i.test(text), `${what}: an image tag got through`);
    assert.ok(!text.includes("</td></table><script>"), `${what}: markup got through`);
  }
  /* The tracker page still carries the address as data, in the payload its script reads.
     No markup the build writes links it. */
  for (const [what, text] of [["the static table", tableIn(html)], ["the spec-page list", specPageLinksHtml(p)], ...pages.map(x => [x.name, x.html])]) {
    assert.ok(!text.includes("javascript:"), `${what}: a link that is not https got through`);
  }
  assert.equal(html.toLowerCase().split("<script").length, template.toLowerCase().split("<script").length, "the tracker page gained no script tag");
  assert.equal(html.split("<table").length, template.split("<table").length + 1, "one table more than the template writes for itself: the static one");
  for (const x of pages) assert.ok(!/<script/i.test(x.html), `${x.name} has no script`);
  /* The text is all there, escaped. */
  const rows = tableRows(html);
  assert.equal(rows.length, p.specs.length);
  assert.ok(rows.some(r => r.spec === `Spec ${BAD}` && r.class === `Class ${BAD}`), "the table shows the name as written");
  assert.ok(tableIn(html).includes(esc(`Outlet ${BAD}`)) && tableIn(html).includes(esc(`1.0 ${BAD}`)));
  const own = pages[0].html;
  for (const text of [`Spec ${BAD}`, `Class ${BAD}`, `Outlet ${BAD}`, `List ${BAD}`, `Raid ${BAD}`, `1.0 ${BAD}`]) assert.ok(own.includes(esc(text)), `the spec's page shows "${text.slice(0, 12)}…" as text`);
  assert.match(specPagePlan(p)[0].slug, SPEC_PAGE_SLUG, "its file name is still a plain one");
  assert.ok(specPageLinksHtml(p).includes(esc(`Spec ${BAD} Class ${BAD}`)));
  /* The outlet whose address is not https keeps its row and its letter, with no link. */
  const second = p.sources[1], victim = specPagePlan(p).find(x => x.spec.role === second.pages[0].role);
  const row = listRow(pages.find(x => x.name === victim.name).html, second.id);
  assert.ok(row.includes(esc(second.name)) && !row.includes("<a "));
});
