/* Shared page addresses and comparison choices for the tracker, spec and role pages. */
import { ROLES } from "./normalize.mjs";

export const SPEC_PAGE_DIR = "specs";
/* The only shape a spec page's file name may take. serve.mjs and the deploy check restate
   it, because neither may trust a name taken from a request or a job output. */
export const SPEC_PAGE_SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const slugify = text => String(text).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");

/* A spec the roster lists in two roles (Feral Druid, as DPS and as Tank) is two rows on the
   tracker and two pages here, so its name and its address carry the role. */
const nameKey = s => `${s.spec}\n${s.class}`;
const twoRoles = specs => {
  const seen = new Map();
  for (const s of specs) seen.set(nameKey(s), (seen.get(nameKey(s)) ?? 0) + 1);
  return s => seen.get(nameKey(s)) > 1;
};

/** Every spec with its page, in roster order: { spec, slug, name, label, hash }.
    `slug` is spec first, the way a spec is searched for ("frost-mage"), with the role added
    only where two rows would otherwise share it ("feral-druid-tank"). `label` is the name a
    link shows. `hash` opens the spec's row on the tracker. Throws on a slug two specs would
    share or one that is not a plain file name, so a page can never overwrite another's. */
export function specPagePlan(payload) {
  const specs = payload.specs ?? [];
  const shared = twoRoles(specs), taken = new Map();
  return specs.map(spec => {
    const dual = shared(spec);
    const label = `${spec.spec} ${spec.class}${dual ? ` (${spec.role})` : ""}`;
    const slug = slugify(`${spec.spec} ${spec.class}${dual ? ` ${spec.role}` : ""}`);
    if (!SPEC_PAGE_SLUG.test(slug)) throw new Error(`spec page: "${label}" has no usable page name`);
    if (taken.has(slug)) throw new Error(`spec page: ${label} and ${taken.get(slug)} would share ${slug}.html`);
    taken.set(slug, label);
    return { spec, slug, name: `${SPEC_PAGE_DIR}/${slug}.html`, label, hash: `#spec=${spec.id}` };
  });
}

const score = spec => spec.consensus?.mean ?? spec.consensus?.score;
function ranked(spec) {
  const value = score(spec);
  return Number.isInteger(spec.rank) && spec.rank > 0 && spec.consensus?.tier &&
    SPEC_PAGE_SLUG.test(spec.id ?? "") && Number.isFinite(value) && value >= 0 && value <= 100;
}

/* Use the ranker's unrounded mean. For equally close alternatives prefer the
   higher score, then the first slug, independently of roster or table order. */
export function closestPeer({ spec }, plan) {
  if (!ROLES.includes(spec.role) || !ranked(spec)) return null;
  const gap = s => Math.abs(score(s) - score(spec));
  const [peer] = plan.filter(({ spec: s }) => s.role === spec.role && s.id !== spec.id && ranked(s))
    .sort((a, b) => gap(a.spec) - gap(b.spec) || score(b.spec) - score(a.spec) ||
      a.slug.localeCompare(b.slug, "en"));
  return peer ?? null;
}
