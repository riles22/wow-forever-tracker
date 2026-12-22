/* Read-only check from main. A same-repository pull request can supply
   bounded JSON evidence for review, never scripts, Markdown or an API address. */
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { ROOT } from "./load.mjs";
import { statusCommand } from "./daily-status.mjs";
import { EVIDENCE_LIMIT, evidenceFiles } from "./daily-review.mjs";

/* `schedule` is the cron line that started the job, as GitHub reports it, or nothing for a run
   started by hand. A line that names a day of the month is a raid comparison day's early check. */
export function reviewDate(now, schedule) {
  // Use the last deadline in morning-review.yml even if Actions starts hours late.
  const time = new Date(now), [minute, hour] = (schedule ?? "").split(" ");
  if (schedule && time.toISOString().slice(11, 16) < `${hour.padStart(2, "0")}:${minute.padStart(2, "0")}`)
    time.setUTCDate(time.getUTCDate() - 1);
  return time.toISOString().slice(0, 10);
}
const raidCheck = schedule => Boolean(schedule) && schedule.split(" ")[2] !== "*";

export async function pendingReview(repo, day, get) {
  if (!/^[\w.-]+\/[\w.-]+$/.test(repo) || !/^\d{4}-\d{2}-\d{2}$/.test(day))
    throw Error("Invalid review context.");
  const base = `https://api.github.com/repos/${repo}`;
  const owner = repo.split("/")[0];
  const head = "claude/creator-watch";
  const pulls = await get(`${base}/pulls?state=open&base=main&head=${encodeURIComponent(owner + ":" + head)}`);
  if (!pulls.ok) throw Error("Could not check open reviews.");
  const pr = (await pulls.json()).find(p => p.state === "open" && p.base?.ref === "main" &&
    p.base.repo?.full_name === repo && p.head?.ref === head && p.head.repo?.full_name === repo);
  if (!pr) return {};
  if (!/^[a-f0-9]{40}$/.test(pr.head.sha) || !Number.isSafeInteger(pr.number) || pr.number < 1)
    throw Error("Invalid review identity.");
  async function read(name, limit) {
    const response = await get(`${base}/contents/data/${name}?ref=${pr.head.sha}`);
    if (response.status === 404) return null;
    if (!response.ok) throw Error("Could not inspect pending evidence.");
    const file = await response.json();
    // Allow for line-wrapped base64, then enforce the exact byte limit after decoding.
    if (file.type !== "file" || file.path !== "data/" + name || file.encoding !== "base64" ||
        typeof file.content !== "string" || file.content.length > limit * 1.5 || file.target || file.submodule_git_url)
      throw Error("Unexpected pending evidence.");
    const bytes = Buffer.from(file.content, "base64");
    if (bytes.length !== file.size || bytes.length > limit) throw Error("Unexpected evidence size.");
    return bytes;
  }
  const bytes = await read(`reviews/${day}.json`, 4096);
  if (!bytes) return { number: pr.number };
  const evidence = {};
  for (const name of Object.values(evidenceFiles(JSON.parse(bytes), day))) {
    evidence[name] = await read(name, EVIDENCE_LIMIT);
    if (!evidence[name]) throw Error("Missing pending evidence.");
  }
  return { number: pr.number, bytes, evidence };
}

export async function checkMorning({ repo, now, schedule, get, root = ROOT }) {
  // A newer merge replaces the snapshots needed to verify yesterday's receipt.
  const today = now.slice(0, 10), raid = raidCheck(schedule), daily = Boolean(schedule) && !raid;
  const day = daily && existsSync(join(root, "data", "reviews", today + ".json"))
    ? today : reviewDate(now, schedule);
  const args = ["--watch", ...(raid ? ["--raid"] : []), "--today"];
  const main = statusCommand([...args, day], root, now);
  if (main.ok) return main;
  const dir = mkdtempSync(join(tmpdir(), "morning-review-"));
  try {
    /* Left open overnight, the review has moved on to the next day's read, and only that
       one can be replayed. The same rule as a merged review, above. */
    let reviewed = day, found = daily && day !== today ? await pendingReview(repo, today, get) : {};
    if (found.bytes) reviewed = today;
    else found = await pendingReview(repo, day, get);
    const { number, bytes, evidence } = found;
    if (!number) return { ok: false, text: main.text + "\n\nNo open morning review." };
    const link = `[Review #${number}](https://github.com/${repo}/pull/${number})`;
    if (!bytes) return { ok: false, text: main.text + `\n\n${link} has no receipt for ${day}.` };
    mkdirSync(join(dir, "reviews"));
    mkdirSync(join(dir, "reads"));
    const path = join(dir, "reviews", reviewed + ".json");
    writeFileSync(path, bytes, { flag: "wx" });
    for (const [name, body] of Object.entries(evidence)) writeFileSync(join(dir, name), body, { flag: "wx" });
    const result = statusCommand([...args, reviewed, "--pending", path], root, now);
    return { ok: result.ok, text: result.text + `\n\n${link} is awaiting review.` };
  } catch {
    return { ok: false, text: main.text + "\n\nCould not verify pending coverage. Check the dated receipt, applied tier read and log batch." };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const { GITHUB_REPOSITORY: repo, GH_TOKEN: token, SCHEDULE: schedule, GITHUB_STEP_SUMMARY } = process.env;
  const result = await checkMorning({
    repo, now: new Date().toISOString(), schedule,
    get: url => fetch(url, { redirect: "error", signal: AbortSignal.timeout(15000),
      headers: { Accept: "application/vnd.github+json", Authorization: `Bearer ${token}` } })
  });
  console.log(result.text);
  if (GITHUB_STEP_SUMMARY) appendFileSync(GITHUB_STEP_SUMMARY, result.text + "\n");
  if (!result.ok) process.exitCode = 1;
}
