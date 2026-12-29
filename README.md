# Forever Spec Tracker

[![Deploy](https://github.com/riles22/wow-forever-tracker/actions/workflows/deploy.yml/badge.svg)](https://github.com/riles22/wow-forever-tracker/actions/workflows/deploy.yml)

Compare PvE tier lists for **World of Warcraft: Forever**. See each outlet's
grade, the consensus and how a spec ranks in its role. The main tracker
works offline, with separate pages for each spec and role.

**[Open Forever Spec Tracker](https://forever.wowspectracker.com/)**

Jump to [DPS](https://forever.wowspectracker.com/#dps),
[tanks](https://forever.wowspectracker.com/#tank) or [healers](https://forever.wowspectracker.com/#healer).
Select two or three specs to compare them side by side.

[More WoW tools](https://github.com/riles22#world-of-warcraft)

Use the game switch to visit the [Retail tracker](https://wowspectracker.com/)
([repo](https://github.com/riles22/wow-class-tracker)). Spec pages link to
their Retail counterpart where available and to the matching role otherwise.
Each project maintains its own data, rules and deployments.

Made by **[riles22](https://github.com/riles22)**. A personal project. If you fork, share
or repost it, please keep the credit.

## What it shows

- **Each outlet's own letter** for every spec, and a **consensus**: the outlets' letters on
  one 0 to 100 scale, averaged, shown as the nearest half letter. Specs are ranked within
  their role, because that is how the outlets rank them.
- **How old each letter is.** Every list carries the date its letters last changed, by the
  outlet's own changelog, and the date it was last read. A list that does not say is shown
  as "not stated", never guessed.
- **Changes over time.** Compare recorded ratings and see which outlets moved.
  **Exclude pre-raid lists** removes lists whose last letter change predates
  raid unlock or whose changelog calls that change pre-raid. If the change date
  is unknown, a list stays in unless the whole page predates the unlock.
  History and shared links keep the published values.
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
- **Starred specs and Compare.** Keep favorites in your browser or share a
  comparison of two or three specs. The link restores the picks in order
  using current published data.
- **Spec and role pages** under `specs/` and `roles/` show the rankings and
  link to a close comparison in the same role when one is available.
  The pages and the tracker's main table are readable with scripts off.
- **How the pre-raid lists held up**, at `raids/pre-raid-lists.html`: every spec's
  grade before the raids opened against two and four weeks in. It shows how far the
  lists moved, not which one was right.

The page footer lists every outlet, each page read, and the main lists that are not counted,
with the reason.

Page visits are counted with [GoatCounter](https://www.goatcounter.com/), which sets no
cookies. `src/analytics.mjs` is the one place it is configured.

## Ground rules

- **Use verified readings.** If a page is unavailable, keep its last verified
  ratings and read date. A spec omitted from a page that was read has no
  vote from that page.
- **Only tier lists make letters.** Hotfixes, bugs, notes, creator takes and log numbers
  are display only.
- **The template holds no data.** Everything on the page comes from `data/`.

Start with the [daily checklist](CLAUDE.md#daily-checklist). The
[operating guide](CLAUDE.md) covers source rules, recovery and publication.

## Run it

Node 22 or newer. No dependencies.

```sh
npm test            # validation, engine and build tests
npm run status      # saved read dates, list coverage and pending reviews
npm run validate    # data checks only
npm run build       # generate the tracker and the static pages
npm run serve       # preview dist/
```

Open `dist/index.html` directly or use the preview server. Browser tests
in `test/ui.test.mjs` and `test/landing-ui.test.mjs` skip without Playwright.
See the [test instructions](CLAUDE.md#commands) to run them locally.

## How it publishes

The daily review proposes tier lists, Warcraft Logs and creator updates
in a pull request. The [morning check](.github/workflows/morning-review.yml)
distinguishes pending review from changes already on `main`. On an ordinary day,
as [`src/merge-check.mjs`](src/merge-check.mjs) defines it, the review may merge its
own pull request; anything else waits for the owner. Only the
[daily hotfix feed](.github/workflows/hotfixes.yml) commits straight to `main`,
and it can change only `data/hotfixes.json`.

A push to `main` runs [validation, tests and deployment](.github/workflows/deploy.yml).
The workflow compares the public homepage and every static page with
the build, then attempts IndexNow submission. [Browser checks](.github/workflows/ci.yml)
run independently in Chromium, Firefox and WebKit.

## Layout

```
data/      roster, sources, ratings, commentary, hotfixes, reads/ and reviews/
src/       validation, scoring, comparisons, page templates and build scripts
test/      Node tests and browser checks for the tracker and landing pages
dist/      generated, not committed
```

## Credits

The letters belong to the outlets that publish them; each is linked from the page footer.
World of Warcraft is a trademark of Blizzard Entertainment. This is an unofficial fan
project and is not affiliated with or endorsed by Blizzard or any outlet it reads.

## License

[MIT](LICENSE). The typefaces (Cinzel, Inter and JetBrains Mono) are under the SIL Open Font
License, with each license beside its font in `src/assets/fonts/`.
