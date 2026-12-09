/* Visit counting (owner choice 2026-12-08: GoatCounter, a separate GoatCounter site per
   tracker, and an image pixel on the script-free pages; modeled on the retail tracker's
   analytics.mjs).

   GoatCounter sets no cookie and needs no consent banner. This tracker's site there is
   "wowspectracker-forever"; the dashboard is https://wowspectracker-forever.goatcounter.com/.
   The retail tracker has its own site and its own code: GoatCounter records only a page's
   path, so two trackers on one site could not be told apart. Never write the retail code
   here. This module is the only place the site code and the script's address and hash are
   written. Two forms:

   - The tracker page loads GoatCounter's script, injected by the page's own script in
     src/template.html through the __GC_*__ slots. It is the VERSIONED file with its
     integrity hash, so the browser refuses any other bytes; moving to a newer version is an
     edit here (address and hash together, the hash read off
     https://www.goatcounter.com/help/countjs-versions and re-derived from the file). The
     script does not count visits from localhost, a private network address or a file: URL.
   - The spec pages have no script, so each carries a 1x1 image from the counter. It
     records the path and a title and nothing else: no referrer, no screen size. It fires
     wherever the page is opened in a browser, which is why the browser tests refuse the
     counter's hosts (withoutVisitCounting, below).

   Neither form sends anything but the page's own path and title, plus what the script adds
   for itself (the referrer and the screen size). A deep link's hash (#spec=...) is never
   sent: the script reads the page's canonical link. */

export const VISIT_COUNTER = Object.freeze({
  endpoint: "https://wowspectracker-forever.goatcounter.com/count",
  script: "https://gc.zgo.at/count.v5.js",
  integrity: "sha384-atnOLvQb9t+jTSipvd75X2yginT4PjVbqDdlJAmxMm+wYElFmeR6EmLP5bYeoRVQ"
});

/* The hosts a counted page talks to, for the tests' block list. */
export const VISIT_COUNTER_HOSTS = Object.freeze(
  [VISIT_COUNTER.endpoint, VISIT_COUNTER.script].map(address => new URL(address).hostname));

/* The pixel for one script-free page. `path` is the page's own address on the site
   ("/specs/frost-mage.html"); `title` is what the dashboard shows beside it. Both are
   percent-encoded, so nothing in a title can leave the attribute. Sized, taken out of the
   flow and pinned to the page's top-left corner, so it can never move the page or add to
   its height (left where it falls at the end of the body, it made the page 1px taller). */
export function visitPixelHTML(path, title) {
  if (typeof path !== "string" || !path.startsWith("/")) throw new Error(`visitPixelHTML: path must start with "/", got ${JSON.stringify(path)}`);
  const query = `p=${encodeURIComponent(path)}` + (title ? `&amp;t=${encodeURIComponent(title)}` : "");
  return `<img src="${VISIT_COUNTER.endpoint}?${query}" alt="" width="1" height="1" ` +
    `style="position:absolute;top:0;left:0;width:1px;height:1px;border:0;opacity:0;pointer-events:none">`;
}

/* What a script-free page's policy must add to img-src for the pixel to load. */
export const VISIT_PIXEL_IMG_SRC = VISIT_COUNTER.endpoint;

/* TEST SUPPORT. Wrap a Playwright browser so no page it opens can reach the counter: a
   test run opens every spec page, and each pixel would be recorded as a visit.
   Browser.newPage() makes its context through newContext(), so one wrap covers both; the
   "visit counter" browser test proves the block holds. */
export function withoutVisitCounting(browser) {
  const newContext = browser.newContext.bind(browser);
  browser.newContext = async options => {
    const context = await newContext(options);
    await context.route(url => VISIT_COUNTER_HOSTS.includes(url.hostname), route => route.abort());
    return context;
  };
  return browser;
}
