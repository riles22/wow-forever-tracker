import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";

const dir = new URL("../.github/workflows/", import.meta.url);
const read = name => readFileSync(new URL(name, dir), "utf8").replace(/\r\n/g, "\n");
const code = yml => yml.split("\n").filter(l => !l.trim().startsWith("#")).join("\n");
const template = readFileSync(new URL("../src/template.html", import.meta.url), "utf8");

test("every workflow pins its actions by commit and runs on one named image", () => {
  const files = readdirSync(dir).filter(f => f.endsWith(".yml"));
  assert.ok(files.length >= 3);
  for (const f of files) {
    const body = code(read(f));
    const uses = [...body.matchAll(/uses:\s*(\S+)/g)].map(m => m[1]);
    assert.ok(uses.every(u => /@[0-9a-f]{40}$/.test(u)), `${f}: every action pinned by commit`);
    const images = [...body.matchAll(/runs-on:\s*(\S+)/g)].map(m => m[1]);
    assert.ok(images.length > 0 && images.every(i => i === "ubuntu-24.04"), `${f}: runs on ubuntu-24.04`);
  }
});

/* A deploy that uploaded is not a deploy that changed the site. The last job reads the
   public address back and compares it with the page the run built. Its safety is its shape:
   it runs after the deploy, holds nothing, and cannot wait for ever. */
test("the deploy workflow ends by checking the served page against the page it built", () => {
  const body = code(read("deploy.yml"));
  const jobs = Object.fromEntries(body.slice(body.indexOf("\njobs:\n")).split(/\n  (?=[a-z-]+:\n)/).slice(1).map(j => [j.slice(0, j.indexOf(":")), j]));
  assert.deepEqual(Object.keys(jobs), ["build", "deploy", "verify"]);

  assert.match(jobs.build, /outputs:\n\s+page_sha256: \$\{\{ steps\.hash\.outputs\.sha256 \}\}/);
  const steps = ["npm test", "npm run build", "sha256sum dist/index.html", "upload-pages-artifact"].map(s => jobs.build.indexOf(s));
  assert.ok(steps.every(i => i >= 0) && steps.every((i, n) => n === 0 || i > steps[n - 1]), "test, build, hash, upload, in that order");
  assert.match(jobs.build, /id: hash\n\s+run: .*sha256sum dist\/index\.html.*>> "\$GITHUB_OUTPUT"/);

  const v = jobs.verify;
  assert.match(v, /needs: \[build, deploy\]/, "after the deploy, with the build's hash");
  assert.match(v, /permissions: \{\}/, "no permission");
  assert.doesNotMatch(v, /secrets\.|uses:/, "no secret and no action");
  assert.match(v, /timeout-minutes: \d+/);
  assert.match(v, /WANT: \$\{\{ needs\.build\.outputs\.page_sha256 \}\}/);
  const site = v.match(/SITE: (\S+)/)?.[1];
  assert.ok(template.includes(`<link rel="canonical" href="${site}">`), "it reads the address the page calls canonical");
  assert.match(v, /for try in( \d+)+; do/, "a bounded number of tries");
  assert.doesNotMatch(v, /while true|until /, "no open-ended wait");
  assert.match(v, /curl -fsSL --max-time \d+ -o served\.html "\$\{SITE\}\?deploy-check=\$\{GITHUB_RUN_ID\}-\$\{try\}"/, "each try asks for a fresh copy, and a failed fetch is not hashed");
  assert.match(v, /\[ "\$got" = "\$WANT" \]/);
  assert.match(v, /grep -Eq '\^\[0-9a-f\]\{64\}\$'/, "an empty or malformed hash fails instead of matching nothing");
  assert.ok(v.trimEnd().endsWith("exit 1"), "falling out of the loop is a failure");

  /* Only the deploy job may publish, and nothing in the file writes to the repository. */
  assert.match(body, /^permissions:\n  contents: read$/m);
  assert.doesNotMatch(body, /contents: write/);
  assert.equal([...body.matchAll(/pages: write/g)].length, 1);
  assert.ok(jobs.deploy.includes("pages: write"));
});

test("the repository says what it is and under what terms", () => {
  const readme = readFileSync(new URL("../README.md", import.meta.url), "utf8");
  const site = template.match(/<link rel="canonical" href="([^"]*)">/)[1];
  assert.ok(readme.includes(site), "the README links the live page");
  for (const cmd of ["npm test", "npm run build", "npm run validate"]) assert.ok(readme.includes(cmd), `the README names ${cmd}`);
  assert.doesNotMatch(readme, /github\.io/, "the old address is not the site");
  const licence = readFileSync(new URL("../LICENSE", import.meta.url), "utf8");
  assert.match(licence, /^MIT License/);
  assert.match(licence, /Copyright \(c\) \d{4} riles22/);
});
