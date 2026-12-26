/* The first words a reader or a search result gets: which spec is rated best, on what day and by
   whose lists. Every name, letter and date comes from the payload, so a tie, a list read on another
   day or a role with one list reads true. A search description is held to 160 characters. */
import { daySpan, esc, joinWords, listDates, listsFor } from "./render-spec-page.mjs";

const NOUN = { DPS: ["DPS spec", "DPS specs"], Tank: ["tank", "tanks"], Healer: ["healer", "healers"] };
const LIMIT = 160;
const full = s => `${s.spec} ${s.class}`;
const strong = name => `<b>${esc(name)}</b>`;

/* First place, everyone in the next place, and the days this role's lists were read. */
function standing(payload, role) {
  const specs = payload.specs.filter(s => s.role === role);
  const ranked = specs.filter(s => s.rank != null).sort((a, b) => a.rank - b.rank || full(a).localeCompare(full(b), "en"));
  const second = ranked.find(s => s.rank > 1)?.rank;
  return {
    first: ranked.filter(s => s.rank === 1), next: ranked.filter(s => s.rank === second), total: specs.length,
    lists: listsFor({ role }, payload).map(l => l.source), days: listDates(role, payload)
  };
}
// "as of" one day, or the span when the lists were read on different ones. Nothing when a date is missing.
const asOf = days => { const span = daySpan(days); return !span ? "" : span.includes(" to ") ? `, on lists read ${span}` : ` as of ${span}`; };

// No spec name here: a leader changes, and a search engine keeps a title for weeks.
export const roleTitle = role => `WoW Forever ${role} Tier List: Best ${role === "DPS" ? "DPS Specs" : `${role}s`} Ranked`;

/** The opening of a role page, as HTML. */
export function roleLede(payload, role) {
  const { first, lists, days } = standing(payload, role), [one, many] = NOUN[role];
  if (!first.length) return "No grades are available yet.";
  const { tier, score } = first[0].consensus, grade = esc(`${tier}, ${score} of 100`);
  const voters = first.map(s => lists.filter(l => s.ratings[l.id] != null).map(l => l.name));
  const basis = voters.some(v => v.join() !== voters[0].join()) ? "averaged across the lists that rate each one"
    : voters[0].length === 1 ? `on ${esc(voters[0][0])}'s list alone` : `averaged across ${esc(joinWords(voters[0]))}`;
  return first.length > 1
    ? `Tied for first among ${many} in WoW: Forever PvE${asOf(days)}: ${joinWords(first.map(s => strong(full(s))))}. ${first.length === 2 ? "Both" : "All"} score ${grade}, ${basis}.`
    : `${strong(full(first[0]))} is the best-rated ${one} in WoW: Forever PvE${asOf(days)}. It scores ${grade}, ${basis}.`;
}

/** A role page's search description, as text: the answer, who is next, how many lists and the date. */
export function roleDescription(payload, role) {
  const { first, next, total, lists, days } = standing(payload, role), [one, many] = NOUN[role], span = daySpan(days);
  const tail = ` ${total} ${many}, ${lists.length} tier list${lists.length === 1 ? "" : "s"}${lists.length === 1 ? "" : " averaged"}.${span ? ` Read ${span}.` : ""}`;
  if (!first.length) return `WoW Forever ${role} tier list.${tail}`;
  const lead = `Best-rated ${role === "DPS" ? "DPS" : one} in WoW Forever: `, tier = first[0].consensus.tier;
  const top = first.length === 1 ? `${full(first[0])} (${tier})` : `${joinWords(first.map(full))}, tied (${tier})`;
  return [
    next.length && next.length < 3 ? `${lead}${top}, then ${joinWords(next.map(full))}.${tail}` : "",
    `${lead}${top}.${tail}`,
    `${lead}${first.length} share first place (${tier}).${tail}`
  ].filter(Boolean).find((t, i, all) => t.length <= LIMIT || i === all.length - 1);
}

/** The home page's one line. "Role: name" reads the same with a tie. */
export function homeLine(payload, name = full) {
  const roles = payload.roles.map(role => ({ role, ...standing(payload, role) })).filter(r => r.first.length);
  if (!roles.length) return "";
  return `Best rated in WoW: Forever PvE${asOf(roles.flatMap(r => r.days))}. ` +
    roles.map(r => `${r.role}: ${joinWords(r.first.map(name))}${r.first.length > 1 ? " (tied)" : ""}.`).join(" ");
}
export function homeLineHtml(payload) {
  const line = homeLine(payload, s => strong(full(s)));
  return line && `<p class="note" id="leaders">${line}</p>`;
}
export function homeDescription(payload) {
  const line = homeLine(payload), outlets = joinWords(payload.sources.map(s => s.name));
  return [line && `${line} Several tier lists, one grade per spec.`, line, `WoW Forever PvE tier lists from ${outlets}, averaged into one grade per spec.`]
    .find((t, i, all) => (t && t.length <= LIMIT) || i === all.length - 1);
}
