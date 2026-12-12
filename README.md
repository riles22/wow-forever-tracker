# Forever Spec Tracker

[![Deploy](https://github.com/riles22/wow-forever-tracker/actions/workflows/deploy.yml/badge.svg)](https://github.com/riles22/wow-forever-tracker/actions/workflows/deploy.yml)

Every PvE tier list for **World of Warcraft: Forever**, side by side, with one consensus
letter per spec. Compiled into a single self-contained HTML page.

**Live: https://forever.wowspectracker.com/**

Its sibling for retail WoW is the [Spec Tracker](https://wowspectracker.com/)
([repo](https://github.com/riles22/wow-class-tracker)). The two share a look and nothing
else: separate data, separate rules, separate deploys.

Made by **[riles22](https://github.com/riles22)**. A personal project. If you fork, share
or repost it, please keep the credit.

## What it shows

- **Each outlet's own letter** for every spec, and a **consensus**: the outlets' letters on
  one 0 to 100 scale, averaged, shown as the nearest half letter. Specs are ranked within
  their role, because that is how the outlets rank them.
- **How old each letter is.** Every list carries the date its letters last changed, by the
  outlet's own changelog, and the date it was last read. A list that does not say is shown
  as "not stated", never guessed.
- **What changed** between reads: every letter that moved, and each consensus score with it.
- **Hotfixes.** Blizzard's class hotfixes by day, each with a short summary in the
  tracker's own words and a link to Blizzard's post. A spec changed after a list was dated
  says so in its row.
- **Known bugs and expert notes** distilled from class Discords, naming only people a
  server itself marks as experts, and **creator takes** from a short approved list. These
  sit beside the letters and never change one.
- **Warcraft Logs medians**: for each DPS and healer spec, its median score in each raid
  from Warcraft Logs, with the parse count and the date it was read. A number beside the
  letters, never turned into one. Tanks have none, because Warcraft Logs ranks tanks on
  damage.
- **Starred specs and Compare**: star specs (kept in your browser) and put up to three
  side by side.
- **A page per spec** under `specs/`, plain HTML with no script: the consensus and each
  outlet's letter and dates, and a button that opens the spec in the tracker. The tracker
  itself also carries a plain table of every spec, so it reads with scripts off.

The page footer lists every outlet, each page read, and the lists that exist but are not
counted, with the reason.

Page visits are counted with [GoatCounter](https://www.goatcounter.com/), which sets no
cookies. `src/analytics.mjs` is the one place it is configured.

## Ground rules

- **Game data is read live, never recalled.** A letter is on the page because someone read
  it off the outlet's page on the date shown. What could not be read is left empty.
- **Only tier lists make letters.** Hotfixes, bugs, notes, creator takes and log numbers
  are display only.
- **The template holds no data.** Everything on the page comes from `data/`.

`CLAUDE.md` is the full operating manual: the data model, the refresh procedure and the
rules behind each lane.

## Run it

Node 22 or newer. No dependencies.

```sh
npm test            # validation, engine and build tests
npm run status      # saved read dates, list coverage and pending reviews
npm run validate    # data checks only
npm run build       # data/ + src/template.html -> dist/index.html and dist/specs/
npm run serve       # preview dist/
```

`dist/index.html` also opens straight from disk. The browser tests in `test/ui.test.mjs`
need Playwright, which is deliberately not a dependency, so `npm test` skips them without
it; `CLAUDE.md` says how to run them.

## How it publishes

A push to `main` runs `.github/workflows/deploy.yml`: test, build, deploy to GitHub Pages,
then read the live address back and fail unless it serves the page that run built, and
every spec page with it. One
workflow commits by itself, `.github/workflows/hotfixes.yml`, which reads Blizzard's
hotfix thread once a day and commits `data/hotfixes.json` and nothing else. Letters only
change when a refresh is reviewed and committed.

## Layout

```
data/      specs, sources, scales, hotfixes, Discord and creator lanes, reads/ (one file per refresh)
src/       build, validation, the apply step, the hotfix reader, template.html, the spec-page template
test/      node --test suites; ui.test.mjs runs the built page in a browser
dist/      generated, not committed
```

## Credits

The letters belong to the outlets that publish them; each is linked from the page footer.
World of Warcraft is a trademark of Blizzard Entertainment. This is an unofficial fan
project and is not affiliated with or endorsed by Blizzard or any outlet it reads.

## License

[MIT](LICENSE)
