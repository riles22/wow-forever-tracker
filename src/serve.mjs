/* Preview dist/ at http://localhost:8318 (the retail tracker uses 8317). Serves only
   the built page; run `npm run build` first. */
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ROOT } from "./load.mjs";

const PORT = Number(process.env.PORT) || 8318;
const PAGES = { "/": "index.html", "/index.html": "index.html" };

createServer(async (req, res) => {
  const path = new URL(req.url, "http://localhost").pathname;
  const file = PAGES[path];
  if (!file) { res.writeHead(404, { "content-type": "text/plain" }).end("not found"); return; }
  try {
    const body = await readFile(join(ROOT, "dist", file));
    res.writeHead(200, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" }).end(body);
  } catch {
    res.writeHead(500, { "content-type": "text/plain" }).end("dist/index.html missing: run npm run build");
  }
}).listen(PORT, "127.0.0.1", () => console.log(`serving dist/ at http://localhost:${PORT}`));
