import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";

const dir = new URL("../.github/workflows/", import.meta.url);
const read = name => readFileSync(new URL(name, dir), "utf8").replace(/\r\n/g, "\n");
const code = yml => yml.split("\n").filter(l => !l.trim().startsWith("#")).join("\n");
const template = readFileSync(new URL("../src/template.html", import.meta.url), "utf8");
const skill = readFileSync(new URL("../.claude/skills/watch-creators/SKILL.md", import.meta.url), "utf8").replace(/\s+/g, " ");

test("every workflow pins its actions by commit and runs on one named image and one Node", () => {
  const files = readdirSync(dir).filter(f => f.endsWith(".yml"));
  assert.ok(files.length >= 3);
  for (const f of files) {
    const body = code(read(f));
    const uses = [...body.matchAll(/uses:\s*(\S+)/g)].map(m => m[1]);
    assert.ok(uses.every(u => /@[0-9a-f]{40}$/.test(u)), `${f}: every action pinned by commit`);
    const images = [...body.matchAll(/runs-on:\s*(\S+)/g)].map(m => m[1]);
    assert.ok(images.length > 0 && images.every(i => i === "ubuntu-24.04"), `${f}: runs on ubuntu-24.04`);
    const nodes = [...body.matchAll(/node-version:\s*(\S+)/g)].map(m => m[1]);
    assert.deepEqual(nodes, uses.filter(u => u.startsWith("actions/setup-node@")).map(() => '"26"'), `${f}: every job names Node 26`);
  }
});

test("CI and publishing keep checkout credentials out of scripts and bound job runtime", () => {
  for (const name of ["ci", "deploy", "hotfixes"]) {
    const body = code(read(name + ".yml"));
    const jobs = body.split("\njobs:\n")[1].split(/\n  (?=[a-z-]+:\n)/);
    for (const job of jobs) assert.match(job, /timeout-minutes: [1-9]\d*/, name);
    const checkouts = body.split("uses: actions/checkout@").slice(1);
    assert.ok(checkouts.length);
    for (const c of checkouts) assert.match(c.split("\n      - ")[0], /persist-credentials: false/);
    if (name !== "ci") assert.match(jobs[0], /if: github\.ref == 'refs\/heads\/main'/);
  }
  const ci = code(read("ci.yml"));
  assert.doesNotMatch(ci, /: write|secrets\.|pull_request_target/);
  assert.match(ci, /npm install --no-save --ignore-scripts .+playwright@\d+\.\d+\.\d+/);
  assert.match(ci, /REQUIRE_UI: "1"/);
});

test("main pushes, pull requests and manual runs check both browser suites in each engine", () => {
  const ci = code(read("ci.yml"));
  const [triggers, jobs] = ci.split("\njobs:\n");
  assert.match(triggers, /^  push:\n    branches: \[main\]$/m);
  assert.match(triggers, /^  pull_request:$/m);
  assert.match(triggers, /^  workflow_dispatch:$/m);
  const [unit, ui] = jobs.split("\n  ui:\n");
  assert.match(unit, /if: github\.event_name != 'push'/, "deploy already tests pushes");
  assert.doesNotMatch(ui, /^    (?:if|needs):|continue-on-error:|run: npm test/m);
  assert.match(ui, /fail-fast: false/);
  assert.match(ui, /browser: \[chromium, firefox, webkit\]/);
  assert.ok(ui.includes("PLAYWRIGHT_BROWSER: ${{ matrix.browser }}"));
  assert.ok(ui.includes('npx playwright install --with-deps "$PLAYWRIGHT_BROWSER"'));
  assert.match(ui, /REQUIRE_UI: "1"/);
  const suites = ui.match(/run: node --test (.+)/)?.[1].split(/\s+/) ?? [];
  for (const file of ["test/ui.test.mjs", "test/landing-ui.test.mjs"]) {
    assert.ok(suites.includes(file), file);
  }
});

/* Owner decision 2026-12-23. With a shorter wait, a slow day at Ubuntu's package server leaves an
   ordinary morning open for the maintainer while its browser jobs are still on their way to passing. */
test("the morning run waits for the browser jobs as long as they may take", () => {
  const limit = code(read("ci.yml")).split("\n  ui:\n")[1].match(/timeout-minutes: (\d+)/)[1];
  const waits = [...skill.matchAll(/three `ui` jobs, (\d+) minutes at most|inside the same (\d+) minutes/g)].map(m => m[1] ?? m[2]);
  assert.deepEqual(waits, [limit, limit, limit], "steps 10 and 11 of watch-creators, against ci.yml");
});

/* A pushed file or address is public for good, so the first ask comes before the push (audit 2026-12-25). */
test("the morning run asks the merge check before it pushes, again before it merges, and stops at verify", () => {
  const step = n => skill.slice(skill.indexOf(` ${n}. **`), skill.indexOf(` ${n + 1}. **`));
  const [ask, push] = ["Run `node src/merge-check.mjs` once before pushing.", "Push `claude/creator-watch` by name."].map(s => step(10).indexOf(s));
  assert.ok(ask > 0 && ask < push, "step 10");
  assert.ok(step(10).includes("If it names a commit address, or a file outside the morning's own that an open pull request does not already hold, do not push."));
  assert.ok(step(11).includes("Run `node src/merge-check.mjs` again after the push."));
  assert.ok(step(11).includes("Stop when `verify` ends; do not wait for the tests on `main`."));
});

test("the hotfix push uses a path-limited commit and credentials only for push and dispatch", () => {
  const body = code(read("hotfixes.yml"));
  assert.match(body, /git commit --only .* -- data\/hotfixes\.json$/m);
  const tokenSteps = body.split("\n      - ").filter(s => s.includes("github.token"));
  assert.equal(tokenSteps.length, 2);
  assert.match(tokenSteps[0], /GIT_CONFIG_KEY_0: credential\.https:\/\/github\.com\.helper/);
  assert.match(tokenSteps[0], /!gh auth git-credential/);
  assert.match(tokenSteps[0], /git push origin HEAD:main/);
  assert.match(tokenSteps[1], /gh workflow run deploy.yml --ref main/);
});

test("the read-only daily summary runs on unchanged hotfix days and validated PRs", () => {
  for (const [workflow, before, after] of [
    ["hotfixes", "node src/fetch-hotfixes.mjs", "id: diff"],
    ["ci", "npm run validate", "npm test"]
  ]) {
    const body = code(read(workflow + ".yml"));
    const step = 'run: node src/daily-status.mjs >> "$GITHUB_STEP_SUMMARY"';
    assert.equal(body.split(step).length, 2);
    assert.ok(body.includes(before) && body.indexOf(before) < body.indexOf(step) && body.indexOf(step) < body.indexOf(after));
    assert.doesNotMatch(body.split("\n      - ").find(s => s.includes(step)), /if:|continue-on-error:/);
  }
});

/* A deploy that uploaded is not a deploy that changed the site. The last job reads the
   public address back and compares it with the page the run built. Its safety is its shape:
   it runs after the deploy, holds nothing, and cannot wait for ever. */
test("the deploy workflow ends by checking the served page against the page it built", () => {
  const body = code(read("deploy.yml"));
  const jobs = Object.fromEntries(body.slice(body.indexOf("\njobs:\n")).split(/\n  (?=[a-z-]+:\n)/).slice(1).map(j => [j.slice(0, j.indexOf(":")), j]));
  assert.deepEqual(Object.keys(jobs), ["build", "deploy", "verify", "announce"]);

  assert.match(jobs.build, /outputs:\n\s+page_sha256: \$\{\{ steps\.hash\.outputs\.sha256 \}\}/);
  const steps = ["npm run validate", "npm test", "npm run build", "sha256sum dist/index.html", "upload-pages-artifact"].map(s => jobs.build.indexOf(s));
  assert.ok(steps.every(i => i >= 0) && steps.every((i, n) => n === 0 || i > steps[n - 1]), "test, build, hash, upload, in that order");
  assert.match(jobs.build, /id: hash\n\s+run: .*sha256sum dist\/index\.html.*>> "\$GITHUB_OUTPUT"/);

  const v = jobs.verify;
  assert.match(v, /needs: \[build, deploy\]/, "after the deploy, with the build's hash");
  assert.match(v, /permissions: \{\}/, "no permission");
  assert.doesNotMatch(v, /secrets\.|uses:/, "no secret and no action");
  assert.match(v, /timeout-minutes: \d+/);
  assert.match(v, /WANT: \$\{\{ needs\.build\.outputs\.page_sha256 \}\}/);
  assert.equal(v.split('[ "$status" = 200 ]').length - 1, 2, "both checks require HTTP 200 without a redirect");
  const site = v.match(/SITE: (\S+)/)?.[1];
  assert.ok(template.includes(`<link rel="canonical" href="${site}">`), "it reads the address the page calls canonical");
  assert.match(v, /for try in( \d+)+; do/, "a bounded number of tries");
  assert.doesNotMatch(v, /while true|until /, "no open-ended wait");
  assert.match(v, /curl -fsS --max-time \d+ -o served\.html -w '%\{http_code\}' "\$\{SITE\}\?deploy-check=\$\{GITHUB_RUN_ID\}-\$\{try\}"/, "each try asks for a fresh copy, and a failed fetch is not hashed");
  assert.match(v, /\[ "\$got" = "\$WANT" \]/);
  assert.match(v, /grep -Eq '\^\[0-9a-f\]\{64\}\$'/, "an empty or malformed hash fails instead of matching nothing");
  assert.ok(v.trimEnd().endsWith("exit 1"), "falling out of the loop is a failure");

  // Verify every spec page, all three role pages and the pre-raid page after the main page.
  assert.ok(jobs.build.includes("content_pages: ${{ steps.page-hashes.outputs.manifest }}"));
  assert.ok(jobs.build.includes("expected_specs: ${{ steps.page-hashes.outputs.expected_specs }}"));
  assert.ok(jobs.build.includes('require("./data/specs.json").length'));
  assert.ok(jobs.build.includes('specs=(specs/*.html)'));
  assert.ok(jobs.build.includes('[ "${#specs[@]}" != "$expected" ]'));
  const hashAt = jobs.build.indexOf('for page in "${specs[@]}" roles/dps.html roles/tank.html roles/healer.html raids/pre-raid-lists.html; do');
  assert.match(jobs.build.slice(hashAt), /test -s "\$page"\n\s+digest="\$\(sha256sum "\$page".*\n\s+echo "\$\{digest\}  \$\{page\}"/);
  assert.ok(jobs.build.indexOf("npm run build") < hashAt && hashAt < jobs.build.indexOf("upload-pages-artifact"), "hashed after the build, before the upload");
  const [first, second] = v.split(/\n      - name: /).slice(1);
  assert.ok(first && second, "two steps: the tracker page, then every other page");
  assert.ok(first.trimEnd().endsWith("exit 1") && !first.includes("PAGES"), "the tracker page's step is unchanged and still fails by falling out of its loop");
  assert.ok(second.includes("PAGES: ${{ needs.build.outputs.content_pages }}"));
  assert.ok(second.includes("EXPECTED_SPECS: ${{ needs.build.outputs.expected_specs }}"));
  assert.equal(second.match(/SITE: (\S+)/)?.[1], site, "the same address");
  const checks = second.slice(0, second.indexOf("curl "));
  assert.ok(checks.includes("grep -Ec '^[0-9a-f]{64}  specs/[a-z0-9]+(-[a-z0-9]+)*\\.html$' pages.txt"));
  assert.ok(checks.includes("grep -Ec '^[0-9a-f]{64}  roles/(dps|tank|healer)\\.html$' pages.txt"));
  assert.ok(checks.includes("grep -Ec '^[0-9a-f]{64}  raids/pre-raid-lists\\.html$' pages.txt"));
  assert.ok(checks.includes("sort -u"));
  for (const guard of ['"$specs" = 0', '"$specs" != "$EXPECTED_SPECS"', '"$roles" != 3', '"$raid" != 1',
    '"$total" != "$((specs + roles + raid))"', '"$total" != "$unique"']) {
    assert.ok(checks.includes(guard) && checks.indexOf(guard) < checks.indexOf("exit 1"), guard);
  }
  assert.match(second, /for try in( \d+)+; do/, "a bounded number of tries");
  assert.doesNotMatch(second, /while true|until /);
  assert.match(second, /curl -fsS --max-time \d+ -o served\.html -w '%\{http_code\}' "\$\{SITE\}\$\{page\}\?deploy-check=\$\{GITHUB_RUN_ID\}-\$\{try\}"/, "each page is asked for fresh, and a failed fetch is not hashed");
  assert.match(second, /if \[ "\$got" != "\$want" \]; then\n[\s\S]*?wrong=\$\(\(wrong \+ 1\)\)/, "one wrong page is enough");
  assert.match(second, /if \[ "\$wrong" -eq 0 \]; then\n[\s\S]*?exit 0/);

  /* Only the deploy job may publish, and nothing in the file writes to the repository. */
  assert.match(body, /^permissions:\n  contents: read$/m);
  assert.doesNotMatch(body, /contents: write/);
  assert.equal([...body.matchAll(/pages: write/g)].length, 1);
  assert.ok(jobs.deploy.includes("pages: write"));

  /* IndexNow (2026-12-09): one more job tells Bing which pages to read again. It runs only
     after the served pages were checked, may read the repository and nothing more, holds
     no secret, and a failure in it does not fail the run. */
  const a = jobs.announce;
  assert.match(a, /needs: verify\n/, "only a verified deploy is announced");
  assert.match(a, /continue-on-error: true\n/, "a refusal or an outage does not fail the run");
  assert.match(a, /permissions:\n\s+contents: read\n/);
  assert.doesNotMatch(a, /secrets\.|pages: write|id-token|contents: write/);
  assert.match(a, /persist-credentials: false/);
  assert.match(a, /timeout-minutes: \d+/);
  assert.ok(a.trimEnd().endsWith("run: node src/indexnow.mjs"), "its last step is the submission");
  assert.equal(body.split("node src/indexnow.mjs").length - 1, 1, "one submission a deploy");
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
