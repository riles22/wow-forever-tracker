/* data/ + src/template.html -> dist/index.html, one self-contained page, plus the icon
   files, the link-preview card, robots.txt and sitemap.xml beside it, and one static page
   per spec under dist/specs/ (src/render-spec-page.mjs). The build refuses to run on
   validation errors. Nothing here reads the clock, so the same data always builds the
   same pages. */
import { readFileSync, writeFileSync, mkdirSync, copyFileSync, rmSync } from "node:fs";
import { createHash } from "node:crypto";
import { gzipSync } from "node:zlib";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { ROOT, loadData } from "./load.mjs";
import { ROLES, consensusFor, consensusTier } from "./normalize.mjs";
import { validateData } from "./validate.mjs";
import { movementFor, trendsFor } from "./changes.mjs";
import { gradeCheck } from "./grade-context.mjs";
import { hotfixFeed, pageStart } from "./hotfixes.mjs";
import { logsFor } from "./warcraftlogs.mjs";
import { logChange } from "./log-places.mjs";
import { archonBuildUrl } from "./archon.mjs";
import { specPagePlan, SPEC_PAGE_DIR } from "./spec-page-plan.mjs";
import { esc, dayText, retailPath, specPageLinksHtml, renderSpecPages } from "./render-spec-page.mjs";
import { homeDescription, homeLineHtml } from "./answers.mjs";
import { renderRolePages, roleLinks, rolePath, ROLE_DIR } from "./render-role-pages.mjs";
import { RAID_DIR, RAID_PAGE, raidReport, renderRaidPage } from "./render-raid-page.mjs";
import { VISIT_COUNTER, VISIT_PIXEL_IMG_SRC } from "./analytics.mjs";
import { INDEXNOW_KEY, INDEXNOW_KEY_FILE } from "./indexnow.mjs";
import { FONT_ASSETS, FONT_DIR, trackerFontsHTML } from "./fonts.mjs";

/* Copied from src/assets/ into dist/ beside the page: the sized icons that shortcut and
   touch launchers fetch. The tab icon itself is an inline SVG in the template. */
export const ICON_ASSETS = ["favicon-192.png", "apple-touch-icon.png"];
/* The 1200x630 link-preview image the head names in og:image (its source is
   src/assets/og-card.html, which is not published). */
export const PREVIEW_CARD = "og-card.png";
/* The same brand mark at 16, 32 and 48px, for the crawlers and link-preview tools that ask
   a site's root for /favicon.ico without reading the page (it answered 404). No page
   links it: the head names the inline SVG and the PNGs above. */
export const ROOT_ICON = "favicon.ico";
/* What GitHub Pages shows for an address with no page behind it, in place of its own. */
export const MISSING_PAGE = "404.html";
export const STATIC_ASSETS = [...ICON_ASSETS, ROOT_ICON, PREVIEW_CARD, MISSING_PAGE];
/* The typefaces and their licenses (src/fonts.mjs), by their names under dist/. */
export const FONT_PATHS = FONT_ASSETS.map(name => `${FONT_DIR}/${name}`);
export const SITE_URL = "https://forever.wowspectracker.com/";

/* What a crawler is told (2026-12-08): both files returned 404 until then. The sitemap
   lists exactly the pages this build wrote, by the names it wrote them under: the tracker
   ("index.html", listed as the site's own address), role and spec pages. */
export function robotsTxt() {
  return `User-agent: *\nAllow: /\n\nSitemap: ${SITE_URL}sitemap.xml\n`;
}
/* A class hotfix can arrive between list reads. Date only the pages carrying
   that evidence. A partial list read belongs to its own role. No build clock. */
export function sitemapDates(payload) {
  const newest = (...dates) => dates.filter(Boolean).sort().at(-1);
  const modified = new Map();
  for (const role of payload.roles) {
    const lists = payload.sources.flatMap(s => s.pages.filter(p => p.role === role).map(p => p.snapshot));
    const date = newest(...lists, payload.patch.asOf, role === "Tank" ? null : payload.logs?.readOn);
    modified.set(rolePath(role), date);
    for (const s of payload.specs.filter(s => s.role === role)) {
      const reports = s.bugs ?? [];
      const open = reports.some(b => b.status === "open");
      modified.set(s.sharePath, newest(date, s.hotfixes[0]?.date, s.takes[0]?.date, s.notes[0]?.date,
        ...reports.flatMap(b => [b.reported, b.fixed]),
        open && payload.discord?.through, open && payload.discord?.hotfixesThrough, open && payload.discord?.hotfixesPending?.[0]));
    }
  }
  if (payload.raids?.report) modified.set(payload.raids.report.path, payload.raids.report.date);
  modified.set("index.html", newest(...modified.values(), payload.hotfixes?.newest, payload.discord?.through, payload.discord?.hotfixesThrough));
  return modified;
}

export function sitemapXml(pages, dates) {
  const urls = pages.map(name => {
    const date = dates instanceof Map ? dates.get(name) : dates;
    const lastmod = /^\d{4}-\d{2}-\d{2}$/.test(date ?? "") ? `<lastmod>${date}</lastmod>` : "";
    return `  <url><loc>${esc(SITE_URL + (name === "index.html" ? "" : name))}</loc>${lastmod}</url>`;
  });
  return `<?xml version="1.0" encoding="UTF-8"?>\n` +
    `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join("\n")}\n</urlset>\n`;
}

/* THE GRID BEFORE THE SCRIPT RUNS (2026-12-08; the retail tracker's choice the same day: a
   plain visible table). The specs and their letters existed only in the script-drawn
   payload, so the HTML a crawler or a no-script reader received named no spec. This writes
   one table into the grid's mount (#tables): spec, class, role and the consensus letter
   with its score, in the page's default order. render() in the template overwrites #tables
   on startup, so with scripts on nothing is drawn twice.
   It takes the PAYLOAD, the same object renderHtml serialises for the page's script, so a
   letter here cannot differ from the one the script draws. The order restates the
   template's default view: every role in payload.roles order, and within a role the
   consensus mean, highest first, then "Spec Class" by name. A browser test compares it
   with the drawn grid row for row, so a change to the template's default sort reds until
   this follows. It uses none of the classes the drawn grid uses (.row, .tier, .spec-txt),
   so no test can count a static row as a drawn one.
   Each spec name links to that spec's own page. Those are the links a crawler and a
   no-script reader get; the "Spec pages" list under the footer carries the same ones once
   the script has replaced this table. */
export function staticGridRows(payload) {
  const pageOf = new Map(specPagePlan(payload).map(p => [p.spec, p]));
  const name = s => `${s.spec} ${s.class}`, mean = s => s.consensus?.mean ?? -1;
  return (payload.roles ?? []).flatMap(role => payload.specs.filter(s => s.role === role)
    .sort((a, b) => mean(b) - mean(a) || name(a).localeCompare(name(b), "en"))
    .map(s => ({
      id: s.id, spec: s.spec, class: s.class, role: s.role,
      tier: s.consensus?.tier ?? null, score: s.consensus?.score ?? null,
      page: pageOf.get(s).name, label: pageOf.get(s).label
    })));
}
export function staticGridHtml(payload) {
  const rows = staticGridRows(payload).map(r =>
    `<tr><th scope="row"><a href="${esc(r.page)}" aria-label="${esc(r.label)}">${esc(r.spec)}</a></th><td>${esc(r.class)}</td><td>${esc(r.role)}</td>` +
    `<td><b class="sg-t">${esc(r.tier ?? "—")}</b>${r.score == null ? "" : ` <span class="sg-n">${esc(r.score)}</span>`}</td></tr>`);
  const outlets = (payload.sources ?? []).map(s => s.name);
  const read = dayText(payload.latestSnapshot);
  const coverage = payload.readCoverage;
  const readLabel = coverage?.missing.length ? `${coverage.current} of ${coverage.total} lists read` : "Lists last read";
  return `<table class="sgrid">\n` +
    `<caption>WoW: Forever PvE tier list consensus, patch ${esc(payload.patch?.label ?? "")}: every spec's consensus letter and its 0 to 100 score` +
    `${outlets.length ? `. Each rating counts once where available from ${esc(outlets.join(", "))}` : ""}. Ranks compare within a role.` +
    `${read ? ` ${readLabel} <time datetime="${esc(payload.latestSnapshot)}">${read}</time>.` : ""}</caption>\n` +
    `<thead><tr><th scope="col">Spec</th><th scope="col">Class</th><th scope="col">Role</th><th scope="col">Consensus</th></tr></thead>\n` +
    `<tbody>\n${rows.join("\n")}\n</tbody>\n</table>`;
}

/* Competition ranking within a role on the consensus mean: equal means share a rank
   (1, 1, 3). Unrated specs get no rank. */
function rankWithin(rows) {
  const rated = rows.filter(r => r.consensus).sort((a, b) => b.consensus.mean - a.consensus.mean);
  rated.forEach((r, i) => {
    r.rank = i > 0 && rated[i - 1].consensus.mean === r.consensus.mean ? rated[i - 1].rank : i + 1;
  });
  for (const r of rows) if (!r.consensus) r.rank = null;
}

/* The letter comes from the exact average, so the whole number shown is not always the rounded one:
   it stays inside its letter (shownScore in normalize.mjs). */
function scoreNote(c, scales) {
  const mean = Number(c.mean.toFixed(2)), plain = Math.round(c.mean);
  if (mean === c.score) return `Average ${mean}.`;
  const would = consensusTier(plain, scales);
  return `Average ${mean}, shown as ${c.score}${plain === c.score ? "" : ` because ${plain} would be ${/^[AFS]/.test(would) ? "an" : "a"} ${would}`}.`;
}

function scoreRow(ratings, outlets, scales) {
  const c = consensusFor(ratings, outlets, scales);
  if (!c) return c;
  return { tier: c.tier, score: c.score, mean: c.mean, spread: c.spread, split: c.split, count: c.count,
    scoreNote: scoreNote(c, scales),
    singleSource: c.count === 1 ? c.perSource[0].label : undefined,
    check: gradeCheck(c, ratings, outlets, scales) };
}

/* The Discord lane, per spec: an author's newest note per spec (a superseded one is kept in
   the data and left off the page), and the bugs filed on the spec, on some specs of its
   class (`specs`), or on its whole class, open ones first. Display only: nothing here is
   read by consensusFor or the ranking. */
function discordFor(discord, hotfixes) {
  const d = discord ?? {};
  /* The open bugs were last compared with Blizzard's hotfix days through `hotfixesThrough`;
     every day on file after it is `hotfixesPending` (newest first), and the page says an
     open bug has not been checked against those yet. With no check on file, nothing is
     pending and the page says nothing. Reads no clock. */
  const hotfixesThrough = d.scan?.hotfixesThrough ?? null;
  const hotfixesPending = hotfixesThrough === null ? []
    : [...new Set((hotfixes?.days ?? []).map(x => x.date).filter(x => x > hotfixesThrough))].sort().reverse();
  /* A checked day Blizzard edited since, or a second post on one, needs another look. An
     edit can sit in lines filed under no class, so it counts for every class's bugs. */
  const hotfixesRecheck = hotfixesThrough === null ? []
    : [...new Set((hotfixes?.days ?? []).filter(x => x.date <= hotfixesThrough &&
      x.scopes.some(s => !s.summary || s.summaryVersion < x.version)).map(x => x.date))].sort().reverse();
  const experts = new Map((d.experts ?? []).map(e => [e.id, e]));
  const live = (d.notes ?? []).filter(n => !n.supersededBy);
  const newestFirst = (a, b) => b.localeCompare(a);
  return {
    notes: s => live.filter(n => (n.spec !== undefined ? n.spec === s.id : n.class === s.class)).sort((a, b) => newestFirst(a.date, b.date)).map(n => {
      const e = experts.get(n.expert);
      return { date: n.date, text: n.text, who: e.name, role: e.mark.role, server: e.mark.server, channel: n.channel, classWide: n.spec === undefined };
    }),
    bugs: s => (d.bugs ?? []).filter(b => (b.spec !== undefined ? b.spec === s.id : Array.isArray(b.specs) ? b.specs.includes(s.id) : b.class === s.class))
      .sort((a, b) => (a.status === b.status ? newestFirst(a.reported, b.reported) : a.status === "open" ? -1 : 1))
      .map(b => ({
        title: b.title, detail: b.detail ?? null, reported: b.reported,
        where: `${b.expert ? experts.get(b.expert).name + ", " : ""}${b.server} ${b.channel}`,
        status: b.status, fixed: b.fixed ?? null, fixedNote: b.fixedNote ?? null, classWide: b.class !== undefined
      })),
    summary: (() => {
      /* A server "landed" something when a live note's author is marked there or a bug cites
         it. The footer names those, and says which servers were read with nothing on file. */
      const landed = new Set([...live.map(n => experts.get(n.expert)?.mark.server), ...(d.bugs ?? []).map(b => b.server)]);
      const servers = (d.servers ?? []).map(s => s.name);
      return { servers, landed: servers.filter(n => landed.has(n)), through: d.scan?.through ?? null, hotfixesThrough, hotfixesPending, hotfixesRecheck };
    })()
  };
}

/* The raid unlock, and where each list stands against it. A list is `before` (written before
   anyone had raided) on one of three grounds, and `basis` says which:
   - "changed": its letters last changed before the unlock;
   - "stated": the outlet's changelog calls that last change pre-raid. A person sets
     `preRaidChange` to the change's date, and it lapses when a newer change is read;
   - "page": it has no changelog, and the whole page was last updated before the unlock, so
     its letters cannot be newer (owner decision 2026-12-15).
   A LATE page date proves nothing (Mobalytics' may be the day it is opened), so a page with
   no changelog and a late date stays `unstated`. The outlet's own word does: when it says it
   went over the list after the unlock and left the letters alone, a person sets
   `raidReviewed` to that day and the list is `after`, however old its last change (owner
   decision 2026-12-21). Reads no clock. */
function raidsFor(sources, tierSources) {
  const r = sources.raids;
  if (!r) return { summary: null, pageState: () => null, basis: () => null };
  const reviewed = p => (p.raidReviewed ?? "") >= r.unlock;
  const basis = p => reviewed(p) ? null : p.listChanged ? (p.listChanged < r.unlock ? "changed" : p.listChanged === p.preRaidChange ? "stated" : null)
    : p.pageDate && p.pageDate < r.unlock ? "page" : null;
  const pageState = p => (basis(p) ? "before" : p.listChanged || reviewed(p) ? "after" : "unstated");
  const states = tierSources.flatMap(s => s.pages.map(pageState));
  const count = k => states.filter(x => x === k).length;
  return {
    summary: { unlock: r.unlock, name: r.name, url: r.url, asOf: r.asOf, before: count("before"), unstated: count("unstated"), of: states.length },
    pageState,
    basis
  };
}

/* What people type for a spec besides its name. The roster's aliases are the outlets' own
   spellings; these are the players'. They only feed the tracker's search box. */
const NICKNAMES = {
  "druid-balance-dps": "boomkin moonkin boomy", "druid-feral-dps": "cat", "druid-feral-tank": "bear guardian",
  "druid-restoration-healer": "rdruid", "hunter-survival-dps": "sv",
  "paladin-holy-healer": "hpaladin hpally", "paladin-protection-tank": "ppaladin ppally", "paladin-retribution-dps": "rpaladin rpally",
  "priest-discipline-healer": "dpriest", "priest-holy-healer": "hpriest", "priest-shadow-dps": "spriest",
  "shaman-restoration-healer": "rshaman", "warlock-affliction-dps": "affy", "warlock-destruction-dps": "destro"
};
/* Part of a word is enough for a match, so "hpally" also answers to hpal. "shammy" is left out: it
   holds "mm", which is what players type for Marksmanship. */
const CLASS_NICKNAMES = { Paladin: "pally", Warlock: "lock" };
const searchWords = s => [s.spec, s.class, s.role, s.role + "s", ...(s.aliases ?? []), NICKNAMES[s.id], CLASS_NICKNAMES[s.class]]
  .filter(Boolean).join(" ").toLowerCase();

/* Creator takes, per spec: each approved creator's live takes on the spec or on its whole
   class, newest first (a superseded take stays in the data and leaves the page). Display
   only: nothing here is read by consensusFor or the ranking. */
function creatorsFor(creators) {
  const c = creators ?? {};
  const byId = new Map((c.creators ?? []).map(x => [x.id, x]));
  const live = (c.takes ?? []).filter(t => !t.supersededBy);
  /* The last four weeks, and always a spec's newest two (PAGE_DAYS says why). */
  const start = pageStart(live.map(t => t.date).sort().at(-1));
  const linkOf = x => x.links?.youtube ?? x.links?.guide ?? x.links?.twitch ?? x.links?.x ?? null;
  return {
    takes: s => live.filter(t => (t.spec !== undefined ? t.spec === s.id : t.class === s.class)).sort((a, b) => b.date.localeCompare(a.date)).filter((t, i) => i < 2 || t.date >= start).map(t => {
      const x = byId.get(t.creator);
      return { date: t.date, text: t.text, url: t.url, who: x.name, credential: x.credential, general: x.kind === "general", classWide: t.spec === undefined };
    }),
    summary: {
      since: c.watch?.since ?? null,
      creators: (c.creators ?? []).map(x => ({ name: x.name, kind: x.kind, class: x.class ?? null, credential: x.credential, url: linkOf(x) }))
    }
  };
}

export function buildPayload({ specs, sources, scales, discord, hotfixes, creators, warcraftlogs, logPlaces, reads }) {
  const tierSources = sources.sources.filter(s => s.kind === "tier-list");
  const lane = discordFor(discord, hotfixes);
  const watch = creatorsFor(creators);
  /* Warcraft Logs medians, per spec and raid (src/warcraftlogs.mjs). Numbers, never letters:
     nothing below reads them for the consensus or the ranking. */
  const logs = logsFor(warcraftlogs, specs);
  /* Blizzard's hotfixes, per spec (src/hotfixes.mjs). Display only. */
  const feed = hotfixFeed(hotfixes, specs, tierSources);
  /* What moved since the last refresh that changed a letter (src/changes.mjs). Display only. */
  const movement = movementFor({ specs, sources, scales, reads });
  const rows = specs.map(s => {
    const hf = feed.forSpec(s);
    return {
      id: s.id, class: s.class, spec: s.spec, role: s.role, search: searchWords(s),
      ratings: Object.fromEntries(tierSources.map(src => [src.id, s.ratings?.[src.id] ?? null])),
      consensus: scoreRow(s.ratings, tierSources, scales),
      moved: movement.bySpec.get(s.id) ?? null,
      notes: lane.notes(s), bugs: lane.bugs(s), takes: watch.takes(s),
      hotfixes: hf.list, hotfixNewer: hf.newer, ...(hf.older && { hotfixesOlder: hf.older }),
      logs: logs.forSpec(s),
      logChange: logChange(s, { hotfixes, warcraftlogs, logPlaces, opened: sources.raids?.unlock }),
      /* Archon's Hyjal Summit build page for the spec (src/archon.mjs): a link, never a letter. */
      archon: archonBuildUrl(s.id)
    };
  });
  const raids = raidsFor(sources, tierSources);
  /* How the pre-raid lists held up (src/render-raid-page.mjs): a link, never a grade. */
  const report = raidReport({ specs, sources, scales, reads, hotfixes });
  // A separate what-if view, keyed by spec to keep the published grid and history
  // intact. Re-rank every spec in an affected role, even those missing a vote.
  const withoutPreRaid = {};
  for (const role of ROLES) {
    const group = rows.filter(r => r.role === role);
    rankWithin(group);
    const included = tierSources.filter(src => !src.pages.some(p => p.role === role && raids.pageState(p) === "before"));
    if (included.length === tierSources.length) continue;
    const filtered = group.map(r => ({ consensus: scoreRow(r.ratings, included, scales) }));
    rankWithin(filtered);
    group.forEach((r, i) => { withoutPreRaid[r.id] = filtered[i]; });
  }
  // Use the page plan so Feral DPS and Tank always have separate public links.
  for (const { spec, name, slug } of specPagePlan({ specs: rows })) {
    spec.sharePath = name;
    spec.retailPath = retailPath(slug, spec.role);
  }
  // A successful partial refresh must never re-date another outlet or role.
  const lists = tierSources.flatMap(s => s.pages.map(p => ({ source: s.id, role: p.role, snapshot: p.snapshot })));
  const latestSnapshot = lists.map(p => p.snapshot).filter(Boolean).sort().at(-1) ?? null;
  const missing = lists.filter(p => !p.snapshot || p.snapshot !== latestSnapshot);
  const checked = missing.length ? `${lists.length - missing.length} of ${lists.length} lists read` : "Checked";
  return {
    patch: { label: sources.patch.label, asOf: sources.patch.asOf },
    shareHeader: `WoW: Forever PvE · Patch ${sources.patch.label} · Published grades · ` +
      (latestSnapshot ? `${checked} ${dayText(latestSnapshot)}` : "Check date unavailable"),
    raids: raids.summary && { ...raids.summary, ...(report && { report: { path: RAID_PAGE, date: report.date, kept: report.kept, of: report.rows.length, news: report.date >= pageStart(latestSnapshot) } }) },
    withoutPreRaid,
    latestSnapshot,
    readCoverage: { total: lists.length, current: lists.length - missing.length, missing },
    roles: ROLES,
    sources: tierSources.map(s => ({
      id: s.id, name: s.name, notes: s.notes ?? null,
      tiers: scales.scales[s.scale].tiers,
      values: scales.scales[s.scale].values,
      pages: s.pages.map(p => ({ role: p.role, label: p.label, url: p.url, snapshot: p.snapshot, pageDate: p.pageDate, listChanged: p.listChanged,
        ageAtCheck: p.listChanged && p.snapshot && p.snapshot >= p.listChanged
          ? (Date.parse(p.snapshot) - Date.parse(p.listChanged)) / 86400000 : null,
        raid: raids.pageState(p), raidBasis: raids.basis(p), ...(p.raidReviewed > (p.listChanged ?? "") && { reviewed: p.raidReviewed }) }))
    })),
    bands: scales.consensus.bands,
    spreadThreshold: scales.consensus.spreadThreshold,
    notListed: sources.notListed ?? [],
    discord: lane.summary,
    creators: watch.summary,
    logs: logs.summary,
    hotfixes: feed.summary,
    changes: movement.summary,
    trends: trendsFor({ specs, sources, scales, reads }),
    specs: rows
  };
}

/* The tracker's size limit in KiB. The test suite enforces it, so a page past it stops
   publishing. npm run status reports the size every day and says so from 85 percent, weeks
   before that can happen. Raised from 288 and 64 on 2026-12-15, with the history packed, and
   from 80 compressed on 2026-12-21, with everything dated held to a window: at that week's
   pace the page levels off near 77, so a warning now means something new is growing. */
export const PAGE_LIMIT = { raw: 384, gzip: 96 };
export function pageSize(payload) {
  const html = renderHtml(readFileSync(join(ROOT, "src", "template.html"), "utf8"), payload);
  const raw = Math.ceil(Buffer.byteLength(html) / 1024), gzip = Math.ceil(gzipSync(html).length / 1024);
  return { raw, gzip, near: raw > PAGE_LIMIT.raw * 0.85 || gzip > PAGE_LIMIT.gzip * 0.85 };
}

/* JSON inside a <script> block: escape "<" so no value can close the element, and the
   two line separators JSON allows but older script parsers do not. */
const LS = String.fromCharCode(0x2028), PS = String.fromCharCode(0x2029);
const LINE_SEPS = new RegExp(`[${LS}${PS}]`, "g");

export function embedJson(value) {
  return JSON.stringify(value).replace(/</g, "\\u003c").replace(LINE_SEPS, c => c === LS ? "\\u2028" : "\\u2029");
}

// The same class note may appear in four drawers and the dated feed. Ship its
// text only in the feed. Scope and direction still come from hotfixFeed, including
// cases where one change affects two specs in different ways.
function compactHotfixes(payload) {
  const key = ({ date, url, classWide, lines, summary, edited }) =>
    JSON.stringify([date, url, classWide, lines, summary, edited]);
  const entries = payload.hotfixes.days.flatMap(d => d.scopes.map(s =>
    key({ ...s, date: d.date, url: d.url, classWide: s.everySpec })));
  const index = new Map(entries.map((k, i) => [k, i]));
  return { ...payload, specs: payload.specs.map(spec => ({
    ...spec, hotfixes: spec.hotfixes.map(h => {
      const i = index.get(key(h));
      return i === undefined ? h : [i, h.direction];
    })
  })) };
}

/* Every read adds a full table to the history, changed or not: about 2 KB a day, which
   would have taken the page past its size limit within weeks and stopped every deploy.
   Ship a row only when it differs from the read before it, as a list in TREND_FIELDS
   order. The page fills in the rest, so each read keeps its date and nothing is dropped. */
export const TREND_FIELDS = ["rank", "tier", "score", "count", "mean", "changes", "held"];
/* The tracker's page carries the last eight weeks of it. The spec pages are written from the
   whole history, and data/reads keeps every read. */
export const HISTORY_DAYS = 56;
function compactTrends(payload) {
  const pack = row => {
    const list = TREND_FIELDS.map(f => f === "mean" && row.mean !== null ? Math.round(row.mean * 100) / 100 : row[f] ?? null);
    while (list.length && list.at(-1) === null) list.pop();
    return list;
  };
  let trimmed = false;
  const recent = all => {
    const start = pageStart(all.at(-1)?.date, HISTORY_DAYS), reads = all.filter(r => r.date >= start);
    trimmed ||= reads.length < all.length;
    return reads;
  };
  const trends = Object.fromEntries(Object.entries(payload.trends).map(([role, all]) => {
    const reads = recent(all);
    const packed = reads.map(read => Object.fromEntries(Object.entries(read.rows).map(([id, row]) => [id, pack(row)])));
    return [role, reads.map((read, i) => ({ ...read, rows: Object.fromEntries(Object.entries(packed[i]).filter(([id, row]) =>
      i === 0 || JSON.stringify(packed[i - 1][id]) !== JSON.stringify(row))) }))];
  }));
  return { ...payload, trendFields: TREND_FIELDS, trends, ...(trimmed && { trendsTrimmed: true }) };
}

/* A class-wide take sits in several drawers, and each one repeated its author. Ship a take
   once, pointing at its author in the creators list the footer already carries. */
function compactTakes(payload) {
  const creators = payload.creators.creators;
  const takes = [], index = new Map();
  const specs = payload.specs.map(spec => ({ ...spec, takes: spec.takes.map(({ who, credential, general, ...take }) => {
    const by = creators.findIndex(c => c.name === who && c.credential === credential && (c.kind === "general") === general);
    if (by === -1) throw new Error(`a take's author "${who}" is not in the creators list`);
    const key = JSON.stringify([by, take]);
    if (!index.has(key)) index.set(key, takes.push({ ...take, by }) - 1);
    return index.get(key);
  }) }));
  return { ...payload, takes, specs };
}

/* What the logs say about a spec's newest change is printed on its own page only. */
const dropLogChange = payload => ({ ...payload, specs: payload.specs.map(({ logChange: _static, ...spec }) => spec) });

export const packPayload = payload => compactTakes(compactTrends(compactHotfixes(dropLogChange(payload))));

/* The template's slots. The payload supplies the JSON the page's script reads, the
   static table, the list of spec pages, the opening line, the search description and the
   link preview. Three
   are the visit counter's values (src/analytics.mjs), written into the page's script. One
   pass over the TEMPLATE, so an inserted value is never scanned again and data that
   happens to spell a slot's name stays data. */
export const PAYLOAD_TOKEN = "__PAYLOAD__", STATIC_GRID_TOKEN = "__STATIC_GRID__", SPEC_PAGE_LINKS_TOKEN = "__SPEC_PAGE_LINKS__";
export const VISIT_COUNTER_TOKENS = Object.freeze({ __GC_ENDPOINT__: VISIT_COUNTER.endpoint, __GC_SCRIPT__: VISIT_COUNTER.script, __GC_INTEGRITY__: VISIT_COUNTER.integrity });
/* In the authored style and script blocks, standalone comment markers
   followed by a space are reserved for maintainer notes. Leave line breaks,
   inline comments and license banners intact. Run only on the source template,
   before inserting any text or JSON and before hashing the finished script. */
export function stripTemplateNotes(template) {
  return template.replace(/^(<style>|<script>)\r?\n([\s\S]*?)^(<\/style>|<\/script>)/gm, (_, open, body, close) => {
    const lines = body.split("\n");
    for (let i = 0; i < lines.length; i++) {
      const text = lines[i].trimStart();
      if (text.startsWith("// ")) lines[i] = "";
      if (!text.startsWith("/* ")) continue;
      const start = i;
      while (i < lines.length && !lines[i].includes("*/")) i++;
      if (i < lines.length && !lines[i].slice(lines[i].indexOf("*/") + 2).trim()) lines.fill("", start, i + 1);
    }
    return open + "\n" + lines.join("\n") + close;
  });
}

export function renderHtml(template, payload) {
  template = stripTemplateNotes(template);
  const slots = {
    [PAYLOAD_TOKEN]: () => embedJson(packPayload(payload)),
    [STATIC_GRID_TOKEN]: () => staticGridHtml(payload),
    [SPEC_PAGE_LINKS_TOKEN]: () => specPageLinksHtml(payload),
    __SHARE_HEADER__: () => esc(payload.shareHeader),
    __ROLE_LINKS__: () => roleLinks() + (payload.raids?.report ? ` <a href="${esc(payload.raids.report.path)}">Pre-raid lists</a>` : ""),
    __DESCRIPTION__: () => esc(homeDescription(payload)),
    __LEADERS__: () => homeLineHtml(payload),
    __FONTS__: () => trackerFontsHTML(),
    ...Object.fromEntries(Object.entries(VISIT_COUNTER_TOKENS).map(([token, value]) => [token, () => value]))
  };
  for (const token of Object.keys(slots)) {
    if (template.split(token).length !== 2) throw new Error(`template.html must contain ${token} exactly once`);
  }
  return template.replace(/__(?:PAYLOAD|STATIC_GRID|SPEC_PAGE_LINKS|ROLE_LINKS|DESCRIPTION|LEADERS|FONTS|SHARE_HEADER|GC_ENDPOINT|GC_SCRIPT|GC_INTEGRITY)__/g, token => slots[token]());
}

/* The page's one executable script: the last bare <script> block. The payload sits in a
   type="application/json" block, which a browser never runs and CSP does not gate. */
const SCRIPT_OPEN = "<script>", SCRIPT_CLOSE = "</script>";
function executableScript(html) {
  const start = html.lastIndexOf(SCRIPT_OPEN);
  const end = html.indexOf(SCRIPT_CLOSE, start);
  if (start === -1 || end === -1) throw new Error("template.html must end with one bare <script> block");
  return html.slice(start + SCRIPT_OPEN.length, end);
}
const scriptTagCount = html => html.toLowerCase().split("<script").length - 1;

/* Finish the page: LF line ends (a CRLF checkout on Windows would otherwise hash
   differently from what a browser hashes, and from the Linux build that deploys), then a
   Content-Security-Policy that allows exactly the script this template authored. Nothing
   else may load but this site's own fonts and icons and the visit counter. The
   counter (src/analytics.mjs) adds exactly three sources: its one pinned script file, the
   endpoint that script reports to, and the same endpoint as an image, which is the
   script's own fallback when the report is refused. The build refuses a page with more
   script tags than the template has, so a value that slipped past embedJson could not be
   blessed. Modeled on the retail tracker's build. */
export function finishHtml(html, template) {
  const out = html.replace(/\r\n?/g, "\n");
  if (scriptTagCount(out) !== scriptTagCount(template)) {
    throw new Error(`the page has ${scriptTagCount(out)} script tag(s) but template.html authors ${scriptTagCount(template)}; refusing to build`);
  }
  const hash = createHash("sha256").update(executableScript(out), "utf8").digest("base64");
  const csp = `default-src 'none'; script-src 'sha256-${hash}' ${VISIT_COUNTER.script}; ` +
    "style-src 'unsafe-inline'; font-src 'self'; " +
    `img-src 'self' data: ${VISIT_PIXEL_IMG_SRC}; connect-src ${VISIT_COUNTER.endpoint}; base-uri 'none'; form-action 'none'`;
  const charset = '<meta charset="utf-8">';
  if (!out.includes(charset)) throw new Error(`template.html must contain ${charset}`);
  return out.replace(charset, `${charset}\n<meta http-equiv="Content-Security-Policy" content="${csp}">`);
}

/* Write the whole site into `outDir` from one payload: the tracker page, the images and fonts, one
   static page per spec and per role, the pre-raid page once a raid reading is graded, robots.txt,
   and a sitemap that lists the pages just written. Returns what it wrote. The spec and raid
   folders are emptied first, so a page no longer built is not left behind. A test builds into a
   temporary folder through this. */
export function writeSite(data, outDir = join(ROOT, "dist")) {
  const payload = buildPayload(data);
  const template = readFileSync(join(ROOT, "src", "template.html"), "utf8");
  const html = finishHtml(renderHtml(template, payload), template);
  mkdirSync(join(outDir, FONT_DIR), { recursive: true });
  writeFileSync(join(outDir, "index.html"), html);
  for (const name of [...STATIC_ASSETS, ...FONT_PATHS]) copyFileSync(join(ROOT, "src", "assets", name), join(outDir, name));
  const specPages = renderSpecPages(payload, { siteUrl: SITE_URL });
  const specDir = join(outDir, SPEC_PAGE_DIR);
  rmSync(specDir, { recursive: true, force: true });
  mkdirSync(specDir, { recursive: true });
  for (const page of specPages) writeFileSync(join(outDir, ...page.name.split("/")), page.html);
  const rolePages = renderRolePages(payload, { siteUrl: SITE_URL });
  mkdirSync(join(outDir, ROLE_DIR), { recursive: true });
  for (const page of rolePages) writeFileSync(join(outDir, ...page.name.split("/")), page.html);
  rmSync(join(outDir, RAID_DIR), { recursive: true, force: true });
  const raidPage = renderRaidPage(raidReport(data), payload, { siteUrl: SITE_URL });
  if (raidPage) {
    mkdirSync(join(outDir, RAID_DIR), { recursive: true });
    writeFileSync(join(outDir, ...raidPage.name.split("/")), raidPage.html);
  }
  const pages = ["index.html", ...specPages.map(p => p.name), ...rolePages.map(p => p.name), ...(raidPage ? [raidPage.name] : [])];
  writeFileSync(join(outDir, "robots.txt"), robotsTxt());
  // The IndexNow key file (src/indexnow.mjs): public on purpose, it is how a submission is tied to this host.
  writeFileSync(join(outDir, INDEXNOW_KEY_FILE), INDEXNOW_KEY);
  writeFileSync(join(outDir, "sitemap.xml"), sitemapXml(pages, sitemapDates(payload)));
  return { payload, pages, specPages: specPages.map(p => p.name), rolePages: rolePages.map(p => p.name) };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const data = loadData();
  const errors = validateData(data, { today: new Date().toISOString().slice(0, 10) });
  if (errors.length) {
    console.error(`build refused, ${errors.length} validation error(s):\n` + errors.map(e => "  - " + e).join("\n"));
    process.exit(1);
  }
  const { payload, pages, specPages } = writeSite(data);
  const rated = payload.specs.filter(s => s.consensus).length;
  console.log(`dist/index.html written: ${payload.specs.length} specs, ${rated} with a consensus, ${payload.sources.length} outlets, ${payload.readCoverage.current}/${payload.readCoverage.total} lists read ${payload.latestSnapshot ?? "never"}; ${specPages.length} spec pages, ${ROLES.length} role pages, ${pages.includes(RAID_PAGE) ? "the" : "no"} pre-raid page`);
}

