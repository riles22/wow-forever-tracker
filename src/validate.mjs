/* Data checks. validateData() is pure and returns a list of error strings; run this
   file directly to check data/ (exit 1 on any error). The build refuses to run on errors. */
import { ROLES } from "./normalize.mjs";
import { loadData } from "./load.mjs";
import { pathToFileURL } from "node:url";

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const isIsoDate = v => typeof v === "string" && ISO.test(v) && !Number.isNaN(Date.parse(v + "T00:00:00Z"))
  && new Date(v + "T00:00:00Z").toISOString().slice(0, 10) === v;
const slug = s => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
export const specId = (cls, spec, role) => `${slug(cls)}-${slug(spec)}-${slug(role)}`;

function validateScales(scales, errors) {
  const entries = Object.entries(scales?.scales ?? {});
  if (entries.length === 0) errors.push("scales.json: no scales defined");
  for (const [id, scale] of entries) {
    const tiers = scale.tiers;
    if (!Array.isArray(tiers) || tiers.length === 0) { errors.push(`scales.json: scale "${id}" has no tiers`); continue; }
    if (new Set(tiers).size !== tiers.length) errors.push(`scales.json: scale "${id}" repeats a tier`);
    for (const t of tiers) {
      const v = scale.values?.[t];
      if (typeof v !== "number" || v < 0 || v > 100) errors.push(`scales.json: scale "${id}" tier "${t}" needs a value from 0 to 100`);
    }
    for (const t of Object.keys(scale.values ?? {})) {
      if (!tiers.includes(t)) errors.push(`scales.json: scale "${id}" has a value for "${t}", which is not in its tiers`);
    }
    for (let i = 1; i < tiers.length; i++) {
      if (!(scale.values?.[tiers[i - 1]] > scale.values?.[tiers[i]])) {
        errors.push(`scales.json: scale "${id}" values must fall from best to worst tier ("${tiers[i - 1]}" then "${tiers[i]}")`);
      }
    }
  }
  const bands = scales?.consensus?.bands;
  if (!Array.isArray(bands) || bands.length === 0) { errors.push("scales.json: consensus.bands is empty"); return; }
  for (let i = 1; i < bands.length; i++) {
    if (!(bands[i - 1].min > bands[i].min)) errors.push(`scales.json: consensus bands must be sorted by descending min ("${bands[i - 1].tier}" then "${bands[i].tier}")`);
  }
  if (bands.at(-1).min !== 0) errors.push("scales.json: the last consensus band must start at 0");
  if (new Set(bands.map(b => b.tier)).size !== bands.length) errors.push("scales.json: consensus bands repeat a tier");
  const t = scales.consensus.spreadThreshold;
  if (typeof t !== "number" || t <= 0) errors.push("scales.json: consensus.spreadThreshold must be a positive number");
}

function validateSources(sources, scales, errors, today) {
  const p = sources?.patch;
  if (!p || typeof p.label !== "string" || !/^\d+(\.\d+)+$/.test(p.label)) errors.push("sources.json: patch.label must be a dotted version such as 1.60.1");
  if (p && !isIsoDate(p.asOf)) errors.push("sources.json: patch.asOf must be a real YYYY-MM-DD date");
  const list = sources?.sources;
  if (!Array.isArray(list) || list.length === 0) { errors.push("sources.json: no sources"); return; }
  const ids = new Set();
  for (const s of list) {
    const where = `sources.json: source "${s.id}"`;
    if (typeof s.id !== "string" || !/^[a-z0-9-]+$/.test(s.id)) errors.push(`sources.json: source id "${s.id}" must be lowercase letters, digits and dashes`);
    if (ids.has(s.id)) errors.push(`${where} is listed twice`);
    ids.add(s.id);
    if (typeof s.name !== "string" || !s.name) errors.push(`${where} needs a name`);
    if (s.kind !== "tier-list") errors.push(`${where} has kind "${s.kind}"; only "tier-list" exists in v1`);
    if (!scales?.scales?.[s.scale]) errors.push(`${where} uses unknown scale "${s.scale}"`);
    if (typeof s.host !== "string" || !s.host) errors.push(`${where} needs a host`);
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
      else if (url.hostname !== s.host) errors.push(`${pw}: url host ${url.hostname} is not the outlet's host ${s.host}`);
      for (const f of ["snapshot", "pageDate", "listChanged"]) {
        if (pg[f] !== null && pg[f] !== undefined && !isIsoDate(pg[f])) errors.push(`${pw}: ${f} must be null or a real YYYY-MM-DD date`);
      }
      if (isIsoDate(pg.pageDate) && isIsoDate(pg.snapshot) && pg.pageDate > pg.snapshot) errors.push(`${pw}: pageDate ${pg.pageDate} is after the snapshot ${pg.snapshot}`);
      if (isIsoDate(pg.listChanged) && isIsoDate(pg.pageDate) && pg.listChanged > pg.pageDate) errors.push(`${pw}: listChanged ${pg.listChanged} is after pageDate ${pg.pageDate}`);
      if (isIsoDate(pg.listChanged) && isIsoDate(pg.snapshot) && pg.listChanged > pg.snapshot) errors.push(`${pw}: listChanged ${pg.listChanged} is after the snapshot ${pg.snapshot}`);
      if (today && isIsoDate(pg.snapshot) && pg.snapshot > today) errors.push(`${pw}: snapshot ${pg.snapshot} is in the future`);
    }
  }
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
    if (s.aliases !== undefined && (!Array.isArray(s.aliases) || s.aliases.some(a => typeof a !== "string" || !a))) errors.push(`${where}: aliases must be a list of names`);
    for (const n of [s.spec, ...(s.aliases ?? [])]) {
      const key = `${s.class}|${s.role}|${n.toLowerCase()}`;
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

export function validateData({ specs, sources, scales }, { today = null } = {}) {
  const errors = [];
  validateScales(scales, errors);
  validateSources(sources, scales, errors, today);
  validateSpecs(specs, sources, scales, errors);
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
