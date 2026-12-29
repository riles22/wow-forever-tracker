---
name: refresh-tiers
description: Re-read the WoW Forever PvE tier lists (Wowhead, Icy Veins, Mobalytics, Archon) live in Claude in Chrome and merge the letters into data/specs.json plan-first, with the Warcraft Logs median scores. Use when the maintainer says "refresh tiers", "update the Forever lists", "re-read the tier lists", or the page's read dates look old. The morning scheduled run also uses it, through the "Scheduled run" section.
---

# Refresh the Forever tier lists

Eleven pages: Wowhead, Icy Veins and Mobalytics times DPS, Tank and Healer, plus Archon's DPS
and Healer lists (Archon joined on 2026-12-12 with no tank page: it ranks tanks by the damage
they deal). URLs are in `data/sources.json`. Read all eleven in one pass so the snapshot
dates agree. Since 2026-12-10 the same pass also reads
six Warcraft Logs statistics pages for the median log scores (step 7). Since 2026-12-11 the
morning scheduled run does this every day and leaves the diff in a pull request ("Scheduled
run", below); a session can still run it whenever the maintainer asks.

## Rules

- For `readBy` and Warcraft Logs `read.by`, record the reviewer and method (for example,
  `Claude, via live browser review`) and what was covered. Keep personal names, browser
  device IDs and local paths out of these fields and the public log.
- Read live, every page, every time. Never fill a letter from memory or from the last read.
- A page that will not load, or whose list cannot be found, is left out of the reads file
  entirely. Its letters and snapshot stay as they were, and the report says which page and
  why.
- Plan first: dry run, show the maintainer the diff, apply only after the maintainer says yes.
- Use Claude in Chrome (the user's Chrome). Icy Veins answers automated fetch with 403;
  Mobalytics renders client-side. Open a new tab for the pass and close it at the end.

## Steps

1. Load the Chrome tools in one ToolSearch call
   (`tabs_context_mcp, tabs_create_mcp, navigate, javascript_tool, get_page_text, tabs_close_mcp`),
   create one tab, and navigate it to each page in turn.
2. Run the outlet's script below on each page. Check the result against the page before
   trusting it: the roster for that role must be complete, and nothing outside the list may
   leak in.
3. Write `data/reads/<YYYY-MM-DD>.json` (shape in CLAUDE.md): one `pages` entry per page read
   with `pageDate`, `listChanged` and a short `note` (what changed, anything odd: our own
   words, 320 characters at most, which validation enforces), and one
   `ratings` row per roster spec of that role, `tier: null` for a spec the list leaves off.
   Use the outlet's spelling for spec names; aliases resolve them. **Add the patch label the
   Wowhead script returned as `p`**: `"patch": { "label": "<digits only>", "readFrom":
   "wowhead" }`. The apply step is the only thing that writes `sources.json`'s patch label
   and its date (the date is the file's `readOn`); a refresh without the entry leaves the
   old date on the page. When only the label needs re-reading, a file with `patch` and empty
   `pages` and `ratings` is enough (`data/reads/2026-12-08.json` is one).
4. `npm run apply -- data/reads/<date>.json --dry-run`. It refuses the whole file on an
   unmatched, duplicate or off-scale row, a missing spec, or a page with no rows. Fix the
   reads file, never the check.
   Compare each changelog's newest letter change with the raid unlock in `data/sources.json`.
   If the outlet itself calls that change a pre-raid update, quote nothing, give its date, and
   report it. `preRaidChange` on that page is set only by a reviewed edit, and it stops
   applying by itself once `listChanged` moves past it. If the outlet says it went over its
   list after the unlock and kept the letters, report that with its date too: `raidReviewed`
   on that page is a reviewed edit in the same way.
5. Show the maintainer the printed diff (letter changes, page dates) and ask before applying.
6. `npm run apply -- data/reads/<date>.json`, then `npm test && npm run build`.
7. **Warcraft Logs medians** (owner decision 2026-12-10, "Median per raid"; read in the same
   pass). Six pages: for each raid in `data/warcraftlogs.json`, `zone/statistics/<zone>?dataset=50`
   (damage, DPS specs) and `?metric=hps&class=Healers&dataset=50` (healing, healers). The
   addresses are in the footer of the built page and in `src/warcraftlogs.mjs`. Navigate the
   tab to each and run the script under "Warcraft Logs" below. Rewrite the file whole: `read`
   with today's date, and a row for every DPS and healer spec in every raid (a spec the page
   does not list gets `parses: 0, score: null`). Never tanks. Then run
   `node src/log-places.mjs`: it files each spec's place that day in `data/log-places.json`.
   `npm run validate` refuses a missing, extra or misread row, and a read without its places.
   Show the maintainer the numbers that moved with the tier diff in step 5. They are display only and
   move no letter.
8. Append a dated line to `log.md` (pages read, letter changes, anything new about the
   pages), then commit `data/` and `log.md`. Pushing `main` publishes the page (public since
   2026-12-07), so push only what the maintainer approved in step 5, then check the deploy run and
   the live page's "lists last read" date.

## Scheduled run (every morning since 2026-12-11)

Owner decision 2026-12-11: the scheduled review reads the eleven
lists (nine until Archon joined on 2026-12-12) and the six Warcraft Logs pages every morning, as a step of the `watch-creators` skill,
on that skill's branch (`claude/creator-watch`) and in its pull request. Plan-first still
holds (hard rule 5): the pull request is where the maintainer sees the diff, and merging it is the
approval. On an ordinary day the run may merge it by itself (hard rule 11, the `watch-creators`
skill's step 11). Nothing is pushed to `main`. What changes from the steps above:

- **Plan on the updated review branch.** Run `node src/recover-read.mjs --plan`.
  Use its UTC `readOn`. Read only the listed outlet and role pairs in `pages`.
  A patch-only file or partial read still leaves work. Check `warcraftLogsDue`
  independently, even when every tier page is current. An empty plan skips those
  reads. Keep the Archon watch separate. Report validation errors and stop this
  step if planning fails.
- **Browser first.** Load `list_connected_browsers` and `select_browser` in step 1's
  ToolSearch call. `list_connected_browsers`, then pick Brave by its device id, never by its
  "Browser N" label (those labels move between listings): open a tab on
  https://forever.wowspectracker.com/, read `typeof navigator.brave`, close the tab;
  `"object"` is Brave. No Chrome tools, no Brave, or a site-permission prompt that nobody
  answers: skip this whole step, write no reads file, and put the reason at the top of the
  pull request (or of the report when there is no pull request). Never read the lists in
  another browser.
- **One recovery pass.** Use steps 1 and 2 for the planned pages and step 7 for a
  due Warcraft Logs batch. Queue only timeouts, connection failures or ordinary
  transient 5xx responses. After the first pass, wait at least 30 seconds and
  retry each queued page once in the same Brave session. Stop on any challenge,
  login wall, access denial or rate limit. Never retry those, switch clients or
  reuse old grades. Report unsuccessful pages and failed roster checks by name.
- **Preserve the earlier read.** Prepare step 3 in a fresh ignored file under
  `scratch/` with only newly verified whole pages and their complete rating blocks.
  Include a patch only when observed. With no new pages or label, skip the tier
  write. Run `node src/recover-read.mjs --dry-run scratch/addition.json`. Save
  the diff for review. Once clean, run the same command with `--record` in place
  of `--dry-run`. It validates again and records the combined day without changing
  the roster or source registry. Run steps 4 and 6 against this combined file.
  Never replace an earlier block. If today's record conflicts with applied data
  or the UTC day turns over, stop and report it for review.
- **Warcraft Logs is all or nothing.** Read all six planned pages in this run,
  even if a previous batch failed on only one. If any fails, leave
  `data/warcraftlogs.json` and `data/log-places.json` exactly as committed and say
  which page failed. If due with an empty raid registry, report the missing registry
  instead of guessing. Once all six are written, file their places with
  `node src/log-places.mjs`, never by hand.
  After the writes, run `npm run validate` and `node src/recover-read.mjs --plan`.
  Report what recovered and what remains due. Do not start another retry loop.
  Pass the number of successfully checked log pages to the creator watch's
  step 9 when retaining a partial batch. That step records coverage after
  the creator scan. Leave the incomplete batch out of the live data.
- **Step 5 goes in the pull request, not the chat.** Paste the dry run's printed diff (letter
  changes and page dates). For Warcraft Logs give, per raid, how many rows changed and the
  five largest score moves with their parse counts. A page with more than five letters
  changed is named first in the pull request, so a misread cannot hide in a long diff.
- **Step 6 runs on the branch** once the dry run is clean. When the recovery preview refuses because
  of a misread, fix only the scratch addition. When it refuses for a reason that
  needs a reviewed edit (a spec the roster does not have, an outlet renamed a spec, a letter
  off the scale), drop that page from the scratch addition, repeat the preview for
  the rest, and say why in the pull request.
- **Step 8: commit, never push `main`.** Commit the reads file, `data/specs.json`,
  `data/sources.json`, `data/warcraftlogs.json` and `data/log-places.json` on the branch;
  `watch-creators` pushes the branch and opens or updates the pull request. Add a line to this
  skill's `log.md` only when a letter, a page date or the patch label moved, or something new was
  learned about a page; the `watch-creators` log records every morning's read either way.
- **Archon watch** (owner decision 2026-12-11; a manual refresh may run it too). Archon's
  Hyjal Summit Throughput lists for DPS and healers are an outlet since 2026-12-12 and are
  read with the others (script below). Separately, each spec links its raid build page
  (`src/archon.mjs`). In the same tab, load https://www.archon.gg/wow-forever and
  https://www.archon.gg/wow-forever/builds/classes-and-specs and print each page's link
  **pathnames only**, as a list, never whole addresses (an output holding a query string comes
  back blocked). (a) A tier list the outlet entry does not cover (an Onyxia or dungeon list, a
  tank list ranked by something other than damage, a third metric): name it first in the
  pull request, with the pages it covers. Changing what Archon contributes is a reviewed
  edit (hard rules 2 and 3), never this run's. On 2026-12-12 the lists were DPS, Tank and
  Healer for Hyjal (20-player) and Barrow (10-player), each by Popularity and Throughput.
  (b) The class page's build paths must be exactly `builds/<slug>/<ARCHON_VIEW>` for every
  slug in `ARCHON_SLUGS`. `ARCHON_VIEW` is the Hyjal Summit view
  (`20-player/overview/normal/all-bosses`) since 2026-12-12, when the class page moved to it
  and the maintainer chose to follow. Any difference (a renamed spec, a new view, a missing page)
  goes in the pull request; the module is left as it is. Archon answers 200 even for an
  address it does not know, so to check a page, read its title: a real one says
  "<Spec> <Class> Hyjal Build". Nothing from the watch is written to `data/`.
- **A morning where no letter moved still commits its reads file.** The page's "lists last
  read" date is that read, and the page's movement keys on the newest read that changed a
  letter (`src/changes.mjs`), so an unchanged read leaves the last real move showing.

## Raid comparison days: 2026-12-23 and 2027-01-06 (UTC)

The pre-raid benchmark grades two days, and each has one chance: all eleven lists must be in that
day's reads file, or the day stays ungraded for good. A UTC day starts at 4 pm Pacific the evening
before, so the two windows are 4 pm December 22 to 4 pm December 23, and 4 pm January 5 to 4 pm
January 6, Pacific. What counts is the file's `readOn`, not when its pull request merges.

- **Read in the evening first** (owner request 2026-12-21), after 4 pm Pacific on December 22 and
  January 5. Run `node src/recover-read.mjs --plan`: its `readOn` must be the comparison day. If it
  still shows the day before, it is too early. Then follow "Scheduled run" above for the lists and
  the Warcraft Logs pages with their places on `claude/creator-watch` (added to if its pull request
  is open, fresh from `origin/main` if not). Leave out the creators, the Discords and the hotfixes.
  Finish with `node src/daily-status.mjs --record`, `npm run validate && npm test && npm run build`
  and the pull request. **Never merge it**: only the morning run may, and only one it opened itself.
- **Check the public page.** Once every January 6 list is applied, `npm run build` moves
  `raids/pre-raid-lists.html` and the line above the rankings to that day by itself. Read the built
  page before the pull request, and put its first sentence in the report. While a list is missing, the
  page keeps December 23 and says the lists weren't all read.
- **The next morning's run is the backup.** Its plan lists only what the evening missed. An empty
  plan is the good result.
- **Both end on the same line.** `npm run status` prints `RAID COMPARISON DAY` with the lists on file
  and the ones still due. While one is due, name it and the 4 pm Pacific deadline at the top of the
  report and in the private review card's `Your move` field. A page that failed twice may be tried once more
  later in the window; a challenge, a sign-in or a rate limit still ends it.

## Per-outlet scripts and traps

The browser tool cuts any single string at 1,000 characters and marks the cut. Return an object or a
list of short strings, never `JSON.stringify` or one long `join`. A long list is cut too (after 98
lines on 2026-12-26), so end the slice where the tier list ends.

### Wowhead (`www.wowhead.com/forever/guide/classes/tier-lists/<role>-pve-rankings`)

```js
const t=document.body.innerText; const i=t.search(/TIER LIST FOR WOW/i); const j=t.search(/How We Ranked/i);
const u=(t.match(/Updated:?\s*[\d\/]+/)||[''])[0]; const p=(t.match(/Patch [\d.]+/)||[''])[0];
const cl=t.indexOf('Changelog\nDate');
({u,p,list:t.slice(i,j>i?j:i+1500),changelog:cl>0?t.slice(cl,cl+500):null})
```

- `list` reads as letter lines followed by spec / class pairs:
  `S\nFeral Combat\nDruid\nA\nProtection\nWarrior\n...`. Empty letters appear as bare lines.
- `pageDate` is the newest changelog row. `listChanged` is the newest row that moved letters:
  on 2026-11-30 the newest row, 2026-11-21 "Navigation Updates", did not, so it was
  2026-11-13 "Post Launch Review".
- `p` gives the Forever patch label (1.60.1 on 2026-11-30 and again on 2026-12-08). It goes
  in the reads file's `patch` entry (step 3), never straight into `sources.json`.
- A plain `fetch` from Node gets a 403 here; the page is read in the browser, as above.
- The prose under a letter can disagree with the list (on 2026-11-30 the C-tier text called
  Elemental "D-tier" while the list placed it in C). The list wins; note it.

### Icy Veins (`www.icy-veins.com/wow-forever/pve-tier-list-<role>-specs`)

```js
await new Promise(r=>setTimeout(r,2500));
const t=(document.querySelector('main')||document.body).innerText;
const k='Tier List for World of Warcraft Forever\n'; const i=t.lastIndexOf(k);
const ends=['Current Tier','S-Tier'].map(s=>t.indexOf(s,i)).filter(x=>x>i);
const a=t.search(/Last Updated/); const cl=t.indexOf('Changelog');
({updated:t.slice(a,a+60), list:t.slice(i+k.length, ends.length?Math.min(...ends):i+1500).split('\n').filter(x=>x.trim()), changelog:cl>0?t.slice(cl,cl+200):null})
```

- The heading appears more than once (intro and list); `lastIndexOf` finds the list. It reads
  `S`, `Holy Priest`, `Restoration Shaman`, `A` and so on, one entry a line.
- Dates come from the changelog (`15 Nov. 2026: Tier List Pre-Raid Update.`). Both
  `pageDate` and `listChanged` were 2026-11-15 on 2026-11-30.
- These are raid lists, marked NOT FINAL by the page.
- The changelog does not record every move. On 2026-12-07 Arms Warrior had gone from C to a
  new D row while the changelog and "Last Updated" still said Nov 15. Compare the letters
  themselves every read; keep the page's stated dates and say so in the note.
- **The healer list has an F row since its 2026-12-16 update** (Holy Paladin that day), and no
  D row. Record the letter as F. Every outlet's scale carries D and F at 0 since 2026-12-21.
- **The last two lines are not part of the list.** Since the page's 2026-12-05 format change the
  per-spec write-ups follow it directly, each opening with its class and spec ("Druid", "Balance
  Druid"), then "Current Tier", where the script stops. Cut after the last spec of the lowest row
  and check the count against the roster.

### Mobalytics (`mobalytics.gg/wow-forever/tier-lists/{dps,tanking,healing}`)

```js
await new Promise(r=>setTimeout(r,3000));
const t=(document.querySelector('main')||document.body).innerText;
const u=(t.match(/Updated on\n[^\n]+/)||[''])[0]; const i=t.search(/\nS\n/);
const ends=['More Tier Lists','Class Leveling'].map(s=>t.indexOf(s,i)).filter(x=>x>i);
const blk=t.slice(i, ends.length?Math.min(...ends):i+3000);
({title:document.title,u,list:blk.replace(/ - Talents, Rotations(, Races)? & More/g,'').split('\n').filter(x=>x.trim())})
```

- The list reads `S`, `Holy Priest Guide`, `Priest`, `A` and so on: each entry is the guide link's
  text, then the class.
- **The C row collects stray links.** After the list come leveling-guide links ("Feral Druid",
  "Fire Mage", "Hunter Leveling", "Shaman Leveling"), which a naive parser files under the
  last letter. On 2026-11-30 the real C rows on all three pages were empty. Cut the block at
  "More Tier Lists" / "Class Leveling" and check every C entry against the page.
- On the DPS page the list sits after a "Please do not feel obliged ..." paragraph; the
  `\nS\n` search finds the list itself. This script was checked against the live DPS page
  on 2026-11-30 and returned the full list with an empty C row.
- Link names vary: "Elemental Shaman Level 60", "Feral Druid Guide (Cat DPS)", a Bear Tank
  guide for Feral on the tank page. Strip to class + spec.
- `pageDate` is the "Updated on" date. There is no changelog, so `listChanged` is `null`.
- Skip `dps-tier-list-progress` and the other "by Progress" lists: one vote per outlet.

### Archon (`www.archon.gg/wow-forever/tier-list/{dps,healer}-rankings/20-player/normal/all-bosses`)

Added 2026-12-12 (owner decision): the Hyjal Summit (20-player) lists, **Throughput** metric,
DPS and Healer only.

```js
await new Promise(r=>setTimeout(r,2000));
const p=JSON.parse(document.getElementById('__NEXT_DATA__').textContent).props.pageProps.page;
const ls=p.specTierListSection.tierLists, l=ls.find(x=>x.metric==='throughput');
({title:document.title.split('|')[0].trim(), updated:p.lastUpdated, parses:p.totalParses, metrics:ls.map(x=>x.metric), list:l?l.tiers.map(t=>t.tier+': '+t.entries.flat().map(e=>e.name).join(', ')):null})
```

- **Take the list by its metric name, never by its place.** Each page carries two lists,
  `popularity` first (the view the page opens on, and what its visible text shows) and
  `throughput`. Popularity is how often a spec is played, not how it performs; it disagreed
  with the other outlets on 17 of 25 DPS and healer specs on 2026-12-12. `list: null` means
  the throughput list is gone: leave the page out and say so.
- The title must say "Hyjal" (the Barrow lists are the `10-player` addresses and are not
  used: one vote per outlet). Read the data from `__NEXT_DATA__`, not the page text: the
  text shows only the default metric, and its boxes show numbers, not names.
- Entries read "<Spec> <Class>"; split off the last word as the class. Archon writes
  `BeastMastery` (one word), which `data/specs.json` carries as an alias. The DPS bear is
  "Feral Druid"; Archon's "Guardian Druid" is the tank and is not read.
- Letters have been S, A, B and C so far. Every DPS and healer spec has been on the
  lists; a spec missing from a list gets `tier: null`, as with any outlet.
- `pageDate` is the date of `lastUpdated` (the daily rebuild, 12:00 UTC, over the last 14
  days of logs). There is no changelog, so `listChanged` is `null`. The note gives the
  rebuild time and `parses`.
- **No tank page.** Archon's tank Throughput list ranks tanks by the damage they deal (its
  boxes read "DPS"), which says little about tanking: the same reason Warcraft Logs numbers
  leave tanks out. Adding one is an owner decision.
- Letters can move day to day as the 14-day window rolls; that churn is Archon's, and the
  pull request shows it like any other move.

### Warcraft Logs (`forever.warcraftlogs.com/zone/statistics/<zone>`, step 7)

```js
await new Promise(r=>setTimeout(r,1500)); const t=[...document.querySelectorAll('table')].pop();
[document.title, /50th Percentile/.test(document.body.innerText), ...[...t.querySelectorAll('tr')].map(r=>[...r.cells].map(c=>c.innerText.trim()).join(' | '))]
```

- Returns the page title (raid and damage or healing), `true` when the page is showing the
  50th percentile, then `Class | Spec | Score | Max | Parses` rows. Take Score and Parses;
  Max is the best parse and is not used. A `false` means the `dataset=50` was dropped: the
  default "All Percentiles" score is a different, higher number.
- Hard rule 6: ordinary page loads in Brave. Stop at any challenge. No API without
  the maintainer's OK.
- The DPS bear is "Feral"; "Guardian" is the tank, and tanks are not read.
- **Do not print the page's address in the script's output.** On 2026-12-10 an output that
  echoed `location.href` with its query string came back as "[BLOCKED: Cookie/query string
  data]"; the same read without the address went through. The title says which page it is.
- Player names are on these pages. Never copy one into the repo or the log.
