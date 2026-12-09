/* IndexNow (2026-12-09, owner go-ahead): after a deploy is verified, tell the search engines
   that take IndexNow (Bing, and through Bing's index DuckDuckGo and ChatGPT search) which
   pages to read again. Google does not take it; Google reads the sitemap.

   How the protocol works (https://www.indexnow.org/documentation, read 2026-12-09): the
   site serves a text file holding a key, and a POST to api.indexnow.org names the host,
   the key, where the key file is, and the pages. The key is not a secret. It is published
   on the site on purpose, and all it proves is that whoever sent the list can also put a
   file on this host.

   The whole sitemap is sent on every deploy: this site has under thirty pages and deploys
   only when something was committed.

   The list is read from the LIVE site, and the live key file is checked first, so nothing
   is sent for pages or a key the deploy did not actually publish. This must never fail a
   deploy: deploy.yml runs it as its last job, after the served-page check, and lets that
   job fail without failing the run. */
import { pathToFileURL } from "node:url";

export const INDEXNOW_KEY = "1be97fb83816b4cdd46984962b383db1";
export const INDEXNOW_KEY_FILE = `${INDEXNOW_KEY}.txt`;
export const INDEXNOW_ENDPOINT = "https://api.indexnow.org/indexnow";
// One POST may carry 10,000 addresses; this site has 29. A sitemap far past its real size
// is a sign something is wrong, so it is refused, not sent.
export const INDEXNOW_MAX_URLS = 500;

/** Every <loc> in a sitemap that is a page of this site. Anything else is dropped. */
export function sitemapUrls(xml, siteUrl) {
  const unescape = s => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&");
  return [...String(xml).matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => unescape(m[1].trim())).filter(url => url.startsWith(siteUrl));
}

/** The JSON body of one submission. */
export function indexNowBody(urls, siteUrl) {
  return { host: new URL(siteUrl).host, key: INDEXNOW_KEY, keyLocation: `${siteUrl}${INDEXNOW_KEY_FILE}`, urlList: urls };
}

/** Read the live sitemap and key file, then submit. Returns { ok, status, count, detail }. */
export async function submitIndexNow({ siteUrl, fetchImpl = fetch, dryRun = false }) {
  const get = async url => {
    const res = await fetchImpl(url, { redirect: "error", signal: AbortSignal.timeout(20000) });
    if (!res.ok) throw new Error(`${url} answered ${res.status}`);
    return res.text();
  };
  const served = (await get(`${siteUrl}${INDEXNOW_KEY_FILE}`)).trim();
  if (served !== INDEXNOW_KEY) return { ok: false, status: 0, count: 0, detail: "the live key file does not hold this build's key" };
  const urls = sitemapUrls(await get(`${siteUrl}sitemap.xml`), siteUrl);
  if (!urls.length) return { ok: false, status: 0, count: 0, detail: "the live sitemap lists no page of this site" };
  if (urls.length > INDEXNOW_MAX_URLS) return { ok: false, status: 0, count: urls.length, detail: `the live sitemap lists ${urls.length} pages, past the ${INDEXNOW_MAX_URLS} this site could have` };
  if (dryRun) return { ok: true, status: 0, count: urls.length, detail: "dry run: nothing sent" };
  const res = await fetchImpl(INDEXNOW_ENDPOINT, {
    method: "POST",
    headers: { "content-type": "application/json; charset=utf-8" },
    body: JSON.stringify(indexNowBody(urls, siteUrl)),
    signal: AbortSignal.timeout(20000),
  });
  // 200: received. 202: received, key check still pending. Anything else is a refusal.
  const ok = res.status === 200 || res.status === 202;
  return { ok, status: res.status, count: urls.length, detail: ok ? "accepted" : "refused" };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  /* Not awaited at the top level, on purpose. build.mjs imports this module for the key, so
     a top-level await on build.mjs here would wait on a module that is itself waiting on
     this one: Node then exits with "unsettled top-level await" and nothing is sent. Run
     from a function, this module finishes loading first. A test runs the command to hold it. */
  const main = async () => {
    try {
      const { SITE_URL } = await import("./build.mjs");
      const result = await submitIndexNow({ siteUrl: SITE_URL, dryRun: process.argv.includes("--dry-run") });
      console.log(`IndexNow: ${result.count} pages, ${result.detail}${result.status ? ` (HTTP ${result.status})` : ""}`);
      if (!result.ok) process.exitCode = 1;
    } catch (error) {
      console.log(`IndexNow: not sent: ${error.message}`);
      process.exitCode = 1;
    }
  };
  main();
}
