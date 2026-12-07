/* data/ + src/template.html -> dist/index.html, one self-contained page.
   The build refuses to run on validation errors. Nothing here reads the clock, so the
   same data always builds the same page. */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { ROOT, loadData } from "./load.mjs";
import { ROLES, consensusFor } from "./normalize.mjs";
import { validateData } from "./validate.mjs";

/* Competition ranking within a role on the consensus mean: equal means share a rank
   (1, 1, 3). Unrated specs get no rank. */
function rankWithin(rows) {
  const rated = rows.filter(r => r.consensus).sort((a, b) => b.consensus.mean - a.consensus.mean);
  rated.forEach((r, i) => {
    r.rank = i > 0 && rated[i - 1].consensus.mean === r.consensus.mean ? rated[i - 1].rank : i + 1;
  });
  for (const r of rows) if (!r.consensus) r.rank = null;
}

/* The Discord lane, per spec: an author's newest note per spec (a superseded one is kept in
   the data and left off the page), and the bugs filed on the spec or on its whole class,
   open ones first. Display only: nothing here is read by consensusFor or the ranking. */
function discordFor(discord) {
  const d = discord ?? {};
  const experts = new Map((d.experts ?? []).map(e => [e.id, e]));
  const live = (d.notes ?? []).filter(n => !n.supersededBy);
  const newestFirst = (a, b) => b.localeCompare(a);
  return {
    notes: s => live.filter(n => (n.spec !== undefined ? n.spec === s.id : n.class === s.class)).sort((a, b) => newestFirst(a.date, b.date)).map(n => {
      const e = experts.get(n.expert);
      return { date: n.date, text: n.text, who: e.name, role: e.mark.role, server: e.mark.server, channel: n.channel, classWide: n.spec === undefined };
    }),
    bugs: s => (d.bugs ?? []).filter(b => (b.spec !== undefined ? b.spec === s.id : b.class === s.class))
      .sort((a, b) => (a.status === b.status ? newestFirst(a.reported, b.reported) : a.status === "open" ? -1 : 1))
      .map(b => ({
        title: b.title, detail: b.detail ?? null, reported: b.reported,
        where: `${b.expert ? experts.get(b.expert).name + ", " : ""}${b.server} ${b.channel}`,
        status: b.status, fixed: b.fixed ?? null, fixedNote: b.fixedNote ?? null, classWide: b.spec === undefined
      })),
    summary: { servers: (d.servers ?? []).map(s => s.name), through: d.scan?.through ?? null }
  };
}

export function buildPayload({ specs, sources, scales, discord }) {
  const tierSources = sources.sources.filter(s => s.kind === "tier-list");
  const lane = discordFor(discord);
  const rows = specs.map(s => {
    const c = consensusFor(s.ratings, tierSources, scales);
    return {
      id: s.id, class: s.class, spec: s.spec, role: s.role,
      ratings: Object.fromEntries(tierSources.map(src => [src.id, s.ratings?.[src.id] ?? null])),
      consensus: c && { tier: c.tier, score: c.score, mean: c.mean, spread: c.spread, split: c.split, count: c.count },
      notes: lane.notes(s), bugs: lane.bugs(s)
    };
  });
  for (const role of ROLES) rankWithin(rows.filter(r => r.role === role));
  const snapshots = tierSources.flatMap(s => s.pages.map(p => p.snapshot)).filter(Boolean).sort();
  return {
    patch: { label: sources.patch.label, asOf: sources.patch.asOf },
    latestSnapshot: snapshots.at(-1) ?? null,
    roles: ROLES,
    sources: tierSources.map(s => ({
      id: s.id, name: s.name, notes: s.notes ?? null,
      tiers: scales.scales[s.scale].tiers,
      values: scales.scales[s.scale].values,
      pages: s.pages.map(p => ({ role: p.role, label: p.label, url: p.url, snapshot: p.snapshot, pageDate: p.pageDate, listChanged: p.listChanged }))
    })),
    bands: scales.consensus.bands,
    spreadThreshold: scales.consensus.spreadThreshold,
    notListed: sources.notListed ?? [],
    discord: lane.summary,
    specs: rows
  };
}

/* JSON inside a <script> block: escape "<" so no value can close the element, and the
   two line separators JSON allows but older script parsers do not. */
const LS = String.fromCharCode(0x2028), PS = String.fromCharCode(0x2029);
const LINE_SEPS = new RegExp(`[${LS}${PS}]`, "g");

export function embedJson(value) {
  return JSON.stringify(value).replace(/</g, "\\u003c").replace(LINE_SEPS, c => c === LS ? "\\u2028" : "\\u2029");
}

export function renderHtml(template, payload) {
  const marker = "__PAYLOAD__";
  const at = template.indexOf(marker);
  if (at === -1 || template.indexOf(marker, at + 1) !== -1) throw new Error("template.html must contain __PAYLOAD__ exactly once");
  return template.slice(0, at) + embedJson(payload) + template.slice(at + marker.length);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const data = loadData();
  const errors = validateData(data);
  if (errors.length) {
    console.error(`build refused, ${errors.length} validation error(s):\n` + errors.map(e => "  - " + e).join("\n"));
    process.exit(1);
  }
  const payload = buildPayload(data);
  const html = renderHtml(readFileSync(join(ROOT, "src", "template.html"), "utf8"), payload);
  mkdirSync(join(ROOT, "dist"), { recursive: true });
  writeFileSync(join(ROOT, "dist", "index.html"), html);
  const rated = payload.specs.filter(s => s.consensus).length;
  console.log(`dist/index.html written: ${payload.specs.length} specs, ${rated} with a consensus, ${payload.sources.length} outlets, lists read ${payload.latestSnapshot ?? "never"}`);
}
