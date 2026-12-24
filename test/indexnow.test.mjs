/* IndexNow (2026-12-09). No test here talks to the network: every fetch is a stand-in. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { INDEXNOW_ENDPOINT, INDEXNOW_KEY, INDEXNOW_KEY_FILE, INDEXNOW_MAX_URLS, indexNowBody, sitemapUrls, submitIndexNow } from "../src/indexnow.mjs";
import { SITE_URL, sitemapXml, writeSite } from "../src/build.mjs";
import { loadData } from "../src/load.mjs";
import { fileFor } from "../src/serve.mjs";

const response = (status, body = "") => ({ ok: status >= 200 && status < 300, status, text: async () => body });
const site = (overrides = {}) => {
  const calls = [];
  const pages = { [`${SITE_URL}${INDEXNOW_KEY_FILE}`]: response(200, INDEXNOW_KEY), [`${SITE_URL}sitemap.xml`]: response(200, sitemapXml(["index.html", "specs/frost-mage.html"], "2026-12-09")), ...overrides };
  const fetchImpl = async (url, options = {}) => {
    calls.push({ url, options });
    if (url === INDEXNOW_ENDPOINT) return overrides.post ?? response(200);
    return pages[url] ?? response(404);
  };
  return { calls, fetchImpl };
};

test("the key fits the protocol, and the build puts its file at the site root", () => {
  assert.match(INDEXNOW_KEY, /^[0-9a-f]{32}$/, "8 to 128 characters of a-z, A-Z, 0-9 and dashes; this one is 32 hex");
  assert.equal(INDEXNOW_KEY_FILE, `${INDEXNOW_KEY}.txt`);
  assert.equal(INDEXNOW_ENDPOINT, "https://api.indexnow.org/indexnow");
  const out = mkdtempSync(join(tmpdir(), "forever-indexnow-"));
  try {
    writeSite(loadData(), out);
    assert.equal(readFileSync(join(out, INDEXNOW_KEY_FILE), "utf8"), INDEXNOW_KEY, "the key and nothing else");
    assert.ok(!readFileSync(join(out, "index.html"), "utf8").includes(INDEXNOW_KEY), "the key file is for the search engines; no page names it");
    assert.deepEqual(fileFor(`/${INDEXNOW_KEY_FILE}`, out), [INDEXNOW_KEY_FILE, "text/plain; charset=utf-8"], "the preview serves it as text, by name");
  } finally { rmSync(out, { recursive: true, force: true }); }
});

test("a sitemap yields this site's pages and nothing else", () => {
  const xml = sitemapXml(["index.html", "specs/frost-mage.html"], "2026-12-09");
  assert.deepEqual(sitemapUrls(xml, SITE_URL), [SITE_URL, `${SITE_URL}specs/frost-mage.html`]);
  const foreign = "<urlset><url><loc>https://evil.example/x</loc></url><url><loc>https://forever.wowspectracker.com.evil.example/</loc></url>" +
    `<url><loc> ${SITE_URL}a.html?x=1&amp;y=2 </loc></url></urlset>`;
  assert.deepEqual(sitemapUrls(foreign, SITE_URL), [`${SITE_URL}a.html?x=1&y=2`], "another host's address is never submitted");
  assert.deepEqual(sitemapUrls("", SITE_URL), []);
});

test("the sitemap submission includes the role pages and the pre-raid page alongside the tracker and spec pages", async () => {
  const root = mkdtempSync(join(tmpdir(), "forever-indexnow-roles-"));
  try {
    const out = join(root, "dist");
    const { specPages } = writeSite(loadData(), out);
    const paths = [...specPages, "roles/dps.html", "roles/tank.html", "roles/healer.html", "raids/pre-raid-lists.html"];
    const xml = readFileSync(join(out, "sitemap.xml"), "utf8");
    const { calls, fetchImpl } = site({ [SITE_URL + "sitemap.xml"]: response(200, xml) });
    const result = await submitIndexNow({ siteUrl: SITE_URL, fetchImpl });
    assert.equal(result.count, paths.length + 1);
    for (const path of paths) assert.equal(fileFor("/" + path, root)?.[0], path);
    assert.deepEqual(JSON.parse(calls.at(-1).options.body).urlList.sort(),
      [SITE_URL, ...paths.map(path => SITE_URL + path)].sort());
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test("one submission names the host, the key, the key file and the pages", async () => {
  const { calls, fetchImpl } = site();
  const result = await submitIndexNow({ siteUrl: SITE_URL, fetchImpl });
  assert.deepEqual(result, { ok: true, status: 200, count: 2, detail: "accepted" });
  assert.deepEqual(calls.map(c => c.url), [`${SITE_URL}${INDEXNOW_KEY_FILE}`, `${SITE_URL}sitemap.xml`, INDEXNOW_ENDPOINT], "the live key file is read before anything is sent");
  const post = calls[2].options;
  assert.equal(post.method, "POST");
  assert.equal(post.headers["content-type"], "application/json; charset=utf-8");
  assert.deepEqual(JSON.parse(post.body), {
    host: "forever.wowspectracker.com", key: INDEXNOW_KEY, keyLocation: `${SITE_URL}${INDEXNOW_KEY_FILE}`,
    urlList: [SITE_URL, `${SITE_URL}specs/frost-mage.html`],
  });
  assert.deepEqual(JSON.parse(post.body), indexNowBody([SITE_URL, `${SITE_URL}specs/frost-mage.html`], SITE_URL));
  assert.deepEqual(Object.keys(JSON.parse(post.body)).sort(), ["host", "key", "keyLocation", "urlList"], "nothing but public addresses and the public key");
});

test("202 counts as accepted; a refusal is reported and not retried", async () => {
  const pending = site({ post: response(202) });
  assert.deepEqual(await submitIndexNow({ siteUrl: SITE_URL, fetchImpl: pending.fetchImpl }), { ok: true, status: 202, count: 2, detail: "accepted" });
  for (const status of [400, 403, 422, 429, 500]) {
    const refused = site({ post: response(status) });
    assert.deepEqual(await submitIndexNow({ siteUrl: SITE_URL, fetchImpl: refused.fetchImpl }), { ok: false, status, count: 2, detail: "refused" });
    assert.equal(refused.calls.filter(c => c.url === INDEXNOW_ENDPOINT).length, 1, `${status}: one attempt`);
  }
});

test("nothing is sent when the live site does not back the submission", async () => {
  const sent = s => s.calls.some(c => c.url === INDEXNOW_ENDPOINT);
  const wrongKey = site({ [`${SITE_URL}${INDEXNOW_KEY_FILE}`]: response(200, "another-key") });
  assert.equal((await submitIndexNow({ siteUrl: SITE_URL, fetchImpl: wrongKey.fetchImpl })).ok, false);
  assert.ok(!sent(wrongKey), "a key file holding another key");

  const noKey = site({ [`${SITE_URL}${INDEXNOW_KEY_FILE}`]: response(404) });
  await assert.rejects(submitIndexNow({ siteUrl: SITE_URL, fetchImpl: noKey.fetchImpl }), /answered 404/);
  assert.ok(!sent(noKey), "no key file");

  const empty = site({ [`${SITE_URL}sitemap.xml`]: response(200, "<urlset></urlset>") });
  assert.equal((await submitIndexNow({ siteUrl: SITE_URL, fetchImpl: empty.fetchImpl })).ok, false);
  assert.ok(!sent(empty), "an empty sitemap");

  const huge = site({ [`${SITE_URL}sitemap.xml`]: response(200, sitemapXml(Array.from({ length: INDEXNOW_MAX_URLS + 1 }, (_, i) => `p${i}.html`), null)) });
  assert.equal((await submitIndexNow({ siteUrl: SITE_URL, fetchImpl: huge.fetchImpl })).ok, false);
  assert.ok(!sent(huge), "a sitemap far past the site's size");

  const dry = site();
  assert.deepEqual(await submitIndexNow({ siteUrl: SITE_URL, fetchImpl: dry.fetchImpl, dryRun: true }), { ok: true, status: 0, count: 2, detail: "dry run: nothing sent" });
  assert.ok(!sent(dry), "a dry run");
});

/* The first version of the command never ran: it awaited build.mjs at the top level while
   build.mjs was importing it, and Node exited with "unsettled top-level await" before any
   request. Every other test here imports the module, which does not take that path, so this
   one runs the command itself. The preload replaces fetch, so nothing reaches the network. */
test("run as a command it settles: it reports and exits, with the network off", async () => {
  const { spawnSync } = await import("node:child_process");
  const { fileURLToPath } = await import("node:url");
  const noNetwork = "data:text/javascript,globalThis.fetch=async()=>{throw new Error('network is off in tests')}";
  const run = spawnSync(process.execPath, ["--import", noNetwork, "src/indexnow.mjs", "--dry-run"],
    { cwd: fileURLToPath(new URL("..", import.meta.url)), encoding: "utf8" });
  assert.doesNotMatch(run.stderr, /unsettled top-level await/);
  assert.equal(run.stdout.trim(), "IndexNow: not sent: network is off in tests");
  assert.equal(run.status, 1, "a submission that was not sent exits 1; the workflow step tolerates it");
});
