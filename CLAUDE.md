# Forever Spec Tracker (WoW: Forever, PvE)

The [Forever tracker](https://forever.wowspectracker.com/) compares published PvE tier lists and
ranks specs within each role. This file holds the current rules and loads in every session, so
keep it short. **Why each rule exists, what was tried, what was measured and what the maintainer was
offered and did not pick are in [docs/project-record.md](docs/project-record.md)**, the full guide
as it stood on 2026-12-15 (same headings; search it by name). Read the matching part there before
you change a rule, a scale, a layout or a source, or reopen something that looks like an
oversight. When a rule changes, edit it here and add the reason to the record.

`dist/index.html` is one page that works offline. The build also writes a static page per spec and
per role, and one on how the pre-raid lists held up. Retail and Forever keep separate data, rules
and deployments: never write to the Retail repo during a Forever refresh, and never copy data
between them.

**This repo is public and a push to `main` publishes.** Commit only with the GitHub noreply
address (set in this repo's local git config). Use the public handle `riles22` for the Git author and
committer. Keep personal names, local paths, task names and device IDs out of public logs,
bylines, commits and pull requests. Nothing private goes in a commit: no credentials,
no raw Discord or caption text, no player names, no name an outlet or server does not itself put
forward. Never push `backup-pre-rewrite-2026-12-07` or anything under `refs/original/`.

## Daily checklist

1. Run `npm run status` for the checkout you are inspecting. Check tier pages, Warcraft Logs,
   creator scans and the page-size line separately. `node src/recover-read.mjs --plan` lists
   missing tier or log reads without writing anything.
2. Review the [hotfix job](.github/workflows/hotfixes.yml) and the morning pull request
   separately. Follow [watch-creators](.claude/skills/watch-creators/SKILL.md) and
   [refresh-tiers](.claude/skills/refresh-tiers/SKILL.md) for recovery and recording. Keep
   changes on the review branch until the maintainer approves them. The morning run alone may merge an
   ordinary day by itself (hard rule 11).
3. The scheduled runs use the main checkout. Do everything else in a git worktree on a branch of its
   own (Claude Code: `.claude/worktrees/`; Codex: its own folder). Leave the main checkout on `main`
   with nothing changed or untracked, and never check out `main` or `claude/creator-watch` in a
   worktree: either can stop the morning run and the January 5 read. For edits, run
   `npm run validate`, `npm test` and `npm run build`, and read the skip count.
4. Check the [16:37 UTC monitor](.github/workflows/morning-review.yml). "Pending review" means the
   checks are documented on an open pull request, not that they are live. Use
   [discord-scan](.claude/skills/discord-scan/SKILL.md) for a Discord scan outside the morning run.

## Commands

- `npm test`: validation, engine, build and browser tests (`node --test`, no dependencies). Support both
  Node 22 and the Node 26 used on GitHub. The browser files (`test/ui.test.mjs`,
  `test/landing-ui.test.mjs`) **skip without Playwright**. Run
  `npm i --no-save playwright@1.61.1 && npx playwright install chromium`, or set `PLAYWRIGHT_PATH`
  to a `package.json` whose `node_modules` holds it. `REQUIRE_UI=1` turns a missing browser into a
  failure. `PLAYWRIGHT_BROWSER` picks `chromium`, `firefox` or `webkit`: run changed browser tests
  in all three before pushing.
- `npm run build` writes all of `dist/` (gitignored, never edited by hand) and refuses to run on a
  validation error. `npm run serve` previews it at http://localhost:8318.
- `npm run validate`: data checks only.
- `npm run status`: read coverage, scores, pending reviews and page size, in UTC dates.
- `npm run apply -- data/reads/<date>.json [--dry-run]`: merge one refresh.
- `npm run hotfixes [-- --dry]`: read Blizzard's hotfix thread, and the approved tuning posts outside
  it, into `data/hotfixes.json`.
- `npm run hotfixes:look`: name Blizzard's newer tuning posts outside the thread that the maintainer has not
  ruled on. Writes nothing.
- `npm run creators:review [-- --collect]`: poll the approved feeds, and with `--collect` fetch one
  caption file per eligible video into ignored `scratch/`.
- `node src/recover-read.mjs --plan | --dry-run <file> | --record <file>`: recover a partial read.
- `node src/log-places.mjs`: file the places of the Warcraft Logs read on file. Running it again
  changes nothing.
- `node src/daily-status.mjs --record [--wcl-checked N]`: write the day's receipt,
  `data/reviews/<date>.json`, on the morning branch. `--watch` checks the receipts.
- `node src/merge-check.mjs`: may the morning run merge its own branch? Fetches `main`, then prints
  `CLEAR` or `HOLD` with the reasons. Changes nothing else. The run also asks before it pushes, so a
  stray file or a private commit address stays local.

## Hard rules

1. **Every letter and date comes from a live read of the outlet's page, never from model memory.**
   WoW: Forever postdates every model's training. An unreadable page keeps its letters and its old
   snapshot date. Never guess a letter.
2. **One outlet, one vote.** A second list from the same outlet is an owner decision.
3. **Only real tier-list outlets.** Most other search hits are boosting or gold-selling sites. A
   new outlet is a reviewed edit to `data/sources.json` and `data/scales.json` with its host
   pinned. A rejected one is recorded under `notListed` or in the record.
4. **The template is presentation only.** `src/template.html` and `src/spec-page-template.html`
   hold no Forever data; tests check for spec names, dates, the patch label and people's names.
5. **Plan first.** A refresh writes a reads file, dry-runs it and shows the maintainer the diff before it is
   applied. The morning run applies it on its own branch and puts the diff in the pull request.
   The maintainer's merge is the approval, except on an ordinary day (rule 11). The hotfix feed is the only
   other unattended write to `main`, and can write only dates, topic and post numbers, roster names
   and counts.
6. **Warcraft Logs is read only**, as ordinary page loads in Brave. Stop at any challenge.
   Ask the maintainer before using the local API client, and never print or copy its credentials.
7. **Numbers are never letters.** Warcraft Logs medians show as numbers with their sample and date.
   They never feed the consensus.
8. The earlier Forever tools (ForeverProbe, forever-fieldwork) are retired. Do not reuse them.
9. **Discord is read only through the `discord-scan` skill**, in the approved signed-in Brave session: never an
   API, a bot or a token. Only a person their server marks as an expert is named; Admin and
   Moderator are not expert marks. Raw text stays in the session scratchpad.
10. **Code, test, workflow and docs changes go through a pull request** (owner decision
    2026-12-15), whichever agent wrote them, and the maintainer approves the merge. The hotfix Action still
    publishes by itself, the morning run still opens its own pull request, and a refresh the maintainer
    approved in a session may still push its data. GitHub's auto-merge stays off.
11. **The morning run may merge its own pull request on an ordinary day** (owner request
    2026-12-19), and nothing else ever merges unattended. Ordinary is what `src/merge-check.mjs`
    passes: every list, log page and creator feed read that day, and the Discords when a scan was
    due (owner decision 2026-12-24); at most five letters moved, each by one step, on a page whose
    date moved too (Archon's runs behind); no letter appearing or vanishing, no published note, take,
    bug or current summary reworded, no log number that leaps, alone or with its page; no changelog
    date that moves without a letter; no Discord note or bug without a finished scan; no run log that
    loses lines; no bug marked fixed; and no change to code, rules, the roster, outlets, scales,
    creators or named experts. Every GitHub job must pass and no review comment may be open. Only
    CodeQL may be missing, when GitHub never started it (owner decision 2026-12-22): the check lets
    no code through for it to scan. Anything else waits for the maintainer. Loosening it is an owner decision,
    never a run's.

**Display only.** Hotfixes, Discord notes and bugs, creator takes, Warcraft Logs medians and places,
the raid date and movement never change a letter, a score or a rank. Tests compare the page with and
without each lane.

## Data model

Validation (`src/validate.mjs`) enforces the shapes; the record has each field's full history. In the
reads and the Discord, creator and Warcraft Logs files it refuses any field it does not list, so a
new one goes there first.

### `data/specs.json`
- `{ id, class, spec, role, aliases?, ratings }`, one spec per line: 28 role-specs (20 DPS, 3 Tank,
  5 Healer). Feral Druid is two rows, DPS and Tank. `id` is the slug of class, spec and role.
- `aliases` are the other names outlets print. The search box's player nicknames are `NICKNAMES` in
  `src/build.mjs`, not here.
- `ratings` has one key per outlet with a page for the role. `null` means the list leaves the spec
  off. A spec an outlet lists and the roster lacks is added by a reviewed edit.

### `data/sources.json`
- Four outlets, eleven pages: Wowhead, Icy Veins and Mobalytics (DPS, Tank, Healer) and Archon
  (Hyjal Summit **Throughput**, DPS and Healer; no tank page, because it ranks tanks by damage).
- `apply-ratings.mjs` writes the dates, never a hand: `snapshot` is the day we read the page,
  `pageDate` the date the page gives itself, `listChanged` the newest changelog entry that moved
  letters (`null` where there is no changelog). `listChanged <= pageDate <= snapshot`.
- `patch` is the label the named outlet prints. The apply step writes it from the reads file.
- `raids` is the day the raids unlocked, as Blizzard states it. **A list counts as pre-raid** when
  its `listChanged` is before that day, when the outlet itself calls its newest change pre-raid
  (`preRaidChange`, a reviewed edit that lapses once `listChanged` moves on; keep the entry, the
  pre-raid page reads it), or when it has no changelog and the whole page is dated earlier. A later page date proves nothing, so such a list
  is `unstated`. A list its outlet went over after the unlock and kept is not pre-raid either:
  `raidReviewed`, a reviewed edit, holds that day. Keep the entry: the raid benchmark reads it.
- `notListed` holds the left-out outlets the footer names, with the reason. The record names the others
  looked at (2026-12-25).

### `data/scales.json`
- S 100, A 75, B 50, C 25, D 0, and F 0, shown as F. The same letter has the same value at every
  outlet, and every outlet's scale carries all six. Only letters at the floor may share a value.
- Consensus is the plain mean of the outlets that rate the spec, mapped to half-step letters. A
  plus is a half step on that scale. **Letters, ranks, ties and change sizes use the unrounded
  mean.** The printed score is a whole number kept inside its letter's band (`shownScore`).
- A spread of 50 or more flags the spec as split. Ranks are competition ranks (1, 1, 3).

### `data/reads/<date>.json` and `data/reviews/<date>.json`
- A read is `{ readOn, readBy, patch?: { label, readFrom }, pages: [{ source, role, pageDate,
  listChanged, note }], ratings: [{ source, role, class, spec, tier }] }`: every page read, with the
  role's full block of ratings (`tier: null` for a spec left off), and `pageDate` and `listChanged`
  given explicitly, `null` where the outlet gives none. `note` is ours, 320 characters at most;
  `readBy`, and `by` in the Warcraft Logs file, 500. Commit every read, changed or not. Movement and
  trends replay these files.
- A review is the morning's receipt: counts, UTC times and the scan outcome only.

### `data/discord.json`
- `servers[]`, `experts[]` (each with a verified `mark: { server, role, verifiedDate }`), `notes[]`
  `{ id, spec | class, expert, date, channel, text, supersededBy? }` (500 characters, our words) and
  `bugs[]` `{ id, spec | specs | class, title, detail?, reported, server, channel, expert?, status,
  fixed?, fixedNote?, hotfixesChecked? }`. Nothing is deleted: a note is superseded, a bug is
  marked fixed.
- File a bug on the rows it really hits: `spec`, `specs` or `class`. A talent's tree is evidence,
  not the answer.
- A bug is fixed only when Blizzard's notes or its own server say so. Every open bug is compared
  with every hotfix day from its own `reported` date. `scan.hotfixesThrough` and each open bug's
  `hotfixesChecked` must agree.
- When the post a current note came from is edited, the next scan compares the two. If the post now
  says otherwise, a new note dated the day of the edit supersedes the old one.

### `data/hotfixes.json`
- The Action (`src/fetch-hotfixes.mjs`, 09:17 UTC, often much later) writes the machine fields:
  `date`, `post`, `version`, `general` and one scope per class or tree with its line count (`{ class, spec?, lines }`). It
  stores no sentence from the thread.
- A session writes the rest in our own words: `summary` (320 characters), `direction`,
  `summaryVersion`, optional `reach` and a day `note`. `direction` is `up`, `down`, `mixed`, `fix`
  (a bug or tooltip repair) or `leveling` (Blizzard says level 60 is unchanged). The last two never
  count as tuning a list has missed.
- `reach` maps the only spec ids a line changes to a direction each; the scope's `direction` is what
  they add up to. Evidence, in order: Blizzard's words, the ability's
  tree read live, then who plays it. What you cannot back stays class-wide.
- A `version` above `summaryVersion` means Blizzard edited the post: re-read it.
- **One bad post never stops the feed.** It is left out and named, the other days publish, and the
  job ends red until a person settles the post in the top-level `dates` map: post number to the
  right day, or to `null` once it is dealt with. A day on file whose post loses its class changes,
  or is gone, stays on the page and is named the same way.
- **A tuning post outside the thread is read only once the maintainer approves it**, in the top-level `posts`:
  `{ topic, post, date, decided }`, with `date` the day the changes went live, or `null` for a post
  left out. Its day carries the `topic`. Once the thread lists a class's same changes, the thread's
  entry takes that class over by itself. An approval is its own pull request: the entry, the day, its
  summary and the bug check together. If Blizzard withdraws the post, set `null` and remove its day.
- Write the file only through `formatHotfixes`. Its layout lets git merge a new day with summaries
  still waiting in the morning pull request.

### `data/creators.json`
- Creators are added, removed or re-scoped only by the maintainer (`approved` is the date). `takes[]` are
  `{ id, creator, spec | class, date, url, text, supersededBy? }`: 400 characters at most, our
  words, cited to the video or page, and superseded, never deleted. A specialist is quoted only
  inside their class and `specs`.
- `seen[]` has one `{ video, creator, date, outcome }` per video read: `takes`, `none`, `not-forever`, `no-captions`,
  `unavailable` or `stream`. A take carries its video's date.

### `data/warcraftlogs.json` and `data/log-places.json`
- WCL's normalized score at the **50th percentile** per raid (`dataset=50`; the default view is a
  different, higher number): damage for DPS specs, healing for healers, nothing for tanks. One read
  replaces the last, all six pages or none.
- `log-places.json` keeps each day's **places**, never a past score: every spec's rank in its role,
  raid by raid. `node src/log-places.mjs` files them after a complete read, and validation refuses a
  read without them. The morning run may file only that day's.
- A spec's own page, not the tracker, gives one line to its newest buff, nerf or mixed change: how
  many of the 14 days of logs are older than it or, once none are, its places before and after. The
  line names every such change between those two reads, and never says one caused the move. It never
  names a hotfix nobody has read yet, or compares places across one.

### Computed by the build
- **Movement** compares today's letters with the lists just before the newest read that changed
  one. A list that joins counts as a change. **Trends** replay every read. Neither fills a gap.
- **Pre-raid benchmark** (`src/raid-benchmark.mjs`, shown by `npm run status`): the last read
  before the unlock against reads made exactly 14 and 28 days after it (2026-12-23 and 2027-01-06,
  UTC). **Every page must be read on those two days**, or the checkpoint stays ungraded for good.
  Each starts at 4 pm Pacific the evening before, when the lists are read first; the morning run is
  the backup (`refresh-tiers`, "Raid comparison days").
- **Pre-raid page** (`src/render-raid-page.mjs`, `raids/pre-raid-lists.html`): the newest graded day
  of that benchmark, spec by spec and list by list. It moves to the second day by itself, keeps the
  first if the second is incomplete, and **never says which outlet was right**. One sentence counts
  what an outlet's newer pre-raid list would have matched. That list is graded nowhere.

## Page rules

The browser tests pin most of this. Read the record before you restyle anything here.

- Same structure and type as Retail in Forever's own warm colours, dark only. The name stays
  "Forever Spec Tracker". Every text colour measures at least 5.5:1.
- Wide rows from 860px, cards below. The Notes column and its heading go from 860 to 1099px. Four
  outlets must fit at every width with no sideways scroll, no spec name breaking mid-word, and all
  five letters on one line of a 375px card.
- Anything a `title` explains also has visible text. Under `pointer: coarse` main controls are 40px.
  Motion follows the OS setting.
- An arrow beside a grade that stayed the same is for its score: its label and the row's notes give
  both scores and the date, from 860 to 1099px too.
- **Phones, under 760px.** Grouping, sort, Starred and the pre-raid switch wait behind one Filters
  button, which counts the ones in use. While the search box holds text, its results come right under
  the controls. Wider, the box around those controls does nothing, so no closed fold can hide one.
- A row opens when its drawer has something to show. Search matches class, spec, role, aliases and
  nicknames. Search, grouping, sort, stars, the pre-raid filter and open folds stay local to the
  view. Back returns all of them, and the keyboard to the link the reader left by (`keepView` saves
  both on the history entry), a reload keeps only the stars, and no address carries them.
- A fold's name is an `h2` inside its `summary`. What changed and Hotfixes each show the date of
  their own news while closed: the read date above them is another fact. One moved grade is named there,
  several are counted. A spec named in What
  changed links to its page. The pre-raid line beside them stays four weeks after a reading, and its
  link at the foot of the page for good.
- **The answer comes first.** `src/answers.mjs` writes the home page's opening line, the role pages'
  titles and first sentences, and their search descriptions: who is rated best, by which lists, on
  what day. Titles name no spec. Every search description that gives a grade gives the day its lists
  were read, and none passes 160 characters. A rank that specs share reads "tied for".
- **Spec pages** say what stands now before what changed: the grades, the raid logs, the history (today's
  place and the last five letter changes), bugs, then updates. Updates always hold the spec's newest
  buff or nerf, its newest take, up to three more since the raids, and every expert note. A take or note
  older than the spec's last change says so, here and in the tracker's drawers.
- Raid-log places stand near the top of a spec page and in Compare as places, never as a verdict on the
  grade. A role page opens the raid with the most logged parses.
- Links use the hash: `#dps`, `#tank`, `#healer`, `#spec=<id>`, `#compare=<id>,<id>[,<id>]`.
- Compare holds three specs. A fourth pick asks which one to replace. Closing keeps all three.
- **Exclude pre-raid lists** re-ranks a role without its pre-raid lists. It is a view: history,
  shared links and the default page keep the published grades.
- **Page start.** The static table stays hidden until the script has drawn the grid or failed. Hold
  the mount, not the table, or the page shifts. The search box and the filter bar keep their room too.
- The static table and the static pages (spec, role and pre-raid) carry no script and must fit any
  fallback font at 320px. Their letters come from the payload the same build wrote, but the pre-raid
  page's come from two past reads. On static pages a link outside a sentence is at least 24px tall
  for a mouse, and more for a finger. A visit to one shows the site's fonts or a fallback, never a
  swap, so check a layout in both.
- **Page size.** The tracker's limit is `PAGE_LIMIT` in `src/build.mjs` (384 KiB raw, 96 KiB
  compressed); static pages are held to 80 and 16 KiB. Past a limit the tests fail and
  nothing publishes, so `npm run status` warns from 85%. `packPayload` ships each repeated row or
  take once, and the page's script unpacks it. **Everything dated has a window**, so the page levels
  off: four weeks of hotfixes and creator takes (`PAGE_DAYS`; a spec always keeps its newest two
  takes and the hotfixes that say how current it is) and eight weeks of score history
  (`HISTORY_DAYS`, tracker only). The data files keep everything.
- The policy `finishHtml` writes allows only the template's own script, by hash, and the pinned
  visit counter. Any new outside request is a reviewed edit. Escape everything data-driven.
- The fonts are this site's own files (`src/fonts.mjs`, `src/assets/fonts/`), with inline rules and
  no stylesheet link. Static pages load them as `optional`, so text never moves; a slow first visit
  may show system fonts. The tracker keeps `swap` and no preload, so try a new line above the
  rankings in a system font too: one that wraps only in Inter drops the page when the font arrives.
- `src/analytics.mjs` is the only place the visit counter is written, with this site's own code and
  never Retail's. **Every browser test wraps its browser in `withoutVisitCounting`.**
- Every page ends with the same credit block, laid out like Retail's: who made it, the AI assistant,
  the visit count, the fan-site notice and where to send a correction. It is written out in both
  templates and a test holds them to the same words. If the mark changes, redraw every icon from the
  SVGs in `src/assets/`, and `og-card.png` from `og-card.html`.
- Keep the Retail links in `src/render-spec-page.mjs` in step with Retail's `src/sister-site.mjs`.
- Standalone template lines starting `// ` or `/* ` are maintainer notes and are trimmed from the
  built page.

## Automation

| What | When | May write |
|---|---|---|
| Morning review | Daily | branch `claude/creator-watch` and its pull request, which it may merge (hard rule 11) |
| `hotfixes.yml` | 09:17 UTC, usually many hours late | `data/hotfixes.json` on `main`, then starts the deploy |
| `morning-review.yml` | 16:37 UTC, and 16:17 on the two raid days | nothing: checks `main`, then the open morning pull request |
| `ci.yml` | pull requests and `main` | nothing: the suite and three browser engines |
| `deploy.yml` | pushes to `main` | the site; then compares the live pages with the build and tells IndexNow |

- The morning run starts `hotfixes.yml` itself when Blizzard has posted a day that is not on `main`
  yet, and waits for it: a new day reaches `main` only through the Action, never on the review branch.
  It also looks for tuning posts outside the thread and names them for the maintainer. It never approves one.
- The morning run reads hotfix posts, compares the open bugs, reads the eleven lists and six
  Warcraft Logs pages, scans the approved creators and opens one pull request. It merges only under
  hard rule 11. Its procedure is the `watch-creators` skill, which uses the "Scheduled run" sections
  of `refresh-tiers` and `discord-scan`.
- It scans the class Discords on Wednesdays and Saturdays, by UTC date. `npm run status` says whether
  a scan is due. One that was missed or left half read stays due the next morning.
- A single closed video is skipped alone. A block or rate limit pauses caption collection for 20
  hours, so the next morning tries again. Never retry past a block or with credentials.
- A failed `verify` job means the live pages differ from the build: read its log before looking at
  DNS. A failed `announce` job is IndexNow only and harms nothing.
- A `GITHUB_TOKEN` push starts no workflow, so the hotfix job dispatches the deploy itself.
- GitHub turns scheduled workflows off after 60 days without activity in the repository.

**Repository settings** (on GitHub, not in this tree): a ruleset blocks deleting `main` and
force-pushing it. Dependabot alerts and security updates are on, and
[`.github/dependabot.yml`](.github/dependabot.yml) proposes workflow-tool updates in at most one
pull request a week. The address is a Pages setting plus a CNAME at Porkbun, not a `CNAME` file.
Merged branches are deleted by hand.

## Left out on purpose

PTR tracking, forecasts, Warcraft Logs beyond the per-raid medians and places, Archon's other lists
(Popularity, Barrow Deeps, tanks), Mobalytics' "by Progress" lists, PvP, and any refresh that
publishes letters without review, apart from the morning run's own (hard rule 11). Add one only when the maintainer asks. The community bug tracker
`ClassicWoWCommunity/forever-bugs` is a pointer for the Discord scan, not a source.

## Layout

```
data/     specs · sources · scales · reads/ · reviews/ · discord · hotfixes · creators · warcraftlogs ·
          log-places
src/      normalize (scores, bands) · changes (movement, trends) · grade-context · build (payload,
          policy, static table, sizes) · answers · template.html · render-spec-page · render-role-pages · render-raid-page ·
          spec-page-plan · spec-page-template.html · validate · apply-ratings · recover-read ·
          hotfixes + fetch-hotfixes · tuning-posts · creator-review · warcraftlogs · log-places · archon ·
          raid-benchmark · daily-status · daily-review · check-morning · merge-check · analytics ·
          indexnow · serve · assets/
test/     one file per module, plus ui and landing-ui (browsers) and workflows (job shapes)
docs/     project-record.md: the full history of these rules, never instructions
.claude/  skills/<name>/ with SKILL.md (the procedure) and log.md
AGENTS.md the entry point for Codex; it links here
dist/     generated, gitignored
```
