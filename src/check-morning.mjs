/* Read-only check from main. A same-repository pull request can supply
   a small receipt for review, never scripts, Markdown or an API address. */
import { appendFileSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { ROOT } from "./load.mjs";
import { statusCommand } from "./daily-status.mjs";

export function reviewDate(now, scheduled) {
  // A delayed evening job can start after midnight UTC, before the next desktop run.
  const time = new Date(now);
  if (scheduled && time.getUTCHours() < 12) time.setUTCDate(time.getUTCDate() - 1);
  return time.toISOString().slice(0, 10);
}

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
  const name = `data/reviews/${day}.json`;
  const response = await get(`${base}/contents/${name}?ref=${pr.head.sha}`);
  if (response.status === 404) return { number: pr.number };
  if (!response.ok) throw Error("Could not inspect the pending receipt.");
  const file = await response.json();
  if (file.type !== "file" || file.path !== name || file.encoding !== "base64" ||
      typeof file.content !== "string" || file.content.length > 6000 || file.target || file.submodule_git_url)
    throw Error("Unexpected pending receipt.");
  const bytes = Buffer.from(file.content, "base64");
  if (bytes.length !== file.size || bytes.length > 4096) throw Error("Unexpected receipt size.");
  return { number: pr.number, bytes };
}

export async function checkMorning({ repo, now, scheduled, get, root = ROOT }) {
  const day = reviewDate(now, scheduled);
  const args = ["--watch", "--today", day];
  const main = statusCommand(args, root, now);
  if (main.ok) return main;
  const dir = mkdtempSync(join(tmpdir(), "morning-review-"));
  try {
    const { number, bytes } = await pendingReview(repo, day, get);
    if (!number) return { ok: false, text: main.text + "\n\nNo open morning review." };
    const link = `[Review #${number}](https://github.com/${repo}/pull/${number})`;
    if (!bytes) return { ok: false, text: main.text + `\n\n${link} has no receipt for ${day}.` };
    const path = join(dir, "pending.json");
    writeFileSync(path, bytes, { flag: "wx" });
    const result = statusCommand([...args, "--pending", path], root, now);
    return { ok: result.ok, text: result.text + `\n\n${link} is awaiting review.` };
  } catch {
    return { ok: false, text: main.text + "\n\nCould not verify pending coverage. Check the pull request and its dated receipt." };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const { GITHUB_REPOSITORY: repo, GH_TOKEN: token, GITHUB_EVENT_NAME, GITHUB_STEP_SUMMARY } = process.env;
  const result = await checkMorning({
    repo, now: new Date().toISOString(), scheduled: GITHUB_EVENT_NAME === "schedule",
    get: url => fetch(url, { redirect: "error", signal: AbortSignal.timeout(15000),
      headers: { Accept: "application/vnd.github+json", Authorization: `Bearer ${token}` } })
  });
  console.log(result.text);
  if (GITHUB_STEP_SUMMARY) appendFileSync(GITHUB_STEP_SUMMARY, result.text + "\n");
  if (!result.ok) process.exitCode = 1;
}
