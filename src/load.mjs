import { readFileSync, writeFileSync, readdirSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
export const DATA = join(ROOT, "data");

const readJson = path => JSON.parse(readFileSync(path, "utf8"));

/* Every committed refresh, oldest first. The file name is the read date, so a plain sort is
   chronological. They are the record the page's "what changed" is computed from. */
export function loadReads(dir = DATA) {
  const reads = join(dir, "reads");
  if (!existsSync(reads)) return [];
  return readdirSync(reads).filter(f => /^\d{4}-\d{2}-\d{2}\.json$/.test(f)).sort().map(f => readJson(join(reads, f)));
}

export function loadData(dir = DATA) {
  return {
    specs: readJson(join(dir, "specs.json")),
    sources: readJson(join(dir, "sources.json")),
    scales: readJson(join(dir, "scales.json")),
    discord: readJson(join(dir, "discord.json")),
    hotfixes: existsSync(join(dir, "hotfixes.json")) ? readJson(join(dir, "hotfixes.json")) : null,
    creators: existsSync(join(dir, "creators.json")) ? readJson(join(dir, "creators.json")) : null,
    warcraftlogs: existsSync(join(dir, "warcraftlogs.json")) ? readJson(join(dir, "warcraftlogs.json")) : null,
    logPlaces: existsSync(join(dir, "log-places.json")) ? readJson(join(dir, "log-places.json")) : null,
    reads: loadReads(dir)
  };
}

/* Specs are written one object per line (the roster reads as a table in a diff); the
   other files use plain two-space JSON. */
const inline = v => Array.isArray(v) ? "[" + v.map(inline).join(", ") + "]"
  : v && typeof v === "object"
    ? (Object.keys(v).length
        ? "{ " + Object.entries(v).map(([k, x]) => JSON.stringify(k) + ": " + inline(x)).join(", ") + " }"
        : "{}")
    : JSON.stringify(v);

export function formatSpecs(specs) {
  return "[\n" + specs.map(s => "  " + inline(s)).join(",\n") + "\n]\n";
}

export function saveData(data, dir = DATA) {
  writeFileSync(join(dir, "specs.json"), formatSpecs(data.specs));
  writeFileSync(join(dir, "sources.json"), JSON.stringify(data.sources, null, 2) + "\n");
}
