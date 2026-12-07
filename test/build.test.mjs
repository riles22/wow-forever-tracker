import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { loadData } from "../src/load.mjs";
import { buildPayload, renderHtml, embedJson } from "../src/build.mjs";

const template = readFileSync(new URL("../src/template.html", import.meta.url), "utf8");
const payloadOf = html => JSON.parse(html.match(/<script id="payload" type="application\/json">([\s\S]*?)<\/script>/)[1]);

test("the payload carries every spec, each with a consensus and a rank in its role", () => {
  const data = loadData();
  const p = buildPayload(data);
  assert.equal(p.specs.length, data.specs.length);
  for (const s of p.specs) {
    assert.ok(s.consensus, `${s.id} has no consensus`);
    assert.ok(Number.isInteger(s.rank) && s.rank >= 1, `${s.id} has no rank`);
    assert.deepEqual(Object.keys(s.ratings), p.sources.map(x => x.id));
  }
  for (const role of p.roles) {
    const ranks = p.specs.filter(s => s.role === role).map(s => s.rank);
    assert.equal(Math.min(...ranks), 1, `${role} ranking starts at 1`);
  }
  const snapshots = data.sources.sources.flatMap(s => s.pages.map(pg => pg.snapshot)).filter(Boolean).sort();
  assert.equal(p.latestSnapshot, snapshots.at(-1));
});

test("equal consensus means share a rank (competition ranking)", () => {
  const data = structuredClone(loadData());
  const tanks = data.specs.filter(s => s.role === "Tank");
  for (const t of tanks) t.ratings = { wowhead: "A", icyveins: "A", mobalytics: "A" };
  const ranks = buildPayload(data).specs.filter(s => s.role === "Tank").map(s => s.rank);
  assert.deepEqual(ranks, tanks.map(() => 1));
});

test("the rendered page embeds the payload once and round-trips it", () => {
  const p = buildPayload(loadData());
  const html = renderHtml(template, p);
  assert.ok(!html.includes("__PAYLOAD__"));
  assert.deepEqual(payloadOf(html), JSON.parse(JSON.stringify(p)));
});

test("no data value can close the payload script element", () => {
  const p = buildPayload(loadData());
  p.sources[0].notes = "</script><script>alert(1)</script>" + String.fromCharCode(0x2028);
  const html = renderHtml(template, p);
  assert.equal(html.match(/<\/script>/g).length, template.match(/<\/script>/g).length);
  assert.equal(payloadOf(html).sources[0].notes, p.sources[0].notes);
  assert.ok(!embedJson("<").includes("<"));
});

test("the masthead links the retail tracker once, and shows this page as plain text", () => {
  const nav = template.match(/<nav class="games"[\s\S]*?<\/nav>/)?.[0] ?? "";
  const hrefs = [...nav.matchAll(/href="([^"]*)"/g)].map(m => m[1]);
  assert.deepEqual(hrefs, ["https://riles22.github.io/wow-class-tracker/"]);
  assert.match(nav, /<span aria-current="page"[^>]*>Forever<\/span>/);
});

test("the template holds no Forever data of its own", () => {
  for (const word of ["Survival", "Retribution", "1.60.1", "2026-11"]) {
    assert.ok(!template.includes(word), `template.html mentions "${word}"; data belongs in data/`);
  }
  assert.throws(() => renderHtml("<p>no marker</p>", {}), /exactly once/);
});
