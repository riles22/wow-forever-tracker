/* Plain text for the drawer. Use only counted votes, never dates of tuning,
   performance data or commentary, to explain a change in the consensus. */
import { consensusFor } from "./normalize.mjs";

// Use the same scoring function for both the published and filtered sets of
// outlets. Dropping each vote is a separate comparison against the same grade.
export function gradeCheck(consensus, ratings, outlets, scales) {
  if (!consensus) return null;
  if (consensus.count === 1) return `Only ${consensus.perSource[0].label} counts here.`;
  const outcomes = new Map();
  for (const vote of consensus.perSource) {
    const others = outlets.filter(src => src.id !== vote.source);
    const { tier } = consensusFor(ratings, others, scales);
    if (tier === consensus.tier) continue;
    if (!outcomes.has(tier)) outcomes.set(tier, []);
    outcomes.get(tier).push(vote.label);
  }
  if (!outcomes.size) return `Leave out any one list and it is still ${consensus.tier}.`;
  // "Without X, Y or Z" reads as leaving out all three.
  return [...outcomes].map(([tier, names]) => names.length === 1 ? `${tier} without ${names[0]}`
    : `${tier} if ${names.length === 2 ? "either" : "any one of"} ${names.slice(0, -1).join(", ")} or ${names.at(-1)} is left out`).join(" · ") + ".";
}

// A first read of a whole list and an existing outlet starting to rate one
// spec both add a vote, but only the former means a list joined the tracker.
export function movementReason(before, current, rank, joined, role) {
  const old = new Map((before?.perSource ?? []).map(v => [v.source, v]));
  const changes = [];
  let held = 0;
  for (const vote of current?.perSource ?? []) {
    const prev = old.get(vote.source);
    if (prev) {
      old.delete(vote.source);
      if (prev.tier === vote.tier) held++;
      else changes.push(`${vote.label} ${prev.tier} → ${vote.tier}`);
    } else {
      const added = joined.some(j => j.role === role && j.source === vote.source);
      changes.push(added ? `${vote.label} joined at ${vote.tier}` : `${vote.label} now counts at ${vote.tier}`);
    }
  }
  for (const vote of old.values()) changes.push(`${vote.label}’s ${vote.tier} no longer counts`);
  const parts = [];
  if (changes.length) parts.push(changes.join(" · ") + ".");
  if (rank && before?.mean === current?.mean) {
    parts.push("Score held. Other specs in this role moved.");
  } else if (held && held === before.count && changes.length) {
    parts.push(held === 1 ? "The original list held its grade." : "Other grades held.");
  }
  return parts.join(" ");
}
