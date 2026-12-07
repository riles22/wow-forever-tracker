import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
export const DATA = join(ROOT, "data");

const readJson = path => JSON.parse(readFileSync(path, "utf8"));

export function loadData(dir = DATA) {
  return {
    specs: readJson(join(dir, "specs.json")),
    sources: readJson(join(dir, "sources.json")),
    scales: readJson(join(dir, "scales.json")),
    discord: readJson(join(dir, "discord.json"))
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
