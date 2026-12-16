/* Merge one refresh's tier-list reads into data/.

   node src/apply-ratings.mjs <reads.json> [--dry-run]

   reads.json:
   {
     "readOn": "YYYY-MM-DD",                     // the day the pages were read
     "patch":   { "label", "readFrom" },         // optional: the patch label an outlet printed
     "pages":   [{ "source", "role", "pageDate", "listChanged" }],
     "ratings": [{ "source", "role", "class", "spec", "tier" }]
   }

   `patch` is how sources.json's patch label and its date move: label as the outlet prints
   it, readFrom the outlet's id, and the date is readOn. Until 2026-12-08 nothing wrote it,
   so its date stayed at the first read's. A read may carry `patch` alone.

   Every (source, role) in ratings needs a pages entry and the reverse, and each such
   block must name EVERY roster spec of that role: a spec the list leaves out is sent as
   tier null. Rows match the roster by class + role + spec name or alias, case-insensitive.
   Anything unmatched, duplicated, off-scale or incomplete refuses the whole file and
   writes nothing. Only the pages actually read get a new snapshot date. */
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { loadData, saveData } from "./load.mjs";
import { isIsoDate, validateData } from "./validate.mjs";
import { matchesRating } from "./normalize.mjs";

/* `today` (YYYY-MM-DD) is the caller's clock: the command line passes it, so a read dated
   after today is refused; a test or a replay leaves it out and nothing reads a clock. */
export function applyRatings(data, input, { today = null } = {}) {
  const errors = [];
  const specs = structuredClone(data.specs);
  const sources = structuredClone(data.sources);
  const srcById = new Map(sources.sources.map(s => [s.id, s]));
  const readOn = input?.readOn;
  if (!isIsoDate(readOn)) errors.push("readOn must be a real YYYY-MM-DD date");
  else if (today && readOn > today) errors.push(`readOn ${readOn} is in the future (today is ${today})`);
  const refused = () => ({ errors, changes: [], data });
  for (const field of ["pages", "ratings"]) {
    if (!Array.isArray(input?.[field]) || input[field].some(r => !r || typeof r !== "object" || Array.isArray(r))) {
      errors.push(`${field} must be an array of records`);
    }
  }
  if (errors.length) return refused();
  if (!input.pages.length && !input.ratings.length && input.patch === undefined) errors.push("a read needs pages or a patch");

  const patch = input?.patch;
  if (patch !== undefined) {
    if (!patch || typeof patch.label !== "string" || !srcById.has(patch.readFrom)) errors.push("patch needs a label and readFrom, the id of the outlet that printed it");
    else if (typeof readOn === "string" && sources.patch?.asOf > readOn) errors.push(`patch: sources.json already holds a patch label read ${sources.patch.asOf}, after this read`);
  }

  const pageKeys = new Set();
  for (const p of input.pages) {
    const k = `${p.source}|${p.role}`;
    if (pageKeys.has(k)) errors.push(`pages: ${p.source} ${p.role} is listed twice`);
    pageKeys.add(k);
    const src = srcById.get(p.source);
    if (!src) { errors.push(`pages: unknown source "${p.source}"`); continue; }
    const page = src.pages.find(pg => pg.role === p.role);
    if (!page) errors.push(`pages: ${p.source} has no ${p.role} page in sources.json`);
    else if (page.snapshot > readOn) errors.push(`pages: ${p.source} ${p.role} already has a newer snapshot (${page.snapshot}) than ${readOn}`);
    for (const field of ["pageDate", "listChanged"]) {
      if (p[field] === undefined) errors.push(`pages: ${p.source} ${p.role} needs ${field} (send null if unstated)`);
    }
  }

  const rowKeys = new Set(), seen = new Set();
  const changes = [];
  for (const r of input.ratings) {
    const label = `${r.spec} ${r.class} (${r.role}) from ${r.source}`;
    const src = srcById.get(r.source);
    if (!src) { errors.push(`ratings: ${label}: unknown source`); continue; }
    rowKeys.add(`${r.source}|${r.role}`);
    const matches = specs.filter(s => matchesRating(s, r));
    if (matches.length !== 1) { errors.push(`ratings: ${label}: ${matches.length ? "matches more than one" : "matches no"} roster spec`); continue; }
    const spec = matches[0];
    const k = `${r.source}|${spec.id}`;
    if (seen.has(k)) { errors.push(`ratings: ${label}: listed twice`); continue; }
    seen.add(k);
    const tier = r.tier;
    if (tier === undefined) { errors.push(`ratings: ${label}: missing tier (send null if the list leaves it out)`); continue; }
    if (tier !== null && !data.scales.scales[src.scale]?.tiers.includes(tier)) { errors.push(`ratings: ${label}: tier "${tier}" is not in scale "${src.scale}"`); continue; }
    const before = Object.hasOwn(spec.ratings, r.source) ? spec.ratings[r.source] : undefined;
    if (before !== tier) changes.push({ id: spec.id, name: `${spec.spec} ${spec.class}`, role: spec.role, source: r.source, before: before ?? null, after: tier, isNew: before === undefined });
    spec.ratings[r.source] = tier;
  }

  for (const k of rowKeys) if (!pageKeys.has(k)) errors.push(`ratings for ${k.replaceAll("|", " ")} have no pages entry (its dates)`);
  for (const k of pageKeys) {
    if (!rowKeys.has(k)) { errors.push(`pages entry ${k.replaceAll("|", " ")} has no ratings`); continue; }
    const [source, role] = k.split("|");
    for (const s of specs) {
      if (s.role === role && !seen.has(`${source}|${s.id}`)) errors.push(`${source} ${role}: no row for ${s.spec} ${s.class} (send tier null if the list leaves it out)`);
    }
  }

  if (errors.length === 0) {
    if (patch) sources.patch = { label: patch.label, readFrom: patch.readFrom, asOf: readOn };
    for (const p of input.pages) {
      const pg = srcById.get(p.source).pages.find(x => x.role === p.role);
      pg.snapshot = readOn;
      pg.pageDate = p.pageDate;
      pg.listChanged = p.listChanged;
    }
    errors.push(...validateData({ specs, sources, scales: data.scales }, { today }));
  }
  return errors.length ? refused() : { errors, changes, data: { ...data, specs, sources } };
}

export function describeChanges(changes) {
  const moved = changes.filter(c => !c.isNew);
  const added = changes.filter(c => c.isNew);
  const lines = [];
  lines.push(`${moved.length} letter change(s), ${added.length} new entr${added.length === 1 ? "y" : "ies"}`);
  for (const c of moved) lines.push(`  ${c.source.padEnd(10)} ${c.role.padEnd(6)} ${c.name}: ${c.before ?? "—"} -> ${c.after ?? "—"}`);
  if (added.length && added.length <= 12) for (const c of added) lines.push(`  ${c.source.padEnd(10)} ${c.role.padEnd(6)} ${c.name}: new ${c.after ?? "—"}`);
  return lines.join("\n");
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const file = process.argv.slice(2).find(a => !a.startsWith("--"));
  const dryRun = process.argv.includes("--dry-run");
  if (!file) { console.error("usage: node src/apply-ratings.mjs <reads.json> [--dry-run]"); process.exit(2); }
  const input = JSON.parse(readFileSync(file, "utf8"));
  /* The later of the local and the UTC date, so a read made late in the evening west of
     UTC, or early in the morning east of it, is never called a future one. */
  const now = new Date(), pad = n => String(n).padStart(2, "0");
  const local = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  const utc = now.toISOString().slice(0, 10);
  const { errors, changes, data } = applyRatings(loadData(), input, { today: local > utc ? local : utc });
  /* Compare these with the pages themselves: a misread date is the one mistake nothing else
     here can catch. */
  const old = new Map(loadData().sources.sources.flatMap(s => s.pages.map(p => [s.id + "|" + p.role, p])));
  const shown = (a, b) => (a ?? "none") === (b ?? "none") ? `${b ?? "none"} (same)` : `${a ?? "none"} -> ${b ?? "none"}`;
  for (const p of Array.isArray(input.pages) ? input.pages : []) {
    const was = old.get(p.source + "|" + p.role);
    console.log(`  ${String(p.source).padEnd(10)} ${String(p.role).padEnd(6)} page dated ${shown(was?.pageDate, p.pageDate)}, letters changed ${shown(was?.listChanged, p.listChanged)}`);
  }
  if (errors.length) {
    console.error(`refused, nothing written. ${errors.length} problem(s):\n` + errors.map(e => "  - " + e).join("\n"));
    process.exit(1);
  }
  console.log(describeChanges(changes));
  const before = loadData().sources.patch;
  if (input.patch) console.log(`patch: ${before.label} (read ${before.asOf}) -> ${input.patch.label} (read ${input.readOn}, from ${input.patch.readFrom})`);
  console.log(`pages dated ${input.readOn}: ${(input.pages ?? []).map(p => `${p.source} ${p.role}`).join(", ") || "none"}`);
  if (dryRun) { console.log("dry run: nothing written"); process.exit(0); }
  saveData(data);
  console.log("written: data/specs.json, data/sources.json");
}
