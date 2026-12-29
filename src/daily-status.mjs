/* Read-only unless --record explicitly saves a dated review on the morning branch. */
import { pathToFileURL } from "node:url";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { ROOT, loadData } from "./load.mjs";
import { isIsoDate, validateData } from "./validate.mjs";
import { buildPayload, pageSize, PAGE_LIMIT } from "./build.mjs";
import { recoveryPlan } from "./recover-read.mjs";
import { benchmarkLines, raidDay } from "./raid-benchmark.mjs";
import { changesPlay } from "./hotfixes.mjs";
import { specPagePlan } from "./spec-page-plan.mjs";
import { currentReview, discordScan, recordReview, scanLine, watchReview } from "./daily-review.mjs";

export function dailyStatus(data, today, review) {
  const p = buildPayload(data);
  const { current, total, missing } = p.readCoverage;
  // From the file, not the page, which leaves out older days: an old post can still be edited.
  const days = [...(data.hotfixes?.days ?? [])].sort((a, b) => b.date.localeCompare(a.date));
  const unreviewed = days.filter(d => d.scopes.some(s => !s.summary || s.summaryVersion < d.version));
  const ratings = p.specs.map(s => s.consensus?.count ?? 0);
  const read = p.logs?.readOn;
  const medians = p.specs.flatMap(s => s.logs);
  const due = recoveryPlan(data, today);
  const discord = discordScan(p.discord.through, today);
  const size = pageSize(p);
  const pendingReads = [p.latestSnapshot !== today && "tier lists", read !== today && "Warcraft Logs"].filter(Boolean);
  /* Specs whose takes and notes are all from before the raids or the spec's last tuning. A day has
     no order inside it, so one written that same day is not newer. */
  const older = specPagePlan(p).filter(({ spec: s }) => {
    const tuned = s.hotfixes.find(h => changesPlay(h.direction))?.date;
    return ![...s.takes, ...s.notes].some(x => [p.raids?.unlock, tuned].every(day => !day || x.date > day));
  });
  const commentary = p.roles.map(role => {
    const rows = p.specs.filter(s => s.role === role);
    return `${role} ${rows.length - older.filter(o => o.spec.role === role).length}/${rows.length}`;
  });
  const raid = raidDay(data, today);
  const lines = [
    `### Forever coverage on ${today} UTC`,
    ...(raid ? [`- ${raid.line}`] : []),
    `- Tier lists read on ${p.latestSnapshot ?? "no recorded date"} — ${current}/${total}. ${ratings.filter(Boolean).length}/${ratings.length} specs rated with ${ratings.reduce((a, b) => a + b, 0)} votes.`,
    ...(p.raids ? [`- Raid unlock ${p.raids.unlock} — ${p.raids.before} of ${p.raids.of} lists are from before launch. Change date unavailable for ${p.raids.unstated}.`] : []),
    ...missing.map(m => `- Check ${m.source} ${m.role} — last read ${m.snapshot ?? "never"}.`),
    `- Warcraft Logs read on ${read ?? "no recorded date"} — ${medians.filter(m => m.score != null).length}/${medians.length} medians with scores.`,
    `- Newest hotfix entry — ${days[0]?.date ?? "none"}. Summaries needing review — ${unreviewed.map(d => d.date).join(", ") || "none"}.`,
    `- Discord scan through ${p.discord.through ?? "unknown"} — ${discord.due ? "due today" : `next due on ${discord.next}`}. Bug review through ${p.discord.hotfixesThrough ?? "unknown"}. New hotfix dates pending — ${p.discord.hotfixesPending.join(", ") || "none"}.`,
    `- Specs with a take or note newer than the raids and their last tuning: ${commentary.join(", ")}. Older: ${older.map(o => o.label).join(", ") || "none"}.`,
    `- Creator records — ${data.creators?.seen?.length ?? 0} videos logged. ${scanLine(review?.creators)}`,
    ...(review?.recordedAt ? [`- Morning review recorded at ${review.recordedAt}. Tier pages checked ${review.tiers.checked}/${review.tiers.total}. Warcraft Logs pages checked ${review.wcl.checked}/${review.wcl.total}.`] : []),
  ];
  lines.push(`- Tracker page ${size.raw} of ${PAGE_LIMIT.raw} KiB, ${size.gzip} of ${PAGE_LIMIT.gzip} KiB compressed.` +
    (size.near ? " NEAR ITS LIMIT. Past it nothing publishes, so tell the maintainer and trim the page now." : ""));
  if (pendingReads.length) lines.push(`- No read recorded for today yet — ${pendingReads.join(", ")}. The morning review may still be pending.`);
  if (due.pages.length) lines.push(`- Tier pages due for ${today} — ${due.pages.map(m => m.source + " " + m.role).join(", ")}.`);
  if (due.warcraftLogsDue) lines.push(due.warcraftLogs.length
    ? `- Warcraft Logs due as one batch — ${due.warcraftLogs.length} pages. Retain the prior batch if any page fails.`
    : "- Warcraft Logs raid registry unavailable. Review before collecting.");
  lines.push(...benchmarkLines(data, today));
  // Only validated IDs, names, roles, dates and counts go to the workflow summary.
  return lines.join("\n");
}

export function statusCommand(args, root, now) {
  const { values: options } = parseArgs({ args, options: {
    record: { type: "boolean" }, watch: { type: "boolean" }, pending: { type: "string" },
    raid: { type: "boolean" }, today: { type: "string" }, "wcl-checked": { type: "string" }
  } });
  const day = now.slice(0, 10), today = options.today ?? day;
  const partial = options["wcl-checked"];
  if ((options.watch && options.record) || (!options.watch && (options.pending !== undefined || options.today !== undefined || options.raid)) ||
    options.pending === "" || (partial !== undefined && (!options.record || !/^\d+$/.test(partial))) ||
    !isIsoDate(today) || today > day)
    throw Error("Usage: node src/daily-status.mjs [--record [--wcl-checked N] | --watch [--raid] [--pending file] [--today YYYY-MM-DD]]");
  const data = loadData(join(root, "data"));
  if (validateData(data, { today: day }).length) throw Error("Cannot report on invalid data. Run npm run validate.");
  if (options.watch) return watchReview(root, data, today === day ? now : today + "T23:59:59.999Z", options.pending, options.raid);
  const review = options.record ? recordReview(root, data, now, partial === undefined ? undefined : Number(partial))
    : currentReview(root, data, now);
  return { ok: true, text: dailyStatus(data, today, review) };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const result = statusCommand(process.argv.slice(2), ROOT, new Date().toISOString());
  console.log(result.text);
  if (!result.ok) process.exitCode = 1;
}
