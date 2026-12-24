/* Day-specific review evidence. Ratings, logs and the creator queue are independent.
   A pending PR contributes bounded JSON only. Never load or run its code. */
import { existsSync, lstatSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { isDeepStrictEqual } from "node:util";
import { applyRatings } from "./apply-ratings.mjs";
import { raidDay } from "./raid-benchmark.mjs";
import { validateWarcraftLogs, WCL_ROLES } from "./warcraftlogs.mjs";

const fields = (obj, keys) => obj && typeof obj === "object" && !Array.isArray(obj) &&
  keys.length === Object.keys(obj).length && keys.every(key => Object.hasOwn(obj, key));
const count = (n, limit) => Number.isInteger(n) && n >= 0 && n <= limit;
const stamp = (s, upper) => typeof s === "string" && s.slice(0, 10) === upper.slice(0, 10) &&
  s <= upper && Number.isFinite(Date.parse(s)) && new Date(s).toISOString() === s;
const totals = data => ({
  tiers: data.sources.sources.filter(s => s.kind === "tier-list").reduce((n, s) => n + s.pages.length, 0),
  wcl: (data.warcraftlogs?.raids.length ?? 0) * Object.keys(WCL_ROLES).length,
  creators: data.creators?.creators.filter(c => c.approved && c.channelId).length ?? 0
});

function readReceipt(path, limit = 4096) {
  try {
    const info = lstatSync(path);
    if (info.isFile() && info.size <= limit) return JSON.parse(readFileSync(path, "utf8"));
  } catch { /* Do not echo fragments from invalid input into workflow output. */ }
  throw Error("Unreadable review receipt. Expected a small JSON file.");
}

/* A receipt counts what was configured when it was written. Approving a creator or adding a
   list later that day leaves it true but incomplete, so it is carried to today's totals and
   reads as partial. It used to be refused, which stopped the tests and the hotfix feed. */
function carry(row, total) {
  if (row.total === total) return row;
  const checked = Math.min(row.checked, total);
  return { ...row, checked, total, ...(row.outcome === "complete" && checked < total && { outcome: "partial" }) };
}

export function checkReceipt(receipt, data, now) {
  const expected = totals(data);
  const valid = (name, row) => count(row.total, 1000) && count(row.checked, row.total);
  if (!fields(receipt, ["recordedAt", "tiers", "wcl", "creators"]) || !stamp(receipt.recordedAt, now))
    throw Error("Missing, invalid or out-of-date review receipt.");
  for (const key of ["tiers", "wcl"]) {
    if (!fields(receipt[key], ["checked", "total"]) || !valid(key, receipt[key]))
      throw Error("Review coverage does not match the configured pages.");
  }
  const c = receipt.creators;
  if (c !== null && (!fields(c, ["checkedAt", "checked", "total", "pending", "outcome"]) ||
    !stamp(c.checkedAt, receipt.recordedAt) || !valid("creators", c) || !count(c.pending, 1000000) ||
    !["complete", "partial", "paused"].includes(c.outcome) || (c.outcome === "complete" && c.checked !== c.total)))
    throw Error("Invalid or out-of-date creator scan.");
  return { ...receipt, tiers: carry(receipt.tiers, expected.tiers), wcl: carry(receipt.wcl, expected.wcl),
    creators: c && carry(c, expected.creators) };
}

// Report a tier page only when the dated record reproduces the applied grades
// and page dates, even on a day no letters changed. WCL remains all or nothing.
function applied(data, today) {
  const total = totals(data);
  const pages = data.sources.sources.flatMap(s => s.pages.map(p => ({ ...p, source: s.id })));
  const read = data.reads.find(r => r.readOn === today);
  // An evening refresh carries the next UTC date. A check of the day before then finds its
  // pages already re-read: its record still stands, and there is nothing left to replay.
  const reread = pages.some(p => p.snapshot > today);
  const tierCount = reread ? (read?.pages ?? []).filter(r => pages.some(p =>
    p.source === r.source && p.role === r.role && p.snapshot >= today)).length : pages.filter(p => p.snapshot === today).length;
  if ((read?.pages.length ?? 0) !== tierCount) throw Error("Tier snapshots do not match the dated read.");
  if (read && !reread) {
    const result = applyRatings(data, read, { today });
    if (result.errors.length || result.changes.length || !isDeepStrictEqual(result.data.sources, data.sources))
      throw Error("Check the dated tier read against the applied grades and page dates.");
  }
  return {
    tiers: { checked: tierCount, total: total.tiers },
    wcl: { checked: data.warcraftlogs?.read.on === today ? total.wcl : 0, total: total.wcl },
    newerLogs: data.warcraftlogs?.read.on > today
  };
}

export function currentReview(root, data, now) {
  const today = now.slice(0, 10);
  const file = join(root, "data", "reviews", today + ".json");
  const { newerLogs, ...local } = applied(data, today);
  if (!existsSync(file)) return { ...local, creators: null };
  const r = checkReceipt(readReceipt(file), data, now);
  if (r.tiers.checked !== local.tiers.checked ||
      (!newerLogs && (r.wcl.checked === r.wcl.total) !== (local.wcl.checked === local.wcl.total)))
    throw Error("Review receipt differs from the applied data. Recheck the morning review.");
  return r;
}

export function recordReview(root, data, now, wclChecked) {
  const today = now.slice(0, 10);
  const dir = join(root, "data", "reviews");
  const path = join(dir, today + ".json");
  const prior = existsSync(path) ? checkReceipt(readReceipt(path), data, now) : null;
  const { tiers, wcl } = applied(data, today);
  if (wclChecked !== undefined && (wcl.checked || !count(wclChecked, wcl.total - 1)))
    throw Error("Specify only a partial count when retaining the previous Warcraft Logs batch.");
  if (!wcl.checked) wcl.checked = wclChecked ?? prior?.wcl.checked ?? 0;
  const scanFile = join(root, "scratch", "creator-review", "scan.json");
  const scan = existsSync(scanFile) ? readReceipt(scanFile) : null;
  const creators = scan && typeof scan.checkedAt === "string" && scan.checkedAt.slice(0, 10) >= today
    ? scan : prior?.creators ?? null;
  const receipt = checkReceipt({ recordedAt: now, tiers, wcl, creators }, data, now);
  if (!tiers.checked && !wcl.checked && !creators) throw Error("No review evidence for today.");
  mkdirSync(dir, { recursive: true });
  writeFileSync(path + ".tmp", JSON.stringify(receipt, null, 2) + "\n", { flag: "wx" });
  renameSync(path + ".tmp", path);
  return receipt;
}

const complete = part => part?.total > 0 && part.checked === part.total && (!part.outcome || part.outcome === "complete");
export const EVIDENCE_LIMIT = 64 * 1024;
// Only fixed, day-specific paths from trusted code. A full count needs the underlying batch.
export function evidenceFiles(receipt, day) {
  return {
    ...(complete(receipt.tiers) && { read: `reads/${day}.json`, sources: "sources.json", specs: "specs.json" }),
    ...(complete(receipt.wcl) && { logs: "warcraftlogs.json" })
  };
}

function pendingReceipt(path, data, now) {
  const receipt = checkReceipt(readReceipt(path), data, now);
  const today = now.slice(0, 10);
  const files = evidenceFiles(receipt, today);
  const load = name => readReceipt(join(dirname(path), "..", name), EVIDENCE_LIMIT);
  if (files.read) {
    const read = load(files.read);
    const result = applyRatings(data, read, { today });
    if (read.readOn !== today || read.pages?.length !== receipt.tiers.total || result.errors.length ||
        !isDeepStrictEqual(result.data.sources, load(files.sources)) || !isDeepStrictEqual(result.data.specs, load(files.specs)))
      throw Error("Pending tier coverage differs from the dated read or applied data.");
  }
  if (files.logs) {
    const logs = load(files.logs), errors = [];
    validateWarcraftLogs(logs, data.specs, errors, today);
    if (logs?.read?.on !== today || errors.length || !isDeepStrictEqual(logs.raids, data.warcraftlogs.raids))
      throw Error("Pending Warcraft Logs coverage differs from the dated batch.");
  }
  return receipt;
}

const coverage = part => part ? `${part.checked}/${part.total}` : "no scan";
export function scanLine(scan) {
  return scan ? `${coverage(scan)} feeds checked at ${scan.checkedAt} — ${scan.outcome}, ${scan.pending} queued at scan time`
    : "No creator scan recorded today.";
}

/* The class Discords are read on Wednesdays and Saturdays, by UTC date (owner decision 2026-12-24).
   A scan stays due until `scan.through` reaches the newest of those days, so one that was missed
   or left half read is made up the next morning. */
const DISCORD_DAYS = [3, 6], DAY = 86400000;
export function discordScan(through, today) {
  const scanDay = (at, step) => {
    while (!DISCORD_DAYS.includes(new Date(at).getUTCDay())) at += step * DAY;
    return new Date(at).toISOString().slice(0, 10);
  };
  const last = scanDay(Date.parse(today), -1);
  return { due: !through || through < last, last, next: scanDay(Date.parse(today) + DAY, 1) };
}

/* `raidOnly` is the early check on a raid comparison day. The morning run may still be going
   then, so it looks at the tier lists and at nothing else, and it passes on any other day. */
export function watchReview(root, data, now, pendingPath, raidOnly = false) {
  const today = now.slice(0, 10), raid = raidDay(data, today);
  if (raidOnly && !raid) return { ok: true, text: `### ${today} UTC is not a raid comparison day` };
  const main = currentReview(root, data, now);
  const pending = pendingPath && pendingReceipt(pendingPath, data, now);
  const lines = [`### Forever ${raidOnly ? "raid comparison check" : "morning review"} for ${today} UTC`];
  if (raid) lines.push(`- ${!raid.complete && complete(pending?.tiers) ? `RAID COMPARISON DAY ${today} UTC — every list is read and waiting in the open review.` : raid.line}`);
  let ok = true;
  for (const [key, name] of raidOnly ? [["tiers", "Tier lists"]] : [["tiers", "Tier lists"], ["wcl", "Warcraft Logs"], ["creators", "Creator scan"]]) {
    const local = main[key], proposed = pending?.[key];
    const reviewed = complete(local), waiting = complete(proposed);
    const detail = row => key === "creators" ? scanLine(row) : coverage(row);
    if (reviewed) lines.push(`- ${name} — verified on main, ${detail(local)}`);
    else if (waiting) lines.push(`- ${name} — pending review, ${detail(proposed)}`);
    else {
      ok = false;
      const state = part => part?.checked || part?.outcome ? "partial" : "missing";
      lines.push(`- ${name} — ${state(local)} on main (${detail(local)})` +
        (pending ? `, ${state(proposed)} in pending review (${detail(proposed)})` : ""));
    }
  }
  return { ok, text: lines.join("\n") };
}
