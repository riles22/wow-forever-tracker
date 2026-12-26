import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { loadData } from "../src/load.mjs";
import { buildPayload, renderHtml, SITE_URL } from "../src/build.mjs";
import { renderRolePages } from "../src/render-role-pages.mjs";
import { specPagePlan, dayText, esc } from "../src/render-spec-page.mjs";
import { logsFixture } from "./fixtures/warcraftlogs.mjs";

const data = loadData();
const P = buildPayload({ ...data, warcraftlogs: logsFixture(data.specs) });
const pages = p => renderRolePages(p, { siteUrl: SITE_URL });
const rows = html => [...html.matchAll(/<tr data-spec="([^"]+)">([\s\S]*?)<\/tr>/g)].map(([, id, cells]) => ({ id, cells }));

test("role pages: each canonical sitemap address is linked from the tracker and both other roles", () => {
  const tracker = renderHtml(readFileSync(new URL("../src/template.html", import.meta.url), "utf8"), P);
  const rendered = pages(P);
  assert.deepEqual(rendered.map(p => p.name).sort(), ["roles/dps.html", "roles/healer.html", "roles/tank.html"]);
  for (const { name, html } of rendered) {
    assert.ok(tracker.includes(`href="${name}"`), name);
    assert.ok(html.includes(`<link rel="canonical" href="${SITE_URL}${name}">`), name);
    assert.doesNotMatch(html, /href="[^"]*index\.html/);
    assert.doesNotMatch(html, /<script\b/i);
    assert.match(html, /property="og:title" content="WoW Forever · (DPS|Tank|Healer) tier list · Patch /);
    assert.match(html, /property="og:description" content="[^"]*Compare \d+ specs across \d+ PvE lists/);
    for (const other of rendered) assert.equal(html.includes(`href="../${other.name}"`), other.name !== name);
  }
});

test("role pages: every ranked spec links to its own role's page and shows the tracker's grades, eligible lists and dates", () => {
  const plan = specPagePlan(P);
  for (const { name, html } of pages(P)) {
    const role = P.roles.find(r => name === `roles/${r.toLowerCase()}.html`);
    const lists = P.sources.filter(s => s.pages.some(pg => pg.role === role));
    const expected = plan.filter(p => p.spec.role === role);
    const rendered = rows(html);
    assert.equal(rendered.length, expected.length, name);
    assert.match(html, new RegExp(`aria-label="${role} PvE rankings"`));
    for (const { spec, name: file, label } of expected) {
      const { cells } = rendered.find(r => r.id === spec.id);
      assert.ok(cells.startsWith(`<td>${spec.rank ?? "—"}</td>`), spec.id);
      assert.ok(cells.includes(`href="../${file}">${esc(label)}</a>`), spec.id);
      assert.equal(cells.includes(`href="../${file}#grade"`), !!spec.consensus);
      if (spec.consensus) {
        assert.ok(cells.includes(`data-letter="${spec.id}">${spec.consensus.tier}</span>`), spec.id);
        assert.ok(cells.includes(`<small>${spec.consensus.score}/100</small>`), spec.id);
      }
      assert.equal(cells.includes("Lists disagree"), Boolean(spec.consensus?.split), spec.id);
      const votes = [...cells.matchAll(/<span class="vote">([^<]*) <b>([^<]*)<\/b>/g)].map(m => m.slice(1));
      assert.deepEqual(votes, lists.map(s => [esc(s.name), spec.ratings[s.id] ?? "—"]), spec.id);
    }
    for (const source of lists) {
      const list = source.pages.find(p => p.role === role);
      assert.ok(html.includes(`href="${esc(list.url)}"`), list.url);
      assert.ok(html.includes(`checked ${dayText(list.snapshot) ?? "date unavailable"}${list.pageDate ? " · page dated " + dayText(list.pageDate) : ""} · last letter change ${dayText(list.listChanged) ?? "not stated"}`));
    }
    /* The one simulator link (owner decision 2026-12-25): tanks only, and it says what it is. */
    assert.equal(html.includes('href="https://swingtimer.com/tank-comparison/"'), role === "Tank", name);
    if (role === "Tank") {
      assert.ok(html.includes("It is a model, not raid results, and never changes a grade here."));
      assert.doesNotMatch(html, /Test Hall|Test Keep/);
    } else {
      for (const raid of P.logs.raids) {
        const leaders = expected.filter(p => p.spec.logs.some(l => l.raid === raid.name && l.rank === 1));
        const summary = html.split(`<li><b>${raid.name}</b>`)[1].split("</li>")[0];
        assert.deepEqual([...summary.matchAll(/href="\.\.\/([^"]+)"/g)].map(m => m[1]).sort(), leaders.map(p => p.name).sort());
      }
    }
  }
});

test("role pages compare all raid scores beside list ranks, keeping ties, missing parses and role boundaries", () => {
  const plan = specPagePlan(P);
  for (const { name, html } of pages(P)) {
    const role = P.roles.find(r => name === `roles/${r.toLowerCase()}.html`);
    const tables = [...html.matchAll(/<table class="raid-results"[^>]*>([\s\S]*?)<\/table>/g)];
    assert.equal(tables.length, role === "Tank" ? 0 : P.logs.raids.length);
    assert.equal(html.includes('href="#raid-logs"'), role !== "Tank");
    tables.forEach(([markup], i) => {
      const raid = P.logs.raids[i];
      const expected = plan.filter(e => e.spec.role === role);
      const records = [...markup.matchAll(/<tr data-log="([^"]+)">([\s\S]*?)<\/tr>/g)];
      assert.equal(records.length, expected.length);
      let last = 0;
      for (const [, id, cells] of records) {
        const { spec, name } = expected.find(e => e.spec.id === id);
        const log = spec.logs.find(l => l.raid === raid.name);
        assert.ok(html.includes(`href="${esc(log.url)}"`));
        assert.ok(cells.includes(`href="../${name}#h-logs"`));
        assert.ok(cells.includes(`List rank ${spec.rank == null ? "—" : "#" + spec.rank}`));
        assert.deepEqual([...cells.matchAll(/<td>([^<]+)<\/td>/g)].map(m => m[1]), [
          log.rank == null ? "—" : "#" + log.rank, log.score?.toFixed(2) ?? "—", log.parses.toLocaleString("en-US")
        ]);
        assert.ok((log.rank ?? Infinity) >= last);
        last = log.rank ?? Infinity;
      }
    });
  }
});

test("role pages: the raid with the most logged parses is the one that starts open", () => {
  const p = structuredClone(P), last = p.logs.raids.at(-1).name;
  const open = role => [...pages(p).find(x => x.name === `roles/${role}.html`).html.matchAll(/<details class="raid"( open)?><summary>([^<]*) ·/g)].filter(m => m[1]).map(m => m[2]);
  for (const s of p.specs) for (const l of s.logs) l.parses = l.raid === last ? 500 : 10;
  assert.deepEqual([open("dps"), open("healer")], [[last], [last]]);
  for (const s of p.specs) for (const l of s.logs) l.parses = 10;
  assert.deepEqual(open("dps"), [p.logs.raids[0].name], "level counts keep the page's own order");
});

test("role pages: ties share first place, the next rank skips to third, missing grades never turn into votes", () => {
  const d = structuredClone(data);
  const dps = d.specs.filter(s => s.role === "DPS");
  for (const spec of d.specs) spec.ratings = {};
  dps[0].ratings.wowhead = dps[1].ratings.wowhead = "S";
  dps[2].ratings.wowhead = "A";
  const p = buildPayload({ ...d, warcraftlogs: null });
  const html = pages(p).find(pg => pg.name === "roles/dps.html").html;
  const ranking = rows(html);
  assert.deepEqual(ranking.slice(0, 2).map(r => r.id).sort(), dps.slice(0, 2).map(s => s.id).sort());
  assert.equal(ranking[2].id, dps[2].id);
  assert.deepEqual(ranking.slice(0, 4).map(r => r.cells.match(/^<td>([^<]+)</)[1]), ["1", "1", "3", "—"]);
  const intro = html.match(/<p class="lede">([^\n]+)/)[1];
  assert.match(intro, /Tied for first/);
  for (const s of dps.slice(0, 2)) assert.ok(intro.includes(s.spec + " " + s.class));
  assert.match(ranking[0].cells, /100\/100/);
  assert.match(ranking[3].cells, /not rated/);
  assert.doesNotMatch(ranking[3].cells, /#grade/);
  assert.doesNotMatch(ranking[3].cells, /\/100/);
  assert.match(pages(p).find(pg => pg.name === "roles/tank.html").html, /No grades are available yet/);
});

test("role pages: keep every tied leader and link dated changes to the matching spec after a quiet check", () => {
  const p = structuredClone(P), tanks = specPagePlan(p).filter(e => e.spec.role === "Tank");
  const [first, second] = p.sources;
  const read = (date, value) => ({
    date, added: [],
    rows: Object.fromEntries(tanks.map(({ spec }) => [spec.id, { score: value, mean: value }]))
  });
  const before = read("2026-12-06", 50), changed = read("2026-12-07", 60);
  changed.added = [first.id];
  changed.rows[tanks[0].spec.id].changes = { [first.id]: [null, "A"] };
  changed.rows[tanks[1].spec.id].changes = { [second.id]: ["B", "A"] };
  changed.rows[tanks[2].spec.id] = { score: 40, mean: 40, changes: { [first.id]: [null, "C"] }, held: [second.id] };
  p.trends.Tank = [before, changed, { ...changed, date: "2026-12-08" }];
  const render = () => pages(p).find(x => x.name === "roles/tank.html").html;
  /* Six quiet checks later the change is still the latest one, and the page must still say so. */
  for (let day = 9; day < 15; day++) p.trends.Tank.push({ ...changed, date: `2026-12-${String(day).padStart(2, "0")}` });
  const html = render();
  assert.ok(html.includes("Dec 6, 2026 and Dec 7, 2026"));
  assert.equal(html.split("50 → 60 (average +10)").length - 1, 2);
  assert.ok(html.includes("50 → 40 (average −10)"));
  assert.ok(html.includes(esc(first.name) + " joined at A"));
  assert.ok(html.includes(esc(second.name) + " B → A"));
  assert.ok(html.includes("Carried forward from " + esc(second.name)));
  for (const { name } of tanks) assert.ok(html.includes(`href="../${name}#history"`));
  // The same 6.25 rise printed as +7 and +6 once the scores were rounded.
  const rise = read("2026-12-07", 50);
  rise.rows[tanks[0].spec.id] = { score: 57, mean: 56.25 };
  rise.rows[tanks[1].spec.id] = { score: 75, mean: 75 };
  const start = read("2026-12-06", 50);
  start.rows[tanks[1].spec.id] = { score: 69, mean: 68.75 };
  p.trends.Tank = [start, rise];
  const even = render();
  assert.ok(even.includes("50 → 57 (average +6.3)") && even.includes("69 → 75 (average +6.3)"), "both equal rises are listed");
  assert.match(even, /Point changes use unrounded averages/);
  p.trends.Tank = [before, read("2026-12-07", 50)];
  assert.match(render(), /No score changes/);
  p.trends.Tank[1] = read("2026-12-07", null);
  assert.match(render(), /No paired scores/);
  p.trends.Tank = [before];
  assert.doesNotMatch(render(), /href="#changes"|id="changes"|#history/);
});

test("role pages: escape names and ratings and omit unsafe list links", () => {
  const p = structuredClone(P);
  const spec = p.specs.find(s => s.role === "DPS");
  const source = p.sources.find(s => s.pages.some(pg => pg.role === "DPS"));
  const marker = '<img src=x alt="A & B">';
  spec.spec = marker;
  source.name = marker;
  spec.ratings[source.id] = marker;
  source.pages.find(pg => pg.role === "DPS").url = "javascript:alert(1)";
  const { html } = pages(p).find(pg => pg.name === "roles/dps.html");
  assert.doesNotMatch(html, /<img src=x|javascript:alert/);
  const safe = "&lt;img src=x alt=&quot;A &amp; B&quot;&gt;";
  assert.ok(html.includes(`${safe} ${spec.class}`));
  assert.ok(html.includes(`${safe} <b>${safe}</b>`));
});
