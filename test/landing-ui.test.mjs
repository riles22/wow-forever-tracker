/* A real landing-page click must restore the two picks, even without fonts,
   icons or a network. See test/ui.test.mjs for the optional Playwright setup. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { loadData } from "../src/load.mjs";
import { buildPayload, renderHtml, finishHtml, SITE_URL } from "../src/build.mjs";
import { renderSpecPages } from "../src/render-spec-page.mjs";
import { renderRolePages } from "../src/render-role-pages.mjs";
import { withoutVisitCounting } from "../src/analytics.mjs";

const engine = process.env.PLAYWRIGHT_BROWSER || "chromium";
if (!["chromium", "firefox", "webkit"].includes(engine)) throw new Error("Unsupported Playwright browser");
const pw = await import("playwright").catch(() => process.env.PLAYWRIGHT_PATH
  ? createRequire(process.env.PLAYWRIGHT_PATH)("playwright") : null);
if (!pw && process.env.REQUIRE_UI === "1") throw new Error("REQUIRE_UI=1 but playwright is not installed");
const skip = pw ? false : "Playwright not installed";
const rows = 'section.role:not([hidden]) .row';
const paths = ["/specs/beast-mastery-hunter.html", "/roles/dps.html"];
const origin = "https://tracker.test";

async function checkWidth(page) {
  const width = await page.evaluate(() => document.documentElement.scrollWidth);
  assert.ok(width <= 320, `${page.url()} needs ${width}px on a 320px screen`);
}

async function checkTarget(page, link) {
  await link.tap({ trial: true }); // Playwright verifies hit testing, without following the external switch.
  const box = await link.boundingBox();
  assert.ok(box.width >= 44 && box.height >= 44, `${await link.innerText()} is ${box.width} × ${box.height}`);
  assert.ok(box.x >= 0 && box.x + box.width <= 320, "control fits horizontally");
  assert.ok(await link.evaluate(el => el.tabIndex >= 0), "link is in the tab order");
  // WebKit follows the system preference to skip links when tabbing.
  if (engine === "webkit") {
    await page.keyboard.press("Tab");
    await link.focus();
  } else {
    for (let i = 0; i < 20 && !await link.evaluate(el => el.matches(":focus")); i++)
      await page.keyboard.press("Tab");
  }
  assert.ok(await link.evaluate(el => el.matches(":focus") && getComputedStyle(el).outlineStyle !== "none"),
    `${await link.innerText()} has visible keyboard focus`);
}

test("320px landing links, keyboard comparison and first role filter", { skip }, async t => {
  const browser = withoutVisitCounting(await pw[engine].launch());
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 320, height: 812 },
    hasTouch: true, isMobile: engine !== "firefox", reducedMotion: "reduce" });
  page.setDefaultTimeout(5000);
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  const payload = buildPayload(loadData());
  const template = readFileSync(new URL("../src/template.html", import.meta.url), "utf8");
  const documents = new Map([["/index.html", finishHtml(renderHtml(template, payload), template)]]);
  for (const render of [renderSpecPages, renderRolePages]) {
    for (const { name, html } of render(payload, { siteUrl: SITE_URL })) documents.set("/" + name, html);
  }
  await page.route(/^https?:/, route => {
    const url = new URL(route.request().url());
    const body = url.origin === origin && documents.get(url.pathname);
    return body ? route.fulfill({ contentType: "text/html; charset=utf-8", body }) : route.abort();
  });

  // Gate on usable content, not noisy CI wall-clock timings.
  await page.addInitScript(selector => document.addEventListener("DOMContentLoaded", () => {
    window.rankingsReady = { count: document.querySelectorAll(selector).length, ms: Math.round(performance.now()) };
  }), rows);
  for (const path of paths) {
    await page.goto(origin + path);
    await checkWidth(page);
    const nav = page.getByRole("navigation", { name: "Game version" });
    assert.equal(await nav.locator('[aria-current="page"]').innerText(), "Forever");
    const isSpec = path.startsWith("/specs/");
    const peer = nav.getByRole("link", { name: isSpec ? /Retail.*Beast Mastery Hunter/i : /Retail.*DPS/i });
    assert.equal(await peer.getAttribute("href"), "https://wowspectracker.com" + path);
    await checkTarget(page, peer);
    const pair = page.locator("a.pair-link").first();
    if (await pair.count()) {
      assert.ok(await pair.and(page.getByRole("link", { name: /compare .+/i })).isVisible());
      await checkTarget(page, pair);
      const hash = new URL(await pair.getAttribute("href"), page.url()).hash;
      if (isSpec) await page.keyboard.press("Enter");
      else await pair.tap();
      const dialog = page.getByRole("dialog", { name: /compar/i });
      await dialog.locator(".cmp-table").waitFor();
      assert.equal(await dialog.locator(".cmp-table thead th").count(), 3);
      const shared = await dialog.getByRole("button", { name: "Copy comparison link" }).getAttribute("data-copy");
      assert.equal(decodeURIComponent(new URL(shared, origin).hash), decodeURIComponent(hash), "same pair, same order");
      await page.locator("#ov-close:focus").waitFor();
      await checkWidth(page);
      await page.keyboard.press("Escape");
      await dialog.waitFor({ state: "hidden" });
    } else {
      // Early in a season there may be too few ratings. Still exercise the tracker.
      await page.goto(origin + "/index.html");
      const rated = payload.specs.filter(s => s.role === "DPS" && s.rank != null && Number.isFinite(s.consensus?.mean));
      assert.ok(rated.length < 2 || (isSpec && !rated.some(s => s.spec === "Beast Mastery")),
        "a rated DPS pair needs a comparison link");
      t.diagnostic(`${path} has no eligible pair`);
    }
    const ready = await page.evaluate(() => window.rankingsReady);
    assert.ok(ready.count > 0, "rankings are present at DOMContentLoaded");

    const tank = page.locator("#roles").getByRole("button", { name: "Tank", exact: true });
    await tank.evaluate((button, selector) => button.addEventListener("click", () => {
      const start = performance.now();
      window.firstFrame = new Promise(resolve => requestAnimationFrame(() => resolve({
        count: document.querySelectorAll(selector).length, ms: Math.round(performance.now() - start)
      })));
    }, { once: true, capture: true }), rows);
    await tank.press("Space");
    const filtered = await page.evaluate(() => window.firstFrame);
    assert.equal(await tank.getAttribute("aria-pressed"), "true");
    assert.ok(filtered.count > 0 && filtered.count < ready.count, "role filter updates by the next frame");
    t.diagnostic(`${path} → rankings at DOM ready ${ready.ms}ms, filter to next frame ${filtered.ms}ms`);
    await checkWidth(page);
  }
  assert.deepEqual(errors, []);
});
