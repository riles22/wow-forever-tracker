/* The guide loads in every session, so it is held to a size, its links have to resolve, and the
   few numbers it states are checked against the code that owns them. If one fails, correct the
   guide. Never pin anything the morning run or the hotfix job can change. */
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { PAGE_LIMIT } from "../src/build.mjs";
import { HOTFIX_DIRECTIONS } from "../src/hotfixes.mjs";
import { SEEN_OUTCOMES, TAKE_MAX } from "../src/validate.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const text = name => readFileSync(join(root, name), "utf8").replace(/\r\n/g, "\n");
const guide = text("CLAUDE.md");

test("the guide stays short enough to load in every session", () => {
  const size = Buffer.byteLength(guide);
  assert.ok(size < 28 * 1024, `CLAUDE.md is ${size} bytes: move reasons and history to docs/project-record.md`);
});

test("every relative link in the guide, the record, AGENTS.md and the README resolves", () => {
  for (const file of ["CLAUDE.md", "AGENTS.md", "README.md", "docs/project-record.md"]) {
    const links = [...text(file).matchAll(/\]\((?!https?:|#)([^)#\s]+)(?:#[^)]*)?\)/g)].map(m => m[1]);
    assert.ok(links.length, file);
    for (const link of links) assert.ok(existsSync(join(root, dirname(file), link)), `${file} links to ${link}`);
  }
});

test("public read credits and run logs omit local paths, device IDs and named browser profiles", () => {
  const check = (value, file) => {
    const privateDetail = /[A-Z]:[\\/]+Users[\\/]|\/(?:Users|home)\/\S+|\bdevice(?: id)?[\s:=]+\x60?[a-f0-9]{8}\b|\b\w+'s (?:Brave|Chrome|Firefox)\b/i;
    assert.ok(!privateDetail.test(value), file);
  };
  for (const skill of readdirSync(join(root, ".claude", "skills"), { withFileTypes: true })) {
    if (!skill.isDirectory()) continue;
    const file = `.claude/skills/${skill.name}/log.md`;
    if (existsSync(join(root, file))) check(text(file), file);
  }
  for (const day of readdirSync(join(root, "data", "reads")).filter(name => name.endsWith(".json"))) {
    check(JSON.parse(text(`data/reads/${day}`)).readBy, day);
  }
  check(JSON.parse(text("data/warcraftlogs.json")).read.by, "warcraftlogs.json");
});

test("Codex reaches the guide and every procedure", () => {
  const agents = text("AGENTS.md");
  assert.ok(agents.includes("(CLAUDE.md)"));
  for (const skill of readdirSync(join(root, ".claude", "skills"))) assert.ok(agents.includes(`.claude/skills/${skill}/SKILL.md`), skill);
});

/* The scheduled run stops at a checkout that is not clean, and git checks a branch out in one place
   only (audit 2026-12-25). */
test("both agents are told to leave the main checkout alone, and a worktree inside it does not dirty it", () => {
  assert.ok(guide.replace(/\s+/g, " ").includes("never check out `main` or `claude/creator-watch` in a worktree"));
  assert.ok(text("AGENTS.md").replace(/\s+/g, " ").includes("on a branch in a git worktree of its own"));
  assert.ok(text(".gitignore").split("\n").includes(".claude/worktrees/"));
});

test("the numbers and lists the guide states match the code", () => {
  assert.ok(guide.includes(`(${PAGE_LIMIT.raw} KiB raw, ${PAGE_LIMIT.gzip} KiB`), "the page limit");
  for (const d of HOTFIX_DIRECTIONS) assert.ok(guide.includes("`" + d + "`"), "hotfix direction " + d);
  for (const o of SEEN_OUTCOMES) assert.ok(guide.includes("`" + o + "`"), "video outcome " + o);
  const commands = JSON.parse(text("package.json")).scripts;
  for (const [, name] of guide.matchAll(/npm run ([a-z:]+)/g)) assert.ok(commands[name], "npm run " + name);
});

/* What makes a take is said twice in the creator skill: where it is defined, and where a run files
   each video. While the two could be read apart, one creator's build guide gave two takes and the
   next one none (audit 2026-12-25). */
test("the creator skill files a video by its own definition of a take, and says when a live one is replaced", () => {
  const skill = text(".claude/skills/watch-creators/SKILL.md").replace(/\s+/g, " ");
  const part = (from, to) => skill.slice(skill.indexOf(from), skill.indexOf(to));
  const definition = part("## What a take is", "## Each run");
  assert.ok(definition.includes(`${TAKE_MAX} characters at most`), "the limit the validator holds");
  for (const rule of ["A placing alone is not a take", "A number names its measure", "says how much of it comes from gear",
    "replace each one that quotes the old list"]) assert.ok(definition.includes(rule), rule);
  assert.ok(part("8. **Read and decide**", "9. **Record coverage").includes("nothing that makes a take (above): `none`"), "step 8 leans on the definition");
  assert.ok(part("7. **Captions.**", "8. **Read and decide**").includes("When the date of a page a live take cites moves"), "step 7 watches the written pages");
});

test("the community bug tracker is a pointer wherever it is named, never a source", () => {
  for (const file of ["CLAUDE.md", ".claude/skills/discord-scan/SKILL.md"]) {
    const [, ...after] = text(file).replace(/\s+/g, " ").split("ClassicWoWCommunity/forever-bugs");
    assert.equal(after.length, 1, `${file} names it once`);
    assert.match(after[0].slice(0, 200), /\bpointer\b[^.]*\bnot a source\b/, file);
  }
});

/* The scheduled scan leaves a quiet bug thread closed. The exception stands beside that rule too, or a
   run that follows the rule never acts on what the tracker told it (audit 2026-12-25). */
test("an issue updated on the bug tracker sends the scan to a thread it would leave closed", () => {
  const skill = text(".claude/skills/discord-scan/SKILL.md").replace(/\s+/g, " ");
  const bullet = name => skill.slice(skill.indexOf(`- **${name}**`)).split(" - **")[0];
  assert.match(bullet("Open bugs."), /do not open it, unless the public bug tracker/);
  assert.match(bullet("A public bug tracker exists."), /updated since `scan\.through`, read the bug's own server again, even if/);
});
