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

- `npm test`: validation, engine, apply and build tests (`node --test`, no dependencies).
- `npm run build`: data and template are built into `dist/index.html`; the build refuses to
  run on any validation error.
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
- On the page: a row with notes or bugs opens (a button in the spec cell) to show "Known
  bugs" (open first, then fixed) and "Expert notes" (newest first, each with author, role,
  server, channel and date). A red **BUG** mark (`BUG·2` for two) counts the row's open
  bugs. The how-to box and the footer explain the lane only when it holds something.
- `buildPayload` hangs `notes` and `bugs` on each spec and reads nothing from them for
  the consensus; `test/discord.test.mjs` compares every letter, score and rank with and
  without the lane.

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
          load.mjs · build.mjs · template.html · serve.mjs
test/     normalize · validate · apply-ratings · build · discord
.claude/  skills/refresh-tiers/ and skills/discord-scan/ (each SKILL.md + log.md) ·
          launch.json (serve on 8318)
.github/  workflows/deploy.yml (push to main: test, build, publish to GitHub Pages)
dist/     index.html (generated, gitignored)
```
