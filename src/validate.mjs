/* Data checks. validateData() is pure and returns a list of error strings; run this
   file directly to check data/ (exit 1 on any error). The build refuses to run on errors. */
import { ROLES, rosterName } from "./normalize.mjs";
import { loadData } from "./load.mjs";
import { validateWarcraftLogs } from "./warcraftlogs.mjs";
import { validatePlaces } from "./log-places.mjs";
import { HOTFIX_DIRECTIONS, changesPlay, byNewest, dayKey } from "./hotfixes.mjs";
import { pathToFileURL } from "node:url";

const ISO = /^\d{4}-\d{2}-\d{2}$/;
export const isIsoDate = v => typeof v === "string" && ISO.test(v) && !Number.isNaN(Date.parse(v + "T00:00:00Z"))
  && new Date(v + "T00:00:00Z").toISOString().slice(0, 10) === v;
const slug = s => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
export const specId = (cls, spec, role) => `${slug(cls)}-${slug(spec)}-${slug(role)}`;

function validateScales(scales, errors) {
  const entries = Object.entries(scales?.scales ?? {});
  const axis = new Map();
  if (entries.length === 0) errors.push("scales.json: no scales defined");
  for (const [id, scale] of entries) {
    const tiers = scale?.tiers;
    if (!Array.isArray(tiers) || tiers.length === 0) { errors.push(`scales.json: scale "${id}" has no tiers`); continue; }
    if (new Set(tiers).size !== tiers.length) errors.push(`scales.json: scale "${id}" repeats a tier`);
    for (const t of tiers) {
      if (typeof t !== "string" || !t.trim()) errors.push(`scales.json: scale "${id}" needs nonempty tier labels`);
      const v = scale.values?.[t];
      if (!Number.isFinite(v) || v < 0 || v > 100) errors.push(`scales.json: scale "${id}" tier "${t}" needs a value from 0 to 100`);
      else if (axis.has(t) && axis.get(t) !== v) errors.push(`scales.json: tier "${t}" must have the same value at every outlet`);
      else axis.set(t, v);
    }
    for (const t of Object.keys(scale.values ?? {})) {
      if (!tiers.includes(t)) errors.push(`scales.json: scale "${id}" has a value for "${t}", which is not in its tiers`);
    }
    for (let i = 1; i < tiers.length; i++) {
      /* Two letters may share a value only at the floor: an outlet's F sits at 0 with D. */
      const above = scale.values?.[tiers[i - 1]], below = scale.values?.[tiers[i]];
      if (!(above > below) && !(above === 0 && below === 0)) {
        errors.push(`scales.json: scale "${id}" values must fall from best to worst tier ("${tiers[i - 1]}" then "${tiers[i]}")`);
      }
    }
  }
  const bands = scales?.consensus?.bands;
  if (!Array.isArray(bands) || bands.length === 0) { errors.push("scales.json: consensus.bands is empty"); return; }
  if (bands.some(b => typeof b?.tier !== "string" || !b.tier.trim() || !Number.isFinite(b.min) || b.min < 0 || b.min > 100)) {
    errors.push("scales.json: each consensus band needs a tier and a numeric min from 0 to 100");
    return;
  }
  for (let i = 1; i < bands.length; i++) {
    if (!(bands[i - 1].min > bands[i].min)) errors.push(`scales.json: consensus bands must be sorted by descending min ("${bands[i - 1].tier}" then "${bands[i].tier}")`);
  }
  if (bands.at(-1).min !== 0) errors.push("scales.json: the last consensus band must start at 0");
  if (new Set(bands.map(b => b.tier)).size !== bands.length) errors.push("scales.json: consensus bands repeat a tier");
  const t = scales.consensus.spreadThreshold;
  if (!Number.isFinite(t) || t <= 0 || t > 100) errors.push("scales.json: consensus.spreadThreshold must be a positive number up to 100");
}

const RAID_HOSTS = ["news.blizzard.com", "worldofwarcraft.blizzard.com"];

function validateSources(sources, scales, errors, today) {
  const p = sources?.patch;
  if (!p || typeof p.label !== "string" || !/^\d+(\.\d+)+$/.test(p.label)) errors.push("sources.json: patch.label must be a dotted version such as 1.60.1");
  if (p && !isIsoDate(p.asOf)) errors.push("sources.json: patch.asOf must be a real YYYY-MM-DD date");
  else if (p && today && p.asOf > today) errors.push(`sources.json: patch.asOf ${p.asOf} is in the future`);
  /* Optional: the day the raids unlock, as Blizzard states it. The page counts the lists
     whose letters last changed before it. A reviewed hand edit, like notListed. */
  const r = sources?.raids;
  if (r !== undefined) {
    if (!isIsoDate(r?.unlock)) errors.push("sources.json: raids.unlock must be a real YYYY-MM-DD date");
    if (!isIsoDate(r?.asOf)) errors.push("sources.json: raids.asOf (the day the date was read) must be a real YYYY-MM-DD date");
    else if (today && r.asOf > today) errors.push(`sources.json: raids.asOf ${r.asOf} is in the future`);
    if (typeof r?.name !== "string" || !r.name.trim()) errors.push("sources.json: raids.name must say where the date was read");
    let url = null;
    try { url = new URL(r?.url); } catch { /* reported below */ }
    if (!url || url.protocol !== "https:" || !RAID_HOSTS.includes(url.hostname)) errors.push(`sources.json: raids.url must be https on ${RAID_HOSTS.join(" or ")}`);
  }
  const list = sources?.sources;
  if (!Array.isArray(list) || list.length === 0) { errors.push("sources.json: no sources"); return; }
  const ids = new Set(), hosts = new Set();
  for (const s of list) {
    const where = `sources.json: source "${s.id}"`;
    if (typeof s.id !== "string" || !/^[a-z0-9-]+$/.test(s.id)) errors.push(`sources.json: source id "${s.id}" must be lowercase letters, digits and dashes`);
    if (ids.has(s.id)) errors.push(`${where} is listed twice`);
    ids.add(s.id);
    if (typeof s.name !== "string" || !s.name) errors.push(`${where} needs a name`);
    if (s.kind !== "tier-list") errors.push(`${where} has kind "${s.kind}"; only "tier-list" exists in v1`);
    if (!Object.hasOwn(scales?.scales ?? {}, s.scale)) errors.push(`${where} uses unknown scale "${s.scale}"`);
    if (typeof s.host !== "string" || !s.host) errors.push(`${where} needs a host`);
    else {
      const host = s.host.toLowerCase().replace(/^www\./, "").replace(/\.$/, "");
      if (hosts.has(host)) errors.push(`${where} duplicates outlet host "${host}" (one outlet, one vote)`);
      hosts.add(host);
    }
    if (!Array.isArray(s.pages) || s.pages.length === 0) { errors.push(`${where} has no pages`); continue; }
    const roles = new Set();
    for (const pg of s.pages) {
      const pw = `${where} page ${pg.role}`;
      if (!ROLES.includes(pg.role)) errors.push(`${where} has a page with unknown role "${pg.role}"`);
      if (roles.has(pg.role)) errors.push(`${pw} is listed twice`);
      roles.add(pg.role);
      let url = null;
      try { url = new URL(pg.url); } catch { /* reported below */ }
      if (!url || url.protocol !== "https:") errors.push(`${pw}: url must be https`);
      else if (url.username || url.password || url.port) errors.push(`${pw}: url must not include credentials or a custom port`);
      else if (url.hostname !== s.host) errors.push(`${pw}: url host ${url.hostname} is not the outlet's host ${s.host}`);
      for (const f of ["snapshot", "pageDate", "listChanged", "preRaidChange", "raidReviewed"]) {
        if (pg[f] !== null && pg[f] !== undefined && !isIsoDate(pg[f])) errors.push(`${pw}: ${f} must be null or a real YYYY-MM-DD date`);
      }
      if (isIsoDate(pg.pageDate) && isIsoDate(pg.snapshot) && pg.pageDate > pg.snapshot) errors.push(`${pw}: pageDate ${pg.pageDate} is after the snapshot ${pg.snapshot}`);
      if (isIsoDate(pg.listChanged) && isIsoDate(pg.pageDate) && pg.listChanged > pg.pageDate) errors.push(`${pw}: listChanged ${pg.listChanged} is after pageDate ${pg.pageDate}`);
      if (isIsoDate(pg.listChanged) && isIsoDate(pg.snapshot) && pg.listChanged > pg.snapshot) errors.push(`${pw}: listChanged ${pg.listChanged} is after the snapshot ${pg.snapshot}`);
      if (today && isIsoDate(pg.snapshot) && pg.snapshot > today) errors.push(`${pw}: snapshot ${pg.snapshot} is in the future`);
      if (isIsoDate(pg.raidReviewed)) {
        if (r && !(pg.raidReviewed >= r.unlock)) errors.push(`${pw}: raidReviewed ${pg.raidReviewed} must be on or after the raid unlock; an earlier review proves nothing`);
        if (!(pg.raidReviewed <= pg.snapshot)) errors.push(`${pw}: raidReviewed ${pg.raidReviewed} is after the day the page was read (${pg.snapshot})`);
      }
    }
  }
  if (p && !ids.has(p.readFrom)) errors.push("sources.json: patch.readFrom must name a registered outlet");
  const notListed = sources.notListed ?? [];
  if (!Array.isArray(notListed)) errors.push("sources.json: notListed must be a list");
  else for (const n of notListed) {
    if (typeof n?.name !== "string" || !n.name || typeof n.reason !== "string" || !n.reason) errors.push("sources.json: every notListed entry needs a name and a reason");
    if (!isIsoDate(n?.asOf)) errors.push(`sources.json: notListed "${n?.name}" needs an asOf date`);
  }
}

function validateSpecs(specs, sources, scales, errors) {
  if (!Array.isArray(specs) || specs.length === 0) { errors.push("specs.json: no specs"); return; }
  const byId = new Set(), names = new Map();
  const sourceById = new Map((sources?.sources ?? []).map(s => [s.id, s]));
  for (const s of specs) {
    const where = `specs.json: ${s.spec} ${s.class} (${s.role})`;
    if (typeof s.class !== "string" || !s.class || typeof s.spec !== "string" || !s.spec) { errors.push(`specs.json: entry "${s.id}" needs a class and a spec`); continue; }
    if (!ROLES.includes(s.role)) errors.push(`${where}: unknown role "${s.role}"`);
    const want = specId(s.class, s.spec, s.role);
    if (s.id !== want) errors.push(`${where}: id must be "${want}"`);
    if (byId.has(s.id)) errors.push(`${where} is listed twice`);
    byId.add(s.id);
    const aliases = Array.isArray(s.aliases) ? s.aliases : [];
    if (s.aliases !== undefined && (!Array.isArray(s.aliases) || aliases.some(a => !rosterName(a)))) errors.push(`${where}: aliases must be a list of names`);
    for (const n of [s.spec, ...aliases]) {
      const key = `${rosterName(s.class)}|${s.role}|${rosterName(n)}`;
      if (names.has(key) && names.get(key) !== s.id) errors.push(`${where}: name "${n}" also matches ${names.get(key)}`);
      names.set(key, s.id);
    }
    if (!s.ratings || typeof s.ratings !== "object" || Array.isArray(s.ratings)) { errors.push(`${where}: ratings must be an object`); continue; }
    for (const [sid, tier] of Object.entries(s.ratings)) {
      const src = sourceById.get(sid);
      if (!src) { errors.push(`${where}: rating from unknown source "${sid}"`); continue; }
      const page = src.pages?.find(pg => pg.role === s.role);
      if (!page) { errors.push(`${where}: ${sid} has no ${s.role} page, so it cannot rate this spec`); continue; }
      if (tier !== null && !scales?.scales?.[src.scale]?.tiers?.includes(tier)) errors.push(`${where}: ${sid} tier "${tier}" is not in scale "${src.scale}"`);
      if (tier !== null && !page.snapshot) errors.push(`${where}: ${sid} has a letter but its ${s.role} page has no snapshot date`);
    }
  }
  /* Coverage: once an outlet's role page has been read (snapshot set), every spec of that
     role carries an explicit entry for it. An outlet that leaves a spec off its list is
     written as null, never omitted, so a parsing miss cannot hide as "unrated". */
  for (const src of sources?.sources ?? []) {
    for (const pg of src.pages ?? []) {
      if (!pg.snapshot) continue;
      for (const s of specs) {
        if (s.role === pg.role && s.ratings && !Object.hasOwn(s.ratings, src.id)) {
          errors.push(`specs.json: ${s.spec} ${s.class} (${s.role}) has no entry for ${src.id}, whose ${pg.role} page was read ${pg.snapshot} (write null if the list leaves it out)`);
        }
      }
    }
  }
}

/* data/discord.json: what the discord-scan skill read in the class Discords. Display only;
   nothing here reaches a letter. The checks carry the lane's two promises: a person is named
   only when their server marks them as an expert (a registered server, a role on that
   server's counts list), and text is a short distillation, never a transcript. */
const KEBAB = /^[a-z0-9]+(-[a-z0-9]+)*$/;
export const NOTE_MAX = 500;
function validateDiscord(discord, specs, hotfixes, errors, today) {
  if (discord === undefined || discord === null) return;
  const where = "discord.json";
  const classes = new Set((specs ?? []).map(s => s.class));
  const specById = new Map((specs ?? []).map(s => [s.id, s]));
  const dateOk = (v, label) => {
    if (!isIsoDate(v)) { errors.push(`${label} must be a real YYYY-MM-DD date`); return false; }
    if (today && v > today) { errors.push(`${label} ${v} is in the future`); return false; }
    return true;
  };
  const through = discord.scan?.through ?? null;
  if (through !== null) dateOk(through, `${where}: scan.through`);
  /* scan.hotfixesThrough: the newest hotfix day the open bugs were compared with. It may not
     run ahead of the days on file: a day that arrives later would then read as already
     checked, and the page's "not yet checked" note would never show for it. */
  const hfThrough = discord.scan?.hotfixesThrough ?? null;
  /* An approved post's day counts even after the thread's own entry has replaced it: that entry
     may carry an earlier date, and the nightly job would then fail on a check already made. */
  const newestDay = [...(hotfixes?.days ?? []), ...(Array.isArray(hotfixes?.posts) ? hotfixes.posts : [])].map(d => d?.date).filter(isIsoDate).sort().at(-1) ?? null;
  if (hfThrough !== null && dateOk(hfThrough, `${where}: scan.hotfixesThrough`)) {
    if (newestDay === null) errors.push(`${where}: scan.hotfixesThrough is set but hotfixes.json holds no day to have checked`);
    else if (hfThrough > newestDay) errors.push(`${where}: scan.hotfixesThrough ${hfThrough} is after the newest hotfix day on file (${newestDay}); it names the newest day the open bugs were compared with`);
  }

  const servers = new Map();
  for (const s of discord.servers ?? []) {
    if (typeof s?.name !== "string" || !s.name) { errors.push(`${where}: every server needs a name`); continue; }
    if (servers.has(s.name)) errors.push(`${where}: server "${s.name}" is listed twice`);
    servers.set(s.name, s);
    if (!Array.isArray(s.classes) || s.classes.length === 0 || s.classes.some(c => !classes.has(c))) errors.push(`${where}: server "${s.name}" needs classes from the roster`);
    if (!Array.isArray(s.counts) || s.counts.some(r => typeof r !== "string" || !r)) errors.push(`${where}: server "${s.name}" needs a counts list (the roles that mark an expert there; it may be empty)`);
  }

  const experts = new Map();
  for (const e of discord.experts ?? []) {
    if (typeof e?.id !== "string" || !KEBAB.test(e.id)) { errors.push(`${where}: expert id "${e?.id}" must be lowercase words joined by dashes`); continue; }
    const w = `${where}: expert "${e.id}"`;
    if (experts.has(e.id)) errors.push(`${w} is listed twice`);
    experts.set(e.id, e);
    if (typeof e.name !== "string" || !e.name) errors.push(`${w} needs a name, as the server shows it`);
    if (!classes.has(e.class)) errors.push(`${w}: class "${e.class}" is not in the roster`);
    const srv = servers.get(e.mark?.server);
    if (!srv) errors.push(`${w}: mark.server "${e.mark?.server}" is not a registered server`);
    else {
      if (!srv.classes?.includes(e.class)) errors.push(`${w}: ${srv.name} is not a ${e.class} server`);
      if (!srv.counts?.includes(e.mark.role)) errors.push(`${w}: role "${e.mark.role}" is not on ${srv.name}'s counts list, so it does not mark an expert`);
    }
    dateOk(e.mark?.verifiedDate, `${w}: mark.verifiedDate`);
    if (e.specs !== undefined && (!Array.isArray(e.specs) || e.specs.length === 0 || e.specs.some(id => specById.get(id)?.class !== e.class))) errors.push(`${w}: specs must be spec ids of class ${e.class}`);
  }

  const textOk = (v, label, max) => {
    if (typeof v !== "string" || v.trim().length < 10) errors.push(`${label} needs a sentence of text`);
    else if (v.length > max) errors.push(`${label} is ${v.length} characters; distill it to ${max} or fewer (never a transcript)`);
  };
  const channelOk = (v, label) => { if (typeof v !== "string" || !/^#\S+$/.test(v)) errors.push(`${label}: channel must look like #forever-pve`); };

  const notes = new Map();
  for (const n of discord.notes ?? []) {
    if (typeof n?.id !== "string" || !KEBAB.test(n.id)) { errors.push(`${where}: note id "${n?.id}" must be lowercase words joined by dashes`); continue; }
    const w = `${where}: note "${n.id}"`;
    if (notes.has(n.id)) errors.push(`${w} is listed twice`);
    notes.set(n.id, n);
    /* A note is about one spec, or about the whole class (it then shows on every spec of it). */
    const hasSpec = n.spec !== undefined, hasClass = n.class !== undefined;
    if (hasSpec === hasClass) errors.push(`${w} needs exactly one of spec (one spec) or class (every spec of the class)`);
    const spec = hasSpec ? specById.get(n.spec) : null;
    if (hasSpec && !spec) errors.push(`${w}: spec "${n.spec}" is not in the roster`);
    if (hasClass && !classes.has(n.class)) errors.push(`${w}: class "${n.class}" is not in the roster`);
    const cls = spec ? spec.class : hasClass ? n.class : null;
    const e = experts.get(n.expert);
    if (!e) errors.push(`${w}: author "${n.expert}" is not a registered expert (only authors a server marks are named)`);
    else if (cls) {
      if (e.class !== cls) errors.push(`${w}: ${e.name} is marked for ${e.class}, not ${cls}`);
      else if (e.specs && !spec) errors.push(`${w}: ${e.name} is scoped to some specs, so a class-wide note is outside their scope`);
      else if (e.specs && !e.specs.includes(spec.id)) errors.push(`${w}: ${spec.id} is outside ${e.name}'s specs`);
    }
    dateOk(n.date, `${w}: date`);
    channelOk(n.channel, w);
    textOk(n.text, `${w}: text`, NOTE_MAX);
  }
  for (const n of notes.values()) {
    if (n.supersededBy === undefined) continue;
    const by = notes.get(n.supersededBy);
    if (!by || by === n) errors.push(`${where}: note "${n.id}" is superseded by "${n.supersededBy}", which is not another note`);
    else if (by.spec !== n.spec || by.class !== n.class || by.expert !== n.expert) errors.push(`${where}: note "${n.id}" can only be superseded by the same author's note on the same spec`);
    else if (isIsoDate(by.date) && isIsoDate(n.date) && by.date < n.date) errors.push(`${where}: note "${n.id}" is superseded by an older note`);
  }

  const bugs = new Set();
  for (const b of discord.bugs ?? []) {
    if (typeof b?.id !== "string" || !KEBAB.test(b.id)) { errors.push(`${where}: bug id "${b?.id}" must be lowercase words joined by dashes`); continue; }
    const w = `${where}: bug "${b.id}"`;
    if (bugs.has(b.id)) errors.push(`${w} is listed twice`);
    bugs.add(b.id);
    /* A bug is filed on one spec, on some specs of one class (a power-shift macro bug is a
       Feral bug, not a Balance one), or on every spec of a class. */
    const hasSpec = b.spec !== undefined, hasSpecs = b.specs !== undefined, hasClass = b.class !== undefined;
    if ([hasSpec, hasSpecs, hasClass].filter(Boolean).length !== 1) errors.push(`${w} needs exactly one of spec (one spec), specs (some specs of one class) or class (every spec of the class)`);
    let cls = hasSpec ? specById.get(b.spec)?.class : hasClass ? b.class : null;
    if (hasSpec && !specById.has(b.spec)) errors.push(`${w}: spec "${b.spec}" is not in the roster`);
    if (hasClass && !classes.has(b.class)) errors.push(`${w}: class "${b.class}" is not in the roster`);
    if (hasSpecs) {
      const rows = Array.isArray(b.specs) ? b.specs.map(id => specById.get(id)) : [];
      const own = new Set(rows.map(r => r?.class));
      if (rows.length < 2 || rows.some(r => !r) || own.size !== 1 || new Set(b.specs).size !== b.specs.length) errors.push(`${w}: specs must list two or more different spec ids of one class from the roster (one spec is spec, all of them is class)`);
      else {
        cls = rows[0].class;
        if (rows.length === (specs ?? []).filter(s => s.class === cls).length) errors.push(`${w}: specs names every ${cls} spec; file it on class instead`);
      }
    }
    const srv = servers.get(b.server);
    if (!srv) errors.push(`${w}: server "${b.server}" is not a registered server`);
    else if (cls && !srv.classes?.includes(cls)) errors.push(`${w}: ${srv.name} is not a ${cls} server`);
    channelOk(b.channel, w);
    if (b.expert !== undefined) {
      const e = experts.get(b.expert);
      if (!e) errors.push(`${w}: reporter "${b.expert}" is not a registered expert; an unmarked reporter is cited by server and channel only`);
      else if (cls && e.class !== cls) errors.push(`${w}: ${e.name} is marked for ${e.class}, not ${cls}`);
    }
    textOk(b.title, `${w}: title`, 140);
    if (b.detail !== undefined) textOk(b.detail, `${w}: detail`, NOTE_MAX);
    const reportedOk = dateOk(b.reported, `${w}: reported`);
    if (b.status !== "open" && b.status !== "fixed") errors.push(`${w}: status must be open or fixed`);
    if (b.status === "fixed") {
      if (dateOk(b.fixed, `${w}: fixed`) && reportedOk && b.fixed < b.reported) errors.push(`${w}: fixed ${b.fixed} is before reported ${b.reported}`);
      if (typeof b.fixedNote !== "string" || !b.fixedNote.trim()) errors.push(`${w}: a fixed bug needs fixedNote (who said so and where)`);
    } else if (b.fixed !== undefined || b.fixedNote !== undefined) errors.push(`${w}: only a fixed bug carries fixed and fixedNote`);
    /* hotfixesChecked: this bug has been held against every hotfix day dated on or after its
       own `reported` date, through this day (owner request 2026-12-09). scan.hotfixesThrough
       alone could not say that: a bug filed later with an older report date was only ever
       compared with the days after the cursor, never the ones between its report and it.
       So every open bug must have caught up with the cursor, and a new bug cannot land
       until it has been walked back to its report. */
    if (b.hotfixesChecked !== undefined && dateOk(b.hotfixesChecked, `${w}: hotfixesChecked`) && newestDay !== null && b.hotfixesChecked > newestDay) errors.push(`${w}: hotfixesChecked ${b.hotfixesChecked} is after the newest hotfix day on file (${newestDay})`);
    if (b.status === "open" && hfThrough !== null && b.hotfixesChecked !== hfThrough) {
      errors.push(`${w}: hotfixesChecked must equal scan.hotfixesThrough (${hfThrough}). Compare this bug with every hotfix day dated on or after its reported date (${b.reported}) through ${hfThrough}, then set it` +
        (b.hotfixesChecked === undefined ? " (it has never been compared)" : ` (it reads ${b.hotfixesChecked})`));
    }
  }
}

/* data/hotfixes.json: Blizzard's hotfix days, per class. The counted half is written by
   src/fetch-hotfixes.mjs; the summary, direction and summaryVersion of a scope are written
   by hand. Display only. The checks keep the two halves honest: a scope names a class and
   tree from the roster, a summary is short (our own words, never Blizzard's text) and says
   which version of the post it was written from. */
export const HOTFIX_SUMMARY_MAX = 320;
const HOTFIX_HOST = "us.forums.blizzard.com";
const isCount = (v, min) => Number.isInteger(v) && v >= min;
function validateHotfixes(hotfixes, specs, errors, today) {
  if (hotfixes === undefined || hotfixes === null) return;
  const where = "hotfixes.json";
  const t = hotfixes.thread;
  let url = null;
  try { url = new URL(t?.url); } catch { /* reported below */ }
  if (!isCount(t?.topic, 1)) errors.push(`${where}: thread.topic must be the forum topic's number`);
  if (!url || url.protocol !== "https:" || url.hostname !== HOTFIX_HOST) errors.push(`${where}: thread.url must be an https address on ${HOTFIX_HOST}`);
  else if (!url.pathname.endsWith(`/t/${t.topic}`) || url.search || url.hash) errors.push(`${where}: thread.url must end with /t/${t.topic}`);
  for (const [post, date] of Object.entries(hotfixes.dates ?? {})) {
    if (!/^[1-9]\d*$/.test(post) || Number(post) < 2 || (date !== null && !isIsoDate(date))) errors.push(`${where}: dates maps a post number (2 or more) to a real YYYY-MM-DD date or null, not ${post} to ${date}`);
  }
  /* The tuning posts outside the thread that the maintainer has ruled on: `date` is the day the changes
     went live, or null for a post that stays out. */
  if (hotfixes.posts !== undefined && !Array.isArray(hotfixes.posts)) { errors.push(`${where}: posts must be a list`); return; }
  const approved = new Map();
  for (const p of hotfixes.posts ?? []) {
    const w = `${where}: posts entry ${p?.topic}/${p?.post}`;
    if (!isCount(p?.topic, 1) || !isCount(p?.post, 1)) { errors.push(`${w}: needs the forum topic's number and the post's number in it`); continue; }
    if (p.topic === t?.topic) errors.push(`${w}: is in the hotfix thread, which is read already`);
    if (p.date !== null && !isIsoDate(p.date)) errors.push(`${w}: date must be the day the changes went live, or null for a post left out`);
    if (!isIsoDate(p.decided) || (today && p.decided > today)) errors.push(`${w}: decided must be the day the maintainer ruled on it`);
    if (approved.has(dayKey(p))) errors.push(`${w}: is listed twice`);
    approved.set(dayKey(p), p.date);
  }
  if (!Array.isArray(hotfixes.days)) { errors.push(`${where}: days must be a list`); return; }
  const trees = new Map();
  const specById = new Map((specs ?? []).map(s => [s.id, s]));
  for (const s of specs ?? []) {
    if (!trees.has(s.class)) trees.set(s.class, new Set());
    trees.get(s.class).add(s.spec);
  }
  const posts = new Set();
  let prev = null;
  for (const d of hotfixes.days) {
    const w = `${where}: day ${d?.date} (${d?.topic === undefined ? "" : `topic ${d.topic}, `}post ${d?.post})`;
    if (!isIsoDate(d?.date)) { errors.push(`${where}: every day needs a real YYYY-MM-DD date (post ${d?.post})`); continue; }
    if (today && d.date > today) errors.push(`${w}: the date is in the future`);
    if (d.topic !== undefined) {
      if (approved.get(dayKey(d)) !== d.date) errors.push(`${w}: a day from outside the hotfix thread needs an entry in posts with the same topic, post and date`);
    } else if (!isCount(d.post, 2)) errors.push(`${w}: post must be a reply's number (2 or more; post 1 is the thread's rolling copy)`);
    if (posts.has(dayKey(d))) errors.push(`${w}: the post is listed twice`);
    posts.add(dayKey(d));
    if (!isCount(d.version, 1)) errors.push(`${w}: version must be the post's edit version, 1 or more`);
    if (!isCount(d.general, 0)) errors.push(`${w}: general must be a count, 0 or more`);
    if (d.dateFrom !== undefined && d.dateFrom !== "posted") errors.push(`${w}: dateFrom can only be "posted"`);
    if (d.note !== undefined && (typeof d.note !== "string" || d.note.trim().length < 10 || d.note.length > HOTFIX_SUMMARY_MAX)) errors.push(`${w}: note must be a sentence of ${HOTFIX_SUMMARY_MAX} characters or fewer`);
    if (prev && byNewest(prev, d) > 0) errors.push(`${w}: days must be listed newest first`);
    prev = d;
    if (!Array.isArray(d.scopes)) { errors.push(`${w}: scopes must be a list`); continue; }
    if (d.scopes.length === 0 && !(d.general > 0)) errors.push(`${w}: a day needs a scope or a general line`);
    const seen = new Set();
    for (const s of d.scopes) {
      const label = `${w}: ${s?.spec ? s.spec + " " : ""}${s?.class}`;
      if (!trees.has(s?.class)) { errors.push(`${w}: class "${s?.class}" is not in the roster`); continue; }
      if (s.spec !== undefined && !trees.get(s.class).has(s.spec)) errors.push(`${label}: "${s.spec}" is not a ${s.class} talent tree in the roster`);
      const key = `${s.class}|${s.spec ?? ""}`;
      if (seen.has(key)) errors.push(`${label} is listed twice`);
      seen.add(key);
      if (!isCount(s.lines, 1)) errors.push(`${label}: lines must be a count, 1 or more`);
      const written = ["summary", "direction", "summaryVersion"].filter(k => s[k] !== undefined);
      if (written.length === 0) {
        if (s.reach !== undefined) errors.push(`${label}: reach is written with the summary, by whoever read the post`);
        continue;
      }
      if (written.length !== 3) { errors.push(`${label}: summary, direction and summaryVersion are written together`); continue; }
      /* reach: which rows the lines really change, each with its own direction (a Shadow
         Focus line under "Priest" reaches Shadow, not Holy or Discipline). Spec ids of the
         scope's class; the scope's own direction is what those rows add up to. */
      if (s.reach !== undefined) {
        const entries = s.reach && typeof s.reach === "object" && !Array.isArray(s.reach) ? Object.entries(s.reach) : [];
        if (entries.length === 0) errors.push(`${label}: reach must map one or more spec ids to a direction`);
        for (const [id, dir] of entries) {
          if (specById.get(id)?.class !== s.class) errors.push(`${label}: reach names "${id}", which is not a ${s.class} spec id in the roster`);
          if (!HOTFIX_DIRECTIONS.includes(dir)) errors.push(`${label}: reach gives ${id} "${dir}"; a direction is one of ${HOTFIX_DIRECTIONS.join(", ")}`);
        }
        const tuning = new Set(entries.map(([, dir]) => dir).filter(changesPlay));
        const together = tuning.size === 0 ? (entries.every(([, dir]) => dir === "leveling") ? "leveling" : "fix") : tuning.size === 1 ? [...tuning][0] : "mixed";
        if (entries.length && HOTFIX_DIRECTIONS.includes(s.direction) && s.direction !== together) errors.push(`${label}: direction is ${s.direction} but its reach adds up to ${together}`);
      }
      if (typeof s.summary !== "string" || s.summary.trim().length < 10) errors.push(`${label}: summary needs a sentence of text`);
      else if (s.summary.length > HOTFIX_SUMMARY_MAX) errors.push(`${label}: summary is ${s.summary.length} characters; keep it to ${HOTFIX_SUMMARY_MAX} or fewer, in our own words`);
      if (!HOTFIX_DIRECTIONS.includes(s.direction)) errors.push(`${label}: direction must be one of ${HOTFIX_DIRECTIONS.join(", ")}`);
      if (!isCount(s.summaryVersion, 1) || (isCount(d.version, 1) && s.summaryVersion > d.version)) errors.push(`${label}: summaryVersion must be the post version the summary was written from (1 to ${d.version})`);
    }
  }
}

/* data/creators.json: short cited takes from creators the maintainer has approved. Display only.
   The checks carry the lane's promises: a creator is on file only with an approval date, a
   specialist is quoted only on their own class and specs, every take cites the video or
   page it came from on a known host, and text is a short distillation in our own words. */
export const TAKE_MAX = 400;
const CREATOR_KINDS = ["specialist", "general"];
const LINK_HOSTS = {
  youtube: ["www.youtube.com"], twitch: ["www.twitch.tv"],
  guide: ["www.icy-veins.com", "www.wowhead.com"], x: ["x.com", "twitter.com"]
};
const TAKE_HOSTS = ["www.youtube.com", "youtu.be", "www.icy-veins.com", "www.wowhead.com"];
export const SEEN_OUTCOMES = ["takes", "none", "not-forever", "no-captions", "stream", "unavailable"];
/* The video id in a take's address. A written page gives its path, which no video record holds. */
export const videoOf = url => { try { const u = new URL(url); return u.searchParams.get("v") ?? u.pathname.slice(1); } catch { return null; } };
const httpsOn = (v, hosts) => { try { const u = new URL(v); return u.protocol === "https:" && hosts.includes(u.hostname); } catch { return false; } };
function validateCreators(creators, specs, errors, today) {
  if (creators === undefined || creators === null) return;
  const where = "creators.json";
  const classes = new Set((specs ?? []).map(s => s.class));
  const specById = new Map((specs ?? []).map(s => [s.id, s]));
  const dateOk = (v, label) => {
    if (!isIsoDate(v)) { errors.push(`${label} must be a real YYYY-MM-DD date`); return false; }
    if (today && v > today) { errors.push(`${label} ${v} is in the future`); return false; }
    return true;
  };
  dateOk(creators.watch?.since, `${where}: watch.since`);

  const byId = new Map();
  for (const c of creators.creators ?? []) {
    if (typeof c?.id !== "string" || !KEBAB.test(c.id)) { errors.push(`${where}: creator id "${c?.id}" must be lowercase words joined by dashes`); continue; }
    const w = `${where}: creator "${c.id}"`;
    if (byId.has(c.id)) errors.push(`${w} is listed twice`);
    byId.set(c.id, c);
    if (typeof c.name !== "string" || !c.name) errors.push(`${w} needs a name, as their channel or byline shows it`);
    if (!CREATOR_KINDS.includes(c.kind)) errors.push(`${w}: kind must be one of ${CREATOR_KINDS.join(", ")}`);
    if (c.kind === "specialist") {
      if (!classes.has(c.class)) errors.push(`${w}: a specialist needs a class from the roster`);
      if (c.specs !== undefined && (!Array.isArray(c.specs) || c.specs.length === 0 || c.specs.some(id => specById.get(id)?.class !== c.class))) errors.push(`${w}: specs must be spec ids of class ${c.class}`);
    } else if (c.class !== undefined || c.specs !== undefined) errors.push(`${w}: only a specialist carries class and specs`);
    if (typeof c.credential !== "string" || c.credential.trim().length < 10 || c.credential.length > 200) errors.push(`${w}: credential must say in 200 characters or fewer why they are tracked`);
    dateOk(c.approved, `${w}: approved (the day the maintainer approved tracking them)`);
    const links = Object.entries(c.links ?? {});
    if (links.length === 0) errors.push(`${w} needs at least one link`);
    for (const [k, v] of links) {
      if (!LINK_HOSTS[k]) errors.push(`${w}: link "${k}" is not one of ${Object.keys(LINK_HOSTS).join(", ")}`);
      else if (!httpsOn(v, LINK_HOSTS[k])) errors.push(`${w}: the ${k} link must be an https address on ${LINK_HOSTS[k].join(" or ")}`);
    }
    const hasYt = c.links?.youtube !== undefined;
    if (hasYt && !/^UC[\w-]{22}$/.test(c.channelId ?? "")) errors.push(`${w}: a YouTube creator needs its channelId (UC...), or its feed is never read`);
    if (!hasYt && c.channelId !== undefined) errors.push(`${w}: channelId without a youtube link`);
  }

  const takes = new Map();
  for (const t of creators.takes ?? []) {
    if (typeof t?.id !== "string" || !KEBAB.test(t.id)) { errors.push(`${where}: take id "${t?.id}" must be lowercase words joined by dashes`); continue; }
    const w = `${where}: take "${t.id}"`;
    if (takes.has(t.id)) errors.push(`${w} is listed twice`);
    takes.set(t.id, t);
    const hasSpec = t.spec !== undefined, hasClass = t.class !== undefined;
    if (hasSpec === hasClass) errors.push(`${w} needs exactly one of spec (one spec) or class (every spec of the class)`);
    const spec = hasSpec ? specById.get(t.spec) : null;
    if (hasSpec && !spec) errors.push(`${w}: spec "${t.spec}" is not in the roster`);
    if (hasClass && !classes.has(t.class)) errors.push(`${w}: class "${t.class}" is not in the roster`);
    const cls = spec ? spec.class : hasClass ? t.class : null;
    const c = byId.get(t.creator);
    if (!c) errors.push(`${w}: "${t.creator}" is not an approved creator`);
    else if (c.kind === "specialist" && cls) {
      if (c.class !== cls) errors.push(`${w}: ${c.name} is tracked for ${c.class}, not ${cls}`);
      else if (c.specs && !spec) errors.push(`${w}: ${c.name} is scoped to some specs, so a class-wide take is outside their scope`);
      else if (c.specs && !c.specs.includes(spec.id)) errors.push(`${w}: ${spec.id} is outside ${c.name}'s specs`);
    }
    dateOk(t.date, `${w}: date`);
    if (!httpsOn(t.url, TAKE_HOSTS)) errors.push(`${w}: url must be the https address of the video or page, on ${TAKE_HOSTS.join(", ")}`);
    if (typeof t.text !== "string" || t.text.trim().length < 10) errors.push(`${w}: text needs a sentence`);
    else if (t.text.length > TAKE_MAX) errors.push(`${w}: text is ${t.text.length} characters; distill it to ${TAKE_MAX} or fewer, in our own words (never a transcript)`);
  }
  for (const t of takes.values()) {
    if (t.supersededBy === undefined) continue;
    const by = takes.get(t.supersededBy);
    if (!by || by === t) errors.push(`${where}: take "${t.id}" is superseded by "${t.supersededBy}", which is not another take`);
    else if (by.spec !== t.spec || by.class !== t.class || by.creator !== t.creator) errors.push(`${where}: take "${t.id}" can only be superseded by the same creator's take on the same spec`);
    else if (isIsoDate(by.date) && isIsoDate(t.date) && by.date < t.date) errors.push(`${where}: take "${t.id}" is superseded by an older take`);
  }

  const seen = new Map();
  for (const s of creators.seen ?? []) {
    const w = `${where}: seen "${s?.video}"`;
    if (typeof s?.video !== "string" || !/^[\w-]{11}$/.test(s.video)) { errors.push(`${where}: every seen entry needs its 11-character video id`); continue; }
    if (seen.has(s.video)) errors.push(`${w} is listed twice`);
    seen.set(s.video, s.date);
    if (!byId.has(s.creator)) errors.push(`${w}: "${s.creator}" is not an approved creator`);
    dateOk(s.date, `${w}: date`);
    if (!SEEN_OUTCOMES.includes(s.outcome)) errors.push(`${w}: outcome must be one of ${SEEN_OUTCOMES.join(", ")}`);
  }
  /* Readers judge a take by its date, so an old view must not carry a new one. */
  for (const t of takes.values()) {
    const day = seen.get(videoOf(t.url));
    if (day !== undefined && day !== t.date) errors.push(`${where}: take "${t.id}" is dated ${t.date}, but its video came out on ${day}`);
  }
}

/* Every field these files may hold. No page or check reads any other, so text saved under one would
   be published with nobody seeing it (audit 2026-12-25). A new field is added here first. */
const rows = v => [v ?? []].flat();
const fieldLists = ({ discord, creators, warcraftlogs, logPlaces, reads }) => [
  ["discord.json", discord, "_comment scan servers experts notes bugs"],
  ["discord.json: scan", discord?.scan, "through hotfixesThrough"],
  ["discord.json: a server", discord?.servers, "name classes counts"],
  ["discord.json: an expert", discord?.experts, "id name class specs mark"],
  ["discord.json: an expert's mark", rows(discord?.experts).map(e => e?.mark), "server role verifiedDate"],
  ["discord.json: a note", discord?.notes, "id spec class expert date channel text supersededBy"],
  ["discord.json: a bug", discord?.bugs, "id spec specs class title detail reported server channel expert status fixed fixedNote hotfixesChecked"],
  ["creators.json", creators, "_comment watch creators takes seen"],
  ["creators.json: watch", creators?.watch, "since"],
  ["creators.json: a creator", creators?.creators, "id name kind class specs credential links channelId approved"],
  ["creators.json: a take", creators?.takes, "id creator spec class date url text supersededBy"],
  ["creators.json: a video record", creators?.seen, "video creator date outcome"],
  ["warcraftlogs.json", warcraftlogs, "read raids medians"],
  ["warcraftlogs.json: read", warcraftlogs?.read, "on by"],
  ["warcraftlogs.json: a raid", warcraftlogs?.raids, "id zone name"],
  ["warcraftlogs.json: a row", warcraftlogs?.medians, "raid spec score parses"],
  ["log-places.json", logPlaces, "_comment reads"],
  ["log-places.json: a read", logPlaces?.reads, "on raids places"],
  ...rows(reads).flatMap(r => [
    [`reads/${r?.readOn}`, r, "readOn readBy patch pages ratings"],
    [`reads/${r?.readOn}: patch`, r?.patch, "label readFrom"],
    [`reads/${r?.readOn}: a page`, r?.pages, "source role pageDate listChanged note"],
    [`reads/${r?.readOn}: a rating`, r?.ratings, "source role class spec tier"]
  ])
];
/* Who read the pages, and how. A day read in two parts joins both texts: December's raid evening
   and an ordinary morning would make 233 characters. */
export const READ_BY_MAX = 500;
function validateFields(data, errors) {
  for (const [label, held, list] of fieldLists(data)) {
    const known = new Set(list.split(" "));
    const extra = new Set(rows(held).flatMap(row => Object.keys(row ?? {})).filter(field => !known.has(field)));
    if (extra.size) errors.push(`${label} has a field that validate.mjs does not list: ${[...extra].join(", ").slice(0, 80)}`);
  }
  for (const [label, by] of [["warcraftlogs.json: read.by", data.warcraftlogs?.read?.by], ...rows(data.reads).map(r => [`reads/${r?.readOn}: readBy`, r?.readBy])])
    if (by != null && (typeof by !== "string" || by.length > READ_BY_MAX)) errors.push(`${label} must be a text of ${READ_BY_MAX} characters or fewer`);
}

/* What a read says about a page: why a date is what it is, or what was odd. Not the page's
   own text, so it is kept as short as a hotfix summary (audit 2026-12-21). */
export const READ_NOTE_MAX = 320;
/* The current registry and roster can change. Check the receipts against their own
   page lists so a retired outlet or renamed spec does not invalidate old history. */
function validateReads(reads, errors, today) {
  if (reads === undefined) return;
  if (!Array.isArray(reads)) { errors.push("reads: expected a list of refreshes"); return; }
  const dates = new Set();
  for (const read of reads) {
    const date = read?.readOn;
    const where = `reads/${date}`;
    if (!isIsoDate(date) || (today && date > today)) errors.push(`${where}: invalid or future readOn date`);
    if (dates.has(date)) errors.push(`${where}: duplicate read date`);
    dates.add(date);
    if (!Array.isArray(read?.pages) || !Array.isArray(read?.ratings)) {
      errors.push(`${where}: pages and ratings must be arrays`);
      continue;
    }
    const pages = new Set(), rated = new Set(), entries = new Set();
    for (const page of read.pages) {
      const key = `${page?.source}|${page?.role}`;
      if (!page?.source || !ROLES.includes(page.role) || pages.has(key)) errors.push(`${where}: invalid or duplicate page ${key}`);
      if (page?.note != null && (typeof page.note !== "string" || page.note.length > READ_NOTE_MAX)) errors.push(`${where}: the note on ${key} must be ${READ_NOTE_MAX} characters or fewer, in our own words`);
      pages.add(key);
    }
    for (const row of read.ratings) {
      const key = `${row?.source}|${row?.role}`;
      const name = rosterName(row?.spec), cls = rosterName(row?.class);
      const id = `${key}|${cls}|${name}`;
      if (!name || !cls || !pages.has(key) || entries.has(id)) errors.push(`${where}: invalid or duplicate rating ${id}`);
      if (row?.tier !== null && !rosterName(row?.tier)) errors.push(`${where}: ${id} needs an explicit tier or null`);
      rated.add(key);
      entries.add(id);
    }
    for (const key of pages) if (!rated.has(key)) errors.push(`${where}: ${key} has no ratings`);
  }
}

export function validateData({ specs, sources, scales, discord, hotfixes, creators, warcraftlogs, logPlaces, reads }, { today = null } = {}) {
  const errors = [];
  validateFields({ discord, creators, warcraftlogs, logPlaces, reads }, errors);
  validateReads(reads, errors, today);
  validateCreators(creators, specs, errors, today);
  validateWarcraftLogs(warcraftlogs, specs, errors, today);
  validatePlaces(logPlaces, warcraftlogs, specs, errors, today);
  validateScales(scales, errors);
  validateSources(sources, scales, errors, today);
  validateSpecs(specs, sources, scales, errors);
  validateDiscord(discord, specs, hotfixes, errors, today);
  validateHotfixes(hotfixes, specs, errors, today);
  return errors;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const today = new Date().toISOString().slice(0, 10);
  const errors = validateData(loadData(), { today });
  if (errors.length) {
    console.error(`${errors.length} error(s):\n` + errors.map(e => "  - " + e).join("\n"));
    process.exit(1);
  }
  console.log("data OK");
}
