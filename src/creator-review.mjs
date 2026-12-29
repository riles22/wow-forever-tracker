/* Local, review-only collector. Only approved channel IDs are polled. The queue and
   caption files live under ignored scratch/ and never mark a video as seen. */
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { ROOT } from "./load.mjs";

const videoId = /^[A-Za-z0-9_-]{11}$/;
const channelId = /^UC[A-Za-z0-9_-]{22}$/;
const day = 86400000;
/* Long enough that nothing retries the same day, short enough that the next morning's run
   goes ahead. A full 24 hours from a block found minutes into one run was still in force
   when the next one started, so each block cost two mornings. */
const PAUSE = 20 * 3600000;

export function feedEntries(xml, creator) {
  const chunks = xml.split("<entry>");
  // YouTube omits the UC prefix in some feed headers, but not in entries.
  const header = chunks.shift().match(/<yt:channelId>([^<]+)<\/yt:channelId>/)?.[1];
  if (!xml.includes("</feed>") || ![creator.channelId, creator.channelId.slice(2)].includes(header))
    throw Error("Unexpected channel feed");
  return chunks.map(entry => {
    const id = entry.match(/<yt:videoId>([^<]+)<\/yt:videoId>/)?.[1];
    const published = entry.match(/<published>([^<]+)<\/published>/)?.[1];
    if (!videoId.test(id ?? "") || !entry.includes("<yt:channelId>" + creator.channelId + "</yt:channelId>") ||
        !Number.isFinite(Date.parse(published))) throw Error("Invalid feed entry");
    return { id, creator: creator.id, published: new Date(published).toISOString() };
  });
}

// A busy channel can push videos out of its feed before captions become available.
export function pendingVideos(data, entries, now) {
  const eligible = new Set(data.creators.filter(c => c.approved && channelId.test(c.channelId)).map(c => c.id));
  const seen = new Set(data.seen.map(s => s.video));
  const pending = new Map();
  for (const v of entries) {
    if (!v || typeof v.published !== "string" || typeof v.id !== "string" ||
        !eligible.has(v.creator) || seen.has(v.id) || !videoId.test(v.id) ||
        !Number.isFinite(Date.parse(v.published)) || Date.parse(v.published) > now ||
        v.published.slice(0, 10) < data.watch.since) continue;
    pending.set(v.id, { id: v.id, creator: v.creator, published: new Date(v.published).toISOString() });
  }
  return [...pending.values()].sort((a, b) => b.published.localeCompare(a.published) || a.id.localeCompare(b.id));
}

/* YouTube asks for a sign-in on ONE video that is private, age-restricted or for members,
   and for a bot check on ALL of them. Only the second is a reason to stop the run. */
const unavailable = message => !/not a bot|captcha/i.test(message) &&
  /private video|confirm your age|age.restricted|inappropriate for some users|members.only|join this channel|video (is )?(unavailable|not available)|has been removed|account .{0,40}terminated/i.test(message);

function checkBlock(message) {
  if (/\b429\b|too many requests|rate.limited/i.test(message)) return "rate-limited";
  if (/sign in|captcha|confirm you.re not a bot|bot check|\b403\b|login required/i.test(message)) return "blocked";
  return null;
}

export function yt(args, url, spawn = spawnSync) {
  const r = spawn("yt-dlp", ["--ignore-config", "--no-playlist", "--skip-download", "--no-cache-dir",
    "--retries", "0", "--extractor-retries", "0", "--socket-timeout", "15", ...args, url],
    { encoding: "utf8", timeout: 90000, maxBuffer: 16 * 1024 * 1024, windowsHide: true });
  if (r.error?.code === "ENOENT") throw Error("The local yt-dlp executable is unavailable");
  if (r.status !== 0 && unavailable(r.stderr ?? "")) return { status: "unavailable" };
  const block = checkBlock(r.stderr ?? "");
  if (block) return { status: block };
  if (r.error || r.status !== 0) return { status: "fetch-failed" };
  return { stdout: r.stdout };
}

/* On a video YouTube has dubbed, "en" lists one automatic track per dub, each machine-translated
   back into English, and sometimes the original among them. yt-dlp takes the last one of the
   format asked for (measured 2026-12-28), so that is the one to judge. A track's address names
   the language that was transcribed (`lang`) and the one it was turned into (`tlang`). The
   creator's own words are in "en-orig", or not captioned yet. */
export function translated(track) {
  const query = new URLSearchParams(String(track?.url ?? "").split("?")[1]);
  return query.has("tlang") && !/^en\b/i.test(query.get("lang") ?? "");
}
const picked = list => Array.isArray(list) ? list.findLast(t => t?.ext === "vtt") : undefined;

export function collectOne(v, channel, dir, now, run = yt) {
  const url = "https://www.youtube.com/watch?v=" + v.id;
  const tracks = ["en-orig", "en", "en-US", "en-GB", "en-en"];
  const valid = lang => {
    const path = join(dir, v.id + "." + lang + ".vtt");
    if (!existsSync(path)) return false;
    const text = readFileSync(path, "utf8").replace(/\r/g, "");
    return /^\uFEFF?WEBVTT\b/.test(text) && /\d\d:\d\d\.\d{3} --> [^\n]+\n[^\s]/.test(text);
  };
  if (tracks.some(valid)) return "ready";
  const info = run(["--dump-single-json"], url);
  // A new video can be private or unprocessed for a while. Give it the same two days.
  if (info.status === "unavailable" && now - Date.parse(v.published) < 2 * day) return "wait";
  if (info.status) return info.status;
  let meta;
  try { meta = JSON.parse(info.stdout); } catch { return "fetch-failed"; }
  if (meta?.id !== v.id || meta.channel_id !== channel) return "unverified";
  if (["is_live", "is_upcoming", "post_live"].includes(meta.live_status)) return "wait";
  if (meta.live_status === "was_live" && meta.duration > 3600) return "stream";
  if (!["not_live", "was_live"].includes(meta.live_status) || !(meta.duration > 0)) return "unverified";
  // Prefer an English human track, then the original English automatic captions.
  const choice = [["--write-subs", meta.subtitles], ["--write-auto-subs", meta.automatic_captions]]
    .map(([flag, map]) => [flag, tracks.find(lang => { const t = picked(map?.[lang]); return t && !translated(t); })])
    .find(([, lang]) => lang);
  if (!choice) {
    if ([meta.subtitles, meta.automatic_captions].some(m => !m || typeof m !== "object" || Array.isArray(m))) return "unverified";
    // An English track in a shape we do not know is not proof of a silent video. A translation counts as no track.
    const unknown = ([lang, list]) => /^en(?:-|$)/.test(lang) && !(Array.isArray(list) && list.length && list.every(translated));
    if ([meta.subtitles, meta.automatic_captions].some(m => Object.entries(m).some(unknown))) return "unverified";
    return now - Date.parse(v.published) < 2 * day ? "wait" : "no-captions";
  }
  const [flag, lang] = choice;
  const r = run([flag, "--sub-langs", lang, "--sub-format", "vtt", "--sleep-subtitles", "4",
    "--force-overwrites", "-P", dir, "-o", "%(id)s.%(ext)s"], url);
  return r.status ?? (valid(lang) ? "ready" : "fetch-failed");
}

export async function review(data, { collect = false, now = Date.now(), dir = join(ROOT, "scratch", "creator-review"),
  get = fetch, download = collectOne } = {}) {
  const state = join(dir, "pending.json");
  const saved = existsSync(state) ? JSON.parse(readFileSync(state, "utf8")) : {};
  const channels = new Map(data.creators.filter(c => c.approved && channelId.test(c.channelId)).map(c => [c.id, c]));
  const fresh = [], errors = [], outcomes = [];
  let retryAt = saved.retryAt ?? 0;
  let checked = 0;
  // Only the scheduled collection produces evidence for the morning review.
  // Keep titles, IDs, captions and diagnostic messages out of the receipt.
  function finish(pending) {
    const pausedUntil = retryAt > now ? new Date(retryAt).toISOString() : null;
    const total = channels.size;
    if (collect) {
      const incomplete = errors.length || outcomes.some(v => ["fetch-failed", "unverified"].includes(v.status));
      const scan = { checkedAt: new Date(now).toISOString(), checked, total, pending,
        outcome: pausedUntil ? "paused" : incomplete ? "partial" : "complete" };
      const path = join(dir, "scan.json");
      writeFileSync(path + ".tmp", JSON.stringify(scan, null, 2) + "\n");
      renameSync(path + ".tmp", path);
    }
    return { checked, total, errors, pending, outcomes, pausedUntil };
  }
  if (retryAt > now) return finish(saved.pending?.length ?? 0);
  for (const c of channels.values()) {
    try {
      const res = await get("https://www.youtube.com/feeds/videos.xml?channel_id=" + c.channelId,
        { redirect: "error", signal: AbortSignal.timeout(15000) });
      if (!res.ok) throw Error("HTTP " + res.status);
      const xml = await res.text();
      if (!xml.includes("</feed>") && checkBlock(xml)) throw Error("Blocked by CAPTCHA or sign in");
      fresh.push(...feedEntries(xml, c));
      checked++;
    } catch (err) {
      errors.push(c.id);
      if (checkBlock(err.message)) { retryAt = now + PAUSE; break; }
    }
  }
  const pending = pendingVideos(data, [...(saved.pending ?? []), ...fresh], now);
  // The video a block was met on goes last next time, so one bad video cannot hold the rest.
  let stoppedAt = pending.some(v => v.id === saved.stoppedAt) ? saved.stoppedAt : null;
  const queue = [...pending].sort((a, b) => (a.id === stoppedAt) - (b.id === stoppedAt));
  const save = () => {
    mkdirSync(dir, { recursive: true });
    writeFileSync(state + ".tmp", JSON.stringify({ pending, retryAt, ...(stoppedAt && { stoppedAt }) }, null, 2) + "\n");
    renameSync(state + ".tmp", state);
  };
  save();
  if (collect && retryAt <= now) {
    for (const v of queue.slice(0, 12)) {
      let status;
      try {
        status = download(v, channels.get(v.creator).channelId, dir, now);
      } catch (error) {
        // Keep evidence of the feed scan even if the local caption tool is missing.
        outcomes.push({ ...v, status: "fetch-failed" });
        finish(pending.length);
        throw error;
      }
      outcomes.push({ ...v, status });
      if (["rate-limited", "blocked"].includes(status)) {
        retryAt = now + PAUSE;
        stoppedAt = v.id;
        save();
        break;
      }
    }
  }
  return finish(pending.length);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const data = JSON.parse(readFileSync(join(ROOT, "data", "creators.json"), "utf8"));
  const result = await review(data, { collect: process.argv.includes("--collect") });
  console.log(JSON.stringify(result, null, 2));
  if (result.errors.length || result.pausedUntil ||
      result.outcomes.some(v => ["fetch-failed", "unverified"].includes(v.status))) process.exitCode = 1;
}
