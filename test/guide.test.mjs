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
import { SEEN_OUTCOMES } from "../src/validate.mjs";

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

test("Codex reaches the guide and every procedure", () => {
  const agents = text("AGENTS.md");
  assert.ok(agents.includes("(CLAUDE.md)"));
  for (const skill of readdirSync(join(root, ".claude", "skills"))) assert.ok(agents.includes(`.claude/skills/${skill}/SKILL.md`), skill);
});

test("the numbers and lists the guide states match the code", () => {
  assert.ok(guide.includes(`(${PAGE_LIMIT.raw} KiB raw, ${PAGE_LIMIT.gzip} KiB`), "the page limit");
  for (const d of HOTFIX_DIRECTIONS) assert.ok(guide.includes("`" + d + "`"), "hotfix direction " + d);
  for (const o of SEEN_OUTCOMES) assert.ok(guide.includes("`" + o + "`"), "video outcome " + o);
  const commands = JSON.parse(text("package.json")).scripts;
  for (const [, name] of guide.matchAll(/npm run ([a-z:]+)/g)) assert.ok(commands[name], "npm run " + name);
});
