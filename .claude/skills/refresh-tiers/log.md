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
