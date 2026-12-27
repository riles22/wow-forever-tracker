/* The only tests that run template.html's own script, in a real browser.

   They need Playwright, which is deliberately not a dependency: `npm test` skips them on a
   machine without it, and the `ui` job in .github/workflows/ci.yml installs it and sets
   REQUIRE_UI=1 so a missing browser fails there instead of skipping. To run them locally:

     npm i --no-save playwright@1.61.1 && npx playwright install chromium && npm test

   or point PLAYWRIGHT_PATH at a package.json whose node_modules already holds playwright.

   The page under test is built here from the committed data and served from a local port,
   so nothing depends on dist/ being fresh. The same server hands out the page's own font
   files: no test waits on the network, and none asserts a pixel position a font would move. */
import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { loadData } from "../src/load.mjs";
import { buildPayload, renderHtml, finishHtml, staticGridRows, ICON_ASSETS, SITE_URL, HISTORY_DAYS } from "../src/build.mjs";
import { pageStart } from "../src/hotfixes.mjs";
import { specPagePlan, renderSpecPages } from "../src/render-spec-page.mjs";
import { renderRolePages } from "../src/render-role-pages.mjs";
import { RAID_PAGE, raidReport, renderRaidPage } from "../src/render-raid-page.mjs";
import { VISIT_COUNTER, VISIT_COUNTER_HOSTS, withoutVisitCounting } from "../src/analytics.mjs";
import { FONT_FILES } from "../src/fonts.mjs";
import { creatorFixture } from "./fixtures/creators.mjs";
import { logsFixture } from "./fixtures/warcraftlogs.mjs";

async function findPlaywright() {
  try { return await import("playwright"); } catch { /* not installed here */ }
  if (process.env.PLAYWRIGHT_PATH) {
    try { return createRequire(process.env.PLAYWRIGHT_PATH)("playwright"); } catch { /* not there either */ }
  }
  return null;
}
const pw = await findPlaywright();
const required = process.env.REQUIRE_UI === "1";
if (!pw && required) throw new Error("REQUIRE_UI=1 but playwright is not installed");
const engine = process.env.PLAYWRIGHT_BROWSER || "chromium";
if (!["chromium", "firefox", "webkit"].includes(engine)) throw new Error("Unsupported Playwright browser");
const skip = pw ? false : "playwright is not installed (see the note at the top of this file)";

const template = readFileSync(new URL("../src/template.html", import.meta.url), "utf8");
const data = loadData();
const P = JSON.parse(JSON.stringify(buildPayload(data)));
const html = finishHtml(renderHtml(template, P), template);
/* No votes, reads, hotfixes, creators or logs on /bare. Some rows still have Discord notes.
   the committed data gives every spec a hotfix, so only this page still has rows with
   nothing to open, and only this page shows what the footer says when nobody is tracked. */
const BARE = JSON.parse(JSON.stringify(buildPayload({
  ...data, specs: data.specs.map(s => ({ ...s, ratings: {} })), reads: [],
  hotfixes: { ...data.hotfixes, days: [] }, creators: { ...data.creators, creators: [], takes: [], seen: [] }, warcraftlogs: null
})));
const bareHtml = finishHtml(renderHtml(template, BARE), template);
/* The page with made-up creator takes on file, served at /takes: the committed file may
   hold none, and no test may depend on what a real creator said. */
const TAKES = JSON.parse(JSON.stringify(buildPayload({ ...data, creators: creatorFixture(data.specs) })));
const takesHtml = finishHtml(renderHtml(template, TAKES), template);
/* The page with made-up Warcraft Logs medians, served at /logs, for the same reason. */
const LOGS = JSON.parse(JSON.stringify(buildPayload({ ...data, warcraftlogs: logsFixture(data.specs) })));
/* The raid unlock, on made-up dates so no test here depends on when a list last changed:
   /raid has one list changed on the unlock day, one that does not say, and the rest before
   it; /postraid has every list changed on or after it; /noraid has no raid date on file.
   /quiet adds a Discord server that was read and has nothing on file. */
const RAID_ON = { unlock: "2026-12-09", name: "A raid post", url: "https://news.blizzard.com/en-us/article/1/x", asOf: "2026-12-08" };
const withRaids = (raids, changed) => {
  const d = structuredClone(data);
  if (raids) d.sources.raids = raids; else delete d.sources.raids;
  d.sources.sources.flatMap(s => s.pages).forEach((pg, i) => { pg.listChanged = changed(i); pg.pageDate = "2026-12-12"; delete pg.preRaidChange; delete pg.raidReviewed; });
  // Ensure a disagreement for the filter test even if all the live lists later agree.
  d.specs.find(s => s.role === "Tank").ratings = { wowhead: "S", icyveins: "B", mobalytics: "C" };
  return JSON.parse(JSON.stringify(buildPayload(d)));
};
const pageOf = payload => finishHtml(renderHtml(template, payload), template);
const RAID = withRaids(RAID_ON, i => (i === 0 ? "2026-12-09" : i === 1 ? null : "2026-12-01"));
const POSTRAID = withRaids(RAID_ON, i => (i === 1 ? null : "2026-12-10"));
const NORAID = withRaids(null, () => "2026-12-01");
const QUIET_SERVER = "Test Quiet Server";
const QUIET = JSON.parse(JSON.stringify(buildPayload({
  ...data, discord: { ...data.discord, servers: [...data.discord.servers, { name: QUIET_SERVER, classes: [data.specs[0].class], counts: [] }] }
})));
/* Open bugs against the hotfix feed, on made-up days: /bugcheck has two hotfix days dated
   after the bugs were last checked, /bugchecked has none, /nobugcheck has no check on file. */
const CHECK_DAYS = ["2026-12-06", "2026-12-04", "2026-12-01"];
const withBugCheck = through => {
  const d = structuredClone(data);
  d.hotfixes.days = CHECK_DAYS.map((date, i) => ({ date, post: i + 2, version: 1, general: 1, scopes: [] }));
  if (through) d.discord.scan.hotfixesThrough = through; else delete d.discord.scan.hotfixesThrough;
  return JSON.parse(JSON.stringify(buildPayload(d)));
};
const BUGCHECK = withBugCheck("2026-12-01"), BUGCHECKED = withBugCheck("2026-12-06"), NOBUGCHECK = withBugCheck(null);
const PAGES = {
  "/": html, "/bare": bareHtml, "/takes": takesHtml, "/logs": pageOf(LOGS), "/raid": pageOf(RAID), "/postraid": pageOf(POSTRAID), "/noraid": pageOf(NORAID), "/quiet": pageOf(QUIET),
  "/bugcheck": pageOf(BUGCHECK), "/bugchecked": pageOf(BUGCHECKED), "/nobugcheck": pageOf(NOBUGCHECK)
};
/* The spec pages, at the addresses the build writes them to, and the tracker under the name
   they link back to. /bare/ is the same pair with nothing in any row to open. /held is the
   tracker with its script changed by one statement, so the policy refuses to run it: the
   one way to look at the page as it is before the script has started. /broken has a payload
   the script cannot parse, so it fails on its first read. */
const SPEC_PLAN = specPagePlan(P);
PAGES["/index.html"] = html;
for (const { name, html: body } of renderSpecPages(P, { siteUrl: SITE_URL })) PAGES["/" + name] = body;
for (const { name, html: body } of renderRolePages(P, { siteUrl: SITE_URL })) PAGES["/" + name] = body;
PAGES["/" + RAID_PAGE] = renderRaidPage(raidReport(data), P, { siteUrl: SITE_URL }).html;
PAGES["/bare/"] = bareHtml;
for (const { name, html: body } of renderSpecPages(BARE, { siteUrl: SITE_URL })) PAGES["/bare/" + name] = body;
PAGES["/held"] = html.replace("  booted();\n  revealSpec(arrived);\n", "  revealSpec(arrived);\n");
if (PAGES["/held"] === html) throw new Error("the /held fixture no longer finds the script's last lines");
const partial = structuredClone(data);
partial.sources.sources[0].pages[0].snapshot = null;
PAGES["/partial"] = pageOf(buildPayload(partial));
const edited = structuredClone(data);
edited.hotfixes.days = CHECK_DAYS.map((date, i) => ({ date, post: i + 2, version: i ? 1 : 2, general: 1,
  scopes: i ? [] : [{ class: "Warrior", lines: 1, summary: "Earlier version", direction: "up", summaryVersion: 1 }] }));
edited.discord.scan.hotfixesThrough = CHECK_DAYS[0];
PAGES["/edited"] = pageOf(buildPayload(edited));
for (const { name, html: body } of renderSpecPages(buildPayload(edited), { siteUrl: SITE_URL })) PAGES["/edited-pages/" + name] = body;
PAGES["/broken"] = html.replace('<script id="payload" type="application/json">{', '<script id="payload" type="application/json">{{');
/* /widefonts is the tracker on wide fallback faces with every letter spaced out as well,
   which no font file is needed for: wider than any face a phone is likely to fall back to. */
const WIDE_FACES = "<style>:root { --body: Verdana, 'DejaVu Sans', sans-serif !important; --mono: 'Lucida Console', 'DejaVu Sans Mono', monospace !important; } body { letter-spacing: .04em; }</style></head>";
PAGES["/widefonts"] = html.replace("</head>", WIDE_FACES);
if (PAGES["/widefonts"] === html) throw new Error("the /widefonts fixture found no </head>");
const DESKTOP = { width: 1440, height: 900 }, PHONE = { width: 375, height: 812 };

let server, browser, origin;
before(async () => {
  if (!pw) return;
  server = createServer((req, res) => {
    const path = new URL(req.url, "http://localhost").pathname;
    const icon = ICON_ASSETS.find(name => path === "/" + name || path === "/bare/" + name);
    if (icon) { res.writeHead(200, { "content-type": "image/png" }).end(readFileSync(new URL(`../src/assets/${icon}`, import.meta.url))); return; }
    // Pages here also sit under /bare/ and other folders, and each names its fonts from where it is.
    const font = FONT_FILES.find(name => path.endsWith("/fonts/" + name));
    if (font) { res.writeHead(200, { "content-type": "font/woff2" }).end(readFileSync(new URL(`../src/assets/fonts/${font}`, import.meta.url))); return; }
    if (!Object.hasOwn(PAGES, path)) { res.writeHead(404).end(); return; }
    res.writeHead(200, { "content-type": "text/html; charset=utf-8" }).end(PAGES[path]);
  });
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  origin = `http://127.0.0.1:${server.address().port}/`;
  /* No page this file opens may reach the visit counter: a spec page's pixel fires
     wherever the page is opened, so every context refuses the counter's two hosts
     (src/analytics.mjs; the "visit counter" test below proves the block). */
  browser = withoutVisitCounting(await pw[engine].launch());
});
after(async () => { await browser?.close(); server?.close(); });

/* A fresh context per test: its own localStorage, its own viewport. `problems` collects
   console errors, page errors and anything the Content-Security-Policy blocked. Two are left
   out: the browser's note that a request to the visit counter failed, which is this file's own
   block at work (a policy refusal is worded differently and is kept), and the one below it. */
const toCounter = address => { try { return VISIT_COUNTER_HOSTS.includes(new URL(address).hostname); } catch { return false; } };
const counterRefusedHere = m =>
  (m.text().startsWith("Failed to load resource") && toCounter(m.location().url)) ||
  // Firefox reports both CORS and integrity errors for the exact script that the
  // test has deliberately aborted. A CSP refusal must still fail on every engine.
  (engine === "firefox" && m.text().includes(VISIT_COUNTER.script) &&
    /Cross-Origin Request Blocked:|None of the .*sha384.* hashes in the integrity attribute match/.test(m.text()));
/* Firefox also reports a font whose download ended because the test had already gone on to the
   next page (NS_BINDING_ABORTED). A missing, broken or refused font is worded or numbered differently. */
const leftBeforeTheFont = m => engine === "firefox" && /"downloadable font: download failed .* status=2152398850 /.test(m.text());
async function open({ viewport = DESKTOP, touch = false, hash = "", path = "", js = true } = {}) {
  const ctx = await browser.newContext({ viewport, hasTouch: touch, isMobile: touch && engine !== "firefox", javaScriptEnabled: js });
  const page = await ctx.newPage();
  const problems = [];
  page.on("console", m => { if (m.type() === "error" && !counterRefusedHere(m) && !leftBeforeTheFont(m)) problems.push(m.text()); });
  page.on("pageerror", e => problems.push(String(e)));
  await page.goto(origin + path + hash);
  return { ctx, page, problems };
}
/* 2026-12-21: the typefaces moved from Google Fonts to this site. Each kind of page must
   be able to load all three from here, under its own policy, and ask no host but the visit counter's. */
test("all three typefaces load from this site on every kind of page, which asks no outside host", { skip }, async () => {
  for (const path of ["", SPEC_PLAN[0].name, "roles/dps.html", RAID_PAGE]) {
    const ctx = await browser.newContext({ viewport: DESKTOP });
    try {
      const page = await ctx.newPage(), outside = [];
      page.on("request", r => { if (/^http/.test(r.url()) && !r.url().startsWith(origin) && !toCounter(r.url())) outside.push(r.url()); });
      await page.goto(origin + path);
      // `optional` lets a browser skip a late font for one view, so load each file the page names.
      const families = await page.evaluate(() => Promise.all([...document.styleSheets].flatMap(sheet => [...sheet.cssRules])
        .filter(rule => rule instanceof CSSFontFaceRule)
        .map(async rule => {
          const family = rule.style.getPropertyValue("font-family").replace(/["']/g, "");
          await new FontFace(family, rule.style.getPropertyValue("src")).load();
          return family;
        })));
      assert.deepEqual(families.sort(), ["Cinzel", "Inter", "JetBrains Mono"], path || "the tracker");
      assert.deepEqual(outside, [], `${path || "the tracker"} asked another host`);
    } finally { await ctx.close(); }
  }
});
const using = (opts, fn) => async () => { const o = await open(opts); try { await fn(o); } finally { await o.ctx.close(); } };

test("the page runs under its own Content-Security-Policy with no error", { skip }, using({}, async ({ page, problems }) => {
  assert.equal(await page.locator(".row").count(), P.specs.length);
  assert.deepEqual(problems, []);
  assert.equal(await page.locator("#patch .pc-full").textContent(), `Patch ${P.patch.label}`);
}));

test("every row shows the payload's letters: consensus first, then each outlet in order", { skip }, using({}, async ({ page }) => {
  const rows = await page.evaluate(() => [...document.querySelectorAll(".row")].map(r => ({
    id: r.dataset.id, tiers: [...r.querySelectorAll(".tier")].map(t => (t.classList.contains("none") ? null : t.textContent))
  })));
  for (const row of rows) {
    const s = P.specs.find(x => x.id === row.id);
    assert.deepEqual(row.tiers, [s.consensus?.tier ?? null, ...P.sources.map(src => s.ratings[src.id])], row.id);
  }
}));

test("desktop: no sideways scroll, one header row per role, and every consensus letter on one edge", { skip }, using({}, async ({ page }) => {
  const m = await page.evaluate(() => ({
    over: document.documentElement.scrollWidth - innerWidth,
    heads: [...document.querySelectorAll(".head")].map(h => Math.round(h.getBoundingClientRect().height)),
    lefts: [...new Set([...document.querySelectorAll(".row .conscell .tier")].map(t => Math.round(t.getBoundingClientRect().left)))],
    clipped: [...document.querySelectorAll(".row .conscell, .row .tcol")].filter(el => el.scrollWidth > el.clientWidth + 1).length
  }));
  assert.ok(m.over <= 0, `the page is ${m.over}px wider than the window`);
  assert.equal(m.heads.length, P.roles.length);
  for (const h of m.heads) assert.ok(h < 70, `a column header row is ${h}px tall: its cells have stacked`);
  assert.equal(m.lefts.length, 1, `consensus letters sit on ${m.lefts.length} different edges: ${m.lefts}`);
  assert.equal(m.clipped, 0);
}));

test("phone: cards, no sideways scroll, every letter labelled, and every control at least 24px", { skip }, using({ viewport: PHONE, touch: true }, async ({ page }) => {
  const m = await page.evaluate(() => {
    const shown = el => el.getClientRects().length > 0;
    const row = document.querySelector(".row");
    return {
      over: document.documentElement.scrollWidth - innerWidth,
      head: getComputedStyle(document.querySelector(".head")).display,
      tags: [...row.querySelectorAll(".mtag")].filter(shown).map(t => t.textContent),
      small: [...document.querySelectorAll("button, a[href], summary, select")].filter(shown)
        .map(el => ({ el, b: el.getBoundingClientRect() })).filter(o => o.b.width < 24 || o.b.height < 24)
        .map(o => `${o.el.tagName}.${o.el.className || o.el.id} ${Math.round(o.b.width)}x${Math.round(o.b.height)}`)
    };
  });
  assert.ok(m.over <= 0, `the page is ${m.over}px wider than the phone`);
  assert.equal(m.head, "none");
  assert.equal(m.tags.length, 1 + P.sources.length, "the column headers are hidden on a phone, so each letter carries its own label");
  assert.equal(m.tags[0], "Grade");
  assert.deepEqual(m.small, []);
}));

test("phone search filters class, spec and role and keeps comparisons and links intact", { skip },
  using({ viewport: PHONE, touch: true }, async ({ page }) => {
    const search = page.locator("#search");
    const rows = page.locator("section.role:not([hidden]) .row");
    const a = P.specs.find(s => s.role === "DPS"), b = P.specs.find(s => s.role === "Tank");
    await page.getByRole("button", { name: "DPS", exact: true }).click();
    const current = page.url();
    await page.locator(".pitchline a").press("Enter");
    assert.equal(page.url(), current);
    assert.equal(await page.evaluate(() => document.activeElement.id), "tables");
    await search.fill(`  ${a.class.toUpperCase()}   ${a.spec}  dps `);
    await search.press("Enter");
    assert.equal(await page.evaluate(() => document.activeElement.id), "tables");
    assert.equal(await rows.count(), 1);
    assert.equal(await rows.getAttribute("data-id"), a.id);
    await rows.locator("[data-cmp]").press("Space");
    await search.fill("no-matching-spec");
    await page.locator("#clearfilters").press("Enter");
    assert.equal(await search.inputValue(), "");
    assert.equal(await rows.count(), P.specs.length);
    await search.fill(b.class + " " + b.spec + " tank");
    await rows.locator("[data-cmp]").press("Space");
    assert.equal(await page.locator("#cmptray [data-uncmp]").count(), 2);
    for (const width of [320, 375, 430, 760, 1100]) {
      await page.setViewportSize({ width, height: 760 });
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
    }
    await page.evaluate(id => { location.hash = "#spec=" + id; }, a.id);
    await page.locator(`.row[data-id="${a.id}"]`).waitFor();
    assert.equal(await search.inputValue(), "");
  }));

test("on a phone the filters wait behind one button that counts the choices in use, and no wider screen can lose them", { skip }, async () => {
  const behind = ["#groupseg", "#sortsel", ".toggle:has(#staronly)"];
  for (const width of [320, 375, 600, 759]) await using({ viewport: { width, height: 812 }, touch: true }, async ({ page, problems }) => {
    const button = page.locator("#filterbtn"), shown = async () => Promise.all(behind.map(s => page.locator(s).isVisible()));
    const bar = await page.locator(".controls").boundingBox();
    assert.ok(bar.height <= 64, `${width}px: the bar is one row, ${bar.height}px`);
    assert.ok((await button.boundingBox()).height >= 40);
    assert.deepEqual([await shown(), await button.getAttribute("aria-expanded"), (await button.innerText()).trim()], [[false, false, false], "false", "Filters"]);
    assert.equal(await page.locator("#toolstatus").textContent().then(t => t.trim().startsWith(`${P.specs.length} of ${P.specs.length}`)), true, "the count is still said");
    await button.tap();
    assert.deepEqual([await shown(), await button.getAttribute("aria-expanded")], [[true, true, true], "true"]);
    await page.locator('[data-g="class"]').tap();
    await page.selectOption("#sortsel", P.sources[0].id);
    await page.locator(".toggle:has(#staronly)").tap();
    await button.tap();
    assert.deepEqual(await shown(), [false, false, false]);
    assert.equal(await button.textContent(), "Filters(3) in use");
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
    /* Turned sideways or on a tablet the button goes and every control is there, open or not. */
    await page.setViewportSize({ width: 760, height: 812 });
    // WebKit answers before it has drawn the new size. The controls must come in the frame the button goes.
    await page.waitForFunction(() => !document.getElementById("filterbtn").getClientRects().length);
    assert.deepEqual([await shown(), await button.isVisible()], [[true, true, true], false]);
    assert.deepEqual(problems, []);
  })();
  await using({ viewport: PHONE, touch: true }, async ({ page }) => {
    await page.locator("#filterbtn").tap();
    await page.locator("#tables .ranking-link").first().tap();
    await page.waitForURL("**/roles/*.html");
    await page.goBack();
    await page.waitForSelector("html.booted");
    assert.equal(await page.locator("#filterbtn").getAttribute("aria-expanded"), "true", "Back finds the filters open");
  })();
  /* A sort turned round on a wide screen still counts on a narrow one. */
  await using({}, async ({ page }) => {
    await page.locator('.head [data-sort="consensus"]').first().click();
    await page.setViewportSize(PHONE);
    assert.equal(await page.locator("#filterbtn").textContent(), "Filters(1) in use");
  })();
});

test("on a phone a search puts its results right under the controls, and clearing it puts the page back", { skip }, using({ viewport: PHONE, touch: true }, async ({ page, problems }) => {
  const top = selector => page.locator(selector).first().evaluate(el => Math.round(el.getBoundingClientRect().top + scrollY));
  const before = { box: await top("#search"), row: await top(".row"), tall: await page.evaluate(() => document.documentElement.scrollHeight) };
  await page.locator("#search").fill("fury");
  assert.ok(await top(".row") <= 240, `the first result starts at ${await top(".row")}px`);
  assert.equal(await top("#search"), before.box, "the box stays under the finger");
  /* The help button still opens what it names. */
  await page.locator("#helpbtn").tap();
  assert.ok(await page.locator("#howto-in").isVisible());
  /* Closing it takes its whole line away, so the keyboard's place goes back to the button. */
  await page.locator("#howto > summary").tap();
  const back = () => page.evaluate(() => [document.activeElement?.id, document.querySelector("#search").getBoundingClientRect().top >= 0]);
  await until(async () => (await back()).join() === "helpbtn,true");
  assert.deepEqual(await back(), ["helpbtn", true], "the button has the focus, and the search box is on screen");
  await page.locator(".row .ranking-link").tap();
  await page.waitForURL("**/specs/*.html");
  await page.goBack();
  await page.waitForSelector("html.booted");
  assert.equal(await page.locator("#search").inputValue(), "fury");
  assert.ok(await top(".row") <= 240, "Back finds the results where they were");
  await page.locator("#search").fill("");
  assert.deepEqual({ box: await top("#search"), row: await top(".row"), tall: await page.evaluate(() => document.documentElement.scrollHeight) }, before);
  assert.deepEqual(problems, []);
}));

test("a star survives a reload, and Starred shows only starred specs", { skip }, using({}, async ({ page }) => {
  const id = P.specs[0].id;
  await page.click(`button[data-star="${id}"]`);
  assert.equal(await page.evaluate(() => document.activeElement?.dataset.star), id, "focus stays on the star that was pressed");
  await page.reload();
  assert.equal(await page.getAttribute(`button[data-star="${id}"]`, "aria-pressed"), "true");
  await page.check("#staronly", { force: true });
  assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll("section.role:not([hidden]) .row")].map(r => r.dataset.id)), [id]);
  assert.match(await page.textContent("#toolstatus"), new RegExp(`^1 of ${P.specs.length} `));
  await page.click(`button[data-star="${id}"]`);
  assert.equal(await page.locator("#clearfilters").count(), 1, "an empty Starred view offers the way back");
  await page.click("#clearfilters");
  assert.equal(await page.locator("section.role:not([hidden]) .row").count(), P.specs.length);
}));

test("compare opens next to a pick and leaves the last links clear of the tray", { skip },
  using({ viewport: PHONE, touch: true }, async ({ page, problems }) => {
    const buttons = page.locator(".cmpbtn");
    await buttons.first().press("Enter");
    assert.equal(await page.locator(".cmp-jump").count(), 1);
    await buttons.nth(1).press("Enter");
    await page.keyboard.press("Tab");
    assert.equal(await page.locator(".cmp-jump:focus").innerText(), "Open comparison");
    await page.keyboard.press("Enter");
    assert.ok(await page.locator(".cmp-table").isVisible());
    await page.keyboard.press("Escape");
    assert.ok(await buttons.nth(1).evaluate(el => el.matches(":focus")));
    await page.locator(".specpages summary").press("Enter");
    for (const viewport of [PHONE, { width: 812, height: 375 }]) {
      await page.setViewportSize(viewport);
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      const last = page.locator(".specnav a").last();
      await last.focus();
      await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
      assert.ok(await last.evaluate(a => a.getBoundingClientRect().bottom + 4 <=
        document.querySelector("#cmptray").getBoundingClientRect().top), `last spec link at ${viewport.width}`);
    }
    await page.locator("#cmpclear").press("Enter");
    assert.equal(await page.locator(".cmp-jump").count(), 0);
    assert.deepEqual(problems, []);
  }));

test("filters retain a visible state in forced colors and switches respect reduced motion", { skip },
  using({}, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    assert.equal(await page.locator(".switch").first().evaluate(s => getComputedStyle(s, "::after").transitionDuration), "0s");
    if (engine !== "chromium") return; // Forced-colors emulation needs Chromium.
    await page.emulateMedia({ forcedColors: "active" });
    await page.locator('[data-role="Tank"]').click();
    const line = el => getComputedStyle(el).textDecorationLine;
    assert.equal(await page.locator('#roles [aria-pressed="true"]').evaluate(line), "underline");
    assert.equal(await page.locator('#roles [aria-pressed="false"]').first().evaluate(line), "none");
    assert.ok(await page.locator("#staronly").evaluate(el => getComputedStyle(el).opacity === "1" && el.offsetWidth >= 20));
  }));

test("a fourth pick requires a choice, allows cancellation and returns keyboard focus", { skip }, using({}, async ({ page }) => {
  const ids = P.specs.slice(0, 4).map(s => s.id);
  for (const id of ids) await page.click(`button[data-cmp="${id}"]`);
  const picks = () => page.locator("#cmptray [data-uncmp]").evaluateAll(bs => bs.map(b => b.dataset.uncmp));
  assert.equal(await page.textContent("#cmpcount"), "(3)");
  assert.equal(await page.innerText("#cmpgo"), "Compare 3/3");
  assert.match(await page.innerText("#ov-title"), /3\/3/);
  assert.deepEqual(await picks(), ids.slice(0, 3));
  await page.keyboard.press("Escape");
  assert.deepEqual(await picks(), ids.slice(0, 3));
  assert.equal(await page.evaluate(() => document.activeElement.dataset.cmp), ids[3]);
  await page.keyboard.press("Enter");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  assert.equal(await page.evaluate(() => document.activeElement.dataset.replace), ids[1]);
  await page.keyboard.press("Space");
  const selected = [ids[0], ids[3], ids[2]];
  assert.deepEqual(await picks(), selected);
  assert.equal(await page.evaluate(() => document.activeElement.dataset.cmp), ids[3]);
  assert.match(await page.textContent("#cmpstatus"), /Replaced .+ with .+\. 3 of 3 selected/);
  assert.equal(await page.getAttribute(`button[data-cmp="${ids[1]}"]`, "aria-pressed"), "false");
  await page.click("#cmpopen");
  const dialog = page.locator('#ov.open [role="dialog"][aria-modal="true"]');
  assert.equal(await dialog.count(), 1);
  assert.equal(await page.evaluate(() => document.activeElement?.id), "ov-close");
  assert.equal(await page.locator(".cmp-table thead th").count(), 4);
  assert.deepEqual(await page.locator(".cmp-table .grade-link").evaluateAll(as => as.map(a => a.getAttribute("href"))),
    selected.map(id => P.specs.find(s => s.id === id).sharePath + "#h-ratings"));
  const labels = await page.locator(".cmp-table tbody th").allTextContents();
  for (const src of P.sources) assert.ok(labels.includes(src.name), `compare has a ${src.name} row`);
  for (let i = 0; i < 4; i++) await page.keyboard.press("Tab");
  assert.equal(await page.evaluate(() => document.activeElement.className), "grade-link");
  for (let i = 0; i < 3; i++) await page.keyboard.press("Tab");
  assert.equal(await page.evaluate(() => document.activeElement.id), "ov-close", "Tab stays inside the dialog");
  await page.keyboard.press("Shift+Tab");
  assert.ok(await page.locator("#ov .grade-link").last().evaluate(a => document.activeElement === a));
  await page.keyboard.press("Escape");
  assert.equal(await page.locator("#ov.open").count(), 0);
  assert.equal(await page.evaluate(() => document.activeElement?.id), "cmpopen");
}));

/* 2026-12-22: at 320px Shift+Tab left a focused link under the pinned column, and at 360 to 390px
   the third spec's link stayed cut off at the right edge. The ring is 4px outside the link. */
test("Tab brings each comparison link, and its focus ring, clear of the pinned labels and the edges", { skip }, async () => {
  const ids = P.specs.filter(s => s.sharePath && s.consensus).slice(0, 3).map(s => s.id);
  for (const viewport of [[256, 512], [320, 568], [360, 740], [375, 667], [390, 844], [568, 320]].map(([width, height]) => ({ width, height }))) {
    const { ctx, page, problems } = await open({ hash: comparisonHash(ids), viewport, touch: true });
    try {
      const size = `${viewport.width}x${viewport.height}`, seen = [];
      const links = page.locator(".cmp-table .grade-link");
      assert.equal(await links.count(), 3);
      for (const key of ["Tab", "Tab", "Tab", "Shift+Tab", "Shift+Tab"]) {
        // The first press starts from the table itself, the last stop before its links.
        if (!seen.length) await page.locator(".cmp-scroll").focus();
        await page.keyboard.press(key);
        const at = await links.evaluateAll(as => {
          const a = document.activeElement, box = a.closest(".cmp-scroll").getBoundingClientRect(), ring = a.getBoundingClientRect();
          const row = a.closest("tr").querySelector("th").getBoundingClientRect(), head = a.closest("table").querySelector("th").getBoundingClientRect();
          return { index: as.indexOf(a), hidden: { left: row.right - (ring.left - 4), top: head.bottom - (ring.top - 4),
            right: ring.right + 4 - Math.min(box.right, innerWidth), bottom: ring.bottom + 4 - Math.min(box.bottom, innerHeight) } };
        });
        seen.push(at.index);
        for (const [side, by] of Object.entries(at.hidden)) assert.ok(by <= 1, `${size}, ${key} to link ${at.index + 1}: ${Math.round(by)}px hidden at the ${side}`);
      }
      assert.deepEqual(seen, [0, 1, 2, 1, 0], size);
      assert.deepEqual(problems, []);
    } finally { await ctx.close(); }
  }
});

/* Every spec, three at a time. Showing one outlet's letters in every row, ranks one too high
   or no hotfix direction all passed the suite before this (audit 2026-12-21). */
test("compare shows each spec's own rank, grade, score, outlet letters, spread and hotfix", { skip }, async () => {
  const short = date => new Date(date).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
  const DIRECTION = { up: "buff", down: "nerf", mixed: "mixed", fix: "fix", leveling: "leveling only" };
  const inRole = role => P.specs.filter(s => s.role === role && s.rank != null).length;
  // Step through the roster by nine, so each table mixes classes and roles.
  const order = Array.from({ length: 9 }, (_, i) => P.specs.filter((_, n) => n % 9 === i)).flat();
  const groups = Array.from({ length: Math.ceil(order.length / 3) }, (_, i) => order.slice(i * 3, i * 3 + 3));
  if (groups.at(-1).length === 1) groups.at(-1).push(order[0]);
  const seen = new Set();
  await Promise.all([0, 1].map(async half => {
    const { ctx, page, problems } = await open({ hash: "#compare=" + groups[half].map(s => s.id).join(",") });
    try {
      for (const group of groups.filter((_, i) => i % 2 === half)) {
        await page.evaluate(hash => { location.hash = hash; }, "#compare=" + group.map(s => s.id).join(","));
        await page.waitForFunction(names => [...document.querySelectorAll(".cmp-table thead th")].slice(1).map(th => th.firstChild.textContent).join() === names, group.map(s => s.spec).join());
        const rows = await page.locator(".cmp-table tbody tr").evaluateAll(trs => Object.fromEntries(trs.map(tr => [tr.querySelector("th").textContent,
          [...tr.querySelectorAll("td")].map(td => ({ tier: td.querySelector(".tier:not(.none)")?.textContent ?? null, text: td.textContent, direction: td.querySelector(".hfdir")?.textContent.replace(/^\W+/, "") ?? null }))])));
        group.forEach((s, i) => {
          const cell = label => rows[label][i], at = label => `${s.id}: ${label}`;
          assert.equal(cell("Role").text, s.role, at("role"));
          assert.equal(cell("Rank in role").text, s.rank == null ? "—" : `${s.rank} of ${inRole(s.role)}`, at("rank"));
          assert.equal(cell("Consensus").tier, s.consensus?.tier ?? null, at("grade"));
          if (s.consensus) assert.ok(cell("Consensus").text.startsWith(`${s.consensus.tier} ${s.consensus.score}`), at(`score in ${cell("Consensus").text}`));
          for (const outlet of P.sources) assert.equal(cell(outlet.name).tier, s.ratings[outlet.id] ?? null, at(outlet.name));
          const values = P.sources.filter(o => s.ratings[o.id] != null).map(o => [o.values[s.ratings[o.id]], s.ratings[o.id]]).sort((a, b) => b[0] - a[0]);
          const places = s.logs.map(l => `${l.raid} ${l.rank ?? "—"}`).join("") || (s.role === "Tank" ? "none for tanks" : "none");
          assert.equal(rows["Raid log rank"]?.[i].text ?? null, P.logs ? places : null, at("raid places"));
          if (values.length > 1) assert.ok(cell("Spread").text.startsWith(values[0][1] === values.at(-1)[1] ? "all agree" : `${values[0][1]} ↔ ${values.at(-1)[1]}`), at("spread"));
          if (P.hotfixes.days.length) {
            const newest = s.hotfixes[0];
            assert.equal(cell("Newest hotfix").direction, newest ? DIRECTION[newest.direction] ?? "no summary" : null, at("hotfix direction"));
            assert.ok(cell("Newest hotfix").text.startsWith(newest ? short(newest.date) : "none"), at("hotfix date"));
          }
          if (rows["Open bugs"]) assert.match(cell("Open bugs").text, new RegExp("^" + (s.bugs.filter(b => b.status === "open").length || "none known") + "(?!\\d)"), at("open bugs"));
          seen.add(s.id);
        });
      }
      assert.deepEqual(problems, []);
    } finally { await ctx.close(); }
  }));
  assert.equal(seen.size, P.specs.length, "every spec was compared");
});

test("the first screen says what a grade is and names the outlets behind it", { skip }, async () => {
  const names = role => P.sources.filter(s => !role || s.pages.some(p => p.role === role)).map(s => s.name);
  const sentence = list => `Each grade is the average of the tier lists from ${list.slice(0, -1).join(", ")} and ${list.at(-1)}.`;
  for (const [hash, role] of [["", null], ["#tank", "Tank"], ["#dps", "DPS"]]) {
    const { ctx, page } = await open({ viewport: PHONE, touch: true, hash });
    try {
      assert.equal(await page.locator("#scorenote").innerText(), sentence(names(role)));
      if (hash) continue;
      const box = await page.locator("#scorenote").boundingBox(), row = await page.locator(".row").first().boundingBox();
      assert.ok(box.y > 0 && box.y + box.height < 812, "read without scrolling");
      const line = await page.locator("#scorenote").evaluate(n => parseFloat(getComputedStyle(n).lineHeight));
      assert.ok(box.height <= 2 * line + 1, `the sentence is ${box.height}px tall, more than two lines, and pushes the ranking down`);
      assert.ok(row.y + row.height < 812, "the first row is on the first screen");
    } finally { await ctx.close(); }
  }
  const { ctx, page } = await open({ path: "raid", hash: "#tank" });
  try {
    await page.check("#exclude-outdated", { force: true });
    assert.equal(await page.locator("#scorenote").innerText(), "Each grade comes from Wowhead's tier list.", "a view that leaves lists out does not name them");
  } finally { await ctx.close(); }
});

// Never touch the user's clipboard. Exercise both the success and refusal paths.
const fakeClipboard = (page, denied = false) => page.evaluate(blocked => {
  window.copied = [];
  Object.defineProperty(navigator, "clipboard", { configurable: true, value: { async writeText(text) {
    if (blocked) throw new DOMException("Refused", "NotAllowedError");
    window.copied.push(text);
  } } });
}, denied);
const shareIds = ["druid-feral-tank", "druid-feral-dps", "hunter-marksmanship-dps"];
const comparisonHash = ids => "#compare=" + ids.join(",");

test("sharing copies ordered picks and an optional Discord summary without any local settings", { skip },
  using({ path: "?campaign=local" }, async ({ page, problems }) => {
    await fakeClipboard(page);
    await page.locator(`[data-star="${shareIds[0]}"]`).press("Enter");
    for (const [i, id] of shareIds.entries()) {
      await page.locator(`[data-cmp="${id}"]`).press("Enter");
      await page.click("#cmpopen");
      const button = page.getByRole("button", { name: "Copy comparison link" });
      if (!i) assert.equal(await button.count(), 0, "one pick is not a comparison");
      else {
        const picks = shareIds.slice(0, i + 1);
        const expected = SITE_URL + comparisonHash(picks);
        await button.click();
        assert.equal(await page.evaluate(() => window.copied.at(-1)), expected);
        assert.match(await page.locator("#ov .copy-links").innerText(), /latest rankings/);
        assert.equal(await page.locator("#ov [role=status]").innerText(), "Link copied.");
        await page.getByRole("button", { name: "Copy for Discord" }).click();
        const lines = picks.map(key => {
          const s = P.specs.find(x => x.id === key);
          return `${s.spec} ${s.class} (${s.role}) — ${s.consensus ? s.consensus.tier + " (" + s.consensus.score + "/100)" : "unrated"}` +
            (s.consensus?.singleSource ? ` · 1 source · ${s.consensus.singleSource}` : "");
        });
        const date = new Date(P.latestSnapshot).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
        const checked = P.readCoverage.missing.length ? `${P.readCoverage.current} of ${P.readCoverage.total} lists read` : "Checked";
        const header = `WoW: Forever PvE · Patch ${P.patch.label} · Published grades · ${checked} ${date}`;
        assert.ok((await page.locator('meta[property="og:description"]').getAttribute("content")).startsWith(header));
        assert.equal(await page.evaluate(() => window.copied.at(-1)), [header, ...lines, expected].join("\n"));
      }
      await page.keyboard.press("Escape");
    }
    assert.equal(await page.evaluate(() => location.hash), "", "picking and copying leaves the user's address alone");
    assert.deepEqual(problems, []);
  }));

test("sharing opens the validated comparison on arrival, reload and history navigation", { skip },
  using({ hash: comparisonHash(shareIds) }, async ({ page, problems }) => {
    const check = async ids => {
      await page.waitForSelector("#ov.open");
      const headings = await page.locator(".cmp-table thead th i").allTextContents();
      assert.deepEqual(headings, ["Druid · Tank", "Druid · DPS", "Hunter"].slice(0, ids.length));
      assert.deepEqual(await page.locator("[data-uncmp]").evaluateAll(bs => bs.map(b => b.dataset.uncmp)), ids);
      assert.equal(await page.evaluate(() => document.activeElement.id), "ov-close");
    };
    await check(shareIds);
    await page.reload();
    await check(shareIds);
    await page.goto(origin + "#healer");
    await page.waitForSelector("#ov.open", { state: "hidden" });
    await page.goto(origin + comparisonHash(shareIds.slice(0, 2)));
    await check(shareIds.slice(0, 2));
    await page.goBack();
    await page.waitForSelector("#ov.open", { state: "hidden" });
    assert.equal(await page.getAttribute('[data-role="Healer"]', "aria-pressed"), "true");
    await page.goForward();
    await check(shareIds.slice(0, 2));
    await page.keyboard.press("Escape");
    assert.equal(await page.evaluate(() => location.hash), "");
    assert.equal(await page.evaluate(() => document.activeElement.id), "cmpopen");
    assert.deepEqual(problems, []);
  }));

test("sharing rejects unknown, repeated, malformed and out-of-range picks as a whole", { skip },
  using({}, async ({ page, problems }) => {
    const [a, b] = shareIds;
    for (const ids of [[a], [a, a], [a, "unknown"], [a, b, "constructor"], [a, b + "&stars=1"], [...shareIds, "mage-frost-dps"]]) {
      await page.evaluate(hash => new Promise(resolve => {
        window.addEventListener("hashchange", () => resolve(), { once: true });
        location.hash = hash;
      }), comparisonHash(ids));
      assert.equal(await page.locator("#ov.open, [data-uncmp]").count(), 0);
    }
    assert.deepEqual(problems, []);
  }));

test("sharing gives both Feral roles their own spec page and offers selectable text on refusal", { skip },
  using({ viewport: { width: 320, height: 620 }, touch: true }, async ({ page, problems }) => {
    for (const id of shareIds.slice(0, 2)) {
      await page.goto(origin + "#spec=" + id);
      await fakeClipboard(page);
      const box = page.locator(`#d-${id} .copy-links`);
      const expected = SITE_URL + SPEC_PLAN.find(p => p.spec.id === id).name;
      await box.locator("button").click();
      assert.equal(await page.evaluate(() => window.copied.at(-1)), expected);
      await fakeClipboard(page, true);
      await box.locator("button").click();
      const field = box.locator("textarea:visible");
      assert.equal(await field.inputValue(), expected);
      assert.ok(await field.evaluate(el => el.readOnly && el.selectionStart === 0 && el.selectionEnd === el.value.length));
    }
    await page.goto(origin + comparisonHash(shareIds));
    await fakeClipboard(page, true);
    await page.locator("#ov [data-discord]").click();
    const field = page.locator("#ov textarea:visible");
    assert.ok((await field.inputValue()).endsWith(SITE_URL + comparisonHash(shareIds)));
    assert.ok(await field.evaluate(el => el === document.activeElement && el.selectionEnd === el.value.length));
    assert.ok(await page.locator("#ov .ov-panel").evaluate(el => el.scrollWidth <= el.clientWidth));
    assert.ok(await page.locator(".cmp-scroll").evaluate(el => el.clientHeight > 100));
    await page.keyboard.press("Escape");
    assert.equal(await page.evaluate(() => document.activeElement.id), "cmpopen");
    assert.deepEqual(problems, []);
  }));

test("a role button filters the tables and writes the hash; a hash on arrival picks the role", { skip }, using({ hash: "#healer" }, async ({ page }) => {
  const shown = () => page.evaluate(() => [...document.querySelectorAll("section.role:not([hidden]) > h2")].map(h => h.firstChild.textContent));
  assert.deepEqual(await shown(), ["Healer"]);
  await page.click('#roles button[data-role="Tank"]');
  assert.deepEqual(await shown(), ["Tank"]);
  assert.equal(await page.evaluate(() => location.hash), "#tank");
  await page.click('#roles button[data-role="All"]');
  assert.equal(await page.evaluate(() => location.hash), "");
  assert.deepEqual(await shown(), P.roles);
}));

test("grouping changes the tables and keeps per-role ranks, filters and sorting independent", { skip },
  using({}, async ({ page, problems }) => {
    const group = page.getByRole("group", { name: "Group rankings" });
    const active = () => group.locator('[aria-pressed="true"]').innerText();
    const sections = page.locator("#tables section");
    const headings = () => sections.locator("h2").evaluateAll(hs => hs.map(h => h.firstChild.textContent));
    const specs = new Map(P.specs.map(s => [s.id, s]));
    assert.equal(await active(), "By role");
    assert.deepEqual(await headings(), P.roles);

    await group.getByText("Rank all").press("Space");
    assert.equal(await active(), "Rank all");
    assert.equal(await sections.count(), 1);
    const rows = await sections.locator(".row").evaluateAll(rs => rs.map(r => ({
      id: r.dataset.id, role: r.querySelector(".row-role").textContent, rank: r.querySelector(".rank").textContent
    })));
    assert.deepEqual(rows.map(r => r.id).sort(), [...specs.keys()].sort());
    const scores = rows.map(r => specs.get(r.id).consensus?.mean ?? -1);
    assert.deepEqual(scores, [...scores].sort((a, b) => b - a));
    for (const r of rows) {
      assert.equal(r.role, specs.get(r.id).role);
      assert.equal(Number(r.rank) || null, specs.get(r.id).rank);
    }
    await page.selectOption("#sortsel", "spec");
    await group.getByText("By class").press("Enter");
    assert.equal(await active(), "By class");
    assert.equal(await page.locator("#sortsel").inputValue(), "spec");
    const classes = [...new Set(P.specs.map(s => s.class))].sort();
    assert.deepEqual(await headings(), classes);
    const ids = await sections.evaluateAll(ss => ss.map(s => [...s.querySelectorAll(".row")].map(r => r.dataset.id)));
    for (const [i, cls] of classes.entries()) {
      const expected = P.specs.filter(s => s.class === cls);
      assert.deepEqual(ids[i].map(id => specs.get(id).spec), expected.map(s => s.spec).sort(), cls);
      assert.deepEqual(ids[i].sort(), expected.map(s => s.id).sort(), cls);
    }
    await page.locator("#h-Druid + .matrix [data-sort=spec]").press("Space");
    assert.equal(await page.evaluate(() => document.activeElement.dataset.sort), "spec");
    await page.click('[data-role="Tank"]');
    assert.deepEqual(await headings(), P.specs.filter(s => s.role === "Tank").map(s => s.class).sort());
    await group.getByText("Rank all").press("Enter");
    assert.equal(new URL(page.url()).hash, "#tank");
    assert.equal(await sections.locator(".row").count(), P.specs.filter(s => s.role === "Tank").length);
    await page.click("#brandhome");
    assert.equal(await active(), "By role");
    assert.deepEqual(await headings(), P.roles);
    assert.deepEqual(problems, []);
  }));

test("320px grouped rows distinguish shared names and preserve selections and recalculated grades", { skip },
  using({ path: "raid", viewport: { width: 320, height: 720 }, touch: true }, async ({ page, problems }) => {
    const id = "druid-feral-tank";
    await page.locator("#search").fill("Feral Druid");
    await page.locator("#filterbtn").tap();
    await page.locator(`[data-star="${id}"]`).tap();
    await page.locator(`[data-cmp="${id}"]`).tap();
    await page.locator(`[data-open="${id}"]`).tap();
    await page.locator("#exclude-outdated").press("Space");
    for (const mode of ["class", "rank"]) {
      await page.locator(`[data-g="${mode}"]`).tap();
      assert.equal(await page.locator("#tables section").count(), 1);
      assert.deepEqual((await page.locator(".row-role").allTextContents()).sort(), ["DPS", "Tank"]);
      assert.ok(await page.locator(`#d-${id}`).isVisible());
      assert.equal(await page.locator(`[data-cmp="${id}"]`).getAttribute("aria-pressed"), "true");
      assert.equal(await page.locator(`[data-id="${id}"] .ovnum`).innerText(), String(RAID.withoutPreRaid[id].consensus.score));
      assert.equal(await page.locator('.head [data-sort="archon"]').count(), 0, "unlisted or excluded for every visible role");
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
    }
    await page.locator("#staronly").press("Space");
    await page.locator('[data-g="class"]').tap();
    assert.equal(await page.locator(".row").getAttribute("data-id"), id);
    assert.deepEqual(problems, []);
  }));

test("sorting by an outlet orders each table by that outlet's own letters", { skip }, using({}, async ({ page }) => {
  const src = P.sources[0];
  await page.selectOption("#sortsel", src.id);
  const order = await page.evaluate(() => [...document.querySelectorAll("section.role .row")].map(r => r.dataset.id));
  for (const role of P.roles) {
    const values = order.map(id => P.specs.find(s => s.id === id)).filter(s => s.role === role).map(s => (s.ratings[src.id] == null ? -1 : src.values[s.ratings[src.id]]));
    assert.deepEqual(values, [...values].sort((a, b) => b - a), `${role} by ${src.name}`);
    const points = s => s.ratings[src.id] == null ? -1 : src.values[s.ratings[src.id]], full = s => `${s.spec} ${s.class}`;
    const want = P.specs.filter(s => s.role === role).sort((a, b) => points(b) - points(a) || (b.consensus?.mean ?? -1) - (a.consensus?.mean ?? -1) || full(a).localeCompare(full(b))).map(s => s.id);
    assert.deepEqual(order.filter(id => want.includes(id)), want, "equal letters are ordered by the consensus");
  }
  await page.click(`section.role:not([hidden]) button[data-sort="${src.id}"]`);
  assert.equal(await page.getAttribute(`section.role:not([hidden]) .head [aria-sort]`, "aria-sort"), "ascending");
}));

test("published changes and the effect of one list stay in the open spec drawer", { skip },
  using({ viewport: PHONE, touch: true }, async ({ page, problems }) => {
    const changed = P.specs.filter(s => s.moved?.consensus && s.moved.consensus.from !== s.moved.consensus.to);
    const r = changed[0] ?? P.specs.find(s => s.consensus);
    assert.equal(await page.locator(".grade-context").count(), 0);
    if (changed.length) {
      const day = date => new Date(date).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
      const summary = page.locator("#changesbox .sum-short"), { from, to } = changed[0].moved.consensus;
      const shared = P.specs.some(s => s !== changed[0] && s.class === changed[0].class && s.spec === changed[0].spec);
      assert.equal(await summary.innerText(), changed.length === 1 && from && to
        ? `${day(P.changes.to)} · ${changed[0].spec} ${changed[0].class}${shared ? " · " + changed[0].role : ""} ${from} → ${to}`
        : `${P.changes.from ? day(P.changes.from) + " → " : ""}${day(P.changes.to)} · ${changed.length} grade${changed.length === 1 ? "" : "s"}`,
        "the closed line says when the grades moved, not only when the lists were read");
    }
    if (P.changes && P.hotfixes.days.length) for (const width of [320, 360, 390, 430]) {
      await page.setViewportSize({ width, height: PHONE.height });
      const strips = await page.locator(".changes > summary").evaluateAll(els => els.map(el => el.getBoundingClientRect()).map(b => [Math.round(b.top), Math.round(b.height)]));
      assert.equal(new Set(strips.map(([top]) => top)).size, 1, `${width}px: What changed and Hotfixes share one line`);
      assert.ok(strips.every(([, height]) => height <= 44), `${width}px: ${JSON.stringify(strips)}`);
    }
    await page.setViewportSize(PHONE);
    await page.locator(`[data-open="${r.id}"]`).press("Enter");
    const drawer = page.locator(`#d-${r.id}`);
    assert.ok((await drawer.locator("[data-grade-check]").innerText()).includes(r.consensus.check));
    assert.equal(await drawer.getByRole("link", { name: /See grades by outlet/ }).getAttribute("href"), r.sharePath + "#h-ratings");
    if (r.moved?.reason) {
      const note = await drawer.locator("[data-grade-change]").innerText();
      assert.ok(note.includes(r.moved.reason));
      if (r.moved.consensus) assert.match(note, /Change in unrounded average [−+]\d/);
      if (changed.length) assert.ok(note.includes(`${r.moved.consensus.from} → ${r.moved.consensus.to}`));
    }
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), PHONE.width);
    assert.deepEqual(problems, []);
  }));

/* The names take 166 to 240px beside the Hotfixes fold, so the longest three stand for all of them. */
test("the closed news line names the one grade that moved where it fits, and counts several", { skip }, async () => {
  const moved = (p, ids) => {
    for (const s of p.specs) s.moved = ids.includes(s.id) ? { rank: null, sources: { [p.sources[0].id]: { from: "B", to: "A", dir: "up" } }, consensus: { from: "B+", fromScore: 57, to: "A+", toScore: 82, delta: 25, dir: "up" } } : null;
    /* Another spec's score moved further inside its grade. It is no moved grade, and never the one to name. */
    p.specs.find(s => !ids.includes(s.id)).moved = { rank: null, sources: {}, consensus: { from: "A", fromScore: 69, to: "A", toScore: 81, delta: 30, dir: "up" } };
    p.changes = { from: "2026-12-23", to: "2026-12-24", consensus: ids.length + 1, letters: ids.length + 1, of: 84, joined: [] };
    return p;
  };
  const names = { "shaman-enhancement-dps": "Enhancement Shaman", "hunter-marksmanship-dps": "Marksmanship Hunter", "druid-feral-tank": "Feral Druid · Tank" };
  for (const id of Object.keys(names)) PAGES["/one-" + id] = pageOf(moved(structuredClone(P), [id]));
  PAGES["/one-several"] = pageOf(moved(structuredClone(P), Object.keys(names)));
  await Promise.all([...Object.keys(names), "several"].map(id => using({ path: "one-" + id, touch: true }, async ({ page }) => {
    for (const width of [320, 374, 375, 390, 430, 760, 859, 860, 1440]) {
      await page.setViewportSize({ width, height: 812 });
      const text = await page.locator("#changesbox .sum-short").innerText();
      assert.equal(text, id === "several" ? "Dec 23 → Dec 24 · 3 grades" : width < 375 || (width >= 760 && width < 860) ? "Dec 23 → Dec 24 · 1 grade" : `Dec 24 · ${names[id]} B+ → A+`, `${id} at ${width}px`);
      const folds = await page.locator(".changes > summary").evaluateAll(els => els.map(el => el.getBoundingClientRect()).map(b => [Math.round(b.top), Math.round(b.height)]));
      assert.ok(folds.every(([top, height]) => top === folds[0][0] && height <= 44), `${id} at ${width}px: ${JSON.stringify(folds)}`);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
    }
  })()));
});

test("ranking trends and the drawer share dated, keyboard-accessible outlet history", { skip },
  using({}, async ({ page, problems }) => {
    // The page carries the last eight weeks, so in time no outlet joins inside them.
    const shown = role => P.trends[role].filter(d => d.date >= pageStart(P.trends[role].at(-1).date, HISTORY_DAYS));
    const r = P.specs.find(s => s.hotfixes.length && shown(s.role).some(d => d.added.length && d.rows[s.id].changes)) ?? P.specs.find(s => s.hotfixes.length);
    assert.ok(r);
    const dates = shown(r.role);
    const timeline = page.locator(`#trends [data-history="${r.id}"]`);
    await page.locator("#trends > summary").press("Enter");
    await timeline.waitFor(); // the browser says the fold opened in its own time, and only then is the list drawn
    const said = Object.fromEntries(await page.locator("#trends [data-history]").evaluateAll(els => els.map(el => [el.dataset.history, el.querySelector("summary b").textContent])));
    for (const s of P.specs) {
      const [from, to] = [shown(s.role)[0], shown(s.role).at(-1)].map(d => d.rows[s.id]?.mean ?? null);
      const word = from == null || to == null ? /^No comparison$/ : to > from ? /^Average \+/ : to < from ? /^Average −/ : /^Average unchanged$/;
      assert.match(said[s.id], word, `${s.id}: ${from} to ${to}`);
    }
    await timeline.locator("summary").press("Space");
    await timeline.locator("time").first().waitFor();
    assert.deepEqual(await timeline.locator("time").evaluateAll(nodes => nodes.map(t => t.dateTime)), dates.map(d => d.date).reverse());
    for (const d of dates) {
      const line = await timeline.locator(`li:has(time[datetime="${d.date}"])`).innerText();
      const p = d.rows[r.id];
      if (p.score != null) assert.ok(line.includes(`#${p.rank} · ${p.tier} ${p.score}`));
      for (const source of d.added.filter(id => p.changes?.[id])) {
        assert.ok(line.includes(P.sources.find(s => s.id === source).name + " joined at " + p.changes[source][1]));
      }
    }
    for (const width of [320, 375, 690, 1440]) {
      await page.setViewportSize({ width, height: 812 });
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
    }
    const body = await timeline.locator("ol").textContent();
    await page.locator("#trends > summary").press("Enter");
    await page.click(`[data-open="${r.id}"]`);
    const drawer = page.locator(`#d-${r.id} .history`);
    const summary = await drawer.locator("summary").innerText();
    for (const item of [dates[0], dates.at(-1)]) {
      assert.ok(summary.includes(new Date(item.date).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" })));
    }
    assert.match(summary, /Average|No comparison/);
    await drawer.locator("summary").press("Enter");
    assert.equal(await drawer.locator("ol").textContent(), body);
    assert.deepEqual(problems, []);
  }));

test("what changed lists every moved letter the payload carries, and the rows mark them", { skip: skip || (P.changes ? false : "no read on file has changed a letter") }, using({}, async ({ page }) => {
  const moved = P.specs.reduce((n, s) => n + Object.keys(s.moved?.sources ?? {}).length, 0);
  /* A change where an outlet's list joined and no letter moved (Archon, 2026-12-12) is
     worded by the join; otherwise by the letters that moved. Either way the join is named. */
  const joined = [...new Set((P.changes.joined ?? []).map(j => P.sources.find(s => s.id === j.source)?.name ?? j.source))];
  const summary = await page.textContent("#changesbox > summary");
  if (!P.changes.letters && joined.length) assert.match(summary, new RegExp(`joined, moving ${P.changes.consensus} consensus score`));
  else assert.match(summary, new RegExp(`${P.changes.letters} of ${P.changes.of} outlet letters moved`));
  for (const name of joined) assert.ok(summary.includes(`${name} joined`), `${name}: the join is named`);
  assert.equal(await page.evaluate(() => document.getElementById("changesbox").open), false, "folded until asked for");
  await page.click("#changesbox > summary");
  for (const name of joined) assert.ok((await page.textContent("#changesbox .mvr-note")).includes(`${name}'s`), `${name}: the note says which lists joined`);
  assert.equal(await page.locator("#changesbox .mvr-cols > div:last-child .mvr").count(), moved);
  assert.equal(await page.locator(".row .tcol .mv:not(:empty)").count(), moved);
  const consensusMoves = P.specs.filter(s => s.moved?.consensus).length;
  assert.match(await page.innerText("#changesbox .mvr-note"), /unrounded averages/);
  const deltas = await page.locator("#changesbox .mvr-cols > div:first-child .mvr-d").allInnerTexts();
  assert.equal(deltas.length, consensusMoves);
  for (const delta of deltas) assert.match(delta, /^Average [−+]\d/);
  assert.equal(await page.locator(".row .conscell .mv:not(:empty)").count(), consensusMoves);
  assert.equal(await page.locator(".row .nscore").count(), P.specs.filter(s => s.moved?.consensus && s.moved.consensus.from === s.moved.consensus.to).length);
}));

/* 2026-12-23: two scores had moved inside one grade, and a screen reader heard "B+ up from B+". */
test("a score that moved without its grade gives both scores and the date, in its label and in the notes at every width", { skip }, async () => {
  const p = structuredClone(P), [rose, fell, barely, graded] = p.specs;
  const move = (s, m) => { s.moved = { sources: {}, rank: null, consensus: { from: s.consensus.tier, to: s.consensus.tier, ...m } }; };
  for (const s of p.specs) s.moved = null;
  move(rose, { fromScore: 57, toScore: 63, delta: 6.25, dir: "up" });
  move(fell, { fromScore: 63, toScore: 57, delta: -6.25, dir: "down" });
  move(barely, { fromScore: 57, toScore: 57, delta: 0.3125, dir: "up" }); // two averages that round to one score
  const before = graded.consensus.tier === "S" ? "A" : "S";
  move(graded, { from: before, fromScore: 80, toScore: 55, delta: -25, dir: "down" });
  p.changes = { from: "2026-12-01", to: "2026-12-02", consensus: 4, letters: 0, of: 3, joined: [] };
  PAGES["/scores"] = pageOf(p);
  const expected = [
    ["unchanged, score up from 57 to 63 on Dec 2", "▲ Score 57→63, Dec 2"],
    ["unchanged, score down from 63 to 57 on Dec 2", "▼ Score 63→57, Dec 2"],
    ["unchanged, average up 0.3 on Dec 2", "▲ Average +0.3, Dec 2"],
    [`down from ${before}`, null]
  ];
  for (const width of [1440, 1019, 860, 859, 320]) await using({ path: "scores", viewport: { width, height: 900 }, touch: width < 860 }, async ({ page, problems }) => {
    const seen = await page.evaluate(ids => ids.map(id => {
      const row = document.querySelector(`.row[data-id="${id}"]`), note = row.querySelector(".nscore");
      return [row.querySelector(".conscell .mv .vh").textContent, note?.checkVisibility() ? note.innerText.replace(/\s+/g, " ") : null];
    }), [rose, fell, barely, graded].map(s => s.id));
    assert.deepEqual(seen, expected, `at ${width}px`);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `no sideways scroll at ${width}px`);
    assert.deepEqual(problems, []);
  })();
});

const bugged = P.specs.find(s => s.bugs.some(b => b.status === "open"));
/* /twins moves only the specs that share a name with another role (Feral Druid), which the
   day's own changes may leave out. */
const TWINS = structuredClone(P);
for (const s of TWINS.specs) s.moved = TWINS.specs.some(o => o !== s && o.spec === s.spec && o.class === s.class)
  ? { sources: {}, rank: null, consensus: { from: "B", fromScore: 50, to: "A", toScore: 75, delta: 25, dir: "up" } } : null;
TWINS.changes = { from: "2026-12-01", to: "2026-12-02", consensus: 2, letters: 2, of: 3, joined: [] };
PAGES["/twins"] = pageOf(TWINS);
test("each fold on the page is a section heading, no heading level is skipped, and every change links to its spec's own page", { skip }, async () => {
  for (const [path, shown] of [["", P], ["twins", TWINS]]) await using({ path }, async ({ page, problems }) => {
    const names = ["Trends", "How to read it", ...(shown.changes ? ["What changed"] : []), ...(shown.hotfixes.days.length ? ["Hotfixes"] : [])];
    assert.deepEqual((await page.locator("summary > h2").allTextContents()).sort(), [...names].sort());
    for (const name of names) {
      const heading = page.locator("summary").getByRole("heading", { name, level: 2, exact: true });
      assert.equal(await heading.count(), 1, `${name} is announced as a heading`);
      await heading.click();
    }
    await page.locator("#trends h3").first().waitFor();
    const levels = await page.locator("h1, h2, h3, h4").evaluateAll(hs => hs.map(h => [+h.tagName[1], h.textContent]));
    assert.equal(levels[0][0], 1);
    levels.forEach(([level, text], i) => assert.ok(i === 0 || level <= levels[i - 1][0] + 1, `${text} (h${level}) follows h${levels[i - 1]?.[0]}`));
    if (!shown.changes) return;
    const rows = await page.locator("#changesbox .mvr-n:has(i)").evaluateAll(ns => ns.map(n => {
      const a = n.querySelector("a");
      return { name: a?.getAttribute("aria-label") ?? a?.textContent, role: n.querySelector("i").textContent, href: a?.getAttribute("href"), tall: a?.getBoundingClientRect().height };
    }));
    assert.ok(rows.length > 0);
    for (const row of rows) {
      const [spec, shared] = row.name?.split(" · ") ?? [];
      const same = P.specs.filter(s => `${s.spec} ${s.class}` === spec), id = same.find(s => s.role === row.role)?.id;
      assert.equal(row.href, SPEC_PLAN.find(p => p.spec.id === id)?.name, `${row.name} (${row.role}) leads to its own page`);
      assert.equal(shared, same.length > 1 ? row.role : undefined, "a name two roles share also says which one");
      assert.ok(row.tall >= 24, `${row.name}: a ${row.tall}px link`);
    }
    if (path) assert.deepEqual(rows.map(r => r.name).sort(), ["Feral Druid · DPS", "Feral Druid · Tank"]);
    assert.deepEqual(problems, []);
  })();
});

test("the BUG mark counts the open bugs and opens the row on that list", { skip: skip || (bugged ? false : "no open bug on file") }, using({}, async ({ page }) => {
  const open = bugged.bugs.filter(b => b.status === "open").length;
  const badge = page.locator(`button[data-bugs="${bugged.id}"]`);
  assert.equal(await badge.textContent(), open > 1 ? `BUG·${open}` : "BUG");
  await badge.click();
  assert.equal(await page.evaluate(() => document.activeElement?.textContent), "Known bugs");
  assert.equal(await page.locator(`#d-${bugged.id} li.bug`).count(), bugged.bugs.length);
  assert.equal(await page.getAttribute(`button[data-open="${bugged.id}"]`, "aria-expanded"), "true");
  await page.click(`button[data-open="${bugged.id}"]`);
  assert.equal(await page.locator(`#d-${bugged.id}`).count(), 0);
}));

/* The heading alone used to come into view, with the report itself still below the screen. */
test("on a phone a tap on BUG brings the bug itself into view, wherever its row sits", { skip: skip || (bugged ? false : "no open bug on file") }, async () => {
  const ids = P.specs.filter(s => s.bugs.some(b => b.status === "open")).map(s => s.id);
  await Promise.all([0.5, 0.9].map(async place => {
    const { ctx, page } = await open({ viewport: PHONE, touch: true });
    try {
      for (const id of ids) {
        const badge = page.locator(`button[data-bugs="${id}"]`);
        await badge.evaluate((el, place) => scrollBy(0, el.getBoundingClientRect().top - innerHeight * place), place);
        await badge.tap();
        const seen = await page.locator(`#d-${id} .d-sec:has(.bugs-h) li.bug.open`).first().evaluate(el => {
          const title = el.querySelector("b").getBoundingClientRect(), under = document.elementFromPoint(title.left + 4, title.top + 4);
          return { top: title.top, bottom: title.bottom, height: innerHeight, clear: el.contains(under) };
        });
        assert.ok(seen.top >= 0 && seen.bottom <= seen.height && seen.clear, `${id} from ${place}: ${JSON.stringify(seen)}`);
        assert.ok(await page.locator(`#d-${id} .bugs-h`).evaluate(el => el === document.activeElement), "the keyboard is on the heading");
        await page.locator(`button[data-open="${id}"]`).tap();
      }
    } finally { await ctx.close(); }
  }));
});

test("open bugs say how far they were checked against Blizzard's hotfixes, and name a day not checked yet", { skip: skip || (bugged ? false : "no open bug on file") }, async () => {
  const noteOn = async path => {
    const o = await open({ path });
    try {
      await o.page.click(`button[data-bugs="${bugged.id}"]`);
      const sec = o.page.locator(`#d-${bugged.id} .d-sec`).filter({ has: o.page.locator(".bugs-h") });
      const note = sec.locator(".bug-check");
      const footer = await o.page.evaluate(() => {
        const h = [...document.querySelectorAll("footer h2")].find(x => x.textContent === "Class Discords");
        return h ? h.nextElementSibling.innerText : "";
      });
      return { n: await note.count(), text: (await note.count()) ? await note.innerText() : null, pending: (await note.count()) ? await note.evaluate(el => el.classList.contains("pending")) : false, footer };
    } finally { await o.ctx.close(); }
  };
  const late = await noteOn("bugcheck");
  assert.deepEqual(BUGCHECK.discord.hotfixesPending, ["2026-12-06", "2026-12-04"]);
  assert.equal(late.pending, true);
  assert.match(late.text, /Not yet checked against Blizzard's Dec 4 to Dec 6 hotfixes\./);
  assert.match(late.text, /through Dec 1,/);
  assert.match(late.footer, /Open bugs were last compared with Blizzard's hotfix notes through Dec 1, 2026/);
  const revised = await noteOn("edited");
  assert.equal(revised.pending, true);
  assert.match(revised.text, /Dec 6 need review/);
  const page = PAGES["/edited-pages/" + SPEC_PLAN.find(x => x.spec.id === bugged.id).name];
  assert.match(page, /Hotfix notes for <time[^>]*>Dec 6, 2026<\/time> need another look/, "the spec page says the same");
  const done = await noteOn("bugchecked");
  assert.equal(done.pending, false);
  assert.match(done.text, /^Compared with Blizzard's hotfix notes through Dec 6: /);
  const none = await noteOn("nobugcheck");
  assert.equal(none.n, 0, "with no check on file the page claims nothing");
  assert.doesNotMatch(none.footer, /hotfix notes through/);
});

test("with no hotfix on file: no strip, and a row with nothing to show has no way to open", { skip }, using({ path: "bare" }, async ({ page, problems }) => {
  const plain = BARE.specs.filter(s => !s.bugs.length && !s.notes.length);
  const rich = BARE.specs.filter(s => s.bugs.length || s.notes.length);
  assert.ok(plain.length > 0, "the committed Discord lane leaves some specs with nothing");
  assert.equal(await page.locator("#hotfixbox").count(), 0);
  assert.equal(await page.locator("button[data-open]").count(), rich.length);
  for (const s of plain.slice(0, 3)) {
    await page.click(`.row[data-id="${s.id}"] .clscell`);
    assert.equal(await page.locator(".drawer").count(), 0);
  }
  assert.deepEqual(problems, []);
}));

const HF = P.hotfixes;
test("the hotfix strip: folded, names the newest day, and opens to every day and scope on file", { skip: skip || (HF.days.length ? false : "no hotfix day on file") }, using({}, async ({ page }) => {
  const box = page.locator("#hotfixbox");
  assert.equal(await box.evaluate(d => d.open), false, "folded until asked for");
  const newest = HF.days[0];
  for (const cls of new Set(newest.scopes.map(s => s.class))) assert.ok((await box.locator("summary").textContent()).includes(cls), `the summary names ${cls}`);
  await box.locator("summary").click();
  assert.equal(await box.locator(".hf-day").count(), HF.days.length);
  assert.equal(await box.locator(".hf-scopes > li").count(), HF.days.reduce((n, d) => n + d.scopes.length, 0));
  assert.deepEqual(await box.locator(".hf-scopes .hf-who").allTextContents(), HF.days.flatMap(d => d.scopes).map(s => s.who + (s.everySpec ? " every spec" : "")),
    "each scope names whose play it changes, and only a class line with no reach says every spec");
  assert.deepEqual(await box.locator(".hf-day .hf-note").allTextContents(), HF.days.filter(d => d.note).map(d => d.note), "a day's note is shown where one was written");
  assert.deepEqual(await box.locator(".hf-day h3 a").evaluateAll(as => as.map(a => a.href)), HF.days.map(d => d.url), "each day links to its own post");
  const forum = HF.url.replace(/\d+$/, "");
  assert.ok((await box.locator("a").evaluateAll(as => as.map(a => a.href))).every(h => h.startsWith(forum)), "every link goes to Blizzard's forum");
  assert.equal((await box.locator(".mvr-note").innerText()).includes("from its hotfix thread and separate tuning posts."), !!HF.separate, "it says where the days come from");
  const summarised = HF.days.flatMap(d => d.scopes).filter(s => s.summary).length;
  assert.equal(await box.locator(".hf-scopes .hfdir:not(.none)").count(), summarised, "a label only where a summary was written");
  for (const width of [760, 860, 1024, 1440]) {
    await page.setViewportSize({ width, height: 800 });
    assert.ok(await box.locator(".hf-scopes .hfdir").evaluateAll(labels => labels.every(el =>
      el.scrollWidth <= el.clientWidth + 1 && el.getBoundingClientRect().right <= el.nextElementSibling.getBoundingClientRect().left)),
      `hotfix directions cannot cover the summary at ${width}`);
  }
}));

test("creator takes: a count in the row, a cited list in the drawer, the creators in the footer, and nothing when none is on file", { skip }, async () => {
  const withTakes = TAKES.specs.filter(s => s.takes.length);
  const a = await open({ path: "takes" });
  try {
    const { page, problems } = a;
    assert.equal(await page.locator(".row .takemark").count(), withTakes.length);
    const r = withTakes.find(s => s.takes.length > 1);
    assert.equal(await page.locator(`.row[data-id="${r.id}"] .takemark`).textContent(), `${r.takes.length} takes`);
    await page.click(`button[data-open="${r.id}"]`);
    const drawer = page.locator(`#d-${r.id}`);
    assert.equal(await drawer.locator(".takes-h").textContent(), "Creator takes");
    assert.deepEqual(await drawer.locator("li.take > p").allTextContents(), r.takes.map(t => t.text), "newest first, superseded left out");
    assert.deepEqual(await drawer.locator("li.take a").evaluateAll(as => as.map(x => [x.getAttribute("href"), x.rel])), r.takes.map(t => [t.url, "noopener noreferrer"]));
    const by = await drawer.locator("li.take .by").first().textContent();
    assert.ok(by.includes(r.takes[0].who) && by.includes(r.takes[0].credential), "who said it and why they are tracked");
    assert.ok(by.includes("whole class"), "the class-wide opinion is labelled");
    assert.ok((await drawer.locator("li.take .by").last().textContent()).includes("this spec"));
    assert.ok((await drawer.locator("li.take a").first().getAttribute("aria-label")).includes(r.takes[0].who));
    assert.match(await drawer.locator(".take-scope").textContent(), /no weight in the consensus/);
    if (TAKES.raids && r.takes[0].date < TAKES.raids.unlock) {
      assert.match(await drawer.locator("li.take").first().innerText(), /Published before raid unlock/);
    }
    const foot = await page.locator("#sources").textContent();
    for (const c of TAKES.creators.creators) assert.ok(foot.includes(c.name) && foot.includes(c.credential), `the footer names ${c.name}`);
    assert.deepEqual(problems, []);
  } finally { await a.ctx.close(); }
  const b = await open({ path: "bare" });
  try {
    assert.equal(await b.page.locator(".takemark, .takes-h").count(), 0);
    assert.ok(!(await b.page.locator("#sources").textContent()).includes("Creator takes"), "nobody tracked: the footer says nothing about creators");
  } finally { await b.ctx.close(); }
  /* The committed page: everyone tracked is named with their credential, and while no take
     is on file the footer says so instead of implying there are some. */
  const c = await open({});
  try {
    const foot = await c.page.locator("#sources").textContent();
    for (const who of P.creators.creators) assert.ok(foot.includes(who.name) && foot.includes(who.credential), `the footer names ${who.name}`);
    const live = P.specs.some(s => s.takes.length);
    assert.equal(await c.page.locator(".row .takemark").count(), P.specs.filter(s => s.takes.length).length);
    if (P.creators.creators.length) assert.equal(foot.includes("No take is on file yet"), !live);
  } finally { await c.ctx.close(); }
});

test("log numbers: a DPS or healer drawer shows the payload's rows, a tank's shows none, and the footer links each raid's pages", { skip }, async () => {
  const a = await open({ path: "logs" });
  try {
    const { page, problems } = a;
    assert.ok((await page.locator("#howto-in").textContent()).includes("Archon's own list is built from the same Hyjal Summit logs."));
    for (const role of ["DPS", "Healer"]) {
      const r = LOGS.specs.find(s => s.role === role && s.logs.length);
      await page.click(`button[data-open="${r.id}"]`);
      const drawer = page.locator(`#d-${r.id}`);
      assert.equal(await drawer.locator(".logs-h").textContent(), "Warcraft Logs");
      const rows = await drawer.locator("table.logs tbody tr").evaluateAll(trs => trs.map(tr => ({
        raid: tr.dataset.wclRaid, href: tr.querySelector("a").getAttribute("href"),
        score: tr.querySelector('[data-log="score"]').textContent, parses: tr.querySelector('[data-log="parses"]').textContent,
        rank: tr.querySelector('[data-log="rank"]').textContent
      })));
      assert.deepEqual(rows, r.logs.map(e => ({
        raid: e.raid, href: e.url, score: e.score === null ? "—" : e.score.toFixed(2),
        parses: e.parses.toLocaleString("en-US"), rank: e.rank === null ? "—" : `${e.rank} of ${e.of}`
      })), `${r.id}: the drawer's log rows`);
      assert.ok((await drawer.locator(".logs-note").textContent()).includes(`${LOGS.logs.measures[role]} score`), `${r.id}: says what it is scored on`);
    }
    const tank = LOGS.specs.find(s => s.role === "Tank" && s.hotfixes.length);
    if (tank) {
      await page.click(`button[data-open="${tank.id}"]`);
      assert.equal(await page.locator(`#d-${tank.id} .logs-h`).count(), 0, "a tank's drawer has no log numbers");
    }
    const links = await page.locator("#sources ul.notlisted a").evaluateAll(as => as.map(x => x.getAttribute("href")));
    for (const raid of LOGS.logs.raids) for (const l of raid.links) assert.ok(links.includes(l.url), `the footer links ${raid.name}'s ${l.role} page`);
    assert.deepEqual(problems, []);
  } finally { await a.ctx.close(); }
  const b = await open({ path: "bare" });
  try {
    assert.equal(await b.page.locator(".logs-h, table.logs").count(), 0);
    assert.ok(!(await b.page.locator("#sources h2").allTextContents()).includes("Warcraft Logs"), "no log file: the footer says nothing about it");
  } finally { await b.ctx.close(); }
});

const tuned = P.specs.find(s => s.hotfixNewer);
test("Archon: an opened drawer ends with the spec's own build page, across both columns, labelled as no tier list", { skip }, using({}, async ({ page, problems }) => {
  const opens = s => !!(s.notes.length || s.bugs.length || s.hotfixes.length || s.takes.length || s.logs.length);
  const picks = [P.specs.find(s => s.role === "DPS" && opens(s)), P.specs.find(s => s.id === "druid-feral-tank" && opens(s))].filter(Boolean);
  assert.ok(picks.length, "a row on file opens");
  for (const r of picks) {
    await page.click(`button[data-open="${r.id}"]`);
    const line = page.locator(`#d-${r.id} .d-ext[data-archon]`);
    assert.equal(await line.count(), 1, `${r.id}: one Archon line`);
    assert.deepEqual(await line.locator("a").evaluate(a => [a.getAttribute("href"), a.rel]), [r.archon, "noopener noreferrer"], `${r.id}: its own page`);
    assert.ok((await line.textContent()).includes("not Archon's tier list"), `${r.id}: says it is not the tier list`);
    assert.equal(await page.locator(`#d-${r.id} .drawer-in > :last-child`).getAttribute("data-archon"), "", `${r.id}: last in the drawer`);
  }
  assert.deepEqual(problems, []);
}));

test("a spec changed after a list was dated says so in its row, and its drawer lists its hotfixes", { skip: skip || (tuned ? false : "no hotfix is newer than a list") }, using({}, async ({ page }) => {
  const row = page.locator(`.row[data-id="${tuned.id}"]`);
  assert.equal(await row.locator(".notecell .nhot").count(), 1);
  assert.equal(await page.locator(".row .notecell .nhot").count(), P.specs.filter(s => s.hotfixNewer).length);
  await page.click(`button[data-open="${tuned.id}"]`);
  const drawer = page.locator(`#d-${tuned.id}`);
  assert.equal(await drawer.locator(".hf-h").textContent(), "Hotfixes");
  assert.equal(await drawer.locator("li.hf").count(), tuned.hotfixes.length);
  for (const id of tuned.hotfixNewer.sources) {
    assert.ok((await drawer.locator(".hf-newer").textContent()).includes(P.sources.find(s => s.id === id).name), `the drawer names ${id} as dated before the change`);
  }
  const folded = Math.max(0, tuned.hotfixes.length - 3);
  assert.equal(await drawer.locator(".hf-more li.hf").count(), folded, "all but the newest three sit behind a fold");
}));

/* Two Blizzard posts on one day: a bug fix in the thread, and tuning in a post of its own. An older
   tuning reaches the first class, and only the first outlet's pages are dated before either. */
const TWO_POSTS = (() => {
  const d = structuredClone(data), x = d.specs.find(s => s.role === "DPS"), y = d.specs.find(s => s.role === "DPS" && s.class !== x.class);
  const day = (date, post, s, direction, note, more) => ({ date, post, ...more, version: 1, general: 0, note, scopes: [{ class: s.class, lines: 1, summary: "A made-up change.", direction, summaryVersion: 1 }] });
  d.hotfixes.days = [day("2026-12-12", 9, x, "fix", "About the fix."), day("2026-12-12", 1, y, "down", "About the tuning.", { topic: 5 }), day("2026-12-08", 8, x, "up", "About the older tuning.")];
  d.sources.sources.forEach((o, i) => { for (const p of o.pages) p.pageDate = i ? "2026-12-12" : "2026-12-07"; });
  for (const s of [x, y]) for (const id in s.ratings) s.ratings[id] = "A";
  d.creators = creatorFixture(d.specs);
  d.creators.takes = [x, y].map((s, i) => ({ ...d.creators.takes[0], id: "take-" + i, creator: "test-general", spec: s.id, date: "2026-12-10", supersededBy: undefined }));
  return { x, y, first: d.sources.sources[0].name, payload: JSON.parse(JSON.stringify(buildPayload(d))) };
})();
PAGES["/twoposts"] = pageOf(TWO_POSTS.payload);
test("two Blizzard posts on one day: both are named, each spec gets its own post's note, and a bug fix dates no list and no take", { skip }, using({ path: "twoposts" }, async ({ page, problems }) => {
  const { x, y, first } = TWO_POSTS;
  assert.equal(await page.locator("#hotfixbox .sum-long").textContent(), `Newest Dec 12, 2026: ${x.class} and ${y.class}.`);
  for (const [s, day, note, later] of [[x, "Dec 8", "About the older tuning.", []], [y, "Dec 12", "About the tuning.", ["Later hotfix on Dec 12, 2026"]]]) {
    await page.click(`button[data-open="${s.id}"]`);
    const drawer = page.locator(`#d-${s.id}`);
    assert.equal(await drawer.locator(".hf-newer").innerText(), `Hotfix ${day} after the page dates for ${first} (Dec 7).`);
    assert.deepEqual(await drawer.locator(".hf-context").allTextContents(), [note]);
    assert.deepEqual(await drawer.locator(".take .timing").allTextContents(), later);
  }
  assert.deepEqual(problems, []);
}));

/* Made-up days either side of the four-week window, and checks either side of the eight. */
const LATER = (() => {
  const d = structuredClone(data), at = days => new Date(Date.parse("2027-03-01") - days * 864e5).toISOString().slice(0, 10);
  const cls = d.specs[0].class, read = d.reads.filter(r => r.pages?.length).sort((a, b) => a.readOn.localeCompare(b.readOn)).at(-1);
  d.hotfixes.days = [0, 20, 40, 50, 60].map((days, i) => ({ date: at(days), post: 90 - i, version: 1, general: 0,
    scopes: [{ class: cls, lines: 1, summary: `Change ${i}.`, direction: "up", summaryVersion: 1 }] }));
  d.reads = [80, 57, 56, 1, 0].map(days => ({ ...read, readOn: at(days) }));
  for (const pg of d.sources.sources.flatMap(s => s.pages)) pg.pageDate = "2027-03-01";
  return { spec: d.specs[0].id, first: at(56), payload: JSON.parse(JSON.stringify(buildPayload(d))) };
})();
PAGES["/later"] = pageOf(LATER.payload);
test("what the page leaves out for its age is counted, with a link to Blizzard's thread, and old checks are not called the first", { skip }, using({ path: "later" }, async ({ page, problems }) => {
  const strip = page.locator("#hotfixbox");
  await strip.locator("summary").click();
  assert.equal(await strip.locator(".hf-day").count(), 2);
  assert.match(await strip.locator(".mvr-note").innerText(), /^Blizzard's class hotfixes of the last 28 days, newest first/);
  assert.equal(await strip.locator(".hf-older").innerText(), "3 older days are in Blizzard's hotfix thread.");
  await page.click(`button[data-open="${LATER.spec}"]`);
  const drawer = page.locator(`#d-${LATER.spec}`);
  assert.equal(await drawer.locator("li.hf").count(), 2);
  assert.equal(await drawer.locator(".hf-older").innerText(), "3 older hotfixes are in Blizzard's hotfix thread.");
  for (const box of [strip, drawer]) assert.equal(await box.locator(".hf-older a").getAttribute("href"), P.hotfixes.url);
  const history = drawer.locator(".history");
  await history.locator("summary").click();
  await history.locator("time").first().waitFor();
  assert.deepEqual(await history.locator("time").evaluateAll(nodes => nodes.map(t => t.dateTime)), ["2027-03-01", "2027-02-28", LATER.first]);
  assert.match(await history.innerText(), /Older checks are not shown\./);
  assert.doesNotMatch(await history.innerText(), /First read/);
  for (const width of [320, 1440]) {
    await page.setViewportSize({ width, height: 812 });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
  }
  assert.deepEqual(problems, []);
}));

/* ---------- the raid unlock ---------- */

const REVIEWED = (() => {
  const d = structuredClone(data);
  d.sources.raids = RAID_ON;
  for (const pg of d.sources.sources.flatMap(s => s.pages)) { Object.assign(pg, { listChanged: "2026-12-10", pageDate: "2026-12-12" }); delete pg.preRaidChange; delete pg.raidReviewed; }
  const outlet = d.sources.sources.find(s => s.id === "wowhead");
  Object.assign(outlet.pages.find(p => p.role === "Tank"), { listChanged: "2026-11-13", raidReviewed: "2026-12-11" });
  return { outlet: outlet.name, payload: JSON.parse(JSON.stringify(buildPayload(d))) };
})();
PAGES["/reviewed"] = pageOf(REVIEWED.payload);
test("a list its outlet reviewed after raids opened shows both dates and is not called pre-raid", { skip }, using({ path: "reviewed", hash: "#tank" }, async ({ page, problems }) => {
  assert.equal(REVIEWED.payload.raids.before, 0);
  const line = `${REVIEWED.outlet} last changed a letter Nov 13 and reviewed its list Dec 11, after raids opened.`;
  assert.ok((await page.locator("body").textContent()).includes(line), "the tank view says so");
  assert.ok((await page.locator("body").textContent()).includes("Nov 13, reviewed Dec 11"), "and so does the table of sources");
  assert.equal(await page.locator(".pretag").count(), 0);
  assert.deepEqual(problems, []);
}));

test("raid unlock: the line above the tables names the day and the count, How to read it links Blizzard, and the footer tags each earlier list", { skip }, using({ path: "raid" }, async ({ page, problems }) => {
  const note = await page.locator("#freshnote").innerText();
  assert.ok(note.includes(`Raid unlock Dec 9 · ${RAID.raids.before} of ${RAID.raids.of} lists pre-raid.`));
  assert.ok(!await page.locator("#publisher-key").isVisible());
  assert.ok(!note.includes("Lists last read"), "the raid note takes the read date's place here");
  assert.match(await page.locator("#toolstatus").innerText(), /lists read /, "the status line still gives the read date");
  await page.click(".howto > summary");
  const how = page.locator("#howto-in");
  assert.deepEqual(await how.locator(`a[href="${RAID_ON.url}"]`).evaluateAll(as => as.map(a => [a.textContent, a.rel])), [[RAID_ON.name, "noopener noreferrer"]]);
  const howText = await how.innerText();
  assert.match(howText, /unless the whole page predates raid unlock/);
  assert.ok(howText.includes(`${RAID.raids.before} of ${RAID.raids.of} lists`) && howText.includes("1 more does not say"), "the count, and the list that does not say");
  /* One tag per list whose letters last changed before the unlock: not the list changed
     that day, and not the one that does not say. */
  const tagged = await page.locator("footer table.pages tr").evaluateAll(rows => rows.filter(r => r.querySelector(".pretag")).length);
  assert.equal(tagged, RAID.raids.before);
  assert.equal(RAID.raids.before, RAID.raids.of - 2);
  assert.ok((await page.locator("footer").innerText()).includes(RAID_ON.name), "the footer says where the date was read");
  assert.deepEqual(problems, []);
}));

test("on a phone the read date, raid unlock, pre-raid count and publisher key are visible above the grid", { skip }, using({ path: "raid", viewport: PHONE, touch: true }, async ({ page }) => {
  const note = await page.locator("#freshnote").innerText();
  const day = new Date(RAID.latestSnapshot).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
  assert.ok(note.includes(day) && note.includes(`Raid unlock Dec 9 · ${RAID.raids.before} of ${RAID.raids.of} lists pre-raid.`), note);
  const key = page.locator("#publisher-key");
  assert.ok(await key.isVisible());
  const tags = await page.locator(".row").first().locator(".tcol .mtag").allTextContents();
  assert.deepEqual(await key.locator("span").allTextContents(), RAID.sources.map((s, i) => tags[i] + " " + s.name));
  for (const role of RAID.roles) {
    const line = page.locator(`#h-${role} + .role-dates`);
    const text = await line.innerText();
    for (const s of RAID.sources) {
      const p = s.pages.find(pg => pg.role === role);
      assert.equal(text.includes(s.name), Boolean(p && p.raid !== "after"), `${role}: only relevant lists`);
      if (p?.raid === "before") assert.match(text, /days? before the/);
      if (p?.raid === "unstated") assert.match(text, RAID.sources.filter(o => o.pages.find(pg => pg.role === role)?.raid === "unstated").length === 1 ? /doesn't say when it last/ : /don't say when they last/);
    }
    assert.ok(await line.isVisible(), `${role} dates are visible with no hover`);
  }
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.click(".howto > summary");
  assert.ok((await page.locator("#howto-in").innerText()).includes(`${RAID.raids.before} of ${RAID.raids.of} lists`));
}));

test("the pre-raid list switch recalculates grades, ranks and comparisons but copies the published grades", { skip },
  using({ path: "raid", hash: "#tank", viewport: PHONE, touch: true }, async ({ page, problems }) => {
    await fakeClipboard(page);
    const toggle = page.getByRole("checkbox", { name: "Exclude pre-raid lists" });
    await page.locator("#filterbtn").tap();
    const tankPages = RAID.sources.flatMap(s => s.pages.filter(p => p.role === "Tank"));
    assert.ok((await page.locator("#freshnote").innerText()).includes(`${tankPages.filter(p => p.raid === "before").length} of ${tankPages.length} lists pre-raid`));
    const rows = page.locator("section:not([hidden]) .row");
    const tank = RAID.specs.find(s => s.role === "Tank");
    const healer = RAID.specs.find(s => s.role === "Healer");
    const excluded = RAID.sources.find(s => s.pages.some(p => p.role === "Tank" && p.raid === "before"));
    const expected = RAID.withoutPreRaid[tank.id];
    const tankRow = page.locator(`[data-id="${tank.id}"]`);
    const original = await tankRow.locator(".conscell .ovnum").textContent();
    assert.equal(await toggle.isChecked(), false);
    await tankRow.locator("[data-cmp]").press("Enter");
    const published = await rows.allTextContents();
    assert.equal(await tankRow.locator(".nsplit").textContent(), "⚑ Wowhead S ↔ Mobalytics C".replace(" ", "\u00a0"), "the two lists furthest apart");
    const standing = s => s.consensus ? [s.consensus.tier, s.consensus.score, s.rank].join() : "", differ = RAID.specs.filter(s => s.role === "Tank" && standing(s) !== standing(RAID.withoutPreRaid[s.id])).length;
    assert.match(await page.locator("#h-Tank + .role-dates, #tables > .role-dates").first().innerText(), new RegExp(`would affect ${differ} spec`));
    await page.selectOption("#sortsel", excluded.id);
    await toggle.press("Space");
    assert.equal(await page.evaluate(() => document.activeElement.id), "exclude-outdated");
    assert.ok(await page.locator("#leaders").isHidden(), "it names the published leaders, which this table may not have on top");
    assert.equal(await page.locator("#filterbtn").textContent(), "Filters(1) in use");
    assert.equal(await page.locator("#sortsel").inputValue(), "consensus");
    assert.ok(await page.locator(`#sortsel option[value="${excluded.id}"]`).isDisabled());
    assert.ok((await page.locator("#scenario").innerText()).includes(excluded.name + " Tank (Dec 1)"));
    assert.equal(await tankRow.locator(".conscell .ovnum").textContent(), String(expected.consensus.score));
    assert.equal(await tankRow.locator(".conscell .tier").textContent(), expected.consensus.tier);
    const sole = tankRow.locator(".conscell .single-source");
    assert.equal(await sole.textContent(), "1 source · Wowhead");
    assert.equal(Number(await tankRow.locator(".rank").textContent()), expected.rank);
    assert.ok((await tankRow.locator(".published").innerText()).includes(original + "/100"));
    assert.equal(await rows.locator(".mv:not(:empty), .nsplit, .nscore").count(), 0);
    const button = tankRow.locator("[data-open]");
    await button.press("Enter");
    const drawer = page.locator(`#d-${tank.id}`);
    assert.ok((await drawer.locator("[data-grade-check]").innerText()).includes(expected.consensus.check));
    assert.equal(await drawer.locator("[data-score-note]").innerText(), expected.consensus.scoreNote);
    assert.equal(await drawer.locator("[data-grade-change]").count(), 0);
    await button.press("Enter");
    for (const width of [320, 375, 760, 860, 1024, 1440]) {
      await page.setViewportSize({ width, height: 812 });
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
      assert.ok(await tankRow.locator(".published").isVisible());
      assert.ok(await sole.isVisible());
      if (width === 375) {
        // The default Linux fallback needs more room for “Excluded” than the Windows one.
        for (const font of ["", "monospace"]) {
          await tankRow.evaluate((row, font) => row.style.setProperty("--body", font), font);
          const cells = await tankRow.locator(".conscell .ovnum, .tcol").evaluateAll(nodes => nodes.map(el => el.getBoundingClientRect().toJSON()));
          const tops = cells.map(cell => cell.top);
          assert.equal(cells.length, RAID.sources.length + 1);
          assert.ok(Math.max(...tops) - Math.min(...tops) < 6, "the source label leaves all four outlets on the grade line");
          assert.ok(cells.every((cell, i) => !i || cell.left >= cells[i - 1].right), "outlet columns do not overlap");
        }
        await tankRow.evaluate(row => row.style.removeProperty("--body"));
      }
    }
    await page.click('[data-role="Healer"]');
    assert.equal(await rows.locator(".conscell .tier.none").count(), await rows.count());
    assert.equal(await rows.locator(".single-source").count(), 0);
    assert.deepEqual(await rows.locator(".rank").allTextContents(), Array(await rows.count()).fill(""));
    await page.locator(`[data-cmp="${healer.id}"]`).press("Enter");
    await page.locator("#cmpgo").press("Enter");
    const comparison = page.locator(".cmp-table");
    assert.match(await comparison.innerText(), /Excluded/);
    assert.equal(await comparison.locator(".single-source").innerText(), "1 source · Wowhead");
    assert.equal(await comparison.locator("tr:has-text('Rank in role') td").last().textContent(), "—");
    assert.ok((await comparison.locator("tr:has-text('Consensus') td").first().innerText()).includes(String(expected.consensus.score)));
    assert.ok((await comparison.locator("tr:has-text('Published') td").first().innerText()).includes(original + "/100"));
    await page.getByRole("button", { name: "Copy for Discord" }).click();
    assert.ok((await page.evaluate(() => window.copied.at(-1))).includes(original + "/100"));
    assert.match(await page.evaluate(() => window.copied.at(-1)), /Published grades/);
    await page.keyboard.press("Escape");
    await page.click('[data-role="Tank"]');
    await toggle.press("Space");
    assert.deepEqual(await rows.allTextContents(), published);
    assert.ok(await page.locator("#scenario").isHidden());
    assert.ok(await page.locator("#leaders").isVisible());
    assert.deepEqual(problems, []);
  }));

test("Back from outlet grades restores the filtered votes and picks while a shared link opens published grades", { skip },
  using({ path: "raid", hash: "#tank", viewport: PHONE, touch: true }, async ({ page, problems }) => {
    const tanks = RAID.specs.filter(s => s.role === "Tank").slice(0, 2);
    const ids = tanks.map(s => s.id);
    const toggle = page.locator("#exclude-outdated");
    await page.locator("#filterbtn").tap();
    await toggle.press("Space");
    for (const id of ids) await page.locator(`[data-cmp="${id}"]`).press("Enter");
    await page.locator("#cmpgo").press("Enter");
    const votes = page.locator(".cmp-table tr:has-text('Consensus') td");
    const filtered = await votes.allTextContents();
    assert.match(filtered[0], /1 vote/);
    const excluded = await page.locator(".row .excluded").count();
    assert.ok(excluded > 0);
    assert.match(await page.locator(".cmp-context").innerText(), /Pre-raid lists excluded/);
    await votes.first().locator("a").press("Enter");
    await page.waitForURL("**/specs/*#h-ratings");
    await page.goBack();
    assert.equal(await toggle.isChecked(), true);
    assert.equal(await page.locator(".row .excluded").count(), excluded);
    assert.deepEqual(await page.locator("[data-uncmp]").evaluateAll(bs => bs.map(b => b.dataset.uncmp)), ids);
    assert.ok(await page.locator("#ov.open").isVisible());
    assert.deepEqual(await votes.allTextContents(), filtered);
    const shared = await page.locator("#ov [data-copy]").first().getAttribute("data-copy");
    assert.equal(shared, comparisonHash(ids));
    await page.goto(origin + "raid" + shared);
    await page.locator(".cmp-context").filter({ hasText: "Published grades" }).waitFor();
    assert.ok(!(await toggle.isChecked()));
    assert.match(await votes.first().innerText(), /3 votes/);
    assert.equal(await page.locator(".cmp-table .excluded").count(), 0);
    assert.ok((await page.locator(".cmp-table").innerText()).includes("Pre-raid"));
    assert.deepEqual(problems, []);
  }));

/* 2026-12-23: a browser that rebuilds the page on Back (Playwright always does) used to drop
   everything here but the picks. A link saves the view at once; a typed address relies on the
   save shortly after the last change. */
const viewOf = page => page.evaluate(() => ({
  hash: location.hash, find: document.querySelector("#search").value, starOnly: document.querySelector("#staronly").checked,
  group: document.querySelector("#groupseg [aria-pressed=true]").dataset.g, sort: document.querySelector("#sortsel").value,
  order: document.querySelector("[aria-sort]")?.getAttribute("aria-sort") ?? null,
  rows: [...document.querySelectorAll("#tables section:not([hidden]) .row")].map(r => r.dataset.id),
  drawers: [...document.querySelectorAll("#tables .drawer")].map(d => d.id), folds: [...document.querySelectorAll("details[open]")].map(d => d.id),
  drawn: [...document.querySelectorAll("details.history[open]")].every(d => d.querySelector("li")), top: Math.round(scrollY)
}));
const cls = P.specs.find(s => s.role === "DPS" && P.specs.filter(x => x.class === s.class && (x.bugs.length || x.notes.length || x.hotfixes.length)).length > 1).class;
const busyView = async page => {
  await page.fill("#search", cls);
  await page.click('#groupseg [data-g="class"]');
  await page.selectOption("#sortsel", P.sources[0].id);
  await page.locator(`#tables section:not([hidden]) button[data-sort="${P.sources[0].id}"]`).first().click();
  await page.locator("#tables button[data-open]").last().click();
  await page.locator(".drawer details.history > summary").click();
  await page.locator(".drawer details.history li").first().waitFor();
};
test("Back returns the search, grouping, sort, open rows, folds and place, from a link or a typed address", { skip }, async () => {
  const leave = {
    "a ranking link": async page => { await page.locator("#tables .ranking-link").last().click(); await page.waitForURL("**/specs/*.html"); },
    "a typed address": async page => { await page.waitForTimeout(600); await page.goto(origin + "roles/dps.html"); }
  };
  for (const [how, go] of Object.entries(leave)) await using({}, async ({ page, problems }) => {
    const plain = await viewOf(page);
    await busyView(page);
    await page.locator("#tables .ranking-link").last().scrollIntoViewIfNeeded();
    const before = await viewOf(page);
    assert.deepEqual([before.find, before.group, before.sort, before.order, before.drawers.length, before.folds.length], [cls, "class", P.sources[0].id, "ascending", 1, 1]);
    assert.ok(before.rows.length < plain.rows.length);
    await go(page);
    await page.goBack();
    await page.waitForSelector("html.booted");
    await page.waitForFunction(top => Math.abs(scrollY - top) <= 2, before.top);
    const after = await viewOf(page);
    assert.deepEqual({ ...after, top: 0 }, { ...before, top: 0 }, `after ${how}`);
    // A reload is the reader's way to start again.
    await page.reload();
    await page.waitForSelector("html.booted");
    const fresh = await viewOf(page);
    assert.deepEqual([fresh.group, fresh.order, fresh.drawers, fresh.folds, fresh.rows.length], [plain.group, plain.order, [], [], plain.rows.length], "a reload starts fresh");
    assert.deepEqual(problems, []);
  })();
});
test("Back returns the starred view of a role and the folds above the tables", { skip }, using({ hash: "#dps" }, async ({ page, problems }) => {
  for (const s of P.specs.filter(s => s.role === "DPS").slice(1, 3)) await page.click(`button[data-star="${s.id}"]`);
  await page.check("#staronly", { force: true });
  await page.locator("#trends > summary").click();
  await page.locator("#trends details.history > summary").first().click();
  await page.locator("#trends details.history li").first().waitFor();
  if (P.changes) await page.locator("#changesbox > summary").click();
  await page.locator(".specpages > summary").click();
  const before = await viewOf(page);
  assert.equal(before.rows.length, 2);
  assert.ok(before.folds.includes("trends") && before.folds.includes("specpages") && before.folds.some(id => id.startsWith("trend-")), before.folds.join());
  await page.locator(".specpages a").first().click();
  await page.waitForURL("**/specs/*.html");
  await page.goBack();
  await page.waitForSelector("html.booted");
  assert.deepEqual({ ...await viewOf(page), top: 0 }, { ...before, top: 0 });
  assert.deepEqual(problems, []);
}));
/* Ask again for a few seconds: a busy computer is slower than any fixed wait. What never comes still fails. */
const until = async (check, ms = 5000) => { for (const end = Date.now() + ms; !(await check()) && Date.now() < end;) await new Promise(r => setTimeout(r, 100)); };
const namedSpec = P.specs.find(s => s.bugs.length || s.notes.length);
test("Back to an address that named a spec returns to the reader's place, not to that spec again", { skip }, using({ hash: "#spec=" + namedSpec.id, viewport: PHONE }, async ({ page, problems }) => {
  const drawer = page.locator("#tables .drawer");
  await drawer.waitFor();
  await page.locator('#tables button[data-open][aria-expanded="true"]').click();
  assert.equal(await drawer.count(), 0);
  // Follow a link far from that spec: the list's first row or its last.
  const order = await page.locator("#tables .row").evaluateAll(rows => rows.map(r => r.dataset.id));
  const far = order.indexOf(namedSpec.id) < order.length / 2 ? order.at(-1) : order[0];
  const link = page.locator(`#tables .row[data-id="${far}"] .ranking-link`);
  const onScreen = () => link.evaluate(a => { const b = a.getBoundingClientRect(); return b.top >= 0 && b.bottom <= innerHeight; });
  const before = await viewOf(page);
  await link.click();
  await page.waitForURL("**/specs/*.html");
  await page.goBack();
  await page.waitForSelector("html.booted");
  await page.waitForTimeout(400); // the browser takes the reader back to their place in its own time
  await until(onScreen);
  assert.deepEqual({ ...await viewOf(page), top: 0 }, { ...before, top: 0 });
  assert.ok(await onScreen(), "the followed link is back on screen");
  assert.notEqual(await page.evaluate(() => document.activeElement.dataset.open), namedSpec.id, "and the keyboard is not sent to that spec");
  assert.deepEqual(problems, []);
}));
/* 2026-12-23: a rebuilt page left the keyboard at its top, or on Close in a comparison. /links moves
   every letter of one spec, so What changed names it several times. Each link is known here by its
   place among all the page's links. */
const LINKS = structuredClone(P), linked = LINKS.specs.find(s => s.id === namedSpec?.id) ?? LINKS.specs[0];
for (const s of LINKS.specs) s.moved = s !== linked ? null : { rank: null,
  sources: Object.fromEntries(LINKS.sources.map(o => [o.id, { from: "B", to: "A", dir: "up" }])),
  consensus: { from: "B", fromScore: 50, to: "A", toScore: 75, delta: 25, dir: "up" } };
LINKS.changes = { from: "2026-12-01", to: "2026-12-02", consensus: 1, letters: LINKS.sources.length, of: 3, joined: [] };
PAGES["/links"] = pageOf(LINKS);
test("Back puts the keyboard on the link the reader left by, in view, with its ring only if it had one", { skip }, async () => {
  const picks = P.specs.filter(s => s.consensus).slice(0, 3).map(s => s.id), lastGrades = page => page.locator(".cmp-table .grade-link").last();
  const places = {
    "one of a spec's several links in What changed": [{}, async page => { await page.locator("#changesbox > summary").press("Enter"); return page.locator("#changesbox .mvr-n a").nth(-2); }],
    "a row's own link": [{}, page => page.locator("#tables .ranking-link").nth(-3)],
    "an open row's grades": [{ hash: "#spec=" + linked.id }, page => page.locator("#tables .drawer a[href*='#h-ratings']")],
    "a comparison": [{ viewport: PHONE }, async page => {
      for (const id of picks) await page.locator(`[data-cmp="${id}"]`).press("Enter");
      await page.locator("#cmpgo").press("Enter");
      return lastGrades(page);
    }],
    "a shared comparison": [{ viewport: PHONE, hash: comparisonHash(picks) }, lastGrades]
  };
  const leave = {
    "the keyboard": async (page, link) => { await link.focus(); await page.keyboard.press("Enter"); await page.waitForURL("**/specs/*"); },
    "a mouse": async (page, link) => { await link.click(); await page.waitForURL("**/specs/*"); },
    // No link is followed here: the view is saved a moment after the last key.
    "a typed address": async (page, link) => { await link.focus(); await page.keyboard.press("Shift"); await page.waitForTimeout(600); await page.goto(origin + "roles/dps.html"); }
  };
  for (const [where, [opts, find]] of Object.entries(places)) for (const [how, go] of Object.entries(leave)) {
    if (how === "a typed address" && where !== "a row's own link") continue;
    await using({ path: "links", ...opts }, async ({ page, problems }) => {
      const link = await find(page), left = await link.evaluate(a => [...document.links].indexOf(a));
      assert.ok(left >= 0);
      await go(page, link);
      await page.goBack();
      await page.waitForSelector("html.booted");
      await page.waitForTimeout(400); // the browser takes the reader back to their place in its own time
      const look = () => page.evaluate(() => {
        const a = document.activeElement, box = a.getClientRects()[0], x = [box.left + 2, box.right - 2], y = [box.top + 2, box.bottom - 2];
        return { link: [...document.links].indexOf(a), ring: a.matches(":focus-visible"),
          hidden: x.flatMap(x => y.map(y => document.elementFromPoint(x, y)?.closest("a") === a)).filter(seen => !seen).length };
      });
      await until(async () => !(await look()).hidden);
      assert.deepEqual(await look(), { link: left, ring: how !== "a mouse", hidden: 0 }, `${where}, left by ${how}`);
      // WebKit reports this one whenever a comparison opens from picks and its scroll hint goes: nothing is wrong.
      assert.deepEqual(problems.filter(p => !p.includes("ResizeObserver loop")), []);
    })();
  }
});
test("Back copes with a view saved before an update: names no longer on the page are dropped, and missing parts mean the usual view", { skip }, using({}, async ({ page, problems }) => {
  const plain = await viewOf(page), picks = P.specs.slice(0, 3).map(s => s.id);
  const gone = { find: null, group: "gone", sort: { key: "gone", dir: "asc" }, starOnly: "yes", open: ["gone"], spec: "gone", folds: ["gone", "main", "tables"],
    link: { href: "specs/gone.html", nth: 0, ring: true } };
  const wrong = { open: "gone", sort: "gone", folds: [], link: { href: P.specs[0].sharePath, nth: "length" } };
  for (const [what, saved] of [["the shape saved until 2026-12-23", {}], ["values the page no longer knows", gone], ["the wrong kinds of value", wrong], ["a link that is only a name", { link: "gone" }]]) {
    await page.evaluate(state => history.replaceState(state, ""), { picks: ["gone", ...picks], excludeOutdated: false, comparing: false, ...saved });
    await page.goto(origin + SPEC_PLAN[0].name);
    await page.goBack();
    await page.waitForSelector("html.booted");
    assert.deepEqual(await viewOf(page), plain, what);
    assert.deepEqual(await page.locator("[data-uncmp]").evaluateAll(bs => bs.map(b => b.dataset.uncmp)), picks, `${what}: the picks still here are kept`);
    assert.ok(await page.evaluate(() => document.activeElement === document.body), `${what}: no other link takes the keyboard`);
  }
  assert.deepEqual(problems, []);
}));

test("the comparison names the patch and check date and distinguishes a rank move from a grade move", { skip }, async () => {
  const p = structuredClone(P);
  const [a, b] = p.specs.filter(s => s.role === "Tank");
  a.moved = { sources: {}, consensus: null, rank: { from: 3, to: 2 } };
  b.moved = null;
  p.changes = { from: "2026-12-01", to: "2026-12-02", consensus: 0, letters: 1, of: 3, joined: [] };
  PAGES["/rank-only"] = pageOf(p);
  await using({ path: "rank-only", hash: comparisonHash([a.id, b.id]) }, async ({ page }) => {
    const header = await page.locator(".cmp-context").innerText();
    assert.ok(header.includes(`Patch ${p.patch.label}`));
    assert.ok(header.includes(new Date(p.latestSnapshot).toLocaleDateString("en-US", {
      month: "short", day: "numeric", year: "numeric", timeZone: "UTC"
    })));
    const movement = page.locator(".cmp-table tr").filter({ hasText: "Dec 1 → Dec 2" });
    assert.ok((await movement.locator("td").first().innerText()).includes(`Grade held at ${a.consensus.tier}`));
    assert.match(await movement.locator("td").first().innerText(), /Rank 3 → 2/);
    assert.equal(await movement.locator("td").last().innerText(), "no change");
  })();
});

test("raid unlock: no note once every dated list changed on or after it, and none with no raid date on file", { skip }, async () => {
  for (const [path, payload] of [["postraid", POSTRAID], ["noraid", NORAID]]) {
    const o = await open({ path });
    try {
      assert.equal(await o.page.locator(".raidnote, .pretag").count(), 0, `/${path} shows no raid note`);
      assert.ok(await o.page.locator("#outdated-filter").isHidden());
      assert.match(await o.page.locator("#freshnote").innerText(), /Lists last read |\d+ of \d+ lists read /, `/${path} keeps the read date, or the count on a partial day`);
      await o.page.click(".howto > summary");
      assert.ok(!(await o.page.locator("#howto-in").innerText()).includes("Raid unlock"));
      assert.deepEqual(o.problems, []);
    } finally { await o.ctx.close(); }
    assert.equal(payload.raids ? payload.raids.before : 0, 0);
  }
});

test("the committed page shows the raid note exactly when a list on file last changed before the unlock", { skip }, using({}, async ({ page }) => {
  const before = P.raids ? P.raids.before : 0;
  assert.equal(await page.locator("#freshnote .raidnote").count(), before > 0 ? 1 : 0);
  assert.equal(await page.locator("footer table.pages .pretag").count(), before);
}));

/* ---------- the Discord footer ---------- */

test("the Discord footer counts the servers with something on file, and names the ones read with nothing", { skip }, async () => {
  const para = page => page.evaluate(() => {
    const h = [...document.querySelectorAll("footer h2")].find(x => x.textContent === "Class Discords");
    return h ? h.nextElementSibling.innerText : null;
  });
  const q = await open({ path: "quiet" });
  try {
    const text = await para(q.page);
    const [counted, rest] = text.split(", read through ");
    assert.match(counted, new RegExp(`from ${QUIET.discord.landed.length} class Discords? \\(`));
    for (const name of QUIET.discord.landed) assert.ok(counted.includes(name), `${name} is counted`);
    assert.ok(!counted.includes(QUIET_SERVER) && rest.includes(QUIET_SERVER), "the quiet server is named as read, not counted");
    assert.match(rest, /Also read, with nothing on file: /);
  } finally { await q.ctx.close(); }
  const c = await open({});
  try {
    const text = await para(c.page);
    if (!P.discord.servers.length || !P.discord.through) { assert.equal(text, null); return; }
    const empty = P.discord.servers.filter(n => !P.discord.landed.includes(n));
    const [counted, rest] = text.split(", read through ");
    for (const name of P.discord.landed) assert.ok(counted.includes(name));
    for (const name of empty) assert.ok(!counted.includes(name) && rest.includes(name), `${name} landed nothing and is not counted`);
    assert.equal(/Also read, with nothing on file: /.test(rest), empty.length > 0);
  } finally { await c.ctx.close(); }
});

test("Retail follows the visible role, opened spec and explicit Feral and Combat destinations", { skip },
  using({ hash: "#tank", viewport: { width: 320, height: 640 }, touch: true }, async ({ page, problems }) => {
    const link = page.locator(".gameswitch a");
    const path = async value => assert.equal(await link.getAttribute("href"), "https://wowspectracker.com/" + value);
    await path("roles/tank.html");
    await page.locator('[data-open="druid-feral-tank"]').press("Enter");
    await path("roles/tank.html");
    assert.match(await link.innerText(), /Retail Tank/);
    await page.locator('[data-role="DPS"]').click();
    await path("roles/dps.html");
    await page.locator('[data-open="druid-feral-dps"]').press("Enter");
    await path("specs/feral-druid.html");
    await page.locator('[data-open="rogue-combat-dps"]').press("Enter");
    await path("roles/dps.html");
    assert.match(await link.innerText(), /Retail DPS/);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320);
    await page.goto(origin + "#spec=warrior-arms-dps");
    await page.locator("#d-warrior-arms-dps").waitFor();
    await path("specs/arms-warrior.html");
    await page.locator("#brandhome").press("Enter");
    await path("");
    await page.locator('[data-open="warrior-arms-dps"]').press("Enter");
    await page.locator("#d-warrior-arms-dps .grade-link").press("Enter");
    await page.waitForURL("**/specs/arms-warrior.html#h-ratings");
    assert.ok(await page.locator("#h-ratings").isVisible());
    assert.deepEqual(problems, []);
  }));

test("the masthead: one link to the retail tracker, this page as plain text, icons that load", { skip }, using({}, async ({ page }) => {
  const nav = page.locator("nav.gameswitch");
  assert.deepEqual(await nav.locator("a").evaluateAll(as => as.map(a => a.href)), ["https://wowspectracker.com/"]);
  assert.equal(await nav.locator('[aria-current="page"]').textContent(), "Forever");
  const bar = await page.evaluate(() => {
    const top = el => Math.round(el.getBoundingClientRect().top + el.getBoundingClientRect().height / 2);
    return { name: top(document.querySelector(".brandname")), nav: top(document.querySelector(".gameswitch")), h: document.querySelector(".topbar").getBoundingClientRect().height };
  });
  assert.ok(Math.abs(bar.name - bar.nav) <= 3, "the switch shares the identity line");
  assert.ok(bar.h <= 62, `the bar is ${bar.h}px tall at 1440px: something wrapped`);
  for (const name of ICON_ASSETS) assert.equal((await page.request.get(origin + name)).status(), 200);
}));

/* ---------- the static table, and the page per spec (2026-12-08) ---------- */

const NARROW = { width: 320, height: 640 };
/* What is on screen of the build's table: one entry per row. */
const staticRows = page => page.evaluate(() => [...document.querySelectorAll("#tables .sgrid tbody tr")].map(tr => ({
  spec: tr.cells[0].textContent, cls: tr.cells[1].textContent, role: tr.cells[2].textContent,
  tier: tr.querySelector(".sg-t").textContent, href: tr.querySelector("th a").getAttribute("href")
})));
const shownAt = (page, sel) => page.evaluate(s => { const el = document.querySelector(s); return el ? getComputedStyle(el).visibility : null; }, sel);

test("static table, scripts off: it is the grid, shown, in the drawn grid's default order row for row, and fits a phone", { skip }, async () => {
  const on = await open({});
  const off = await open({ viewport: PHONE, touch: true, js: false });
  try {
    const drawn = await on.page.evaluate(() => [...document.querySelectorAll(".row")].map(r => r.dataset.id));
    const rows = await staticRows(off.page);
    assert.equal(rows.length, P.specs.length);
    assert.deepEqual(rows.map(r => `${r.spec}|${r.cls}|${r.role}`), drawn.map(id => { const s = P.specs.find(x => x.id === id); return `${s.spec}|${s.class}|${s.role}`; }),
      "the table's order is the order the script draws by default");
    assert.deepEqual(rows.map(r => r.tier), drawn.map(id => P.specs.find(x => x.id === id).consensus?.tier ?? "—"), "and its letters are the drawn ones");
    assert.deepEqual(rows.map(r => r.href), staticGridRows(P).map(r => r.page));
    assert.equal(await shownAt(off.page, "#tables"), "visible", "nothing is held when scripts are off");
    assert.equal(await shownAt(off.page, ".specnav"), "visible");
    const box = await off.page.locator("#tables .sgrid").boundingBox();
    assert.ok(box.height > 28 * P.specs.length * 0.6, "the table is laid out, not collapsed");
    assert.equal(await off.page.locator(".row").count(), 0, "no script ran");
    assert.equal(await off.page.locator(".controls:visible, #cmpopen:visible, #helpbtn:visible, .howto:visible").count(), 0);
    assert.equal(await off.page.locator(".specnav a").count(), P.specs.length);
    /* Fits, on this machine's fallback fonts and on much wider ones (/widefonts): the first
       version passed on Windows and was wider than a 320px phone on the Linux runner, whose
       fallback faces are wider. A phone's page that is too wide does not scroll sideways
       here, it grows the viewport, so the viewport's own width is checked too. */
    for (const path of ["", "widefonts"]) {
      await off.page.goto(origin + path);
      for (const viewport of [PHONE, NARROW]) {
        await off.page.setViewportSize(viewport);
        const m = await off.page.evaluate(() => {
          const t = document.querySelector(".sgrid").getBoundingClientRect();
          return { inner: innerWidth, over: document.documentElement.scrollWidth - innerWidth, pastPage: t.right - innerWidth, pastMount: t.right - document.getElementById("tables").getBoundingClientRect().right };
        });
        assert.equal(m.inner, viewport.width, `/${path} at ${viewport.width}px: the page made the viewport ${m.inner}px wide`);
        assert.ok(m.over <= 0 && m.pastPage <= 0 && m.pastMount <= 0.5, `/${path} at ${viewport.width}px: the page is ${m.over}px too wide and the table ${m.pastMount}px wider than its mount`);
      }
    }
    await off.page.goto(origin);
    /* Opened, the list of spec pages fits a phone too, and each link is a real target. */
    await off.page.setViewportSize(PHONE);
    await off.page.click(".specpages > summary");
    const list = await off.page.evaluate(() => ({
      over: document.documentElement.scrollWidth - innerWidth,
      small: [...document.querySelectorAll(".specnav a")].map(a => a.getBoundingClientRect()).filter(b => b.height < 24 || b.width < 24).length
    }));
    assert.ok(list.over <= 0 && list.small === 0, `the open list: ${list.over}px too wide, ${list.small} small links`);
  } finally { await on.ctx.close(); await off.ctx.close(); }
});

test("static table, scripts on: replaced by the drawn grid, the hold lifted, and the spec-page list still in the page", { skip }, using({}, async ({ page, problems }) => {
  assert.equal(await page.locator(".sgrid").count(), 0, "render() overwrote the table");
  assert.equal(await page.locator(".row").count(), P.specs.length);
  assert.equal(await page.evaluate(() => document.documentElement.classList.contains("booted")), true);
  assert.equal(await shownAt(page, "#tables"), "visible");
  assert.equal(await shownAt(page, ".specnav"), "visible");
  const links = await page.locator(".specnav a").evaluateAll(as => as.map(a => a.getAttribute("href")));
  assert.deepEqual([...links].sort(), SPEC_PLAN.map(p => p.name).sort(), "one link per spec page, after the script has run");
  assert.equal(await page.evaluate(() => document.querySelector(".specpages").open), false, "folded");
  /* It is under the script-drawn footer, and only the credit block comes after it. */
  assert.equal(await shownAt(page, ".credit"), "visible");
  const order = await page.evaluate(() => {
    const box = s => document.querySelector(s).getBoundingClientRect();
    return { foot: box("#sources").bottom, nav: box(".specnav").top, navEnd: box(".specnav").bottom, credit: box(".credit").top, last: document.querySelector(".credit").nextElementSibling };
  });
  assert.ok(order.nav >= order.foot - 1 && order.credit >= order.navEnd - 1);
  assert.equal(order.last, null, "the credit block is the last thing in the page");
  assert.deepEqual(problems, []);
}));

test("page start: with scripts on, the grid's mount and the list are held until the script has drawn the page, and a failed start shows the table", { skip }, async () => {
  /* /held: the policy refuses the changed script, so this is the page before any script ran. */
  const held = await open({ path: "held" });
  const broken = await open({ path: "broken" });
  try {
    assert.equal(await held.page.locator(".row").count(), 0, "the script did not run");
    assert.equal(await held.page.locator("#tables .sgrid").count(), 1);
    assert.equal(await shownAt(held.page, "#tables"), "hidden", "held: the table is laid out but not shown");
    for (const below of [".specnav", ".credit"]) assert.equal(await shownAt(held.page, below), "hidden", below);
    assert.equal(await shownAt(held.page, ".pitchline"), "visible", "the rankings link stays visible");
    const barHeight = p => p.locator(".controls").evaluate(el => el.getBoundingClientRect().height);
    assert.ok(await barHeight(held.page) >= 61, "desktop reserves the filter row");
    assert.equal(await barHeight(broken.page), 0, "a failed start removes the empty space");
    assert.ok((await held.page.locator("#tables").boundingBox()).height > 300, "the mount keeps its height while held");
    /* /broken: the script starts and throws on its first read. The error lifts the hold. */
    assert.ok(broken.problems.length > 0, "the script failed");
    assert.equal(await broken.page.locator(".row").count(), 0);
    assert.equal(await broken.page.evaluate(() => document.documentElement.classList.contains("booted")), true);
    assert.equal(await shownAt(broken.page, "#tables"), "visible", "a failed start shows the build's table");
    assert.equal((await staticRows(broken.page)).length, P.specs.length);
  } finally { await held.ctx.close(); await broken.ctx.close(); }
});

test("page start: nothing below the header jumps when the search box and the filter bar arrive, at any width", { skip }, async () => {
  // 12px of room: the pre-raid switch, on the days it shows, can make the bar up to 10px taller.
  await Promise.all([true, false].flatMap(touch => ["", "raid", "partial"].map(async path => {
    const held = await open({ path: "held", touch }), drawn = await open({ path, touch });
    try {
      for (const width of [320, 375, 430, 600, 768, 900, 1019, 1020, 1440]) {
        const top = async o => { await o.page.setViewportSize({ width, height: 800 }); return Math.round((await o.page.locator(".pitchline").boundingBox()).y); };
        const moved = Math.abs(await top(drawn) - await top(held));
        assert.ok(moved <= 12, `${width}px${touch ? " touch" : ""}: PvE rankings moved ${moved}px`);
      }
    } finally { await held.ctx.close(); await drawn.ctx.close(); }
  })));
});

test("interactive rankings link directly to the published role and spec pages", { skip }, using({ viewport: NARROW, touch: true }, async ({ page, problems }) => {
  const links = await page.locator("#tables .row a.ranking-link").evaluateAll(as =>
    Object.fromEntries(as.map(a => [a.closest(".row").dataset.id, a.getAttribute("href")])));
  assert.deepEqual(links, Object.fromEntries(SPEC_PLAN.map(p => [p.spec.id, p.name])));
  assert.deepEqual(await page.locator("#tables h2 a").evaluateAll(as => as.map(a => a.getAttribute("href"))),
    P.roles.map(role => `roles/${role.toLowerCase()}.html`));
  const first = page.locator(".row .ranking-link").first();
  const name = await first.getAttribute("href");
  await first.tap();
  await page.waitForURL(origin + name);
  assert.deepEqual(problems, []);
}));

test("role pages, scripts off: follow every role to a spec and back without sideways scrolling at 320px", { skip }, using({ viewport: NARROW, touch: true, js: false }, async ({ page, problems }) => {
  for (const role of P.roles) {
    const file = `roles/${role.toLowerCase()}.html`;
    await page.click(`nav.rolelinks a[href="${file}"]`);
    assert.equal(page.url(), origin + file);
    assert.equal(await page.locator(".rank-list tbody tr").count(), P.specs.filter(s => s.role === role).length);
    const over = await page.evaluate(() => Math.max(
      document.documentElement.scrollWidth - innerWidth,
      ...[...document.querySelectorAll(".rank-list, .rank-list td, .rank-list th")].map(el => el.scrollWidth - el.clientWidth)
    ));
    assert.ok(over <= 1, `${file}: ${over}px horizontal overflow at 320px`);
    const spec = SPEC_PLAN.find(p => p.spec.role === role);
    await page.click(`.rank-list a[href="../${spec.name}"]`);
    assert.equal(page.url(), origin + spec.name);
    await page.click(`a[href="../${file}"]`);
    assert.equal(page.url(), origin + file);
    await page.click("a.open");
    assert.equal(page.url(), origin + "#" + role.toLowerCase());
  }
  assert.deepEqual(problems, []);
}));

test("spec pages, scripts off: every page shows the payload's letters and fits a phone at 375 and 320px", { skip }, async () => {
  const o = await open({ viewport: PHONE, touch: true, js: false, path: SPEC_PLAN[0].name });
  try {
    // Touch WebKit leaves links out of the default Tab order.
    if (engine === "webkit") await o.page.locator(".skiplink").focus();
    else await o.page.keyboard.press("Tab");
    await o.page.keyboard.press("Enter");
    assert.equal(await o.page.evaluate(() => document.activeElement.id), "main", "skip link moves keyboard focus into the page");
    for (const { spec, name } of SPEC_PLAN) {
      await o.page.setViewportSize(PHONE);
      await o.page.goto(origin + name);
      const m = await o.page.evaluate(() => ({
        h1: document.querySelector("h1").textContent,
        letters: Object.fromEntries([...document.querySelectorAll("[data-letter]")].map(el => [el.dataset.letter, el.classList.contains("none") ? null : el.textContent])),
        styled: getComputedStyle(document.body).backgroundColor,
        over: document.documentElement.scrollWidth - innerWidth,
        small: [...document.querySelectorAll("a[href]")].filter(a => a.getClientRects().length && !a.classList.contains("skiplink"))
          .map(a => ({ a, b: a.getBoundingClientRect() })).filter(x => x.b.height < 24).map(x => x.a.textContent)
      }));
      const lists = P.sources.filter(s => s.pages.some(pg => pg.role === spec.role));
      const want = { lede: spec.consensus?.tier, cons: spec.consensus?.tier ?? null, ...Object.fromEntries(lists.map(s => [s.id, spec.ratings[s.id] ?? null])) };
      if (!spec.consensus) delete want.lede;
      assert.deepEqual(m.letters, want, `${name}: the letters on the page`);
      assert.ok(m.h1.startsWith(`${spec.spec} ${spec.class}`), name);
      assert.notEqual(m.styled, "rgba(0, 0, 0, 0)", `${name} is styled`);
      assert.ok(m.over <= 0, `${name} is ${m.over}px wider than a 375px phone`);
      assert.deepEqual(m.small, [], `${name}: links under 24px tall on touch`);
      await o.page.setViewportSize(NARROW);
      const narrow = await o.page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      assert.ok(narrow <= 0, `${name} is ${narrow}px wider than 320px`);
    }
    assert.deepEqual(o.problems, [], "no page asked for anything its policy refuses");
  } finally { await o.ctx.close(); }
});

test("role pages: from 760px most of a row is one line, and nothing is cut off in the site's own typefaces or in wide ones", { skip }, async () => {
  PAGES["/roles/wide.html"] = PAGES["/roles/dps.html"].replace("</head>", WIDE_FACES);
  await Promise.all([["roles/dps.html", 9], ["roles/wide.html", 7]].map(async ([path, fits]) => {
    for (const [width, height, touch] of [[760, 1024, true], [768, 1024, false], [1024, 768, true], [1440, 900, false]]) {
      const { ctx, page } = await open({ path, viewport: { width, height }, touch, js: false });
      try {
        const at = `${path} at ${width}px${touch ? " touch" : ""}`;
        const seen = await page.locator(".rank-list").evaluate(table => ({
          cut: [...table.querySelectorAll("th, td")].filter(c => c.scrollWidth > c.clientWidth + 1).length,
          compare: Math.min(...[...table.querySelectorAll(".pair-link")].map(a => a.offsetHeight)),
          why: Math.min(...[...table.querySelectorAll(".why")].map(a => a.offsetHeight)),
          page: document.documentElement.scrollWidth - innerWidth,
          // Counted last and without the split line: how many specs split is the day's news, not the layout's.
          rows: (table.querySelectorAll(".rank-spec small").forEach(line => line.remove()),
            [...table.tBodies[0].rows].filter(r => r.getBoundingClientRect().bottom <= innerHeight).length)
        }));
        assert.equal(seen.cut, 0, `${at}: a cell cuts its text off`);
        assert.ok(seen.page <= 0, `${at}: sideways scroll`);
        assert.ok(seen.compare >= (touch ? 44 : 32) && seen.why >= 24, `${at}: ${JSON.stringify(seen)}`);
        if (width === 1440) assert.ok(seen.rows >= fits, `${at}: only ${seen.rows} rows fit on one screen`);
      } finally { await ctx.close(); }
    }
  }));
});

test("pre-raid page: its line, dots and key stay visible in forced colors", { skip }, async () => {
  const { ctx, page } = await open({ path: RAID_PAGE, js: false });
  try {
    await page.emulateMedia({ forcedColors: "active" });
    if (!await page.evaluate(() => matchMedia("(forced-colors: active)").matches)) return; // an engine without it
    const [paper, ...marks] = await page.evaluate(() => {
      const bg = (el, part) => getComputedStyle(el, part).backgroundColor, track = document.querySelector(".trk");
      return [bg(document.body), bg(track, "::before"), bg(track, "::after"), bg(document.querySelector(".key .is"))];
    });
    for (const mark of marks) assert.notEqual(mark, paper, JSON.stringify(marks));
  } finally { await ctx.close(); }
});

test("static pages: with a mouse or a finger, every link outside a sentence is at least 24px tall, and a name stays level with its numbers", { skip }, async () => {
  const files = [...SPEC_PLAN.map(p => p.name), ...P.roles.map(role => `roles/${role.toLowerCase()}.html`), RAID_PAGE];
  await Promise.all([[NARROW, true], [NARROW, false], [DESKTOP, false]].map(async ([viewport, touch]) => {
    const { page, ctx } = await open({ viewport, touch, js: false, path: files[0] });
    try {
      for (const file of files) {
        await page.goto(origin + file);
        const m = await page.evaluate(() => {
          const top = el => { const r = document.createRange(); r.selectNodeContents(el); return r.getClientRects()[0].top; };
          const alone = [...document.querySelectorAll("a[href]:not(.skiplink)")].filter(a => a.getClientRects().length && !a.closest("p, ul.note"));
          return {
            links: alone.length,
            small: alone.filter(a => a.getBoundingClientRect().height < 24).map(a => `${a.textContent} ${a.getBoundingClientRect().height}px`),
            uneven: [...document.querySelectorAll(".logs tbody tr")].filter(tr => Math.abs(top(tr.querySelector("a")) - top(tr.querySelector("td"))) > 3).length,
            over: document.documentElement.scrollWidth - innerWidth
          };
        });
        const where = `${file} at ${viewport.width}px with a ${touch ? "finger" : "mouse"}`;
        assert.ok(m.links > 5, where);
        assert.deepEqual(m.small, [], `${where}: links under 24px tall`);
        assert.equal(touch ? 0 : m.uneven, 0, `${where}: a raid's name is not level with its numbers`);
        assert.ok(m.over <= 0, `${where}: ${m.over}px too wide`);
      }
    } finally { await ctx.close(); }
  }));
});

/* `optional` shows the site's faces on one visit and a fallback on the next, so a page opened
   once is checked in whichever came. This forces each. */
const FACES = {
  own: body => body.replaceAll("font-display:optional", "font-display:block"),
  wide: body => body.replace("</head>", WIDE_FACES)
};
test("static pages: no number and no word of a heading breaks in a raid table on a small phone, in the site's own typefaces or in wide ones", { skip }, async () => {
  /* On made-up six-digit counts. The role pages' columns change below 375px, so the widths are
     on both sides of that. */
  const widths = [320, 360, 375];
  const logs = logsFixture(data.specs);
  for (const m of logs.medians) m.parses = 288888;
  const filled = JSON.parse(JSON.stringify(buildPayload({ ...data, warcraftlogs: logs })));
  const made = [...renderSpecPages(filled, { siteUrl: SITE_URL }), ...renderRolePages(filled, { siteUrl: SITE_URL })];
  const withLogs = [...SPEC_PLAN.map(p => p.spec.role), ...P.roles].filter(role => role !== "Tank").length;
  await Promise.all(Object.entries(FACES).map(async ([face, force]) => {
    for (const { name, html: body } of made) PAGES[`/${face}/${name}`] = force(body);
    const { page, ctx } = await open({ viewport: NARROW, touch: true, path: `${face}/${made[0].name}` });
    let checked = 0;
    try {
      for (const { name } of made) {
        await page.goto(`${origin}${face}/${name}`);
        for (const width of widths) {
          await page.setViewportSize({ width, height: 640 });
          const m = await page.evaluate(async () => {
            await document.fonts.ready;
            for (const fold of document.querySelectorAll("details")) fold.open = true;
            const twoLines = (text, from = 0, to = text.length) => {
              const range = document.createRange();
              range.setStart(text, from); range.setEnd(text, to);
              return range.getClientRects().length > 1;
            };
            const cells = [...document.querySelectorAll(".raid-results td, .logs td.n")];
            const headings = [...document.querySelectorAll(".raid-results thead th, .logs thead th")];
            return {
              cells: cells.length,
              face: getComputedStyle(document.body).fontFamily,
              loaded: [...document.fonts].filter(font => font.status === "loaded").length,
              broken: [
                ...cells.filter(cell => twoLines(cell.firstChild) || cell.scrollWidth > cell.clientWidth).map(cell => cell.textContent),
                ...headings.flatMap(th => [...th.textContent.matchAll(/\S+/g)]
                  .filter(word => twoLines(th.firstChild, word.index, word.index + word[0].length)).map(word => word[0]))
              ]
            };
          });
          assert.match(m.face, face === "own" ? /^"?Inter/ : /^"?Verdana/, `${face}/${name}: the forced typeface`);
          if (face === "own") assert.equal(m.loaded, FONT_FILES.length, `${name}: every typeface is in use`);
          assert.deepEqual(m.broken, [], `${face}/${name} at ${width}px: broken over two lines`);
          if (m.cells) checked++;
        }
      }
    } finally { await ctx.close(); }
    assert.equal(checked, withLogs * widths.length, `${face}: every page with raid numbers was checked at each width`);
  }));
});

/* 2026-12-24: the pre-raid lists against the lists after the raids opened, on a page of its own.
   The tracker says so in one line while a reading is news, on made-up numbers here. */
const NEWS = structuredClone(P);
NEWS.raids.report = { path: RAID_PAGE, date: "2026-12-23", kept: 9, of: 28, news: true };
PAGES["/news"] = pageOf(NEWS);
const OLD_NEWS = structuredClone(NEWS);
OLD_NEWS.raids.report.news = false;
PAGES["/oldnews"] = pageOf(OLD_NEWS);
test("the pre-raid lists get one line above the rankings while a reading is news, and Back returns the keyboard to it", { skip }, async () => {
  for (const touch of [true, false]) await using({ path: "news", viewport: NARROW, touch }, async ({ page, problems }) => {
    const line = page.locator("#raidreport a");
    assert.equal(await line.innerText(), "Pre-raid lists Dec 23 · 9 of 28 letters kept");
    for (const width of [320, 375, 430, 860, 1440]) {
      await page.setViewportSize({ width, height: 812 });
      const m = await line.evaluate(a => ({ tall: a.getBoundingClientRect().height, least: matchMedia("(pointer: coarse)").matches ? 40 : 24, over: document.documentElement.scrollWidth - innerWidth }));
      assert.ok(m.tall >= m.least && m.tall <= 48, `${width}px: the line is ${m.tall}px tall, wanted ${m.least} to 48`);
      assert.ok(m.over <= 0, `${width}px: ${m.over}px too wide`);
    }
    await line.focus();
    await page.keyboard.press("Enter");
    await page.waitForURL("**/" + RAID_PAGE);
    await page.goBack();
    await page.waitForSelector("html.booted");
    await page.waitForFunction(() => document.activeElement?.closest("#raidreport"));
    assert.deepEqual(problems, []);
  })();
  await using({ path: "oldnews" }, async ({ page }) => {
    assert.equal(await page.locator("#raidreport").isVisible(), false, "no line, and no gap for one, once the reading is old");
    assert.ok(await page.locator(`nav.rolelinks a[href="${RAID_PAGE}"]`).isVisible(), "the link among the pages stays");
  })();
});

test("pre-raid page, scripts off: reached from the tracker, and at every width its words stay whole and its tracks sit under their letters", { skip }, async () => {
  const report = raidReport(data), means = Object.fromEntries(report.rows.map(r => [r.id, [r.from.mean, r.to.mean]]));
  await using({ js: false }, async ({ page, problems }) => {
    await page.click(`nav.rolelinks a[href="${RAID_PAGE}"]`);
    assert.equal(page.url(), origin + RAID_PAGE);
    assert.equal(await page.locator(".held tr[data-spec]").count(), report.rows.length);
    await page.click("a.open");
    assert.equal(page.url(), origin);
    assert.deepEqual(problems, []);
  })();
  // Its columns change at 560 and 345px, so the widths are on both sides of each.
  const widths = [320, 345, 346, 375, 430, 560, 561, 700, 1200];
  await Promise.all(Object.entries(FACES).map(async ([face, force]) => {
    PAGES[`/${face}/${RAID_PAGE}`] = force(PAGES["/" + RAID_PAGE]);
    await using({ viewport: NARROW, touch: true, path: `${face}/${RAID_PAGE}` }, async ({ page }) => {
      for (const width of widths) {
        await page.setViewportSize({ width, height: 800 });
        const m = await page.evaluate(async () => {
          await document.fonts.ready;
          const mid = el => { const b = el.getBoundingClientRect(); return (b.left + b.right) / 2; };
          const broken = [];
          for (const el of document.querySelectorAll("h1, .lede, .held th, .held td, .bylist th, .bylist td")) {
            const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
            for (let text; (text = walk.nextNode());) for (const word of text.data.matchAll(/[^\s\u00a0-]+/g)) {
              const range = document.createRange();
              range.setStart(text, word.index); range.setEnd(text, word.index + word[0].length);
              if (new Set([...range.getClientRects()].map(b => Math.round(b.top))).size > 1) broken.push(word[0]);
            }
          }
          const letters = Object.fromEntries([...document.querySelectorAll(".axis i")].map(i => [i.textContent, mid(i)]));
          const spilled = [...document.querySelectorAll(".held :is(a, small, .tier), .bylist small")].filter(el => {
            const b = el.getBoundingClientRect(), cell = el.closest("td, th").getBoundingClientRect();
            return b.left < cell.left - 0.5 || b.right > cell.right + 0.5;
          }).map(el => el.textContent);
          return { broken, spilled, letters, over: document.documentElement.scrollWidth - innerWidth, face: getComputedStyle(document.body).fontFamily,
            rows: [...document.querySelectorAll(".held tr[data-spec]")].map(tr => {
              const track = tr.querySelector(".trk"), left = track.getBoundingClientRect().left;
              return { id: tr.dataset.spec, ring: mid(track.querySelector("i")), dot: left + parseFloat(getComputedStyle(track, "::after").left) };
            }) };
        });
        const where = `${face} at ${width}px`, { D, S } = m.letters;
        assert.match(m.face, face === "own" ? /^"?Inter/ : /^"?Verdana/, `${where}: the forced typeface`);
        assert.ok(m.over <= 0, `${where}: ${m.over}px too wide`);
        assert.deepEqual(m.broken, [], `${where}: broken over two lines`);
        assert.deepEqual(m.spilled, [], `${where}: outside its cell`);
        assert.ok(S - D >= 60, `${where}: the track is only ${Math.round(S - D)}px`);
        for (const [letter, value] of [["C", 25], ["B", 50], ["A", 75]]) assert.ok(Math.abs(m.letters[letter] - D - (S - D) * value / 100) <= 1, `${where}: ${letter} is out of place`);
        for (const { id, ring, dot } of m.rows) [ring, dot].forEach((at, i) =>
          assert.ok(Math.abs(at - D - (S - D) * means[id][i] / 100) <= 1.5, `${where}: ${id}'s ${i ? "dot" : "ring"} is not at its average`));
      }
    })();
  }));
});

test("a spec page's button opens that spec's row in the tracker, and the static table's link leads to the page", { skip }, async () => {
  const target = SPEC_PLAN.find(p => p.spec.role === P.roles.at(-1)) ?? SPEC_PLAN.at(-1);
  const off = await open({ js: false });
  const on = await open({ path: target.name });
  try {
    /* Scripts off: the table's name link is the way in. */
    await off.page.click(`#tables .sgrid a[href="${target.name}"]`);
    assert.equal(new URL(off.page.url()).pathname, "/" + target.name);
    assert.ok((await off.page.textContent("h1")).startsWith(`${target.spec.spec} ${target.spec.class}`));
    /* Scripts on: the page's button goes back to the tracker, on that spec. */
    await on.page.click("a.open");
    await on.page.waitForSelector("html.booted");
    assert.equal(new URL(on.page.url()).pathname, "/");
    assert.equal(await on.page.evaluate(() => location.hash), `#spec=${target.spec.id}`);
    const hasDetail = target.spec.notes.length || target.spec.bugs.length || target.spec.hotfixes.length || target.spec.takes.length || target.spec.logs.length;
    assert.ok(hasDetail, "the committed data gives this spec something to open");
    assert.deepEqual(await on.page.evaluate(() => [...document.querySelectorAll(".row.open")].map(r => r.dataset.id)), [target.spec.id], "its row is open, and no other");
    assert.equal(await on.page.locator(`#d-${target.spec.id}`).count(), 1);
    const row = await on.page.evaluate(id => {
      const el = document.querySelector(`.row[data-id="${id}"]`), b = el.getBoundingClientRect();
      return { top: b.top, bottom: b.bottom, h: innerHeight, head: el.closest(".matrix").querySelector(".head").getBoundingClientRect().bottom };
    }, target.spec.id);
    assert.ok(row.top >= row.head - 1 && row.bottom <= row.h, `the row is in view, below the sticky column header (row top ${Math.round(row.top)}px, header bottom ${Math.round(row.head)}px)`);
    assert.equal(await on.page.evaluate(() => document.activeElement?.dataset.open), target.spec.id, "focus is on the row's own control");
    assert.deepEqual(await on.page.evaluate(() => [...document.querySelectorAll("section.role:not([hidden]) > h2")].map(h => h.firstChild.textContent)), P.roles, "every role is shown");
    assert.deepEqual(on.problems, []);
  } finally { await off.ctx.close(); await on.ctx.close(); }
});

test("#spec= on arrival: a row with nothing to open comes into view unopened, and an unknown spec changes nothing", { skip }, async () => {
  const last = BARE.specs.at(-1);
  const quiet = BARE.specs.find(s => !(s.notes.length || s.bugs.length || s.hotfixes.length || s.takes.length));
  const a = await open({ path: "bare", hash: `#spec=${(quiet ?? last).id}` });
  const b = await open({ hash: "#spec=not-a-spec" });
  const c = await open({ hash: `#spec=${P.specs[0].id}"><img src=x>` });
  try {
    if (quiet) {
      assert.equal(await a.page.locator(".row.open").count(), 0, "nothing to open, so nothing opened");
      assert.equal(await a.page.evaluate(() => document.activeElement?.dataset.star), quiet.id, "focus is on the row's star");
    }
    assert.deepEqual(a.problems, []);
    for (const o of [b, c]) {
      assert.equal(await o.page.locator(".row.open").count(), 0);
      assert.equal(await o.page.locator(".row").count(), P.specs.length);
      assert.equal(await o.page.evaluate(() => scrollY), 0, "the page stays where it was");
      assert.equal(await o.page.locator("img").count(), 0);
      assert.deepEqual(o.problems, []);
    }
    /* Arriving mid-visit works too: Back and Forward, or a pasted address. */
    const id = P.specs.at(-1).id;
    await b.page.evaluate(h => { location.hash = h; }, `#spec=${id}`);
    await b.page.waitForSelector(`.row.open[data-id="${id}"]`);
    await b.page.click('#roles button[data-role="DPS"]');
    assert.equal(await b.page.evaluate(() => location.hash), "#dps", "a role button takes the address over, as before");
  } finally { await a.ctx.close(); await b.ctx.close(); await c.ctx.close(); }
});

/* 2026-12-08 (owner choice: GoatCounter, on this tracker's own site there). Two things only
   a browser can show: each kind of page asks the counter in its own way and nothing else
   leaves for it, and a test run never reaches the counter, so opening every spec page here
   records no visit. */
test("visit counter: the tracker injects the pinned script, a spec page asks for one pixel, and a test run reaches neither", { skip }, async () => {
  const watch = page => {
    const seen = { asked: [], failed: [], finished: [], errors: [] };
    page.on("request", r => { if (toCounter(r.url())) seen.asked.push(r.url()); });
    page.on("requestfailed", r => { if (toCounter(r.url())) seen.failed.push(r.url()); });
    page.on("requestfinished", r => { if (toCounter(r.url())) seen.finished.push(r.url()); });
    page.on("pageerror", e => seen.errors.push(String(e)));
    page.on("console", m => { if (m.type() === "error" && !counterRefusedHere(m)) seen.errors.push(m.text()); });
    return seen;
  };

  /* The tracker: one injected script element, pinned, and its request refused here. */
  const on = await browser.newContext({ viewport: DESKTOP });
  try {
    const page = await on.newPage(), seen = watch(page);
    await page.goto(origin, { waitUntil: "load" });
    await page.waitForTimeout(300);
    const tag = await page.evaluate(() => {
      const all = [...document.querySelectorAll("script[data-goatcounter]")], g = all[0];
      return { count: all.length, endpoint: g?.getAttribute("data-goatcounter"), src: g?.src, integrity: g?.integrity, cross: g?.crossOrigin, isAsync: g?.async,
        inHead: g?.parentElement === document.head, counted: typeof window.goatcounter?.count === "function" };
    });
    assert.deepEqual(tag, { count: 1, endpoint: VISIT_COUNTER.endpoint, src: VISIT_COUNTER.script, integrity: VISIT_COUNTER.integrity, cross: "anonymous", isAsync: true, inHead: true, counted: false },
      "one pinned, async counter script; it never ran in a test");
    assert.deepEqual(seen.asked, [VISIT_COUNTER.script], "the page asked for the counter's script and nothing else of the counter's");
    assert.deepEqual(seen.failed, seen.asked, "and this test browser refused it");
    assert.deepEqual(seen.finished, [], "no request to the counter completes in a test run");
    assert.deepEqual(seen.errors, [], "the page runs the same without it");
    assert.equal(await page.locator(".row").count(), P.specs.length);
    assert.equal(await page.locator('.credit a[href="https://www.goatcounter.com/"]').count(), 1, "the footer says visits are counted");
    assert.match(await page.locator(".credit").innerText(), /Page visits are counted with GoatCounter, which sets no cookies\./);
  } finally { await on.close(); }

  /* Spec pages, scripts off: exactly one request for the counter, for this page's own path
     and name, refused here; and the pixel takes no room. One ordinary page and one of the
     two that carry a role in their name. */
  const two = SPEC_PLAN.find(e => e.label.includes("(")) ?? SPEC_PLAN.at(-1);
  for (const entry of new Set([SPEC_PLAN[0], two])) {
    const off = await browser.newContext({ viewport: PHONE, javaScriptEnabled: false });
    try {
      const page = await off.newPage(), seen = watch(page);
      await page.goto(origin + entry.name, { waitUntil: "load" });
      await page.waitForTimeout(300);
      assert.equal(seen.asked.length, 1, `${entry.name}: one request for the counter`);
      const asks = new URL(seen.asked[0]);
      assert.equal(asks.origin + asks.pathname, VISIT_COUNTER.endpoint, "to the counter's endpoint");
      assert.equal(asks.searchParams.get("p"), "/" + entry.name, "naming this page's own path");
      assert.equal(asks.searchParams.get("t"), entry.label, "and the name its links show");
      assert.deepEqual([...asks.searchParams.keys()].sort(), ["p", "t"], "path and title, nothing else");
      assert.deepEqual(seen.finished, [], "no counter request completes in a test run");
      assert.deepEqual(seen.failed, seen.asked, "the test browser refused it");
      assert.deepEqual(seen.errors, []);
      const pixel = page.locator(`img[src^="${VISIT_COUNTER.endpoint}"]`);
      const box = await pixel.boundingBox();
      assert.ok(box && box.width <= 1 && box.height <= 1, "the pixel takes no room");
      const height = () => page.evaluate(() => document.documentElement.scrollHeight);
      const withPixel = await height();
      await pixel.evaluate(img => img.remove());
      assert.equal(await height(), withPixel, "and the page is the same height without it");
      assert.equal(await page.locator('footer a[href="https://www.goatcounter.com/"]').count(), 1, "the footer says visits are counted");
    } finally { await off.close(); }
  }
});

test("narrow devices keep names, source changes and the visible count readable", { skip },
  using({ viewport: PHONE, touch: true }, async ({ page }) => {
    if (P.changes) await page.locator("#changes details > summary").first().click();
    for (const width of [320, 375, 860, 1024, 1440]) {
      await page.setViewportSize({ width, height: 812 });
      const clipped = await page.evaluate(() => [...document.querySelectorAll(
        ".spec-txt, .notemark, .mvr-n, #toolstatus, .row, .idcell, .actcell"
      )].filter(el => el.clientWidth && el.scrollWidth > el.clientWidth + 1).map(el => el.className));
      assert.deepEqual(clipped, [], `visible at ${width}px`);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
    }
  }));

test("skipping the intro preserves the role, then unstar and clear restore keyboard focus", { skip },
  using({ hash: "#tank" }, async ({ page }) => {
    await page.locator(".skiplink").press("Enter");
    assert.equal(await page.evaluate(() => document.activeElement.id), "tables");
    assert.ok(page.url().endsWith("#tank"));
    const star = page.locator("section:not([hidden]) [data-star]").first();
    await star.press("Space");
    await page.locator("#staronly").press("Space");
    await star.press("Space");
    assert.equal(await page.evaluate(() => document.activeElement.id), "clearfilters");
    await page.keyboard.press("Enter");
    assert.equal(await page.evaluate(() => document.activeElement.dataset.role), "All");
    assert.equal(await page.locator(".row:visible").count(), P.specs.length);
  }));

test("a role filter shows its actual dates and drops a sort for a list the role lacks", { skip },
  using({}, async ({ page }) => {
    const missing = P.sources.find(s => !s.pages.some(p => p.role === "Tank"));
    if (missing) await page.selectOption("#sortsel", missing.id);
    await page.locator('[data-role="Tank"]').click();
    if (missing) {
      assert.equal(await page.locator("#sortsel").inputValue(), "consensus");
      assert.ok(await page.locator(`#sortsel option[value="${missing.id}"]`).isDisabled());
      assert.ok(!(await page.locator("#freshnote").textContent()).includes(missing.name));
    }
    const note = await page.locator("#freshnote").textContent();
    assert.equal(await page.locator("#tables .role-dates:has-text('say when')").count(), 0, "said once, in the line above the news");
    for (const s of P.sources) {
      const changed = s.pages.find(p => p.role === "Tank")?.listChanged;
      if (changed) assert.ok(note.includes(s.name + " " + new Date(changed).toLocaleDateString("en-US",
        { month: "short", day: "numeric", timeZone: "UTC" })));
    }
  }));

test("phone comparisons distinguish the two Feral roles and keep labels, close and focus in view", { skip },
  using({ viewport: { width: 320, height: 620 }, touch: true }, async ({ page }) => {
    for (const id of ["druid-feral-dps", "druid-feral-tank", "hunter-marksmanship-dps"]) {
      await page.locator(`[data-cmp="${id}"]`).press("Enter");
    }
    const picks = await page.locator(".cmp-item").allTextContents();
    assert.match(picks[0], /DPS/);
    assert.match(picks[1], /Tank/);
    await page.locator("#cmpgo").press("Enter");
    const scroll = page.locator(".cmp-scroll");
    await scroll.focus();
    await scroll.evaluate(s => s.scrollTo(s.scrollWidth, s.scrollHeight));
    const m = await scroll.evaluate(s => {
      const pos = s.getBoundingClientRect();
      return [s.scrollLeft, s.scrollTop, s.querySelector("thead th").getBoundingClientRect().top - pos.top,
        s.querySelector("tbody th").getBoundingClientRect().left - pos.left];
    });
    assert.ok(m[0] > 0 && m[1] > 0 && Math.abs(m[2]) < 2 && Math.abs(m[3]) < 2, String(m));
    assert.ok(await page.locator("#ov-close").evaluate(el => el.getBoundingClientRect().bottom < innerHeight));
    await page.keyboard.press("Escape");
    assert.equal(await page.evaluate(() => document.activeElement.id), "cmpgo");
    await page.locator("#cmpclear").press("Enter");
    assert.equal(await page.evaluate(() => document.activeElement.dataset.cmp), "hunter-marksmanship-dps");
  }));

test("partial refreshes disclose how many lists were read even on a phone", { skip },
  using({ path: "partial", viewport: PHONE, touch: true }, async ({ page }) => {
    const count = (await page.locator("#freshnote").innerText());
    assert.match(count, /\d+ of \d+ lists read/);
    assert.match(await page.locator('meta[property="og:description"]').getAttribute("content"), /Published grades · \d+ of \d+ lists read/);
    assert.doesNotMatch(count, /Lists last read/);
    assert.match(await page.locator("#howto-in").textContent(), /unrounded mean/);
  }));

/* ---------- the December 15 audit ---------- */

test("search finds the names players use, and plural roles", { skip }, using({}, async ({ page }) => {
  const found = async words => {
    await page.fill("#search", words);
    return page.evaluate(() => [...document.querySelectorAll(".row")].map(r => r.dataset.id).sort());
  };
  const ids = test => P.specs.filter(test).map(s => s.id).sort();
  assert.deepEqual(await found("BM"), ["hunter-beast-mastery-dps"]);
  assert.deepEqual(await found("mm"), ["hunter-marksmanship-dps"]);
  for (const word of ["bear", "guardian"]) assert.deepEqual(await found(word), ["druid-feral-tank"], word);
  for (const [word, id] of Object.entries({ destro: "warlock-destruction-dps", affy: "warlock-affliction-dps", hpal: "paladin-holy-healer", ppal: "paladin-protection-tank",
    rpal: "paladin-retribution-dps", hpriest: "priest-holy-healer", dpriest: "priest-discipline-healer", spriest: "priest-shadow-dps", rdruid: "druid-restoration-healer",
    rsham: "shaman-restoration-healer", boomy: "druid-balance-dps" })) assert.deepEqual(await found(word), [id], word);
  /* A word only the chosen role or Starred is hiding stays in the box. One that matches nothing does not. */
  await page.locator('[data-role="DPS"]').click();
  assert.deepEqual(await found("holy priest"), []);
  assert.equal(await page.locator("#clearfilters").innerText(), "Search all specs");
  await page.locator("#clearfilters").click();
  assert.equal(await page.inputValue("#search"), "holy priest");
  assert.deepEqual(await page.locator(".row").evaluateAll(rows => rows.map(r => r.dataset.id)), ["priest-holy-healer"]);
  await page.locator('[data-role="DPS"]').click();
  assert.deepEqual(await found("zzz"), []);
  assert.equal(await page.locator("#clearfilters").innerText(), "Show all specs");
  await page.locator("#clearfilters").click();
  assert.equal(await page.inputValue("#search"), "");
  assert.deepEqual(await found("tanks"), ids(s => s.role === "Tank"));
  assert.deepEqual(await found("healers"), ids(s => s.role === "Healer"));
  assert.deepEqual(await found("resto druid"), ["druid-restoration-healer"]);
  assert.deepEqual(await found("frost mage"), ["mage-frost-dps"]);
}));

test("between 860 and 1099px the Notes heading goes with its column", { skip }, async () => {
  for (const touch of [false, true]) for (const [width, shown] of [[860, false], [1099, false], [1100, true]]) {
    const o = await open({ viewport: { width, height: 900 }, touch });
    try {
      assert.equal(await o.page.locator(".head .notecell").first().isVisible(), shown, width + (touch ? " touch" : ""));
      const cells = await o.page.evaluate(() => {
        const act = row => row.querySelector(".actcell").getBoundingClientRect().left;
        return Math.abs(act(document.querySelector(".head")) - act(document.querySelector(".row")));
      });
      assert.ok(cells < 2, `the header's last column sits over the rows' at ${width}`);
      const spare = await o.page.locator(".row").first().evaluate(row => row.getBoundingClientRect().right - row.querySelector(".actcell").getBoundingClientRect().right);
      assert.ok(spare < 30, `${spare}px empty after the last column at ${width}${touch ? " touch" : ""}`);
    } finally { await o.ctx.close(); }
  }
});

test("with a reader's own wider text spacing, no list's date runs into the next one's", { skip }, using({}, async ({ page }) => {
  await page.addStyleTag({ content: "* { letter-spacing: .12em !important; word-spacing: .16em !important; line-height: 1.5 !important; }" });
  for (const width of [860, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    const over = await page.locator(".head").first().locator(".tcol-h").evaluateAll(cells => cells.map(c => {
      const text = document.createRange(); text.selectNodeContents(c.querySelector(".hqual"));
      return text.getBoundingClientRect().right;
    }).slice(0, -1).filter((right, i) => right > cells[i + 1].getBoundingClientRect().left).length);
    assert.equal(over, 0, `${width}px`);
  }
}));

/* Some systems round each letter's width up to a whole pixel, GitHub's own machine among them (2026-12-26):
   the date under a list's name took a second line, and the taller heading covered the opened row. */
test("a list's date drawn a little wider stays on one line, and a taller heading never covers the opened row", { skip }, async () => {
  const { id } = SPEC_PLAN.find(p => p.spec.role === P.roles.at(-1)).spec;
  await Promise.all([860, 1099, 1440].map(async width => {
    const { ctx, page } = await open({ viewport: { width, height: 700 } });
    try {
      await page.addStyleTag({ content: ".hqual { letter-spacing: .3px !important; }" });
      const wrapped = await page.locator(".head .hqual").evaluateAll(els => els.filter(el => {
        const text = document.createRange(); text.selectNodeContents(el);
        return text.getClientRects().length > 1;
      }).map(el => el.textContent));
      assert.deepEqual(wrapped, [], `${width}px`);
      await page.addStyleTag({ content: ".hqual { width: 45px; }" });
      await page.evaluate(hash => { location.hash = hash; }, "#spec=" + id);
      await page.locator(`.row.open[data-id="${id}"]`).waitFor();
      const hidden = await page.locator(`.row[data-id="${id}"]`).evaluate(el =>
        el.closest(".matrix").querySelector(".head").getBoundingClientRect().bottom - el.getBoundingClientRect().top);
      assert.ok(hidden <= 1, `${width}px: the heading covers ${Math.round(hidden)}px of the row`);
    } finally { await ctx.close(); }
  }));
});

test("a fold opened in a drawer stays open when the table is drawn again", { skip }, async () => {
  const r = P.specs.find(s => P.trends[s.role].length > 1);
  const o = await open({ hash: "#spec=" + r.id });
  try {
    const history = o.page.locator(`#d-${r.id} details.history`);
    await history.locator("summary").click();
    await history.locator("ol").waitFor();
    await o.page.click(`button[data-star="${r.id}"]`);
    await history.locator("ol").waitFor();
    assert.equal(await history.getAttribute("open"), "");
    assert.deepEqual(o.problems, []);
  } finally { await o.ctx.close(); }
});

test("a shared comparison survives an app that encodes its commas", { skip }, async () => {
  const ids = P.specs.slice(0, 2).map(s => s.id);
  const o = await open({ hash: "#compare=" + ids.join("%2C") });
  try {
    assert.equal(await o.page.locator(".cmp-table thead th").count(), 3);
    assert.deepEqual(o.problems, []);
  } finally { await o.ctx.close(); }
});

test("an expert note from before the raids says so", { skip }, async () => {
  const d = structuredClone(data);
  d.sources.raids = RAID_ON;
  const p = buildPayload(d), r = p.specs.find(s => s.notes.length);
  if (!r) return;
  r.notes = [{ ...r.notes[0], date: "2026-12-08" }, { ...r.notes[0], date: "2026-12-09" }];
  r.hotfixes = [{ date: "2026-12-10", direction: "fix", lines: 1, url: "https://example.com" }, { date: "2026-12-09", direction: "up", lines: 1, url: "https://example.com" }];
  PAGES["/notes"] = pageOf(p);
  const o = await open({ path: "notes", hash: "#spec=" + r.id });
  try {
    const notes = o.page.locator(`#d-${r.id} .d-sec`).filter({ hasText: "Expert notes" }).locator("li");
    assert.equal(await notes.count(), 2);
    assert.match(await notes.nth(0).innerText(), /Written before raid unlock/);
    assert.doesNotMatch(await notes.nth(1).innerText(), /before raid unlock/);
    assert.match(await notes.nth(0).innerText(), /Later hotfix on Dec 9, 2026/);
    assert.doesNotMatch(await notes.nth(1).innerText(), /Later hotfix/, "the same day proves no order, and a later fix is no tuning");
    const look = el => { const s = getComputedStyle(el); return [s.color, s.fontSize, s.display]; };
    assert.deepEqual(await notes.nth(0).locator(".timing").evaluate(look), await o.page.evaluate(() => {
      const li = document.querySelector(".timing").closest("ul").appendChild(document.createElement("li"));
      li.className = "take"; li.innerHTML = '<span class="timing">x</span>';
      const s = getComputedStyle(li.firstChild), out = [s.color, s.fontSize, s.display];
      li.remove(); return out;
    }), "a note's label looks like a take's");
  } finally { await o.ctx.close(); }
});

test("the pre-raid switch names why each list counts as pre-raid", { skip }, async () => {
  const d = structuredClone(data);
  d.sources.raids = RAID_ON;
  const tanks = d.sources.sources.filter(s => s.pages.some(p => p.role === "Tank"));
  for (const s of d.sources.sources) for (const pg of s.pages) Object.assign(pg, { listChanged: "2026-12-10", pageDate: "2026-12-10", preRaidChange: undefined, raidReviewed: undefined });
  Object.assign(tanks[0].pages.find(p => p.role === "Tank"), { listChanged: "2026-12-09", pageDate: "2026-12-09", preRaidChange: "2026-12-09" });
  Object.assign(tanks[1].pages.find(p => p.role === "Tank"), { listChanged: null, pageDate: "2026-12-07" });
  PAGES["/grounds"] = pageOf(buildPayload(d));
  const o = await open({ path: "grounds" });
  try {
    await o.page.locator("#exclude-outdated").press("Space");
    const text = await o.page.locator("#scenario").innerText();
    assert.ok(text.includes(`${tanks[0].name} Tank (Dec 9, called pre-raid in its changelog)`), text);
    assert.ok(text.includes(`${tanks[1].name} Tank (page dated Dec 7)`), text);
    await o.page.click('[data-role="DPS"]');
    assert.match(await o.page.locator("#scenario").innerText(), /No list for this role is known to be pre-raid/);
    assert.deepEqual(o.problems, []);
  } finally { await o.ctx.close(); }
});

test("no spec name breaks mid-word, and no outlet letter drops a line beside move arrows", { skip }, async () => {
  const p = structuredClone(P);
  for (const s of p.specs.filter(s => s.consensus)) {
    s.consensus.split = false;
    s.moved = { consensus: { from: "A", to: s.consensus.tier, fromScore: 75, toScore: s.consensus.score, delta: 6.25, dir: "up" },
      sources: { [p.sources.at(-1).id]: { from: "B", to: "A", dir: "up" } }, rank: null, reason: "" };
  }
  PAGES["/moves"] = pageOf(p);
  // The runner and this PC fall back to different fonts, so both also try a wide one.
  PAGES["/moves-wide"] = PAGES["/moves"].replace("</head>", "<style>:root { --body: Verdana, 'DejaVu Sans', sans-serif !important; }</style></head>");
  for (const [path, viewport] of [["moves", 860], ["moves-wide", 860], ["moves-wide", 899], ["moves", 375], ["moves-wide", 375]].map(([a, w]) => [a, { width: w, height: 900 }])) {
    const o = await open({ path, viewport, touch: true });
    try {
      const bad = await o.page.evaluate(() => [...document.querySelectorAll(".row")].flatMap(row => {
        const name = row.querySelector(".spec-txt"), lines = el => new Set([...el].map(r => Math.round(r.top / 10))).size;
        const range = document.createRange(), word = name.textContent.split(" ")[0];
        range.setStart(name.firstChild, 0); range.setEnd(name.firstChild, word.length);
        const letters = getComputedStyle(row.querySelector(".metaline")).display === "contents" ? 1
          : lines([...row.querySelectorAll(".metaline > *")].map(x => x.getBoundingClientRect()));
        return [...(lines(range.getClientRects()) > 1 ? [word + " broke"] : []), ...(letters > 1 ? [word + " letters wrapped"] : [])];
      }));
      assert.deepEqual(bad, [], path + " at " + viewport.width);
    } finally { await o.ctx.close(); }
  }
});
