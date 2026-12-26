/* Preview dist/ at http://localhost:8318 (the retail tracker uses 8317). Serves only
   the built page, its images and fonts, robots.txt and sitemap.xml, each by name, and the pages
   under /specs/, /roles/ and /raids/; run `npm run build` first. */
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { ROOT } from "./load.mjs";
import { ROLES } from "./normalize.mjs";
import { rolePath } from "./render-role-pages.mjs";
import { RAID_PAGE } from "./render-raid-page.mjs";
import { FONT_PATHS, MISSING_PAGE, STATIC_ASSETS } from "./build.mjs";
import { fontAssetType } from "./fonts.mjs";
import { INDEXNOW_KEY_FILE } from "./indexnow.mjs";

const PORT = Number(process.env.PORT) || 8318;
const HTML = "text/html; charset=utf-8";
const FILES = {
  "/": ["index.html", HTML],
  "/index.html": ["index.html", HTML],
  ...Object.fromEntries(STATIC_ASSETS.map(f => ["/" + f, [f, f.endsWith(".ico") ? "image/x-icon" : f.endsWith(".html") ? HTML : "image/png"]])),
  ...Object.fromEntries(FONT_PATHS.map(f => ["/" + f, [f, fontAssetType(f)]])),
  "/robots.txt": ["robots.txt", "text/plain; charset=utf-8"],
  "/sitemap.xml": ["sitemap.xml", "application/xml; charset=utf-8"],
  ["/" + INDEXNOW_KEY_FILE]: [INDEXNOW_KEY_FILE, "text/plain; charset=utf-8"],
};

/* The spec pages (dist/specs/<spec>-<class>.html) are too many to list by hand, so the
   same rule is applied another way: a request names one only by matching the page-name
   shape, and the file then read is the entry of that name in the folder's own listing,
   never the request's text. */
const NAMED_PATHS = new Set([...ROLES.map(role => "/" + rolePath(role)), "/" + RAID_PAGE]);
function contentPage(pathname, root) {
  const match = /^\/(specs|roles|raids)\/([a-z0-9]+(?:-[a-z0-9]+)*\.html)$/.exec(pathname);
  if (!match) return null;
  const [, folder, wanted] = match;
  if (folder !== "specs" && !NAMED_PATHS.has(pathname)) return null;
  let files = [];
  try { files = readdirSync(join(root, "dist", folder), { withFileTypes: true }); } catch { /* not built yet */ }
  const listed = files.find(entry => entry.isFile() && entry.name === wanted);
  return listed ? [`${folder}/${listed.name}`, HTML] : null;
}

/** The file a request path is answered with, as [name under dist/, content type], or null
    for a 404. Nothing falls back to the tracker page. */
export function fileFor(pathname, root = ROOT) {
  return (Object.hasOwn(FILES, pathname) ? FILES[pathname] : null) ?? contentPage(pathname, root);
}

/* Listens only when run directly (`npm run serve`), so a test can import fileFor. */
if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  createServer(async (req, res) => {
    const path = new URL(req.url, "http://localhost").pathname;
    // A wrong address gets the page GitHub Pages shows for one.
    const hit = fileFor(path), [name, type] = hit ?? [MISSING_PAGE, HTML];
    try {
      const body = await readFile(join(ROOT, "dist", ...name.split("/")));
      res.writeHead(hit ? 200 : 404, { "content-type": type, "cache-control": "no-store" }).end(body);
    } catch {
      res.writeHead(500, { "content-type": "text/plain" }).end(`dist/${name} missing: run npm run build`);
    }
  }).listen(PORT, "127.0.0.1", () => console.log(`serving dist/ at http://localhost:${PORT}`));
}
