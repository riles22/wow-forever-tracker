# refresh-tiers log

- 2026-11-30: first read, all nine pages in Claude in Chrome. 84 letters for 28 role-specs
  (`data/reads/2026-11-30.json`). Wowhead page dated 11-21, letters last changed 11-13; Icy
  Veins 11-15 for both; Mobalytics "Updated on" 11-30, no changelog. Mobalytics' C rows were
  empty; its leveling-guide links leak into C if the block is not cut. Patch 1.60.1 (Wowhead).
- 2026-12-07: second read, all nine pages, 17 of 84 letters changed (`data/reads/2026-12-07.json`).
  Wowhead DPS rewritten 12-03 (9 letters), Healer 12-02 (Resto Druid to S), Tank reviewed 12-02
  with no change. Mobalytics DPS 4 letters, Healer 2. Icy Veins moved Arms Warrior from C to a
  new D row with no changelog entry and "Last Updated" still Nov 15: its changelog cannot be
  trusted to catch every move, so compare the letters every read. The Icy Veins scale gained D.
  Wowhead's healer changelog dates its newest row 2026-11-01 (a typo; the "Updated:" line says
  12-02, which was used). Mobalytics' "Updated on" printed the read day both times (11-30 and
  12-07), so it may be the current date rather than an edit date. On the tank page a "Shaman
  Leveling Guide" link trails the empty C row even after the block cut. Patch still 1.60.1.
- 2026-12-08: patch label only (`data/reads/2026-12-08.json`): Wowhead's DPS page prints
  1.60.1, page "Updated" 12-03, so no list was re-read and no letter or page date moved.
  First read to carry a `patch` entry; before it the label's date had stayed at 11-30 because
  nothing wrote it. Same day, `sources.json` gained `raids` (unlock 12-09, from Blizzard's
  raid overview post): 6 of 9 lists last changed before it, Mobalytics' three do not say.
- 2026-12-10: third full read, the day after the raids unlocked (`data/reads/2026-12-10.json`),
  all nine pages, 11 of 84 letters changed. Wowhead DPS 12-09 "pre-raid update following class
  tuning" (8 letters: Sub C to S, Enh A to S, Assn and Combat B to A, MM S to A, BM S to B, Ele
  C to B, Frost B to C), Healer 12-10 (Holy Priest A to S, Resto Shaman S to A; its two newest
  changelog rows print 2026-11-09, a typo again, so the Updated line was used), Tank reviewed
  12-09 with no change. Icy Veins DPS 12-08 "updated standings before raid launch" (Sub B to S);
  tank and healer pages had a 12-08 "format update" only. **Since Icy Veins' 12-05 format change
  the list no longer stops at "S-Tier"**: it runs on into the per-spec write-ups, which open
  with a bare class line ("Druid", then "Balance Druid"), so cut after the last spec of the
  lowest row and check the count. Mobalytics unchanged and still "Updated on Dec 7" when read on
  12-10, so that date is an edit date after all. Consensus: Subtlety Rogue B+ to S (#1),
  Enhancement A to A+, Beast Mastery A+ to A (split). Raid note: 4 of 9 lists now changed before
  the unlock. Patch still 1.60.1.
- 2026-12-11: morning scheduled run, all nine pages in Brave, 24 of 84 letters changed
  (`data/reads/2026-12-11.json`). Icy Veins rewrote all three lists on Dec 10 ("Updated with
  Raid Launch data"): 15 DPS, 3 Tank, 3 Healer letters, and its Healer A and B rows are now
  empty with three healers in C. Mobalytics DPS now says "Updated on Dec 10" (3 letters);
  its Tank and Healer still say Dec 7. Wowhead unchanged. 19 consensus letters moved (Survival
  Hunter S to A, Feral Tank A+ to S, Resto Shaman A+ to B+, Frost Mage C+ to D+ among them).
  Patch still 1.60.1.
- 2026-12-12: morning read, all nine pages and six WCL pages, 0 letters moved. New about
  Archon: its Forever home and class pages now link tier lists
  (`/wow-forever/tier-list/{dps,tank,healer}-rankings/20-player/normal/all-bosses`, plus a
  10-player DPS list), Warcraft Logs data over 14 days, updated daily; a candidate outlet
  for the maintainer, not added. Its build links now use the view `20-player/overview/normal/all-bosses`;
  the module's dungeon view still loads.
- 2026-12-12 (afternoon): Archon added as the fourth outlet (owner decision): its Hyjal
  Summit Throughput lists for DPS and healers, read from `__NEXT_DATA__` in Brave, appended
  to `data/reads/2026-12-12.json`. 25 letters, no tank page. Consensus moved on Frost Mage
  (D+ to C) and Restoration Druid (A+ to S). Archon writes "BeastMastery" as one word (now
  an alias). Its pages open on Popularity; the script takes the list by metric name.
- 2026-12-13 (morning scheduled run): all eleven lists read in Brave, 4 letters moved:
  Mobalytics DPS Arcane Mage A to B, Mobalytics Healer Holy Priest and Restoration Druid A
  to S (its healer page now says Dec 12; its DPS page Dec 12 too), Archon DPS Arms Warrior
  C to B (the 14-day window). Archon rebuilt 2026-12-13T12:00Z. Patch 1.60.1.
- 2026-12-14 (morning scheduled run): all eleven lists read in Brave, 1 letter moved:
  Archon DPS Arms Warrior B back to C (it rose the day before; Archon's 14-day window
  churns). Archon rebuilt 2026-12-14T12:00Z; every other page date unchanged. Patch 1.60.1.
- 2026-12-15 (morning scheduled run): all eleven lists read in Brave, 5 letters moved, all
  Archon DPS: Assassination Rogue A to S; Survival Hunter, Marksmanship Hunter and Elemental
  Shaman B to A; Arms Warrior C to B (its third flip in three days). No consensus grade
  moved. Archon rebuilt 2026-12-15T12:00Z; every other page date unchanged. Patch 1.60.1.
- 2026-12-17 (morning scheduled run): all eleven lists read in Brave, 3 letters moved, all
  Archon: Arms Warrior B to A, Destruction Warlock C to B, Discipline Priest C to B. Each takes
  its consensus from C+ to B. Archon's `lastUpdated` was still 2026-12-16T12:00Z, as on the 12-16
  read, while its parse counts and letters had changed: the stamp can lag the data. Every other
  page date unchanged. Patch 1.60.1.
- 2026-12-16 (morning scheduled run): all eleven lists read in Brave, 1 letter moved: Archon
  DPS Enhancement Shaman A to S, which takes its consensus from A+ to S. Archon rebuilt
  2026-12-16T12:00Z; every other page date
  unchanged. Patch 1.60.1.
- 2026-12-18 (morning scheduled run): ten of eleven lists recorded, 9 letters moved. Icy Veins
  DPS was updated 12-16 ("Week 1 results"): Retribution S to A, Survival B to A, Arms D to B, and
  Fire, Elemental, Demonology, Marksmanship and Beast Mastery A to B; each was checked against
  the "Current Tier" line of the spec's own write-up. Archon DPS Elemental A to B (rebuilt
  2026-12-17T12:00Z). **Icy Veins Healer now has an F row** (Holy Paladin; also Discipline C to
  B and Restoration Shaman alone in C): F is not on the `icyveins` scale, so the page was left
  out of the read and keeps its 12-17 letters until a reviewed edit to `data/scales.json`.
  Patch 1.60.1.
- 2026-12-19: second scheduled run of Dec 18 Pacific, started by hand, all eleven pages
  (`data/reads/2026-12-19.json`). 3 letters moved. Icy Veins Healer recorded for the first time
  with its F row on the scale: Holy Paladin C to F, Discipline Priest C to B. Archon DPS
  Elemental B to A: the page was stamped 2026-12-18T12:00Z with the same parse count
  (1,494,740) the 12-18 read saw under a 12-17 stamp, so its stamp and its counts do not move
  together. Patch 1.60.1.
- 2026-12-20: full read, all eleven pages (`data/reads/2026-12-20.json`), 13 letters changed.
  Wowhead's first update since the raids opened, all three pages dated 12-20. DPS (7): Assassination A
  to S, Arms and Shadow B to A, Survival S to A, Arcane, Fire and Demonology A to B. Healer (2):
  Discipline B to A, Holy Paladin C to B. Its tank changelog row only swaps the two Protection specs inside A, so
  `listChanged` stays 11-13 and that list still counts as pre-raid, though Wowhead reviewed it on
  12-20. Mobalytics, all three pages "Updated on Dec 20": Arms B to A, Fire and Destruction B to C,
  Protection Warrior S to A. Icy Veins unchanged. Archon rebuilt 12-19 12:00 UTC, no letter moved.
  Warcraft Logs: 75 of 75 rows changed. Patch 1.60.1.
- 2026-12-21: full read, all eleven pages (`data/reads/2026-12-21.json`), no letter changed. The only
  page date that moved is Archon's: both lists rebuilt 2026-12-20 12:00 UTC (2,483,179 DPS and 787,343
  healer parses). Wowhead, Icy Veins and Mobalytics unchanged since 12-20. Warcraft Logs: 75 of 75 rows
  changed, the largest a 3.8-point rise for Elemental in Barrow Deeps. Patch 1.60.1.
- 2026-12-22: full read, all eleven pages (`data/reads/2026-12-22.json`), no letter changed. The only
  page date that moved is Archon's: both lists rebuilt 2026-12-21 12:00 UTC, over the same parse totals
  as the day before (2,483,179 DPS and 787,343 healer). Wowhead, Icy Veins and Mobalytics unchanged.
  Warcraft Logs: 75 of 75 rows changed, the largest a 2.2-point rise for Feral DPS in Barrow Deeps,
  whose parses fell there (63,035 to 57,433) and slightly in Onyxia. Patch 1.60.1. Read in the morning,
  so it does not count for the Dec 23 raid comparison.
- 2026-12-23 (UTC; read from 4:11 pm Pacific on Dec 22): the raid comparison read, all eleven pages
  (`data/reads/2026-12-23.json`), no letter changed since that morning. The only page date that moved is
  Archon's: both lists rebuilt 2026-12-22 12:00 UTC (2,745,641 DPS and 874,488 healer parses). Wowhead,
  Icy Veins and Mobalytics unchanged. Warcraft Logs: all six pages read, 0 of 75 rows changed since the
  morning read. Patch 1.60.1. The day is on file, so the +14 comparison can be graded.
- **2026-12-24, the morning run**: all eleven lists. One letter moved: Archon's DPS list has Arcane Mage
  at A, from B (the page was read twice). Archon's two page dates moved, rebuilt 2026-12-23 12:00 UTC
  (3,215,130 DPS and 1,018,724 healer parses). Wowhead, Icy Veins and Mobalytics unchanged. Warcraft Logs:
  all six pages read, 75 of 75 rows changed. The largest moves are Arms Warrior in Onyxia (55.02 to
  57.14), Beast Mastery in Barrow Deeps (54.47 to 56.27) and Discipline in Onyxia (46.6 to 48.37).
  Arcane Mage rose in all three raids, by 0.6 to 0.8. Patch 1.60.1.
- **2026-12-25, the morning run**: all eleven lists (`data/reads/2026-12-25.json`), no letter changed. The
  only page date that moved is Archon's: both lists rebuilt 2026-12-24 12:00 UTC (3,648,884 DPS and
  1,149,795 healer parses). Wowhead, Icy Veins and Mobalytics unchanged. Warcraft Logs: all six pages
  read, 75 of 75 rows changed. The largest moves are Discipline in Onyxia (48.37 to 49.38) and Barrow
  Deeps (62.07 to 62.84), and Restoration Shaman in Onyxia (48.37 to 48.87). Patch 1.60.1.
- **2026-12-26, the morning run**: all eleven lists (`data/reads/2026-12-26.json`), no letter changed. The
  only page date that moved is Archon's: both lists rebuilt 2026-12-25 12:00 UTC, over slightly fewer
  parses than the day before (3,598,623 DPS and 1,132,069 healer). Wowhead, Icy Veins and Mobalytics
  unchanged. Warcraft Logs: all six pages read, 75 of 75 rows changed. The largest moves are Discipline in
  Onyxia (49.38 to 50.19), Restoration Shaman in Onyxia (48.87 to 49.30) and Beast Mastery in Barrow Deeps
  (55.88 to 56.29). Patch 1.60.1.
- **2026-12-27, the morning run**: all eleven lists (`data/reads/2026-12-27.json`), no letter changed. The
  only page date that moved is Archon's: both lists rebuilt 2026-12-26 12:00 UTC (3,647,635 DPS and
  1,146,556 healer parses). Wowhead, Icy Veins and Mobalytics unchanged. Warcraft Logs: all six pages read,
  75 of 75 rows changed. The largest moves are all in Onyxia: Destruction (51.83 to 52.82), Discipline
  (50.19 to 50.86) and Demonology (56.55 to 57.18). Patch 1.60.1.
- **2026-12-28, the morning run**: all eleven lists (`data/reads/2026-12-28.json`). Five letters moved, all
  on Mobalytics' DPS list and each by one step: Arcane Mage and Elemental Shaman from B to A, Beast Mastery
  Hunter from A to B, Fire Mage and Destruction Warlock from C to B (the page was read twice). Its three
  pages went from 12-20 to 12-28. Archon's two lists were rebuilt 2026-12-27 12:00 UTC (3,888,737 DPS and
  1,220,394 healer parses), with no letter moved. Wowhead and Icy Veins unchanged. Warcraft Logs: all six
  pages read, 75 of 75 rows changed. The largest moves are Combat in Barrow Deeps (60.37 to 59.22), and
  Restoration Shaman (49.82 to 50.86) and Discipline (50.86 to 51.85) in Onyxia. Patch 1.60.1.
- **2026-12-29, the morning run**: all eleven lists (`data/reads/2026-12-29.json`). Ten letters moved, all
  on Archon's DPS list and each down one step: Assassination and Enhancement from S to A; Affliction,
  Survival, Arcane, Combat, Elemental, Retribution, Marksmanship and Feral from A to B. The page was loaded
  again and gave the same list. The specs stand in the same order as the day before, but for two neighboring
  pairs changing places (Elemental and Retribution, Fire and Demonology), and no Hyjal Summit median moved by
  more than 0.4 points. So it looks like Archon drew its tier lines elsewhere. That is our reading: the page
  does not say so. Each entry in the page
  data also carries a `value`, which the page calls the spec's 95th percentile DPS. That day the lowest A was
  879 and the highest B 856. Archon's two lists were rebuilt 2026-12-28 12:00 UTC (4,417,451 DPS and
  1,376,000 healer parses). The other nine pages unchanged. Warcraft Logs: all six pages read, 75 of 75 rows
  changed. The largest moves are in Barrow Deeps, Combat (59.22 to 59.70) and Arcane (55.54 to 56.00).
  Patch 1.60.1.
- **2026-12-30, the morning run**: all eleven lists (`data/reads/2026-12-30.json`). 18 letters moved, all
  on Archon's DPS list and each up one step: Assassination, Enhancement, Fury and Arms from A to S, and all 14
  specs that were in B to A. Its B row is now empty and Frost is alone in C. The page was loaded again and gave
  the same list. The groups are the ones of the day before, one letter higher, with only small changes of
  order inside them, and no Hyjal Summit median moved by more than 0.3 points. So it looks like Archon's
  tier lines moved again, as on 12-29, and not the specs. That is our reading: the page does not say so. By its
  `value` (95th percentile DPS) the lowest S was 883, the highest A 858, the lowest A 787 and Frost 644.
  Archon's two lists were rebuilt 2026-12-29 12:00 UTC (4,742,419 DPS and 1,470,164 healer parses). The other
  nine pages unchanged. Warcraft Logs: all six pages read, 75 of 75 rows changed. The largest moves are in
  Onyxia, Fire (53.41 to 53.83) and Destruction (53.56 to 53.14). Patch 1.60.1.
- **2026-12-31, the morning run**: all eleven lists (`data/reads/2026-12-31.json`), no letter moved. Archon's
  two lists were rebuilt 2026-12-30 12:00 UTC (5,190,425 DPS and 1,599,174 healer parses) and kept every
  letter they had the day before. By its `value` (95th percentile DPS) the lowest S was 900, the highest A 874,
  the lowest A 796 and Frost 652. The other nine pages unchanged. Warcraft Logs: all six pages read, 75 of 75
  rows changed. The largest moves are all in Onyxia, Fire (53.83 to 54.51), Arms (59.62 to 60.22) and Arcane
  (55.09 to 55.60). Patch 1.60.1.
- **2027-01-01, the morning run**: all eleven lists (`data/reads/2027-01-01.json`), no letter moved. Archon's
  two lists were rebuilt 2026-12-31 12:00 UTC (5,569,793 DPS and 1,703,429 healer parses) and kept every
  letter they had the day before. By its `value` (95th percentile DPS) the lowest S was 902, the highest A 879,
  the lowest A 800 and Frost 653. The other nine pages unchanged. Warcraft Logs: all six pages read, 75 of 75
  rows changed. The largest moves are Demonology in Onyxia (57.29 to 57.80), Frost in Barrow Deeps (41.15 to
  40.84) and Fire in Hyjal Summit (55.85 to 56.11). Patch 1.60.1.
- **2027-01-02, the morning run**: all eleven lists (`data/reads/2027-01-02.json`), no letter moved. Archon's
  two lists were rebuilt 2027-01-01 12:00 UTC over fewer parses than the day before (5,211,315 DPS and
  1,591,837 healer) and kept every letter. By its `value` (95th percentile DPS) the lowest S was 903, the
  highest A 880, the lowest A 801 and Frost 654. The other nine pages unchanged. Warcraft Logs: all six pages
  read, 75 of 75 rows changed. The largest moves are Discipline in Barrow Deeps (64.02 to 63.49) and
  Destruction in Onyxia (53.79 to 53.42) and Hyjal Summit (55.46 to 55.82). Patch 1.60.1.
