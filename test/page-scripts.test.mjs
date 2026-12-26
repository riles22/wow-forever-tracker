/* The refresh skill's page scripts run in a browser these tests do not have. Here each one runs on a
   made-up page of its outlet's shape, and its answer has to survive the browser tool, which cuts any
   single string at 1,000 characters (audit 2026-12-25). */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const skill = readFileSync(new URL("../.claude/skills/refresh-tiers/SKILL.md", import.meta.url), "utf8").replace(/\r\n/g, "\n");
const parts = skill.split("\n### ").filter(part => part.includes("\n```js\n"));
const AsyncFunction = (async () => {}).constructor;
// The tool answers with the value of the last line.
const run = (part, document) => {
  const lines = part.split("\n```js\n")[1].split("\n```")[0].split("\n");
  return new AsyncFunction("document", "setTimeout", [...lines.slice(0, -1), "return " + lines.at(-1)].join("\n"))(document, done => done());
};

const names = Array.from({ length: 20 }, (_, i) => `Made-up Spec ${i} Class`), best = names.slice(0, 5), rest = names.slice(5);
const showing = innerText => ({ title: "Fixture | Site", body: { innerText }, querySelector: () => ({ innerText }) });
const row = cells => ({ cells: cells.map(innerText => ({ innerText })) });
const next = page => ({ title: "Fixture | Site", getElementById: () => ({ textContent: JSON.stringify({ props: { pageProps: { page } } }) }) });

const pages = {
  "Wowhead": [showing(`Updated: 1/1/2099 Patch 9.9.9\nTIER LIST FOR WOW\nS\n${best.join("\n")}\nA\n${rest.join("\n")}\nHow We Ranked\nChangelog\nDate\n1/1/2099`),
    a => { for (const n of names) assert.ok(a.list.includes(n), n); assert.equal(a.p, "Patch 9.9.9"); }],
  // The write-ups under the list, each opening with its class and spec, are far longer than the list.
  "Icy Veins": [showing(`Last Updated: 1 Jan. 2099\nTier List for World of Warcraft Forever\nIntro\nTier List for World of Warcraft Forever\nS\t\n${best.join("\n")}\n\n` +
    `A\t\n${rest.join("\n")}\n\nClass\n${best[0]}\nCurrent Tier: S\n${("A made-up write-up. ".repeat(20) + "\n").repeat(5)}Changelog\n1 Jan. 2099: Update.`),
    a => { assert.deepEqual(a.list, ["S\t", ...best, "A\t", ...rest, "Class", best[0]]); assert.match(a.changelog, /1 Jan\. 2099/); }],
  "Mobalytics": [showing(`Updated on\nJan 1, 2099\nIntro\nS\n${best.map(n => n + " - Talents, Rotations & More").join("\n")}\nA\n${rest.join("\n")}\nMore Tier Lists\nStray`),
    a => { assert.deepEqual(a.list, ["S", ...best, "A", ...rest]); assert.match(a.u, /Jan 1, 2099/); }],
  "Archon": [next({ lastUpdated: "2099-01-01", totalParses: 9, specTierListSection: { tierLists: [{ metric: "popularity", tiers: [] },
    { metric: "throughput", tiers: [["S", best], ["A", rest]].map(([tier, specs]) => ({ tier, entries: specs.map(name => [{ name }]) })) }] } }),
    a => assert.deepEqual(a.list, ["S: " + best.join(", "), "A: " + rest.join(", ")])],
  "Warcraft Logs": [{ ...showing("50th Percentile"), querySelectorAll: () => [{ querySelectorAll: () => names.map(n => row(["Class ", n, "61.25", "99.99", "1,234"])) }] },
    a => assert.deepEqual(a, ["Fixture | Site", true, ...names.map(n => `Class | ${n} | 61.25 | 99.99 | 1,234`)])]
};

test("every page script in the refresh skill is run here", () => {
  assert.deepEqual(parts.map(part => part.split(" (")[0]), Object.keys(pages));
});
for (const [i, [outlet, [document, check]]] of Object.entries(pages).entries()) test(`the ${outlet} page script answers in pieces the browser tool leaves whole`, async () => {
  const answer = await run(parts[i], document);
  assert.equal(typeof answer, "object", "one long string would be cut");
  for (const piece of Object.values(answer).flat()) assert.ok(String(piece).length <= 1000, String(piece).slice(0, 60));
  check(answer);
});
