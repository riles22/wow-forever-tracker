/* Plan from the applied snapshots, not the presence of a dated file.
   A partial recovery can only extend today's record. apply-ratings.mjs
   remains the only command that writes the grades and source registry. */
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { isDeepStrictEqual } from "node:util";
import { applyRatings, describeChanges } from "./apply-ratings.mjs";
import { DATA, formatSpecs, loadData } from "./load.mjs";
import { isIsoDate, validateData } from "./validate.mjs";
import { WCL_ROLES } from "./warcraftlogs.mjs";

const key = p => `${p.source}|${p.role}`;

// One entry per line keeps new pages visible in a same-day pull request.
export function formatRead(read) {
  const fields = Object.entries(read).map(([name, value]) => {
    const json = Array.isArray(value) && value.length
      ? formatSpecs(value).trim().replaceAll("\n", "\n  ")
      : JSON.stringify(value);
    return `  ${JSON.stringify(name)}: ${json}`;
  });
  return "{\n" + fields.join(",\n") + "\n}\n";
}

export function recoveryPlan(data, today) {
  if (!isIsoDate(today)) throw new Error("Expected a UTC date");
  const pages = data.sources.sources.filter(s => s.kind === "tier-list").flatMap(s =>
    s.pages.filter(p => p.snapshot !== today).map(p => ({
      source: s.id, role: p.role, url: p.url, lastRead: p.snapshot ?? null
    })));
  const logs = data.warcraftlogs;
  return {
    readOn: today, pages,
    warcraftLogsDue: logs?.read?.on !== today,
    // All configured raids are one batch. No tank pages or player data.
    warcraftLogs: logs?.read?.on === today ? [] : (logs?.raids ?? []).flatMap(r =>
      Object.keys(WCL_ROLES).map(role => ({ zone: r.zone, role })))
  };
}

export function mergeRead(data, addition, today) {
  if (!isIsoDate(today) || addition?.readOn !== today) throw new Error("Recovery needs today's UTC readOn");
  const ensure = read => {
    const result = applyRatings(data, read, { today });
    if (result.errors.length) throw new Error(result.errors.join("\n"));
    return result;
  };
  ensure(addition); // A partial roster cannot borrow rows from today's earlier read.
  const due = new Set(recoveryPlan(data, today).pages.map(key));
  for (const page of addition.pages) {
    if (!due.has(key(page))) throw new Error(`${key(page)} already checked today`);
  }
  const completed = data.sources.sources.flatMap(s => s.pages.filter(p => p.snapshot === today));
  const earlier = data.reads.find(r => r.readOn === today);
  if ((earlier?.pages.length ?? 0) !== completed.length)
    throw new Error("Today's record and applied pages differ. Review the pending read first.");
  let read = addition;
  if (earlier) {
    const prior = ensure(earlier);
    if (prior.changes.length || !isDeepStrictEqual(prior.data.sources, data.sources))
      throw new Error("Today's earlier read differs from the applied data");
    if (addition.patch && earlier.patch && !isDeepStrictEqual(earlier.patch, addition.patch))
      throw new Error("Conflicting patch labels need review");
    if (!addition.pages.length && earlier.patch) throw new Error("Patch already recorded");
    read = {
      ...earlier,
      readBy: [...new Set([earlier.readBy, addition.readBy].filter(Boolean))].join(" / "),
      ...(addition.patch ? { patch: addition.patch } : {}),
      pages: [...earlier.pages, ...addition.pages],
      ratings: [...earlier.ratings, ...addition.ratings]
    };
  }
  const result = ensure(read);
  const reads = [...data.reads.filter(r => r.readOn !== today), read];
  const errors = validateData({ ...result.data, reads }, { today });
  if (errors.length) throw new Error(errors.join("\n"));
  return { read, changes: result.changes };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const [mode, file, ...extra] = process.argv.slice(2);
  const today = new Date().toISOString().slice(0, 10);
  const data = loadData();
  if (validateData(data, { today }).length) throw new Error("Invalid data. Run npm run validate.");
  if (mode === "--plan" && !file) {
    console.log(JSON.stringify(recoveryPlan(data, today), null, 2));
  } else if (["--dry-run", "--record"].includes(mode) && file && !extra.length) {
    const addition = JSON.parse(readFileSync(file, "utf8"));
    const { read, changes } = mergeRead(data, addition, today);
    console.log(describeChanges(changes));
    for (const p of addition.pages) console.log(`${key(p)} checked ${today}, page ${p.pageDate ?? "unknown"}, letters ${p.listChanged ?? "unknown"}`);
    if (addition.patch) console.log(`Patch ${addition.patch.label} from ${addition.patch.readFrom}`);
    if (mode === "--record") {
      const path = join(DATA, "reads", today + ".json");
      const current = existsSync(path) ? JSON.parse(readFileSync(path, "utf8")) : undefined;
      if (!isDeepStrictEqual(current, data.reads.find(r => r.readOn === today))) throw new Error("Read file changed. Review again.");
      const temp = path + ".tmp";
      writeFileSync(temp, formatRead(read), { flag: "wx" });
      renameSync(temp, path);
      console.log(`Recorded ${read.pages.length} lists. Run npm run apply -- data/reads/${today}.json --dry-run next.`);
    } else console.log("Dry run. Nothing written.");
  } else throw new Error("Usage: node src/recover-read.mjs --plan | --dry-run <addition.json> | --record <addition.json>");
}
