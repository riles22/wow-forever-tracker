# Forever Spec Tracker (WoW: Forever, PvE)

A small tracker for World of Warcraft: Forever. It shows each PvE spec's letter from every
outlet that publishes a Forever tier list, plus a consensus letter. `data/*.json` and
`src/template.html` build into one self-contained page, `dist/index.html`, which opens
directly in a browser. Started 2026-11-30 from the retail tracker (`Documents\Projects\WoW
Class Tracker`), which served as a reference only. Nothing here is shared with that repo,
and nothing here may be written into it.

**Public since 2026-12-07** (owner decision that day; it was local only until then): the
repo is `riles22/wow-forever-tracker` and every push to `main` publishes the page at
https://forever.wowspectracker.com/ (`.github/workflows/deploy.yml`: test, build,
deploy; no outlet is read there). The one tie to the retail tracker is a "Retail / Forever"
switch in both mastheads: this page links https://wowspectracker.com/ and
that page links this one. A build test pins the link. The address is a custom domain since
2026-12-07 (owner decision): `forever.wowspectracker.com` is a CNAME to `riles22.github.io`
in the domain's DNS at Porkbun, and the domain is a Pages setting on this repo, not a
`CNAME` file (a workflow-built site ignores that file). The old
`riles22.github.io/wow-forever-tracker/` address redirects.

Because the repo is public: commits use the GitHub noreply address (set in this repo's
local git config; the global one is a personal address, and the first three commits were
rewritten for it before the first push), and nothing private goes in a commit: no
credentials, no raw Discord text, no names of people an outlet or server does not itself
put forward.

## Commands

- `npm test`: validation, engine, apply, movement and build tests (`node --test`, no
  dependencies). `test/ui.test.mjs` runs the page's own script in Chromium and **skips
  without Playwright**, which is deliberately not a dependency; read the skip count. To run
  it: `npm i --no-save playwright@1.61.1 && npx playwright install chromium && npm test`,
  or set `PLAYWRIGHT_PATH` to a `package.json` whose `node_modules` holds Playwright (the
  retail checkout's works). `REQUIRE_UI=1` turns a missing browser into a failure.
- `npm run build`: data and template are built into `dist/index.html`, with the two icon
  files copied beside it; the build refuses to run on any validation error.
- `npm run validate`: data checks only.
- `npm run apply -- data/reads/<date>.json [--dry-run]`: merge one refresh (see below).
- `npm run serve`: preview at http://localhost:8318.

Run `npm test && npm run build` after any data edit. Never edit `dist/index.html` by hand;
`dist/` is gitignored and rebuilt.

## Hard rules

1. **Every letter and date comes from a live read of the outlet's page, never from model
   memory.** WoW: Forever postdates every model's training. Unreadable means the letter stays
   as it was and the page's snapshot does not move; it never means a guessed letter.
2. **One outlet, one vote.** An outlet that publishes several lists for a role (Mobalytics'
   "by Progress" guild lists) contributes only its main list. Adding a second list from the
   same outlet would double its weight; that is an owner decision, not a refresh step.
3. **Only real tier-list outlets.** Most other "WoW Forever tier list" search hits are
   boosting or gold-selling sites; they are never sources. A new outlet is a reviewed edit to
   `data/sources.json` and `data/scales.json`, with its host pinned, and is recorded under
   `notListed` when rejected.
4. **The template is presentation only.** `src/template.html` holds no Forever data; tests
   check it for spec names, the patch label, dates, and any Discord server or expert name.
5. **Plan first.** A refresh writes a reads file, dry-runs it, shows the diff to Riley, and
   applies only after that. The apply step refuses the whole file on any problem.
6. **Warcraft Logs**: read-only. Pages are read in Riley's Brave through Claude in Chrome
   (ordinary page loads; stop at any challenge, never try to get past one). Ask Riley before
   using the local WCL API client, and never print or copy its credentials (they live in the
   retail project's local config; refer to them by location only).
7. **Numbers are never letters.** If WCL numbers are added, they show as numbers with their
   own label, sample and date, and never feed the consensus or get turned into a tier letter
   (the retail tracker's honest-source-typing rule).
8. Riley's earlier Forever tools (ForeverProbe, forever-fieldwork) are retired. Do not reuse
   or restore them.
9. **Discord is read only through the `discord-scan` skill** (owner decision 2026-12-07,
   "Expert notes + known bugs"): a local, signed-in, read-only pass over the classic class
   servers in Riley's own Brave, never an API, a bot or a token. What it reads lands in
   `data/discord.json` as short distilled notes and bugs, and **never moves a letter, the
   consensus or a rank**. Only a person their server marks as an expert is named; anyone
   else's bug report is cited by server and channel. Admin and Moderator are not expert
   marks (owner decision 2026-12-07, the retail tracker's rule). Raw post text stays in the
   session scratchpad.

## Data model

### `data/specs.json`: the roster, one spec per line
`{ "id", "class", "spec", "role", "aliases"?, "ratings": { "<sourceId>": "<letter>" | null } }`

- 28 role-specs as read from the three outlets' lists on 2026-11-30: 20 DPS, 3 Tank,
  5 Healer. Feral Druid appears twice, once as DPS and once as Tank; each is its own row.
- `id` is `class-spec-role` slugged (`hunter-beast-mastery-dps`); validation enforces it.
- `aliases` are the other names outlets print (`Feral Combat`, `BM`, `Prot`, `Resto`,
  `Disc`). Matching is class + role + spec name or alias, case-insensitive; an alias that
  matches two specs fails validation.
- `ratings` carries one key per outlet that has a page for that role. `null` means the
  outlet's list leaves the spec off. Once a role page has been read, every spec of that role
  must carry an explicit key; a missing key fails validation.
- The roster is what the lists show, not a game-data dump. If an outlet lists a spec that is
  not here, the apply step refuses and the spec is added as a reviewed edit.

### `data/sources.json`: the outlets
`{ patch: { label, readFrom, asOf }, sources: [...], notListed: [...] }`

- Each source: `id`, `name`, `kind: "tier-list"` (the only kind in v1), `scale`, `host`,
  `notes`, and `pages[]` with `role`, `label`, `url`, `snapshot`, `pageDate`, `listChanged`.
- Dates per page, all written by `apply-ratings.mjs`, never by hand:
  - `snapshot`: the day we read the page;
  - `pageDate`: the date the page gives itself ("Updated on", the newest changelog row);
  - `listChanged`: the newest changelog entry that moved letters. A changelog row that only
    tidied navigation or headings does not count. `null` when the page has no changelog
    (Mobalytics), which the page shows as "not stated".
  - Order is enforced: `listChanged <= pageDate <= snapshot`, and no snapshot in the future.
    The apply command also refuses a `readOn` after today (it passes its own clock; until
    2026-12-07 a read dated 2099 applied with no error).
- `url` must be https on the outlet's `host`.
- `notListed[]`: `{ name, reason, asOf }` for every outlet or data source looked at and left
  out, so the next session does not re-investigate it. Shown in the page footer.
- `patch.label` is the live Forever patch as the named outlet prints it (1.60.1 on
  2026-11-30, from Wowhead).

### `data/scales.json`: letters to numbers
- Every outlet letter sits on one 0-100 axis: S 100, A 75, B 50, C 25, D 0. **The same
  letter has the same value at every outlet**; a test pins that. Wowhead and Icy Veins have a
  D row (Icy Veins gained its own on the 2026-12-07 read, holding Arms Warrior; owner-approved
  scale edit that day); Mobalytics stops at C.
- Consensus is the unweighted mean of the outlets that rate the spec, mapped through
  `consensus.bands` to a half-step letter: S, A+, A, B+, B, C+, C, D+, D (owner decision
  2026-11-30). A plus means the outlets split between that letter and the one above, for
  example S/S/A or S/A. It is a consensus artifact; no outlet prints a plus.
- `spreadThreshold` 50: a spec whose outlets are two or more letters apart is flagged as
  split (⚑ on the page).
- Ranks are competition ranks within each role on the consensus mean (equal means share a
  rank: 1, 1, 3).

### `data/reads/<date>.json`: one refresh's input, kept as the record
`{ readOn, readBy, pages: [{ source, role, pageDate, listChanged, note }], ratings:
[{ source, role, class, spec, tier }] }`. Every (source, role) in `pages` needs its full
block of ratings, with `tier: null` for a spec the list leaves off. Committed, so a letter
can always be traced to the read it came from.

### `data/discord.json`: expert notes and known bugs (display only)
`{ scan: { through }, servers: [...], experts: [...], notes: [...], bugs: [...] }`

- `servers[]`: `{ name, classes[], counts[] }`. `counts` is the list of roles that mark an
  expert on that server, as the scan skill's table records them. An empty list means nobody
  there can be named yet.
- `experts[]`: `{ id, name, class, specs?, mark: { server, role, verifiedDate } }`. The role
  must be on that server's `counts`, and the server must be one for the expert's class.
  `specs` narrows what they may be quoted on; without it they cover the class.
- `notes[]`: `{ id, spec | class, expert, date, channel, text, supersededBy? }`. Exactly one
  of `spec` (one row) or `class` (every row of the class). `text` is a distillation in the
  tracker's words, 500 characters at most. A superseded note stays in the file and leaves
  the page.
- `bugs[]`: `{ id, spec | class, title, detail?, reported, server, channel, expert?,
  status: "open" | "fixed", fixed?, fixedNote? }`. `expert` only when the reporter is
  marked. A fixed bug needs both fix fields and is never deleted.
- Dates are the UTC dates Discord gives the posts, real and not in the future.
- On the page: a row with notes or bugs opens (the ▸ button at its end, or a click on the
  row) to show "Known bugs" (open first, then fixed) and "Expert notes" (newest first, each
  with author, role, server, channel and date). A red **BUG** mark (`BUG·2` for two) counts
  the row's open bugs and opens the row on that list. A row with nothing from its Discord
  does not open (owner decision 2026-12-07: "every row opens" was offered and not picked).
  "How to read it" and the footer explain the lane only when it holds something.
- `buildPayload` hangs `notes` and `bugs` on each spec and reads nothing from them for
  the consensus; `test/discord.test.mjs` compares every letter, score and rank with and
  without the lane.

### Computed at build time (never hand-written)

- **Movement** (`src/changes.mjs`, added 2026-12-07): the build replays `data/reads/*.json`
  oldest first and compares today's letters with the lists as they stood just before the
  NEWEST read that changed a letter. A refresh that finds nothing new therefore leaves the
  last real change on the page. Each spec gets `moved` (`sources: { <id>: { from, to, dir } }`,
  `consensus: { from, to, fromScore, toScore, dir }`, `rank: { from, to }`, or `null`), and the
  payload gets `changes: { from, to, letters, of, consensus }` (`null` with fewer than two
  differing reads). `dir` is `up` / `down`, or `added` / `removed` when a list starts or stops
  rating a spec. "Now" is always `data/specs.json`, never the replay. Display only: a test
  compares every letter, score and rank with and without the reads. **Committing each
  refresh's reads file is what feeds this**; a refresh applied without its file on disk
  shows no movement.
- `finishHtml` (`src/build.mjs`): the built page is LF, and carries a Content-Security-Policy
  that allows exactly the template's one script by hash, styles inline and from Google Fonts,
  fonts from gstatic, and same-origin or `data:` images. The build refuses a page with more
  script tags than the template has. Any new outside request (an image host, an analytics
  script) is blocked until the policy in `finishHtml` names it, which is a reviewed edit.

## The page (rebuilt 2026-12-07 as a sibling of the retail tracker)

Owner decisions of 2026-12-07, after an audit against the retail page: **the same structure
and type as Retail, in Forever's own colours** ("sibling skin"); the name stays "Forever
Spec Tracker"; letters keep the item-quality colours; and the page gained starring, Compare
and "What changed". Offered and not picked: every row opening, and search with full deep
links. Do not add those unasked.

- **Skin.** Retail's bar, mark, fonts (Cinzel wordmark, Inter, JetBrains Mono, loaded from
  Google Fonts by the page script) and "Console" row, on a warm brown-black palette with a
  gold accent where Retail is violet. Letters: S orange, A purple, B blue, C green, D grey,
  and a lighter shade for a plus. **Dark only**, like Retail; the light theme was removed
  and a build test refuses `prefers-color-scheme`. Every text colour measures at least
  5.5:1 on all three backgrounds (the old `--faint` was 4.08:1). Shaman's class blue is
  lifted for text (`CLASS_TEXT`); the 4px bar keeps the game's colour.
- **Brand mark and icons.** Retail's three tier bars on a warm tile with a gold ring, the
  bars in the S, A and B letter colours. `src/assets/brandmark.svg` is the source;
  `favicon-192.png` is that file at 192px and `apple-touch-icon.png` is `apple-touch.svg`
  (the same bars, opaque and full-bleed) at 180px. The template carries two inline copies,
  the tab icon and the masthead mark, and a build test holds their colours to the SVG. To
  redraw the PNGs, render the two SVGs in a browser at those sizes (transparent background
  for the favicon only). The head also carries a description, canonical link, and Open
  Graph and Twitter tags, patch-agnostic so nothing there goes stale.
- **Masthead.** One 60px bar: mark, name, patch chip, the Retail / Forever switch (in the
  same place as Retail's; under 1100px only the link shows, as a chip), then Compare and
  `?` (opens "How to read it"). On a phone it is two lines.
- **Above the tables.** One pitch line with "How to read it" folded beside it, a one-line
  consensus note, a "Letters last changed" line per outlet (so Icy Veins' older date is not
  only in the footer), and the folded "What changed" strip. Measured 2026-12-07 with web
  fonts loaded: first row at 357px with 14 whole rows at 1440x900 (was 494px and 7); first
  card at 483px with 3 whole cards at 375x812 (was 708px and 1).
- **Rows.** A CSS grid with ARIA table roles: star and rank, spec (class bar, BUG mark, note
  count), class, consensus (bar, score, letter, move arrow and ⚑ in fixed slots so a mark
  never shifts a letter), one column per outlet with its "changed" date under the header,
  a notes line (the two lists furthest apart on a split spec, then each moved letter), and
  ＋ compare and ▸ open. The notes column drops from 860 to 1019px; under 860px rows are
  cards, the column headers are hidden and every letter carries its own label (Cons, WH,
  IV, MB). Anything explained by a `title` also has visible text.
- **Starred**: ☆ per row, kept in `localStorage` (`fst-starred`), and a Starred filter.
  **Compare**: ＋ picks up to three specs (a fourth replaces the oldest); the sheet is a
  focus-trapped dialog with role, rank, consensus, each outlet, spread, what moved, open
  bugs and note count. Mixed roles get a line saying ranks are within a role.
- **Links.** `#dps`, `#tank` and `#healer` pick a role, on arrival and on Back. Sort,
  stars and compare picks are not in the URL.
- **Touch.** Under `pointer: coarse` every control is at least 24px both ways and the main
  ones 40px. Motion follows the OS reduced-motion setting.

**Asked for on 2026-12-07 and not built yet** (each needs its own plan and owner decisions
first): a hotfix and notes feed, and a nightly check for creator takes beyond Discord,
wanted most once the raids open on 2026-12-09. Until they land, "Left out of v1" below still
describes the repo.

## Sources (as of 2026-11-30)

| Outlet | Pages | Scale | Dates | Access |
|---|---|---|---|---|
| Wowhead | DPS, Tank, Healer PvE rankings | S-D | "Updated" line + changelog table | plain fetch and Chrome both work |
| Icy Veins | PvE (raid) DPS, Tank, Healer | S-D | changelog ("15 Nov. 2026: ...") | HTTP 403 to automated fetch; read in Chrome |
| Mobalytics | DPS, Tanking, Healing | S-C | "Updated on" only, no changelog | client-rendered; read in Chrome |

Left out (recorded in `notListed`): Mobalytics "by Progress" lists (one vote per outlet),
wow.gg (no Forever list found), Warcraft Logs numbers (none until the raids unlock; see below), PvP lists (out of v1
scope, owner decision), and boosting or gold-selling sites.

**Warcraft Logs, as read 2026-11-30.**
- *Website (read in Brave, no challenge).* WCL runs a Forever site at
  `https://forever.warcraftlogs.com/` (linked from the www front page). Its zones: 3000
  Dungeons, 3001 Onyxia, 3002 Hyjal Summit, 3003 Barrow Deeps. URL shapes:
  `/zone/rankings/<zone>` (damage by default; `?metric=hps` healers, `?class=Tanks`, `?boss=`,
  `?region=`), `/zone/statistics/<zone>` (class balance), `/zone/reports?zone=<zone>`. On
  2026-11-30 the Hyjal Summit rankings and the raid zones' report lists read "No data available
  in table". Its spec menu names the bear spec **Guardian**, which maps to this tracker's
  Feral Druid tank row.
- *Raids unlock 2026-12-09.* Blizzard's raid overview (news.blizzard.com article 24303009,
  read 2026-11-30): "Barrow Deeps, Hyjal Summit, and Onyxia's Lair unlock on December 9"
  (10, 20 and 40 players; weekly resets planned). Rankings cannot exist before then.
- *API (earlier the same day).* A read-only probe with the local-tools client got a token, but
  the www, classic, fresh, sod and vanilla API hosts listed no Forever expansion or zone, and
  `forever.warcraftlogs.com/api/v2/client` returned a 404 HTML page. So the website has Forever
  zones that the API hosts tried do not list. Whether the API serves zones 3000-3003 at all is
  not known; ask Riley before probing again.
- **Owner decision 2026-11-30: add WCL numbers after the 12-09 unlock.** v1 ships with the
  letters only. Once the raids are open (and only when Riley asks), a session reads WCL's
  Forever pages in Brave and proposes which numbers to show, plan-first, under hard rule 7.
  The local API client is used only if Riley OKs it at that point.

## Refresh

Manual, in Claude in Chrome, when Riley asks: `.claude/skills/refresh-tiers/SKILL.md` is the
procedure, with the per-outlet extraction scripts and their traps.

The class Discords are a separate pass, `.claude/skills/discord-scan/SKILL.md`: the server
table (guild ids, Forever channels, which roles count, which servers open on a ban-trap
channel), the safety rules and the reading recipe. First run 2026-12-07: eight servers read, ten
notes, seven bugs.

## Left out of v1 on purpose

PTR tracking, forecasts, creator takes from videos, WCL metrics, a nightly job and gates. Add
any of them only when Riley asks. (A GitHub remote and hosting were on this list until Riley
asked for them on 2026-12-07, and the Discord lane was added the same day.) The community
bug tracker several servers point to, `github.com/ClassicWoWCommunity/forever-bugs`, is not
a source; adding it is an owner decision.

## Layout

```
data/     specs.json · sources.json · scales.json · reads/<date>.json ·
          discord.json (expert notes and known bugs from the class Discords, display only)
src/      normalize.mjs (scores, bands, consensusFor) · validate.mjs · apply-ratings.mjs ·
          load.mjs · changes.mjs (what moved between reads) · build.mjs (payload, CSP,
          icon copy) · template.html · serve.mjs (the page and its two icons, by name) ·
          assets/ (brandmark.svg, apple-touch.svg and the two PNGs drawn from them)
test/     normalize · validate · apply-ratings · changes · build · discord ·
          ui (browser tests of the page's script; skip without Playwright)
.claude/  skills/refresh-tiers/ and skills/discord-scan/ (each SKILL.md + log.md) ·
          launch.json (serve on 8318)
.github/  workflows/deploy.yml (push to main: test, build, publish to GitHub Pages) ·
          workflows/ci.yml (every pull request: the suite, then the suite again with
          Chromium so the browser tests run; nothing ran on a pull request before 2026-12-07)
dist/     index.html + favicon-192.png + apple-touch-icon.png (generated, gitignored)
```
