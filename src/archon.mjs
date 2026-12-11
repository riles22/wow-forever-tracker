/* Archon's WoW: Forever build pages, one link per spec (owner decision 2026-12-11, "Link
   per spec + watch").

   What Archon publishes for Forever, read in Riley's Brave on 2026-12-11: no tier list
   (its /wow-forever/tier-list address answered 404), and one dungeon build page per spec,
   "the most popular" talents, gear and consumables, from Warcraft Logs data over the last
   14 days. Its "Class & Spec Balance" link goes to Warcraft Logs' statistics pages, which
   data/warcraftlogs.json already reads. So Archon is not an outlet here: it is recorded in
   sources.json's notListed, it feeds no letter and no number, and each spec's drawer and
   spec page link its build page. The morning run checks whether Archon has published a
   Forever tier list and whether these addresses still match its own (the refresh-tiers
   skill, "Scheduled run").

   The slugs are Archon's own, read off its Classes & Specs page that day: 28 pages, one per
   talent tree plus Guardian, which Archon splits from Feral. The DPS bear is "feral"; the
   tank is "guardian". The short address (/builds/guardian/druid) answered 404, so each link
   names the full view the class page links. A spec missing here gets no link, never a
   guessed one. */

export const ARCHON_SITE = "https://www.archon.gg/wow-forever/";
export const ARCHON_VIEW = "leveling-dungeons/overview/dungeon/endgame-dungeons";

/* Tracker spec id -> Archon's "<spec>/<class>". */
export const ARCHON_SLUGS = Object.freeze({
  "druid-balance-dps": "balance/druid",
  "druid-feral-dps": "feral/druid",
  "druid-feral-tank": "guardian/druid",
  "druid-restoration-healer": "restoration/druid",
  "hunter-beast-mastery-dps": "beast-mastery/hunter",
  "hunter-marksmanship-dps": "marksmanship/hunter",
  "hunter-survival-dps": "survival/hunter",
  "mage-arcane-dps": "arcane/mage",
  "mage-fire-dps": "fire/mage",
  "mage-frost-dps": "frost/mage",
  "paladin-holy-healer": "holy/paladin",
  "paladin-protection-tank": "protection/paladin",
  "paladin-retribution-dps": "retribution/paladin",
  "priest-discipline-healer": "discipline/priest",
  "priest-holy-healer": "holy/priest",
  "priest-shadow-dps": "shadow/priest",
  "rogue-assassination-dps": "assassination/rogue",
  "rogue-combat-dps": "combat/rogue",
  "rogue-subtlety-dps": "subtlety/rogue",
  "shaman-elemental-dps": "elemental/shaman",
  "shaman-enhancement-dps": "enhancement/shaman",
  "shaman-restoration-healer": "restoration/shaman",
  "warlock-affliction-dps": "affliction/warlock",
  "warlock-demonology-dps": "demonology/warlock",
  "warlock-destruction-dps": "destruction/warlock",
  "warrior-arms-dps": "arms/warrior",
  "warrior-fury-dps": "fury/warrior",
  "warrior-protection-tank": "protection/warrior"
});

/* The spec's build page on Archon, or null when it has none on file. */
export const archonBuildUrl = specId =>
  Object.hasOwn(ARCHON_SLUGS, specId) ? `${ARCHON_SITE}builds/${ARCHON_SLUGS[specId]}/${ARCHON_VIEW}` : null;
