/* Preview dist/ at http://localhost:8318 (the retail tracker uses 8317). Serves only
   the built page, its images, robots.txt and sitemap.xml, each by name; run `npm run build` first. */
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ROOT } from "./load.mjs";
import { STATIC_ASSETS } from "./build.mjs";

const PORT = Number(process.env.PORT) || 8318;
const HTML = "text/html; charset=utf-8";
const FILES = {
  "/": ["index.html", HTML],
  "/index.html": ["index.html", HTML],
  ...Object.fromEntries(STATIC_ASSETS.map(f => ["/" + f, [f, "image/png"]])),
  "/robots.txt": ["robots.txt", "text/plain; charset=utf-8"],
  "/sitemap.xml": ["sitemap.xml", "application/xml; charset=utf-8"],
};

createServer(async (req, res) => {
  const path = new URL(req.url, "http://localhost").pathname;
  const hit = FILES[path];
  if (!hit) { res.writeHead(404, { "content-type": "text/plain" }).end("not found"); return; }
  try {
    const body = await readFile(join(ROOT, "dist", hit[0]));
    res.writeHead(200, { "content-type": hit[1], "cache-control": "no-store" }).end(body);
  } catch {
    res.writeHead(500, { "content-type": "text/plain" }).end(`dist/${hit[0]} missing: run npm run build`);
  }
}).listen(PORT, "127.0.0.1", () => console.log(`serving dist/ at http://localhost:${PORT}`));
