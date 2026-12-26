/* The preview server answers by allowlist: a path taken from a request never reaches the
   filesystem unfiltered. The spec pages are too many to list by name, so this pins the rule
   that stands in for the list. Importing the module must not start a server, or this file
   would hold the port and never exit. */
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileFor } from "../src/serve.mjs";
import { FONT_PATHS, STATIC_ASSETS } from "../src/build.mjs";

const HTML = "text/html; charset=utf-8";

test("the preview server serves a spec page only when its name has the page shape and the file is in dist/specs", () => {
  const root = mkdtempSync(join(tmpdir(), "forever-serve-"));
  try {
    mkdirSync(join(root, "dist", "specs"), { recursive: true });
    writeFileSync(join(root, "dist", "specs", "frost-mage.html"), "<html></html>");
    writeFileSync(join(root, "dist", "specs", "notes.txt"), "not a page");
    writeFileSync(join(root, "dist", "secret.html"), "<html></html>");

    assert.deepEqual(fileFor("/specs/frost-mage.html", root), ["specs/frost-mage.html", HTML]);
    /* The fixed files keep their names. */
    assert.deepEqual(fileFor("/", root), ["index.html", HTML]);
    assert.deepEqual(fileFor("/index.html", root), ["index.html", HTML]);
    assert.deepEqual(fileFor("/sitemap.xml", root), ["sitemap.xml", "application/xml; charset=utf-8"]);
    assert.deepEqual(fileFor("/robots.txt", root), ["robots.txt", "text/plain; charset=utf-8"]);
    for (const name of STATIC_ASSETS) assert.deepEqual(fileFor("/" + name, root), [name, name === "favicon.ico" ? "image/x-icon" : name.endsWith(".html") ? HTML : "image/png"]);
    for (const name of FONT_PATHS) assert.deepEqual(fileFor("/" + name, root), [name, name.endsWith(".woff2") ? "font/woff2" : "text/plain; charset=utf-8"]);
    assert.equal(FONT_PATHS.filter(name => name.endsWith(".woff2")).length, 3, "the three typefaces are served");
    assert.ok(STATIC_ASSETS.includes("favicon.ico"), "the root icon is served, not answered with a 404");

    /* Anything else is a 404: a file in dist that is not listed, a name of the wrong shape,
       a page with no file, and a name an object would answer to by inheritance. */
    for (const pathname of ["/secret.html", "/anything-else", "/fonts/", "/fonts/other.woff2", "/specs", "/specs/", "/specs/arms-warrior.html", "/specs/notes.txt",
      "/specs/Frost-Mage.html", "/specs/frost-mage.htm", "/specs/frost-mage.html/", "/specs/a/frost-mage.html", "/specs/..%2Fsecret.html",
      "/specs/%2e%2e/secret.html", "/specs/frost--mage.html", "/specs/frost-mage.html%00", "/specs/\\frost-mage.html", "/constructor", "/__proto__"])
      assert.equal(fileFor(pathname, root), null, pathname);
    /* What the URL parser hands the server for a dot-segment request is already outside /specs/. */
    assert.equal(new URL("/specs/../secret.html", "http://localhost").pathname, "/secret.html");
    assert.equal(new URL("/specs/%2e%2e/secret.html", "http://localhost").pathname, "/secret.html");
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test("preview serves the pre-raid page by its one name, and only once it is built", () => {
  const root = mkdtempSync(join(tmpdir(), "forever-raids-"));
  try {
    assert.equal(fileFor("/raids/pre-raid-lists.html", root), null);
    const folder = join(root, "dist", "raids");
    mkdirSync(folder, { recursive: true });
    for (const name of ["pre-raid-lists.html", "extra.html"]) writeFileSync(join(folder, name), "<html></html>");
    assert.deepEqual(fileFor("/raids/pre-raid-lists.html", root), ["raids/pre-raid-lists.html", HTML]);
    for (const path of ["/raids/", "/raids/extra.html", "/raids/Pre-raid-lists.html", "/raids/pre-raid-lists.html/", "/raids/..%2Fextra.html", "/roles/pre-raid-lists.html"])
      assert.equal(fileFor(path, root), null, path);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test("preview only serves the three role pages present in the built roles folder", () => {
  const root = mkdtempSync(join(tmpdir(), "forever-roles-"));
  try {
    assert.equal(fileFor("/roles/dps.html", root), null);
    const folder = join(root, "dist", "roles");
    mkdirSync(folder, { recursive: true });
    for (const name of ["dps", "tank", "healer"]) {
      writeFileSync(join(folder, name + ".html"), "<html></html>");
      assert.deepEqual(fileFor("/roles/" + name + ".html", root), ["roles/" + name + ".html", HTML]);
    }
    writeFileSync(join(folder, "extra.html"), "ignored");
    for (const path of ["/roles/", "/roles/extra.html", "/roles/DPS.html", "/roles/dps.html/",
      "/roles/sub/tank.html", "/roles/..%2Fdps.html", "/roles/healer.htm"]) {
      assert.equal(fileFor(path, root), null, path);
    }
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test("with no dist/specs folder a spec-page path is a 404, not an error", () => {
  const root = mkdtempSync(join(tmpdir(), "forever-serve-empty-"));
  try {
    assert.equal(fileFor("/specs/frost-mage.html", root), null);
    assert.deepEqual(fileFor("/index.html", root), ["index.html", HTML]);
  } finally { rmSync(root, { recursive: true, force: true }); }
});
