# Project record: the full guide as it stood on 2026-12-15

> **History, not instructions.** The current rules are in [CLAUDE.md](../CLAUDE.md), which wins
> wherever the two differ. This is the guide before it was shortened, with personal names and
> local setup details redacted. It keeps the reasons, measurements, ideas and dated decisions behind
> the rules. Search it by heading. Paths in it are relative to the repository root. Add a dated
> entry under "Added since" when a rule changes; leave the rest as written.

## Added since

- **2026-12-29** Public bylines and logs record who reviewed the sources and how, without
  personal names, device identifiers, local file paths or local task names. This also applies
  to the archive. Review requirements and source records are unchanged.

- **2026-12-15: the guide was shortened and this record made** (owner decision, "All three").
  `CLAUDE.md` had reached 69 KB and loads in every session. The rules stayed and the history moved
  here. The same decision put code, test, workflow and docs changes behind a pull request the maintainer
  approves, whichever agent wrote them, and gave Codex an `AGENTS.md`. The hotfix Action and the
  morning run's own pull request were left as they were.
- **2026-12-15: which lists count as pre-raid** (owner decision, "Drop both"). Wowhead's DPS
  changelog calls its December 9 update pre-raid, and Mobalytics' tank page was last updated on
  December 7. Both had read as after the unlock or unstated, so "Exclude outdated lists" kept them.
- **2026-12-16: the morning run moved earlier** (owner decision). It can now
  overlap the Retail tracker's own morning run, which uses the same browser. The two overlapped on
  December 12 and no page failed because of it.
- **2026-12-15: workflow-tool updates and code scanning** (owner decision, "Turn on both"): at most
  one Dependabot pull request a week, and GitHub's own code scanning.
- **2026-12-16: the class Discords are read every morning** (owner decision: "we should add it to
  this run and just do it each morning"). Until then the scan was manual and the morning run was
  told to leave Discord alone. The safety rules did not change: read only, in the approved
  signed-in Brave session, with the search-box focus check before any typing. The check now throws, which stops a
  browser batch before the typing step (tested that day). The maintainer accepted the account-flag risk on
  2026-12-06 for scans started by hand; a daily scan is more frequent, so it makes one pass with no
  retries and stops at any account warning.
- **2026-12-16: Shaman Classic and Mage Classic joined the scan.** The maintainer picked the Forever roles
  that open their channels. Owner decision, "Count both": Shaman Trainer and Author
  (Sim/Sheet/Guide) are expert marks on Shaman Classic. Mage Classic counts no role yet: its guide
  writer there holds only Moderator and self-assigned roles, and Archmage (Valuable Contributor)
  is undecided.
- **2026-12-17: the first run at the new time left gaps, and the skills were changed** (owner request: "lets
  fix the gaps so that doesnt happen again"). Blizzard's Dec 16 post was up, but the hotfix Action
  had not run; it added the day four minutes after the pull request opened. The run could not add it
  itself, because the same day on both sides is a merge conflict, so it now starts the Action and
  waits. Moving the Action's own time was not enough: GitHub had started it 15 to 21 hours late.
  In the Discord scan, two servers were missed because a banner closed and moved the search box, one
  because its results were still loading, and two were left half read. The box is now clicked by its
  element reference, both waits watch the page, and one second try is allowed when nothing was typed.
  All of that was tried on five servers the same day. The rule against working around the content
  filter did not change.
- **2026-12-19: the morning run may merge an ordinary day by itself** (owner request: "can we have
  these merge automatically going forward?"). Until then every morning waited for the maintainer's merge, and
  auto-merge was ruled out. The conditions are a script with tests, not the run's judgement, because a
  merge publishes the site with nobody watching. Replayed on the eight morning pull requests before
  it, the check would have merged #23, #33, #40 and #41 and held #24, #28, #36 and #38: #38 for nine
  letters and a list held back, the others for a Discord scan that was partial or not yet daily. The
  limit of five letters is the number that already made a page stand out in the pull request. A video
  that will not download does not hold a morning, because the next run picks it up. A pull request left
  for the maintainer is never merged by a later run, so a hold cannot lapse overnight. GitHub's own auto-merge
  stays off: it looks at the jobs only, never at what the data says.
- **2026-12-19** The filter now says “Exclude pre-raid lists” because the raid unlock determines
  which lists it removes. A filtered grade can come from just one source, so the grid names that
  outlet. Phones show the check date and pre-raid count together. Shared summaries and previews
  identify the published snapshot even when copied from a filtered view. Scoring is unchanged.
- **2026-12-20** Compare asks which pick to replace at three because adding a fourth silently
  removed the oldest pick. The tracker uses the static pages' Retail destinations and links
  straight to outlet grades. History dates and average changes distinguish the full span from
  a single update and explain why the point change can differ from the two displayed scores.
- **2026-12-21: the audit's fixes** (owner: "go ahead and do everything you suggest and recommend").
  Fourteen made-up bad mornings had all come back `CLEAR` from the merge check, one of them five
  letters dropped from S to D.
  - **The merge check also holds what looks wrong, whatever its size**: a letter that moves two steps,
    appears or vanishes; a page that moved under an old date or went back in time; published words
    edited in place; a take from a video nobody recorded reading; a log number that leaps. It fetches
    `main` first, because a stale copy had answered `CLEAR` for a branch that was behind. Replayed on
    the mornings of December 13 to 21, the new rules add one hold, December 19: Icy Veins moved Holy
    Paladin from C to F, which was real. Letters moved on eight of those nine mornings, so holding
    every moved letter was offered and not picked. Still not caught: up to five one-step misreads on a
    page whose date did move, and a new summary or take that says the wrong thing. Archon's date runs
    a day behind its rebuild, so the date rule leaves it out.
  - **Raid comparison days are read the evening before**, because each UTC day starts at 4 pm Pacific.
    One morning run used only the second half of the window, one page was dropped on
    December 18, and December 9 has no read at all. `npm run status` counts the lists down on
    the day, and the monitor also runs at 16:17 UTC on both days, seven and a half hours before the
    window closes.
  - **D and F count 0 at every outlet**, before Mobalytics or Archon has used either. A new bottom
    row on a comparison day would otherwise have dropped the page and left the day ungraded.
  - **Wowhead's tank list is no longer pre-raid** (`raidReviewed`, 2026-12-20). Its changelog says that
    day that it went over the list after the raids opened and kept the letters.
  - **A line above the ranking says what a grade is** and names the outlets behind that role. It cost
    one line on a phone. The drawer now says "C+ if any one of A, B or C is left out", because
    "C+ without A, B or C" read as leaving out all three.
  - **A hotfix day Blizzard withdraws is named** by the feed job, which had kept it on the page and
    reported no change. It still deletes nothing: a person decides.
  - **Read notes are held to 320 characters**, since a page's text could have reached the public repo
    through them.
  - Left alone: GitHub does not require its checks before a merge (the hotfix job pushes straight to
    `main` and would need an exception), and old merged branches.
- **2026-12-21: the typefaces are served from this site** (owner decision, "Download them"). Google's
  stylesheet held up the first paint of the static pages, and its fonts then re-wrapped their text.
  Measured with Chromium on a throttled phone, six pages: layout shift 0.066 to 0.257 before, 0.000
  on all after. The files are Google's own latin subsets, unchanged, one variable file per family,
  106 KB in all, each with its Open Font License. Static pages preload them and use
  `font-display: optional`: a font that is not ready at once is skipped for that view, which Safari
  and Firefox do more often than Chrome. `fallback` was tried instead: a throttled phone got blank
  text first and then a jump of 0.271 on the Fury page. The tracker
  keeps `swap` and has no preload: preloading made its first paint later in the same test, and Safari
  refuses preloaded fonts in a page opened from disk. The policy no longer names any Google host.
- **2026-12-22: a morning may merge when CodeQL never started** (owner decision, "Merge, change
  rule"). The merge step asked for CodeQL to pass, and that morning's pull request (#52) was left open
  only because it never ran. GitHub had scanned #44 to #48 and then none of #49 to #52, while still
  scanning every push to `main`. The Retail repo had the same gap: three of the pull requests opened that
  night got no scan, and the two that were pushed to again got one after the push. The cause was not
  found. The scan reads code, and the merge check refuses any file but the run's data and its three
  logs, so a cleared morning has none. A scan that starts still has to pass. On #51, a workflow
  change, GitHub reported `neutral` with no run behind it, so `neutral` holds. Pushing a second
  commit to start the scan was not chosen: it had worked twice, on the other repo, for no known reason.
- **2026-12-23: the browser tests may take 30 minutes, and the morning run waits as long** (owner
  decisions, "Raise the limit" and "Raise the morning run's wait to 30 minutes too"; both were 15).
  Each job first downloads its browser's system packages from Ubuntu's server. That usually takes
  under a minute, but on slow days it filled the whole limit: three jobs were cut off between
  December 16 and 22 with nothing wrong in them, and a fourth passed with 16 seconds to spare. With
  only the limit raised, a slow day would still have left an ordinary morning open for the maintainer. The
  wait covers the four jobs, a Codex review and CodeQL together. A test keeps it equal to the limit.
  A very slow day can outlast both (one job was on course for 35 minutes); running it again is the
  answer.
- **2026-12-23: Back, dates, headings and link sizes** (that day's outside audit; the maintainer asked for its
  findings to be checked and fixed).
  - *Back.* A browser usually keeps the left page alive and needs no help (seen in Chrome and Edge). When
    it builds the page again, only the picks and the pre-raid filter came back: in a test with that
    cache off, 7 of 10 ways of leaving lost the search, grouping, sort, open rows or folds. The whole
    view is now saved on the history entry, at once when a link is followed and 0.4 seconds after any
    other change (Safari refuses more than 100 such writes in 30 seconds). It is not put in the
    address, so the rule about shared links stands. Every fold has an `id` for this. A returning
    reader is not taken to the spec their old address named.
  - *What changed.* Closed, it said "9 grades" under a line that said the lists were checked on
    December 23, while the changes were from December 19 to 20. It now gives those dates. On a phone
    the name sits above its date, because the dated line pushed Hotfixes onto a second row (88px
    instead of 44px, up to 412px wide).
  - *Headings and links.* Trends, How to read it, What changed and Hotfixes were bold text, so the page
    went from its title to a third-level heading. The 24 changes on file named specs without a link.
  - *Link sizes.* At 320px with a mouse, axe flagged 205 links under 24px on 27 of the 31 spec and role
    pages; only touch screens had the larger ones. Now none, and those pages are 124px taller on
    average. In a table the extra height comes out of the cell's padding: aligning on the text's
    baseline was tried and put a rank beside the second line of a two-line name. The raid table's
    parses column is wider on a phone, where "279,130" had split over two lines on 16 pages.
  - *Counts on the role pages* (at the maintainer's request, that afternoon). The raid tables on the DPS and healer
    pages had the same fault: 23 counts at 320 and 330px. The first fix missed them because its test
    read the spec pages only. A look by hand can miss them too: they break in the site's own fonts and
    in wide ones, not in the fallback used in testing, and a visit shows either. Below 375px the Log rank
    column now gives the counts its spare room. From 375px they fit already, so nothing changed there
    and that heading keeps its one line. The test forces the site's fonts and wide ones on all 31 pages.
  - *A score that moved inside its grade* (the audit's second look, that evening). The arrow beside a
    consensus grade marks its score, and its label named only the letter, so a screen reader heard
    "B+ up from B+" for Shadow Priest and "B+ down from B+" for Demonology Warlock. How to read it
    also said an arrow marks a letter. The label now reads "unchanged, score up from 57 to 63 on Dec
    20", and the notes show the same scores and date. When both scores round to one number, they give
    the average's own change. Rows drop their notes from 860 to 1099px, so a row like this keeps them:
    nothing else there says what its arrow means.
  - *The keyboard after Back* (the same look). A rebuilt page put the keyboard at its top, or on Close
    in a comparison. It now goes to the link the reader left by, scrolled clear of a comparison's
    pinned column, and with its outline only if it had one. That link is saved as its address and its
    place among the links that share it, because What changed names a spec once for each list that
    moved it. In Playwright's three browsers the seven places tried, by keyboard and by mouse, went
    from 0 of 42 to 42 of 42. Chrome and Edge usually keep the page, and needed no help.
- **2026-12-24: the class Discords are read on Wednesdays and Saturdays, and our notes are compared
  with edited posts** (owner decision, "Build it", after asking whether the daily run could be better).
  - *Why.* Every full scan from December 17 to 24 landed nothing, nine in a row, and the scan was the
    longest part of the run: 6 to 9 of the 13 minutes before each of the last three pull requests, and
    39 to 55% of the free space in its session. On those three mornings the session filled up and was
    summarised just before it wrote the pull request, which had not happened before. No mistake was
    traced to it.
  - *What it costs.* A note or a bug can reach the page up to four days late. Nothing is skipped,
    because each scan reads back to the last one, and open bugs are still compared with Blizzard's
    posts every morning.
  - *The days* split the week as evenly as two mornings can, and are set in `src/daily-review.mjs`.
    `npm run status` says whether a scan is due, so the run never works out a weekday. One that was
    missed or left half read stays due the next morning.
  - *The merge check* wanted a scan from the same day, so a morning without one could never have
    merged itself. It now wants one when it is due. On any other day it wants the date unmoved: a date
    moved without a scan would hide the days in between from the next one.
  - *The notes.* On December 21 the morning scan saw that the Balance guide had been edited and passed
    it over, because the edit gave no new view of the spec. That evening's audit replaced our note from
    the same post. Open bugs were looked at again on every scan, and notes never were.
  - *The trap in it.* The day after, an October Shadow pin was edited in the channel our newer December
    15 note came from. So a run first makes sure it has the post the note came from, and an older post
    never replaces a newer note.
- **2026-12-25: that day's audit** (owner: "go ahead and fix/implement everything and for the decisions
  go with your picks").
  - *Two Blizzard posts on one day.* On a made-up day with two posts, a spec's open row showed the other
    post's note, the Hotfixes line named only one post's classes, and the line about unchecked days read
    "Dec 24 to Dec 24". No day on file has two, but Blizzard expects more class changes in January. The
    note now comes from the post that changed the spec.
  - *Words no test read.* Eleven wrong edits, made at once to text readers see, passed every test. One
    made-up page and a line or two in seven tests now catch all eleven. Three tests could also have
    stopped an ordinary morning on correct data: two leaned on Survival Hunter's real letters, and one
    broke when a letter moved and no average did, as between D and F.
  - *The footer's words about the lists.* They carried notes to ourselves ("owner decision", "v1"), said
    wow.gg's list could not be found and gave Wowhead a line it no longer prints. A test now keeps such
    notes out. wow.gg's page does exist (the line "no Forever list found" further down was true when
    written): its letters come from average damage and healing in Warcraft Logs, which Archon's lists
    already use, and it ranks tanks by damage. Maxroll's damage list ranks classes and rests on level 30
    beta play. MythicSim and Swing Timer rank simulated fights. Also looked at and left out, but not
    named in the footer: SeeMeta, Kami Labs and wowtbc.gg (built from raid logs, so each would be a
    second log vote beside Archon), MeinMMO (beta and simulations), PC Games (German press, dated before
    the raids, but it means to come back to it), WoW Forever Tier List (one author, not reviewed since
    December 8), RankedBoost (talent trees and player votes) and forevermeta.gg (an average of other
    sites' lists and videos). The next look is January 25.
  - *Who runs the site* (owner decision). Both footers now name riles22 and say that an AI assistant
    reads the lists and writes the summaries. They do not say the maintainer checks everything, because an
    ordinary morning merges by itself (hard rule 11).
  - *Swing Timer's tank comparison* (owner decision). One link on the tank page, no numbers. All three
    outlets tie the two Protection specs, and it is the only free page found that compares how tanks
    survive. MythicSim gives the same order but other sizes, so neither's figures are printed.
  - *What the five sites say about automated reading*, read in the browser that day. Icy Veins: nothing
    against it in its terms (August 27, 2026) or robots file. Mobalytics: its terms (July 23, 2026)
    allow its own tools and ordinary web browsers, and bar crawlers, data mining and use for AI
    training; its robots file allows the pages read here. Wowhead: its owner's terms (May 14, 2025) draw
    the same line; its robots file shuts out a list of AI crawlers by name, Claude's among them, and
    allows the guides to other visitors. Warcraft Logs and Archon belong to one company. Their robots
    files allow the pages read here, and neither site links any terms of use, but the company's API
    terms (April 28, 2025) say its sites' data may be gathered only through its API. Both trackers go on
    using Warcraft Logs and Archon as they do now (owner decision the same evening). The project's own
    rule stands: stop if a site objects, and never get around a verification page. That decision did not
    cover Wowhead or Mobalytics.
  - *The answer first.* The word "best" was on none of the home and role pages, and no page said on what
    day its leader led. The home page now opens with the best-rated spec of each role and the day, each
    role page with a sentence that names the lists behind it, and their titles and search descriptions
    say the same. The wording was tried on all 18 past reads: ties, a list that leaves the leader out,
    one list only, lists read on different days, and no grades. The longest description was 157 of 160
    characters. Titles name no spec, because a search engine keeps its copy for weeks. The line hides
    while "Exclude pre-raid lists" is on.
  - *Dates and ties on the spec pages.* Their search descriptions gave a grade and a rank with no date.
    They now end with the days that role's own lists were read; a site-wide date had been taken out on
    December 12 because it was not true of every list. The year comes once, or a late list over New Year
    would pass 160 characters. 19 of 28 specs share a rank and no page said so.
  - *What the logs feed.* The role pages said "Logs do not affect grades". The medians never do, but
    Archon's list is built from the same Hyjal Summit logs. The number of grades that would change
    without Archon (8 of 25) is not printed: leaving out Wowhead changes 10, so it shows nothing
    special. DPS neighbours less than a point apart swapped places by the next reading in 41 of 189
    cases from December 18 to 25, and those further apart never did in that time, so the DPS page says
    that once instead of marking ranges.
  - *Plainer words.* "No letter-change date from", "is the nearest whole score in the", "Removing any
    one list keeps" and "label read" each needed a second reading. 17 of 28 averages sit exactly
    half-way between two grades since Archon became the fourth list, and all round up, so the page says
    so. "AVG" for "CONS" was not chosen. A phone card now says "Grade", the word the page explains just
    above the cards.
  - *Newer pre-raid lists* (owner decision). Wowhead and Icy Veins changed their DPS lists on December 9
    and 8, after the reading the comparison starts from. The start stays, because it was set before any
    result was known and both readings need the same one. One computed sentence says what those lists
    would have matched: Wowhead 19 of 28 and Icy Veins 8. Counting Wowhead's healer change of December
    10 would give 20, but Wowhead itself dates that one after the raids. Moving the start to December 10
    would have left Blizzard's December 7 and 8 changes out.
  - *Found and shared.* The site's name is marked up on the home page, because a search engine shows the
    parent domain's name for a subdomain without it. A "last changed" date is not marked up: check dates
    move daily and nothing else may have. Every page links the pre-raid page, which only the home page
    did. The share card no longer says "Every WoW: Forever tier list", which was never true. A wrong
    address shows a small page of links instead of GitHub's own.
  - *Which raid logs a take counts.* Thirteen of Good Game Azeroth's 15 live takes named a raid-log
    placing, and six clashed with the page's own Warcraft Logs table: a take called Fury third, and the
    table had it 10th, 9th and 12th. Their source ranks each spec's best 100 logs per boss, the table is
    the median of every log, and both are right. The six takes now name their measure. The creator's
    credit line names it beside the other seven, so those were left alone. The Arcane take had also
    given a five-target sim's result to the raid logs. The creator skill now asks every number to name
    its measure, and a stat total to say how much of it comes from gear: a first draft on Affliction
    gave 13% hit without saying that 5 of those points come from a talent.
  - *Credit lines.* DoubleZug's said no outlet stood behind it, and Crix Forever's that its Mobalytics
    guides were unconfirmed. Both write class guides on Mobalytics, one of the four outlets, and the
    lines now say so. Perfect Gaming Weather and Good Game Azeroth, who hold 35 of the 64 live takes,
    use the same simulator, MythicSim. Both lines name it, because two takes that agree there are one
    check and not two. MadSkillzzTV's line told readers it was "added at the owner's request". A test
    now keeps the owner out of these lines.
  - *What makes a take* (owner decision). A video with no view of a spec's standing used to give none,
    and that was read two ways: a video comparing Druid builds gave two takes, and one comparing Priest
    builds the next day gave none. A take now has to tell a player something the letters and the log
    table do not, such as the fights a spec suits, the build or gear that matters most, or what a change
    did. A placing alone is not a take. The skill's two places say the same thing, and a test holds them
    together. The rule counts from this day: the takes already live were not judged again. Two videos
    filed as `none` were read again and gave one take each, on Affliction Warlock's raid gear and on
    Shadow Priest's builds.
  - *Takes behind their own source.* Perfect Gaming Weather published a new list on December 21. Three
    live takes still quoted the one from December 8: Shadow stood at 17 in a take and at 13 in the new
    list. A fourth called Beast Mastery level with Marksmanship, and the new list has it three points
    behind. Beast Mastery, Affliction and Destruction have new takes from that list. Shadow's comes from
    the December 18 video on its builds instead: a creator has one live take per spec, the builds help a
    player more, and the video states no placing, so the take claims none. Riyani's eight takes cited
    two Wowhead pages that had been updated on December 20. Each has a new take of that date, two of
    them reworded. The skill now says when to look: when a creator publishes a list again, and when the
    date of a cited page moves. The merge check always leaves a take from a written page to the maintainer, so
    such a morning waits.
  - *Words from the captions.* 112 takes, 48 of them live, were compared with the saved captions of the
    videos they cite. The live take on Arcane Mage shared nine words in a row with its video, and a
    replaced one on Combat Rogue eight. Both were reworded, and none now shares more than seven. No test
    holds this, because captions never enter the repo and there is nothing there to compare with.
  - *Who is watched* (owner decision). Farmerfarms is off the list: no take, no video read, and nothing
    uploaded since November 9. Jurdi (Protection Paladin only) and Sqwurrelly (all three Rogue specs)
    are on it. The Rogue server marks no experts, and most Rogue takes rested on one simulator that
    Sqwurrelly does not use. Three others were looked at and left out: a healer whose verdict came from
    dungeons and battlegrounds, a Warrior writer whose guides were older than the December 15 tuning,
    and a Priest writer whose pages the checks do not allow yet. The new channels' first read was tried
    twice that evening. No YouTube feed could be read either time, so nothing was fetched, and the
    morning runs take the backlog, 12 videos at a time.
  - *Old commentary called current.* `npm run status` counted any take, however old, and printed 20/20,
    3/3 and 5/5 while seven specs had nothing written since the raids and their own last tuning. It now
    counts takes and notes newer than both and names the specs without one. Two were left that evening,
    Arcane and Fire Mage, both tuned on December 22. One written the same day as a tuning does not
    count, because nothing says which came first.
  - *Tuning dates in takes and notes.* Blizzard announced one set of changes on December 4 and made most
    of it live on December 7, and its posts go up after midnight UTC, so takes gave the same change up
    to three dates. Six takes and one expert note now use the dates of the hotfix list. A note on Feral
    tanks had a talent's name wrong.
  - *The community bug tracker* (owner decision). `ClassicWoWCommunity/forever-bugs` is now a pointer
    for the Discord scan: when an issue there was updated since the last scan, the scan reads the bug's
    own server again. It settles nothing by itself, because the people who answer there are not known to
    be Blizzard. The scheduled scan does not open a bug thread with no new activity, so that rule now
    names this exception. Four of our five open bugs are on the tracker, and its two Lone Wolf issues
    suggest that our text is out of date. Both were last updated before the last scan, so the skill asks
    once for a look at that thread by name.
  - *Spec pages: what stands now comes first.* The history was the first section on all 28 pages, and
    139 of its 140 rows said "No grade change". On a phone the letters started about 2,160px down and
    now start near 830. The raid logs come before the history, because the history repeats the last
    moves the letters table already gives. Counting only checks that changed the score left Feral Druid
    (DPS) with nothing, so a row is a check where a list changed its letter or joined.
  - *The last buff or nerf.* 11 of 28 pages showed only bug fixes: Arms and Fury did not mention their
    December 15 buff. Eight expert notes in the tracker were older than the spec's last change and did
    not say so. A change on the same day never counts as later, because a day proves no order within
    itself.
  - *More takes on the spec pages* (owner decision). Until now a page printed one take and one note.
    Printing every take would have added 17 opinions from before the raids, so those stay in the
    tracker.
  - *Raid-log places.* "How does it do in raids" was the commonest question in the forum threads read.
    One line near the top of a page and a Compare row answer it. "Worse than its grade" was not written:
    the gap moves from day to day, and in Hyjal Summit it is close to nothing, because Archon's vote is
    built from those logs. The role pages opened Onyxia, which has about a seventh of Hyjal Summit's
    parses.
  - *Role pages.* Five DPS rows fitted a desktop screen and now eleven do. The first trial cut names off
    in the site's own fonts below 768px, so rows may still wrap. The recent changes looked at five
    checks only, so the tank and healer pages said nothing had moved five days after three specs had.
  - *Two small ones.* A tap on BUG on a phone scrolled to the heading and left the report itself below
    the screen for six of eight specs. In high contrast the pre-raid page's dots vanished into the
    background.
  - *The first screen of a phone.* Three rows of controls took 162px and the first spec started 540px
    down. Grouping, sort and Starred now wait behind one Filters button, as on Retail, which leaves one
    row of 61px. The number of specs in view is still read out, and each heading prints its own. The
    three news lines cannot share a row: they need 446px, and a 375px phone has 343.
  - *Searching on a phone.* The results sat behind the keyboard. They now come right under the controls.
    Scrolling to the first result was tried and does not work, because the browser pulls the box back
    into view at every key. Hiding the controls as well moved the reader's place after Back.
  - *A page that holds still.* On a slow phone the search box and the filter bar arrived with the script
    and pushed the page down by 100 to 200px. They now keep their own room. Fixed heights were wrong
    between 560 and 1019px, so nothing is written down. The test allows 12px, because the pre-raid
    switch can make the bar 10px taller on the days it shows. It also tries a day with one list unread,
    when the status text is longer: at 164px that column took a second line and moved the page 14px, so
    it fits its text.
  - *The one grade that moved.* The closed What changed line said "1 grade" and now names it. The
    longest names need a 375px screen beside Hotfixes, so a narrower one still gets the count.
  - *Smaller ones.* Eleven more words players type ("destro", "hpal", "rsham"). "Shammy" is left out: it
    holds "mm", which finds Marksmanship. A search that only the role or Starred is hiding now offers
    "Search all specs" and keeps the words. "Letters held" reads "letters kept", like the page it links.
    The Notes column was 72 to 143px wide between 1020 and 1099px and wrapped three to five names, for
    23 empty cells of 28. Moving the counts into that column was not chosen: it changes the look and
    shortens nothing.
  - *When the site's font arrives.* On a slow first visit the page shows in the reader's own font until
    Inter is there. Three lines this day's changes added or made longer then took one more line, and
    every spec dropped 18px on a 375px phone and 36px on a 768px tablet. The lines now keep that room at
    the widths where it happens, which costs nothing there, and between 760 and 859px the news line
    counts a moved grade instead of naming it. With Segoe UI and with Arial standing in, the first row
    now keeps its place at every width tried. The last of those widths, 402px, is an iPhone 16 Pro's:
    only Safari's engine wraps the date line there, so the other two give it a line it does not need. A
    link to one role can still move a line between 364 and 392px, as it did before. Loading the
    tracker's fonts as `optional`, like the static pages, would end every such move, but a first visit
    would then show system fonts throughout, so that is left to the maintainer.
  - *A fold that hid itself.* On a phone with a word in the search box, closing How to read it took away
    the line it stood on, and the keyboard's place with it. The ? button takes the focus now.
  - *Letters drawn wider.* GitHub's own machine rounds each letter up to a whole pixel. The date under a
    list's name then took a second line, and the taller heading covered 7px of an opened row. The date
    may now use the gap beside it, an opened row leaves room for a taller heading, and the status column
    fits its text. A test draws the date wider on purpose.
  - *Edits no test caught.* A reviewer broke this day's code on purpose, one small edit at a time, and
    22 of those edits passed every test: a tie read as a rank, one late list dating every role, a letter
    named for the wrong list. Each now has a test that fails on it. One new test also hung on the news:
    it counted the rows that fit on a role page, and each split spec adds a line, so a morning with
    three more splits would have failed it. It counts without those lines now.
  - *Whose days a description gives.* A spec's search description counted the lists that rate it and
    then gave the days of every list of its role. It gives only theirs now. An outlet put on file before
    its first read counted as one more list and took the read date off every page of its roles; it
    counts nowhere until somebody reads it.
  - *Legal days that failed a test.* Fourteen made-up later days were run through the suite. A spec with
    no parses in one raid failed ten tests of the merge check, and a spec that every list drops failed
    one of the build's. So did a morning on which no list of one role could be read, which had been so
    for some time: two size tests copy the newest read and expected every role in it. Each would have
    stopped the site from publishing with nothing wrong in the data.
  - *What followed a buff or nerf.* The log medians cover two weeks and each read replaced the last, so
    no page could say whether a change by Blizzard showed up in the logs. A spec's own page now has one
    line under its log table. While part of the 14 days is from before the spec's newest buff, nerf or
    mixed change, the line says how much (eight pages on December 25). Once none of it is, the line
    gives the spec's places before and after, with both read dates, and says that this does not prove
    the change did it.
  - *Places on file, never scores* (owner decision). `data/log-places.json` holds one line a day: every
    DPS and healer spec's place in its role, raid by raid. It was filled in from git for all 16 days
    since the first read, December 10, and each of the 1,200 places was checked against the scores git
    still holds. `node src/log-places.mjs` files a new read, validation refuses a read without its
    places, and the merge check lets a morning file only its own day. The tracker page carries none of
    it and came out byte for byte the same.
  - *Which two reads are compared.* Reads and changes are filed by the day, so the first read that is
    all from after a change is the one 14 days later: December 28 for Frost Mage's nerf of December 14,
    December 29 for the changes of the 15th, January 5 for those of the 22nd. The line keeps that first
    read for good. Comparing with the latest read instead was not chosen: the table above already shows
    today's place, and other specs' later tuning would keep moving the answer. Changes and reads up to
    the day the raids opened do not count.
  - *Two changes close together.* For a spec buffed on December 15 and nerfed on December 22, the read
    of December 22 is part before and part after the buff. The line goes back to the last read from
    before both and names both changes. With changes 14 days or more apart, and a read between them that
    is clean of the first, it names only the newest.
  - *A post nobody has read yet.* The hotfix job files a post's classes hours before anyone reads it,
    and the first version of the line called every spec of those classes changed. Tried on the seven
    thread days since the raids opened, it would have said so on 33 pages, and our own later reading
    found no tuning for 27 of them. The line now leaves such a post out, and compares nothing across it.
  - *What the line cannot show.* The raids opened on December 9, so the places from before the changes
    of December 14 and 15 rest on five or six days of raiding, against two full weeks after. Blizzard
    also eased the raids in those days, and Feral DPS, which nobody had tuned, rose from 18th to 8th in
    Barrow Deeps between December 15 and 25. That is why the line never says a change worked.
  - *Mornings that look wrong.* Nineteen made-up bad mornings, one fault each on top of the real
    December 25 run, all came back `CLEAR` with clean validation. Validation now refuses six: text under
    a field name no list holds (in the Discord, creator, Warcraft Logs and reads files), more than 500
    characters saying who read the pages, and a take dated apart from its video. The merge check holds
    eight: log scores all too high or off both ways, changelog dates that move with no letter, a new bug
    or expert note without a finished scan, a run log cut short, a commit under a private address, and a
    file committed and then taken out. Five still pass: yesterday's log table under today's date, a
    wrong page date with no letter behind it (one page or all of them), videos filed as read that nobody
    opened, and five letters one step off.
  - *Tried and not chosen.* Holding a repeated log table, or three lists re-dated with no letter moved:
    both have happened on real reads. Holding more videos than were queued would guard almost nothing. A
    limit of 200 characters on `readBy` would have refused the January 6 backup read, because a day read
    in two parts joins both texts: December's evening and an ordinary morning would make 233.
  - *The log limit is 3 points.* Between two reads the 75 scores never moved more than 1.4 points on
    average, and the page's default view would be about 6 too high. It is the average size of the moves,
    because errors both ways cancel out: 40 scores off by 9 points either way are 4.9 by size and near
    zero without it. One page of the six read 11% too high moves that average by only 0.5 to 1.8 points,
    so each raid and role is also held above 5. None of the 15 real pairs of reads one after another
    passes that. Over a gap of three to five days one healer page has moved 5.0 to 5.4, so the morning
    after such a gap may wait for the maintainer.
  - *What the new rules cost.* Replayed on the 18 morning merges that can be compared, they add no hold
    and take none away, and none of the 54 past versions of the data files is newly refused. A real
    rebase of the log scores, or a changelog that catches up a day after its letters, would hold one
    morning. A new data field needs its line in `validate.mjs` first.
  - *Asked before the push.* The check ran only once the branch was public, and no code looked at a
    commit's address. The run now asks once before it pushes as well: the check needs a commit, never a
    pushed branch. It reads every commit on the branch, because a file that a second commit takes out is
    still published. It names the commit and never the address, because its reasons go in a public pull
    request.
  - *One checkout for the scheduled runs.* One stray file, or another branch checked out, stops the morning
    run at its first check, and neither agent's guide said so. On December 9 the run ended that way
    after 18 seconds. Both guides now ask for a worktree; the folder named is Claude Code's, and Codex
    keeps its own outside the repo. `.claude/worktrees/` is in `.gitignore` because only a local
    exclude file kept a worktree there from counting as a stray file.
  - *The daily check starts at 16:37 UTC, not 20:37.* GitHub starts it hours late: eight of the twelve
    checks since December 14 began after their UTC day had ended. With the delays of December 16 to 24,
    17:37 would have been in time on eight days of nine and 16:37 on all nine. If GitHub is ever on time
    after a late morning, the check reports a read that is still coming: the pull requests of December
    12 and 20 opened after 16:37.
  - *Page text cut at 1,000 characters.* The browser tool cuts any single string there and marks the
    cut. The Icy Veins DPS list was cut on three reads from December 22 to 25, which cost a second page
    load. Nothing wrong was saved, because validation refuses a missing row. The scripts now return an
    object or a list, and a test runs all five on made-up pages. A long list is cut as well: tried on
    the live page, the first new Icy Veins script handed back the article's lines too, and 98 of 157
    arrived. The tier list was whole in them, and the script now stops where that list ends. Mobalytics,
    Archon and Warcraft Logs, one page of each, answered whole.
  - *Node 26 on GitHub.* Support for Node 22 ends on April 30, 2027. Node 24 was not chosen: it ends a
    year before 26 does (April 30, 2029) and gets only maintenance fixes already. Node 22 is still supported,
    so code has to work on both, and a test keeps every job on one version. Node 26 also speaks HTTP/2
    wherever a server offers it, and a dropped request then carries another name. On a local server the
    hotfix feed gave up at the first one, where it tries again over HTTP/1.1, so it now knows both
    names.
  - *Two habits of the run.* A local path guard refused at least one shell call in 15 of the 16 runs
    from December 11 to 24, so the skill now says to write a script to a file first. On December 25 the
    run spent 110 and 54 seconds after the deploy check, mostly waiting for the tests on `main`. It now
    stops when `verify` ends.
- **2026-12-26: two Paladin roles mark an expert** (owner decision, "Count both"): Retribution Advisor
  and Holy Advisor on Paladin Forever and Classic. Since 2026-12-07 that server had counted no role,
  because its pinned theorycraft was by staff. The morning scan saw the role on a pin's author. The
  server's role menu does not offer it, and its staff's posts from 2024 show it being given for guide work,
  with leave to pin and to post guides. The roles are older than Forever, so only a holder's writing about
  Forever counts. Protection Advisor stays undecided: no holder was seen. No note came with the decision.
  The merge check already leaves a morning that adds a named expert for the maintainer, so the first Paladin
  name waits for a yes.
- **2026-12-27: the footer ends like Retail's** (owner request: "can we do something similar for the
  forever page?"). The two grey paragraphs became a centred block of short lines, in Retail's order and
  words where they fit. Two things stay that Retail does not have: the line about the AI assistant (owner
  decision 2026-12-25), and "or any outlet listed" beside Blizzard. The year is the licence's. On the tracker
  the block is now the last thing in the page, after the "Spec pages" list, and is written in the template
  instead of drawn by the script, so a reader without scripts gets the notice too. It waits behind the page-start
  hold with that list. "Each outlet's letters are its own" moved up to "Sources and dates"; the static pages
  already said it in the line above.
- **2026-12-28: places on a tier list, and translated captions** (owner decision, "Open the PR", after a
  look at what the Retail tracker had changed that week).
  - *A place is said or shown, never worked out.* On Retail, six of the 40 places on one creator's list
    had been worked out wrongly from the captions: creators drag icons without naming every tier. Here, 23
    live takes state a place, a letter or a score. Twenty were compared with their captions that day, and
    all twenty are said aloud or written in the video's description. Not compared: two of December 7,
    whose captions are no longer on disk, and one opinion of December 17. So this rule is a precaution.
    Not chosen: letting the morning run open the video to look, as Retail's does. No take here has needed
    it, and it would be a new kind of page for a run nobody watches.
  - *Translated captions.* When YouTube dubs a video by itself, `en` lists one automatic track per dub,
    each turned back into English, and yt-dlp takes the last. Asked for `en` on twelve Retail videos that
    day, it picked a translation from Ukrainian or Spanish on nine, and one had given "Obedience Priest".
    Every one of the eight that YouTube had refused was a translation, against one of the four that
    worked, so asking for the original may also mean fewer refusals. That is not proven. Nothing here was
    read that way: the collector asks for `en-orig` first, and the 13 plain `en` files on disk are all
    Good Game Azeroth's own uploads. It would have taken a translation if the original was missing, and
    now it does not. Such a video waits two days, like one without captions, and is then filed as
    `no-captions`.

---

# Forever Spec Tracker (WoW: Forever, PvE)

The [Forever tracker](https://forever.wowspectracker.com/) compares verified
PvE tier lists and ranks specs within each role. See the
[daily checklist](#daily-checklist) for routine checks. The interactive
`dist/index.html` works offline. The build also writes static spec and role
pages. Retail and Forever maintain separate data, rules and deployments.
Do not write to the Retail repo during a Forever refresh.

**Public since 2026-12-07** (owner decision that day; it was local only until then): the
repo is `riles22/wow-forever-tracker` and every push to `main` publishes the page at
https://forever.wowspectracker.com/ (`.github/workflows/deploy.yml`: test, build,
deploy; no outlet is read there). One workflow pushes to `main` by itself: the daily hotfix
feed, `.github/workflows/hotfixes.yml`, which commits `data/hotfixes.json` and nothing else
(see that file's section below). The game switch links the two homepages.
On a role page it opens the corresponding Retail role. On a spec page it
opens a mapped Retail spec when available, otherwise its role rankings.
Only DPS Feral maps to Retail Feral. Keep the mapping and browser tests
in sync with Retail's `src/sister-site.mjs`. The address is a custom domain since
2026-12-07 (owner decision): `forever.wowspectracker.com` is a CNAME to `riles22.github.io`
in the domain's DNS at Porkbun, and the domain is a Pages setting on this repo, not a
`CNAME` file (a workflow-built site ignores that file). The old
`riles22.github.io/wow-forever-tracker/` address redirects.

Because the repo is public: commits use the GitHub noreply address (set in this repo's
local git config; the first three commits were updated before publication to remove a
personal address), and nothing private goes in a commit: no
credentials, no raw Discord text, no names of people an outlet or server does not itself
put forward.

**Deployment checks.** After Pages deploys, the read-only `verify` job compares
the served homepage, every spec page, all three role pages and the pre-raid page
with hashes from that build. It rejects missing, duplicate or malformed entries in the
page list. If verification fails, check the job log for a changed page, a
fetch error or a bad list before checking the domain and DNS. A successful
upload alone leaves the served version unconfirmed. After verification the
workflow attempts an IndexNow submission. Browser tests run separately.

**Repository settings** (set 2026-12-08, read back that day; they live on GitHub, not in
this tree). A ruleset, "Protect main history", blocks deleting `main` and force-pushing
it, with no bypass; it does not stop an ordinary push, so the hotfix Action still commits.
Dependabot alerts and security updates are on. The homepage field is the custom domain.
Merged branches are deleted by hand after a merge (the repo does not auto-delete them).

## Daily checklist

1. Run `npm run status` for the checkout you are inspecting. Check tier pages,
   Warcraft Logs and creator scans separately. Use `node src/recover-read.mjs --plan`
   to identify missing tier or log reads without writing a new record.
2. Review the [hotfix job](../.github/workflows/hotfixes.yml) and the morning pull
   request separately. Follow [watch-creators](../.claude/skills/watch-creators/SKILL.md)
   and [refresh-tiers](../.claude/skills/refresh-tiers/SKILL.md) for recovery and
   recording. Keep changes on the review branch until the maintainer approves them.
3. For edits, run `npm run validate`, `npm test` and `npm run build`. Review
   the diff, including the UTC day's `data/reviews/` record for a morning run.
4. Check the [20:37 UTC monitor](../.github/workflows/morning-review.yml). Pending
   review means the checks are documented on the pull request. Confirm the
   merge and deployment separately. Use [discord-scan](../.claude/skills/discord-scan/SKILL.md)
   for a separate Discord review.

## Commands

- `npm test`: validation, engine, apply, movement and build tests (`node --test`, no
  dependencies). `test/ui.test.mjs` and `test/landing-ui.test.mjs` exercise the page in
  a browser and **skip without Playwright**. Read the skip count. To run
  it: `npm i --no-save playwright@1.61.1 && npx playwright install chromium && npm test`,
  or set `PLAYWRIGHT_PATH` to a `package.json` whose `node_modules` holds Playwright (the
  retail checkout's works). `REQUIRE_UI=1` turns a missing browser into a failure.
  `PLAYWRIGHT_BROWSER` selects chromium (default), firefox or webkit when installed.
- `npm run build`: data and template are built into `dist/index.html`, with the two icon
  files, the link-preview card, `robots.txt` and `sitemap.xml` written beside it and one
  page per spec in `dist/specs/` and per role in `dist/roles/`. Both output directories
  are rebuilt. The build refuses to run on any validation error.
- `npm run validate`: data checks only. CLI builds also check for future dates.
- `npm run creators:review` polls approved feeds into a local queue. Add `-- --collect`
  to use the existing local yt-dlp for a single English transcript per eligible video.
  The queue survives missing feeds. Blocked requests pause collection for 20 hours, so the
  next morning's run tries again. A private, removed or age-restricted video is skipped alone.
  Only a reviewed entry in `creators.json` marks a video seen. See the creator skill.
- `npm run status` prints read coverage, scores on file and pending reviews, using UTC
  dates, and the tracker page's size against its limit. The hotfix and pull request jobs
  append the report to their run summaries.
  A partial refresh names each page left behind. The early hotfix job may run before
  the day's tier and log reads. Creator records alone cannot confirm a scan ran.
- On the morning review branch, `node src/daily-status.mjs --record` saves
  `data/reviews/YYYY-MM-DD.json` even for unchanged reads. The record contains
  counts, UTC timestamps and scan outcome only. Use `--wcl-checked N` for the
  verified page count of a partial batch when the previous batch was kept.
  Only `creators:review -- --collect` writes a local scan result. Never commit scratch.
- `node src/daily-status.mjs --watch` checks the local records for the UTC day.
  The scheduled check at 20:37 UTC runs `src/check-morning.mjs` from trusted
  main code. It checks main first. If needed, it reads bounded JSON from the
  exact head of an open same-repository `claude/creator-watch` pull request.
  Full tier counts must replay from the day's read into the submitted sources
  and grades. Full log counts require the day's validated Warcraft Logs batch.
  Complete proposed checks count as pending review. Missing, partial, paused and
  unverifiable checks fail the job. Inspect its summary, recover missing reads
  on the branch, then run the check manually. Scheduled runs check the most
  recent 20:37 UTC deadline. If today's review has already merged, check its
  newer snapshots instead. Manual runs check the current UTC day.
  This is independent of the earlier hotfix job and has no publishing permission.
- `node src/recover-read.mjs --plan` lists each tier page still due today and checks
  the Warcraft Logs batch independently. On the morning review branch, preview
  a partial recovery with `--dry-run scratch/addition.json`. The `--record` option
  writes the validated combined read, leaving the registry and ratings for the usual
  apply command. See the refresh skill for order, retries and approval.
- `npm run apply -- data/reads/<date>.json [--dry-run]`: merge one refresh (see below).
- `npm run hotfixes [-- --dry]`: read Blizzard's hotfix thread and the approved tuning posts
  outside it, and update `data/hotfixes.json` (the daily Action runs the same script).
- `npm run hotfixes:look`: name Blizzard tuning posts outside the thread that still need a decision.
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
   `notListed`, or only in this record, when rejected.
4. **The template is presentation only.** `src/template.html` holds no Forever data; tests
   check it for spec names, the patch label, dates, and any Discord server or expert name.
5. **Plan first.** A refresh writes a reads file, dry-runs it, shows the diff to the maintainer, and
   applies only after that. The apply step refuses the whole file on any problem. The one
   unattended write is the hotfix feed (owner decision 2026-12-07), and it can write only
   dates, post numbers, roster names and counts; the words on the page about a hotfix are
   still written in a session. The morning scheduled run reads the lists every day (owner
   decision 2026-12-11) and applies the read on its own branch, never `main`: the dry run's
   diff goes in its pull request, and the maintainer's merge is the approval, so this rule holds
   and nothing is published unattended.
6. **Warcraft Logs**: read-only. Pages are read in Brave through Claude in Chrome
   (ordinary page loads; stop at any challenge, never try to get past one). Ask the maintainer before
   using the local WCL API client, and never print or copy its credentials (they live in the
   retail project's local config; refer to them by location only).
7. **Numbers are never letters.** WCL numbers (`data/warcraftlogs.json`, since 2026-12-10)
   show as numbers with their own label, sample and date, and never feed the consensus or
   get turned into a tier letter (the retail tracker's honest-source-typing rule).
8. The earlier Forever tools (ForeverProbe, forever-fieldwork) are retired. Do not reuse
   or restore them.
9. **Discord is read only through the `discord-scan` skill** (owner decision 2026-12-07,
   "Expert notes + known bugs"): a local, signed-in, read-only pass over the classic class
   servers in the approved Brave session, never an API, a bot or a token. What it reads lands in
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
`{ patch: { label, readFrom, asOf }, raids?: { unlock, name, url, asOf }, sources: [...], notListed: [...] }`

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
- `notListed[]`: `{ name, reason, asOf }` for an outlet or data source looked at and left
  out, so the next session does not re-investigate it. Shown in the page footer. Since
  2026-12-25 the footer names only those a reader may come across; that day's entry names the rest.
- `patch.label` is the live Forever patch as the named outlet prints it, `readFrom` that
  outlet's id and `asOf` the day it was read. **The apply step writes all three, never a
  hand edit**: a reads file carries `"patch": { "label", "readFrom" }` and the date is its
  `readOn` (a read may carry `patch` alone, with empty `pages` and `ratings`). Until
  2026-12-08 nothing wrote it, so the date stayed at the first read's (2026-11-30) through a
  full refresh on 12-07. A patch entry is refused when its outlet is unknown, when the
  label is not a dotted version, or when the file on disk already holds a label read later.
  The footer prints the label with its read date.
- `raids` (optional, added 2026-12-08): the day the raids unlock, as Blizzard states it.
  `unlock` and `asOf` (the day the date was read) are real dates, `name` says where it was
  read and `url` is https on `news.blizzard.com` or `worldofwarcraft.blizzard.com`. A
  reviewed hand edit, like `notListed`. The build counts the lists from before `unlock`
  (`raidsFor` in build.mjs: `payload.raids` with `before`, `unstated` and `of`, and
  `raid: "before" | "after" | "unstated"` on each page, with its ground in `raidBasis`). A
  list is pre-raid on any of three grounds (owner decision 2026-12-15): its `listChanged` is
  before the unlock (`changed`); the outlet itself calls its newest change pre-raid, recorded
  by a reviewed edit as `preRaidChange` with that change's date (`stated`, which lapses once
  `listChanged` moves on); or it has no changelog and its whole page is dated before the
  unlock (`page`). A list changed on the unlock day is otherwise `after`. A list with no
  `listChanged` and a later page date is `unstated`: a newer page date proves nothing about
  its letters. **`raidReviewed`** (2026-12-21) is the opposite of `preRaidChange`: the day the outlet
  says it went over the list after the unlock and kept the letters, a reviewed edit from the page's
  own changelog. It outranks the three grounds, and validation refuses a day before the unlock or
  after our read. Nothing reads a clock, so the page's wording has no tense. Display only: a
  test compares every letter, score and rank with and without it. Keep the entry: the
  raid benchmark reads it, and the page shows nothing when `before` is 0.

### `data/scales.json`: letters to numbers
- Every outlet letter sits on one 0-100 axis: S 100, A 75, B 50, C 25, D 0. **The same
  letter has the same value at every outlet**; a test pins that. Wowhead and Icy Veins have a
  D row (Icy Veins gained its own on the 2026-12-07 read, holding Arms Warrior; owner-approved
  scale edit that day). Mobalytics and Archon had not gone below C by 2026-12-21, when every scale
  got both D and F (owner decision).
- **Icy Veins' F row** (owner decision 2026-12-18: F counts 0, the same as D).
  Its healer list, updated 2026-12-16, reads S, A, B, C, F with Holy Paladin in F, while its DPS
  list still ends in D; one scale serves both. F is recorded and shown as F and is worth 0, the
  same as D, because the axis has nothing below 0. Validation lets two letters share a value
  only at the floor, and movement takes the direction of a D-to-F move from the scale's own
  order. A consensus can never read F: its lowest band is D. Offered and not picked: writing
  the F down as D (the page would show a letter the outlet does not print), and re-spacing the
  axis for six letters (every score, band and stored trend would change for one row).
- Consensus is the unweighted mean of the outlets that rate the spec, mapped through
  `consensus.bands` to a half-step letter: S, A+, A, B+, B, C+, C, D+, D (owner decision
  2026-11-30). A plus marks a half step on the consensus scale and can come from
  a wide range of letters. Grades, ranks and change sizes use the unrounded mean. Only the
  displayed score is a whole number, kept inside its own letter's band (`shownScore`: 81.25
  is an A+ and shows 82, since 81 would read as the A below it).
- `spreadThreshold` 50: a spec whose outlets are two or more letters apart is flagged as
  split (⚑ on the page).
- Ranks are competition ranks within each role on the consensus mean (equal means share a
  rank: 1, 1, 3).

### `data/reads/<date>.json`: one refresh's input, kept as the record
`{ readOn, readBy, patch?: { label, readFrom }, pages: [{ source, role, pageDate,
listChanged, note }], ratings: [{ source, role, class, spec, tier }] }`. Every (source, role) in `pages` needs its full
block of ratings, with `tier: null` for a spec the list leaves off. Supply `pageDate`
and `listChanged` explicitly, using null where the outlet gives no date. The importer
rejects older snapshots and missing values as a unit. A patch-only read leaves the
movement baseline alone. Commit each read so the letters can be traced to it.

### `data/discord.json`: expert notes and known bugs (display only)
`{ scan: { through, hotfixesThrough? }, servers: [...], experts: [...], notes: [...], bugs: [...] }`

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
- `bugs[]`: `{ id, spec | specs | class, title, detail?, reported, server, channel, expert?,
  status: "open" | "fixed", fixed?, fixedNote?, hotfixesChecked? }`. `expert` only when the
  reporter is marked. A fixed bug needs both fix fields and is never deleted.
- **File a bug on the rows it really hits** (owner request 2026-12-09). Exactly one of
  `spec` (one row), `specs` (two or more rows of one class, not all of them) or `class`
  (every row of the class). A bug in a class ability is not a class bug when only some
  specs play it: the power-shift macro bug is Feral DPS and Feral Tank, not Balance or
  Restoration. A talent tree does not settle it the other way either: the Vanguard
  charge-macro bug is filed on `class`, because Vanguard is a Protection talent that Arms
  and Fury builds take too (owner, 2026-12-09). Only `class` puts "(every … spec)" beside the bug in a drawer.
  Validation refuses a `specs` list of one row, of two classes, with an id not in the
  roster, or naming every row of the class.
- **Open bugs are watched, not left standing** (owner request 2026-12-08; until then
  nothing looked at a bug again after it was filed). Two checks, and a bug is marked fixed
  only when Blizzard's hotfix notes or its own server say so:
  - *Against Blizzard's hotfixes.* `scan.hotfixesThrough` is the newest day in
    `data/hotfixes.json` the open bugs were compared with; validation refuses a date after
    the newest day on file. The morning `watch-creators` run reads each newer day's whole
    post, proposes `fixed` in its pull request when the post plainly says so, and moves the
    date (its step 3). The no-AI hotfix Action never touches it, so a day it adds reads as
    unchecked until that pull request is merged.
  - *Back to the report, per bug* (owner request 2026-12-09). The cursor alone said the
    newest days had been read, not that each bug had been held against every day since it
    was reported: a bug filed after the cursor moved, with an older report date, was never
    compared with the days in between. Each bug now carries `hotfixesChecked`, the day it
    was compared through, and that comparison covers every hotfix day dated on or after its
    own `reported` date. While `scan.hotfixesThrough` is set, validation requires every open
    bug's `hotfixesChecked` to equal it, so a new bug cannot land, and the cursor cannot
    move, until each open bug has been walked back to its report. The error names the
    bug's report date and the day to reach. A fixed bug keeps the date it last had. First
    per-bug check 2026-12-09: each of the seven open bugs against every day from its own
    report (the oldest 2026-11-18) through 2026-12-08, none fixed.
  - *In the Discord.* Every `discord-scan` goes back to where each open bug was reported
    (its step 4) and logs what came of it.
  `payload.discord` carries `hotfixesThrough` and `hotfixesPending` (the days on file after
  it, newest first). In a drawer with an open bug, "Known bugs" opens with one line: the
  date they were compared through, or, when days are pending, "Not yet checked against
  Blizzard's … hotfixes", so a reader is told a listed bug may be fixed already. The footer
  gives the date too. With no check on file the page claims nothing. First check
  2026-12-08: the seven open bugs against every day through 2026-12-07, none listed as
  fixed.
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
- **The footer counts the servers with something on file, not the servers read**
  (2026-12-08). `payload.discord.landed` is the servers where a live note's author is marked
  or that a bug cites; the footer names those as the sources and lists the rest after
  "Also read, with nothing on file:". Until then it said "8 class Discords" while two of
  the eight had landed nothing. Names are joined with commas and semicolons, never "and",
  because a server's own name may hold one.

### `data/hotfixes.json`: Blizzard's class hotfixes (display only)
`{ thread: { topic, url }, posts?: [{ topic, post, date, decided }], dates?: { <post>: <date> },
days: [{ date, post, topic?, version, dateFrom?, general, note?,
scopes: [{ class, spec?, lines, summary?, direction?, summaryVersion?, reach? }] }] }`,
newest day first. Owner decision 2026-12-07 ("Nightly Action plus Claude wording").

- **Source.** Blizzard's WoW: Forever hotfix thread on the US forums (`thread.url`, a public
  Discourse topic read as JSON with a plain request). Post 1 is a rolling copy and is
  ignored; each later staff reply is one hotfix day.
- **Tuning posts outside the thread** (owner request 2026-12-24). On Dec 21 Blizzard announced seven
  Mage damage buffs in a topic of its own (2457893). They went live with the Dec 22 maintenance and
  the thread never listed them, so the page said nothing. The maintainer was offered an approved list, an
  automatic replacement and a morning look, and said to build it.
  - *Approved by hand, in `posts`.* The date has to be a person's: such a post names a maintenance, not
    a day, and one post can go live over several days. An unattended job that decided for itself what
    counts as tuning could publish a preview as a change. A post the maintainer leaves out is kept with a
    `null` date, so the look does not ask again.
  - *Replaced by the thread, class by class.* Three earlier announcements did reach the thread later:
    Nov 25 (word for word), Dec 4 (split over the Dec 4 and Dec 7 entries) and Dec 11 (on Dec 15,
    mostly reworded). So a class counts as repeated when one thread entry, posted after the
    announcement and before seven days past its date, has at least half of its lines. Lines are paired
    one to one by the words they share, and a word counts for less the more lines use it. Measured on
    those posts, real repeats matched 80% or more of a class's lines and unrelated entries none. Two
    simpler rules were dropped. Line counts and dates: two unrelated Priest lines would have
    stood in for the Dec 4 ones. Half the words shared, any line reused: tuning posts repeat one stock
    phrase, so a single line about another spell matched five of the seven Mage lines (found in review
    of pull request 64). The words are compared in memory and never written down.
  - *Only a thread day on the page can take over.* A thread post the feed left out, for a wrong date
    say, does not count: the changes would then be shown nowhere (also found in that review).
  - *A failed read keeps the day on file*, names the post and ends the job red, like the thread's.
  - *The morning look* (`src/tuning-posts.mjs`) reads Blizzard's list of staff posts for the last 14
    days, opens the ones in the Forever forums and names each that has class changes the thread lacks,
    or a tuning title it cannot count. On its first run it read 13 posts and named only the Mage one.
    It fails out loud rather than report nothing after a partial look.
  - *The Mage day's `reach`* is Arcane and Fire. Blizzard's introduction speaks of Fire and Arcane
    abilities, and timesaver.gg's level-60 Frost priority (read 2026-12-24) uses none of the seven
    outside special cases: Fire Blast to finish an enemy, Arcane Missiles on a talent its raid builds
    skip, and both with Fireball against enemies immune to Frost. Its Fire rotation uses the two
    shared Arcane spells. Wowhead's and Icy Veins' Forever guides could not be read to cross-check.
- **Two writers, two sets of fields.** `src/fetch-hotfixes.mjs` (the parser is
  `src/hotfixes.mjs`) writes the machine fields: `date` (the post's own heading; when it has
  none, the Pacific day it was posted and `dateFrom: "posted"`), `post`, `version` (the
  forum's edit count), `general` (lines under no class), and one scope per class or talent
  tree named, with its line count. **It stores no sentence from the thread**, only names
  already in the roster and numbers, which is what makes it safe to run unattended. A
  session writes the rest by hand, from the post, in the tracker's own words: per scope
  `summary` (320 characters at most), `direction` (`up`, `down`, `mixed`, `fix` when
  every line is a bug, tooltip or interface repair, or `leveling` when Blizzard says the
  change leaves level 60 as it was) and `summaryVersion` (the `version` the
  summary was written from), written together or not at all; per day an optional `note`.
  Never paste Blizzard's wording.
- **One bad post never stops the feed** (2026-12-15). A post whose date cannot be right, or
  that names a class under a heading nobody recognises, is left out and named; every other
  day is still published, and the job ends red until a person settles the post in the
  top-level `dates` map: post number to the right day, or to `null` once it is dealt with.
- **Layout.** `formatHotfixes` puts each day's own fields on separate lines, so git can merge
  a new day from the Action with summaries still waiting in the morning pull request.
- **Re-reads keep the hand-written fields.** A day the thread no longer returns stays on
  file; a scope the post dropped is reported and removed. When Blizzard edits a post its
  `version` rises above `summaryVersion` and the page says "Blizzard edited the post after
  this was written" beside that summary: re-read the post, fix the summary, and set `summaryVersion` to the new version.
- **`reach`: whose play a line really changes** (owner request 2026-12-09: "while
  technically the Shadow Focus and Vampiric Embrace updates impact the whole class, they are
  really impacting shadow priests"). Blizzard files a line under a class or a talent tree,
  and without `reach` a class scope reaches every row of the class and a tree scope every
  row with that tree's name. `reach` maps spec ids to a direction (`{ "priest-shadow-dps":
  "up", "priest-holy-healer": "fix" }`): the scope then reaches those rows only, each with
  its own direction, and the strip names them ("Shadow Priest", "Feral Tank Druid" when two
  rows share a name) where it said "Priest *every spec*". It is hand-written with the
  summary (validation refuses it on an unsummarised scope), carried across re-reads like
  the summary, holds ids of the scope's class only, and the scope's `direction` must be
  what its reach adds up to (all `fix` is `fix`, one tuning direction is that direction,
  two are `mixed`). A tree scope may reach a row of another tree: Twilight Focus is a Holy
  talent whose line is about Shadowform, so it reaches Shadow, and the strip names the tree it
  was filed under ("Shadow Priest (Holy tree)").
  **What counts as evidence**, in this order: Blizzard's own words in the line (a talent
  "in Shadowform", a "bear form" ability); the ability's place in the Forever talent trees
  (read live, from timesaver.gg's Forever calculator or another that shows the Forever
  trees, never from memory: Forever's trees are not retail's or Classic's); then who plays
  it. A talent's tree is evidence, not the answer: Vanguard sits in the Protection tree and
  Arms and Fury builds take it too. Baseline abilities every spec uses, and talents that hybrid builds take
  across specs, stay class-wide with no `reach`. First written 2026-12-09 on 15 scopes from
  Nov 6 to Dec 7 (Priest's Shadow Focus, Vampiric Embrace and Shadowform lines, the bear
  lines under Druid, Protection's lines under Paladin, and others); Mind Vision, Divine
  Spirit, the Hunter pet lines, the Shaman imbues and Hurricane stay class-wide.
- **The Action** (`.github/workflows/hotfixes.yml`, daily at 09:17 UTC and by dispatch): no
  AI, no secret. It runs the script; if the file changed it runs validate, the tests and a
  build, commits `data/hotfixes.json` alone as github-actions[bot], pushes to `main` and
  dispatches `deploy.yml` (a `GITHUB_TOKEN` push does not start `on: push`). A thread it
  cannot read or parse fails the run red and writes nothing. Ordinary transient network
  failures and HTTP 500, 502, 503 or 504 get up to two retries on the failed request
  only. Access blocks, HTML challenges and server-requested pauses stop immediately.
  A test pins that shape. GitHub
  switches scheduled workflows off after 60 days without repository activity.
- **A new day arrives unsummarised.** The page shows it as "N change lines in Blizzard's
  post, not summarised yet" with a link. **Any session in this repo checks for scopes with
  no `summary`** (`npm run hotfixes -- --dry` first, then read each such post) and writes
  them. The morning review does the same.
- **"Newer than a list."** Per spec, the newest hotfix that changes play at 60 (not a `fix`
  or `leveling`; an unsummarised one counts) is compared with each outlet's `pageDate` for the spec's role. Outlets that
  rate the spec and dated their page before that day are named in the row's notes line
  ("▼ Hotfix Dec 4") and in the drawer. A page's date does not prove its letters were
  reviewed that day, and the page says so. Mobalytics' "Updated on" may be today's date on
  every load (open question), which would mean it never reads as behind.
- On the page: a folded **Hotfixes** strip under "What changed" (every day and scope, with
  the buff / nerf / mixed / fix label and a link to Blizzard's post), a **Hotfixes** section
  in the drawer of every spec the feed reaches (three newest open, the rest folded), a
  "Newest hotfix" row in Compare and a paragraph in the footer. With hotfixes on file every
  spec's row opens.
- `buildPayload` hangs `hotfixes` and `hotfixNewer` on each spec and reads nothing from
  them for a letter; `test/hotfixes.test.mjs` compares every letter, score and rank with
  and without the file.

### `data/creators.json`: creator takes (display only)
`{ watch: { since }, creators: [...], takes: [...], seen: [...] }`. Owner decisions
2026-12-07: takes come from **creators the maintainer approved**, are written by the
`watch-creators` skill on a local run that **opens a pull request** (the maintainer merges; nothing
is published unattended), and never change a letter.

- `creators[]`: `{ id, name, kind: "specialist" | "general", class?, specs?, credential,
  links: { youtube?, twitch?, guide?, x? }, channelId?, approved }`. A specialist has a
  roster class and may be narrowed to `specs`; a general creator has neither. `credential`
  says in 200 characters why they are tracked, and the page prints it beside every take.
  `approved` is the day the maintainer approved them: **no creator is added, removed or re-scoped
  without the maintainer.** Links are https on their own hosts (`guide` is Icy Veins or Wowhead), and
  a `youtube` link needs the channel's `channelId`, or its feed is never read.
- `takes[]`: `{ id, creator, spec | class, date, url, text, supersededBy? }`. `text` is a
  distillation in the tracker's words, 400 characters at most, never a quotation; `url` is
  the video or page it came from (YouTube, Icy Veins or Wowhead) and `date` the day it was
  published. A specialist is quoted only inside their class and specs. A superseded take
  stays in the file and leaves the page.
- `seen[]`: `{ video, creator, date, outcome }`, one entry per video a run read (`takes`,
  `none`, `not-forever`, `no-captions`, `unavailable`, or `stream` for a long live-stream
  recording that was not read), so no run reads a video twice. It never reaches the
  page.
- `watch.since`: videos published before this day are not read.
- On the page: a "Creator takes" section in the spec's drawer (text, who, why they are
  tracked, date, a link), an "N takes" count in the row, a Compare row, and a "Creators"
  paragraph in the footer naming everyone tracked. All of it appears only when a take or a
  creator is on file.
- `buildPayload` hangs `takes` on each spec and reads nothing from them for a letter;
  `test/creators.test.mjs` compares every letter, score and rank with and without the file.
  The tests use made-up creators (`test/fixtures/creators.mjs`), never a real person's words.

### `data/warcraftlogs.json`: median log scores per raid (display only)
`{ read: { on, by }, raids: [{ id, zone, name }], medians: [{ raid, spec, score, parses }] }`.
Owner decision 2026-12-10, "Median per raid", the day after the raids unlocked: for each
raid, WCL's normalized score at the 50th percentile and its parse count, **damage for DPS
specs and healing for healers**, read with each tier refresh. **Tanks carry none**: WCL ranks
tanks on the damage they deal, which says little about tanking. `src/warcraftlogs.mjs` holds
the reasons, the statistics address per raid and role, and the validator.

- One read per file: a new read replaces it and git keeps the old ones. `read.on` is the day
  the pages were read and `read.by` says who read them and how (hard rule 6).
- `raids[]`: WCL's zone number and the raid's name as WCL prints it. `medians[]` holds a row
  for **every DPS and healer spec in every raid**; a spec WCL does not list gets `parses: 0`
  and `score: null`, so a missing row is a misread and fails validation. A score is WCL's
  number as printed (two decimals), at most 200 (a sanity bound; a median sits far under it).
- What the number is: the default view of `zone/statistics/<zone>` aggregates normalized
  scores over WCL's two-week window, counting a boss only after 50 public kills of it are
  logged (the page says so). `dataset=50` picks the median; **the default "All Percentiles"
  score is not the median** (Subtlety Rogue in Hyjal read 87.31 by default and 78.59 at the
  median on 12-10). Healers are `?metric=hps&class=Healers`.
- On the page: a "Warcraft Logs" section in a DPS or healer spec's drawer and on its spec
  page (raid, median, parses, rank among the role in that raid, each raid linked to the page
  it was read from); a tank's spec page says why it has none. "How to read it" and a footer
  paragraph explain it and link every raid's two statistics pages. All of it appears only
  when the file is on record. A Compare row came on 2026-12-25. Not built: a column in the grid.
- `buildPayload` hangs `logs` on each spec and a `logs` summary on the payload, and reads
  nothing from them for a letter; `test/build.test.mjs` compares every letter, score, rank
  and change with and without the file. The tests use made-up numbers
  (`test/fixtures/warcraftlogs.mjs`), never a day's real read.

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
  **A list joining is a change too** (2026-12-12, when Archon was added). The first read
  that carries an outlet's list for a role, after the first read on file, moves every
  consensus mean of that role without changing a letter that was there before; counting
  only letter changes left the baseline on the read before it, and "What changed" credited
  those consensus moves to that older read. That read is now the baseline, and
  `changes.joined` lists `{ source, role }` for each list it added (empty otherwise). The
  strip then reads "Archon joined, moving N consensus scores" (on a phone, "+Archon"), and
  its note names the lists. A newly read list has nothing to compare against, so it adds no
  per-outlet move.
- **Ranking trends** (`trendsFor` in `src/changes.mjs`) replays those same reads by
  role with the current scales and roster. Each dated snapshot keeps ties on the unrounded
  consensus, grades that changed, newly added lists and any carried-forward votes. A
  patch-only read adds no point. The overview compares the first and latest recorded
  scores and each expandable history shows every rating read, including unchanged ones.
  The same history appears in existing spec drawers. Nothing is interpolated or taken
  from the live roster to fill a missing read.
- `finishHtml` (`src/build.mjs`): the built page is LF, and carries a Content-Security-Policy
  that allows exactly the template's one script by hash, styles inline and from Google Fonts,
  fonts from gstatic, same-origin or `data:` images, and the visit counter's three sources
  (**Visit counting**, below). The build refuses a page with more
  script tags than the template has. Any new outside request (an image host, an analytics
  script) is blocked until the policy in `finishHtml` names it, which is a reviewed edit.

**Pre-raid benchmark.** `npm run status` and the daily workflow summary compare
the last rating read before raid unlock with reads exactly 14 and 28 days after
unlock (UTC). Each end needs at least two votes for the spec, all observed that
day. Compare each publisher with the starting consensus on identical specs.
Main letters ignore a plus and exact grades keep it. The same publishers can
contribute at both ends, so this measures agreement with later lists. A missing
or partial checkpoint stays ungraded. Each configured page needs its own rows
for every spec in its role, including explicit omissions. No benchmark input
changes live scores.

**The pre-raid page** (owner request 2026-12-24: "Pre-raid scorecard" picked from two ideas, then
"Build it" once the design had been shown). `src/render-raid-page.mjs` writes
`raids/pre-raid-lists.html` from the benchmark's newest graded day, so the page and `npm run status`
cannot disagree. Each spec has its grade before the raids and after, a track between the two, and
Blizzard's tuning of it in between. A second table compares each list with the later average.

- *It never names a winner.* On December 23 Mobalytics had matched 13 of 28 letters, Wowhead 12 and
  Icy Veins 7. Each list is also part of the later average: held only against the other lists they
  matched 14, 15 and 7, so the first two swap places. Icy Veins' letters were three weeks old, and
  Blizzard had tuned 23 of the 28 specs in between. The page says so beside the numbers. The maintainer was
  offered the page without the table of outlets and kept it.
- *Which tuning counts* (corrected 2026-12-25). From the day of the first reading up to, but not
  including, the day of the second. Until then the first day was left out and the second counted, so the
  page said 15 specs and "No Druid or Rogue spec was tuned", although Blizzard had buffed all three
  Rogues on December 7: announced on December 4, and confirmed at 5:19 pm Pacific, after that day's
  reading. The January 6 reading is made on January 5 at 4:10 pm, so a change dated January 6 comes
  after it. One dated January 5 counts whatever its hour, because the file holds days and not hours.
- *Letters, not grades.* A spec keeps its letter when it gains or loses a plus, as in the benchmark: 10
  of 28 had. Only 2 kept the exact grade.
- *It looks after itself.* On January 6 it moves to that reading. If that day is incomplete it keeps
  December 23 and says the lists weren't all read. The line above the rankings goes four weeks after a
  reading, like everything dated, and the link at the foot of the tracker stays.
- *It must not vanish.* The deploy refuses a build without the page, and a spec that joined or left the
  roster later used to make an old comparison day count as incomplete, which would have taken the page
  down. Now a spec is due on a day only if a read up to that day names it, the rule lists already had,
  and the rows of a spec that has left since are skipped, as the movement history does. Judging by that
  day's read alone would have been wrong: a spec missing from every list would have looked new, and an
  incomplete day would have become a graded one overnight (Codex, on the pull request).
- *Layout.* The three groups are what changed, so they come before any role. On a phone the names set
  the columns and the track takes the rest: with fixed columns "Marksmanship" broke in a wide fallback
  font at 346px.

## The page (rebuilt 2026-12-07 as a sibling of the retail tracker)

Owner decisions of 2026-12-07, after an audit against the retail page: **the same structure
and type as Retail, in Forever's own colours** ("sibling skin"); the name stays "Forever
Spec Tracker"; letters keep the item-quality colours; and the page gained starring, Compare
and "What changed". Offered and not picked: every row opening, and search with full deep
links. Do not add those unasked. (One link into the page was added on 2026-12-08 with the
spec pages, because each of those needs a way back to its row: `#spec=<id>`, under
**Links** below. Search matches class, spec, role and common nicknames (`NICKNAMES` in
build.mjs). Enter jumps to the results.
Search, sort and stars stay local to the view.)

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
  for the favicon only). `favicon.ico` (2026-12-08) is `brandmark.svg` again, at 16, 32 and
  48px, packed as 32-bit BMP entries: no page links it, and it is there for the crawlers
  and link-preview tools that ask the site's root for `/favicon.ico` without reading the
  page, which got a 404. Redraw it with the PNGs if the mark changes; a build test pins
  its three sizes. The head also carries a description, canonical link, and Open
  Graph and Twitter tags, patch-agnostic so nothing there goes stale. Since 2026-12-25 the
  description names the leaders and the day, and every build rewrites it.
- **Crawler basics** (2026-12-08). `robots.txt` and `sitemap.xml` returned 404 on the live
  site. The build writes both (`robotsTxt`, `sitemapDates`, `sitemapXml` in build.mjs). The sitemap is
  the tracker page and every static page the build wrote. For each role, `lastmod`
  uses the latest patch label check, relevant list checks and applicable raid log check.
  Each spec also includes its hotfix and commentary dates. Only the tracker aggregates
  dates across all roles. `og:image` is `og-card.png`, a 1200x630 card shown large (`summary_large_image`),
  where the 192px icon drew a thumbnail. Its source is `src/assets/og-card.html`, which is
  not published: edit it, screenshot it at 1200x630 with web fonts loaded, and save over
  `src/assets/og-card.png`. The title leads with the search phrase, "WoW: Forever Tier
  List, Best PvE Specs — Forever Spec Tracker" ("WoW: Forever PvE Tier List Consensus" until
  2026-12-25). Build tests pin all of it. Until the static grid
  and the spec pages (the next three items) the HTML before the script ran named no spec.
- **Static grid** (2026-12-08; `staticGridRows` and `staticGridHtml` in build.mjs). The
  build writes a plain table into the grid's mount, `<div id="tables">`, from the same
  payload object it serialises for the script: one row per spec in the page's default
  order (roles in `payload.roles` order, consensus mean high to low, then name), with
  spec, class, role, and the consensus letter and score. Each spec name links its spec
  page. The script's first `render()` replaces the table, so with scripts on the page is
  the one it was; with scripts off the table is the grid, and it fits a 375px and a 320px
  phone with no sideways scroll. **It must fit on any fallback font**: the first version
  fit at 320px on Windows and was wider than the page on the Linux CI runner, whose
  fallback faces are wider. Under 420px the cells are tighter, and a word may break as the
  last resort; the browser test checks the table on deliberately wide fonts too
  (`/widefonts`). `renderHtml` fills three slots in one pass
  (`__PAYLOAD__`, `__STATIC_GRID__`, `__SPEC_PAGE_LINKS__`), each of which the template
  must hold exactly once, so data that happens to spell a slot's name stays data. The
  template still holds no data. The controls row and "How to read it" are script-drawn and
  stay empty with scripts off (not fixed; a follow-up if the maintainer wants it).
- **Page-start hold** (2026-12-08). The static table is a different height from the grid
  the script draws, so showing it first moved the page: measured in Chromium on the
  gzipped page, layout shift went from 0.0079 to 0.1249 at 1440x900 and from 0.0043 to
  0.681 on a 1440x1600 window (a slow-4G phone at 4x CPU stayed 0.0682, a fast-4G phone 0).
  So one CSS rule, inside `@media (scripting: enabled)`, keeps `#tables` and the spec-page
  list `visibility: hidden` until the script adds `booted` to `<html>`, which it does
  after its first render and also on any script error, so a failed start shows the static
  table instead of a blank page. With the hold every figure is back to the one before
  (0.0682 / 0 / 0.0079 / 0.0043, five runs each). No head script and no change to the
  Content-Security-Policy. **Hold the mount, not the table**: a visible box around a
  hidden table still counted as a shift. `booted()` runs before `revealSpec()`, because
  focus cannot land on a hidden row. A browser that does not know the `scripting` media
  feature shows the table for a moment, as it would without the hold.
- **Exclude outdated lists** recalculates the consensus and ranks within a role
  without the pre-raid pages (the three grounds under `raids` above).
  Unknown change dates stay eligible. A spec with no remaining votes has no grade
  or rank. History, copied links and the default view keep the published values.
  Static spec pages show the alternative where a score, grade or rank differs.
- **Sharing** (2026-12-12). Copy spec links from the build's page plan. Static previews
  report grades by role, with the same rank and score as the tracker. Comparisons use
  `#compare=<id>,<id>[,<id>]` in selection order, restored against current data. The
  Discord copy action includes grades as text because crawlers cannot read URL fragments.
  Neither action sends anything or includes personal filters or stars.
  Spec and role pages pair a ranked spec with the closest ranked spec in its role
  using the unrounded mean. Ties favor a higher score, then the first page slug.
  Hide the comparison link if either grade is missing.
- **Page weight and usability** (2026-12-12). Reserve standalone lines starting
  with `// ` or `/* ` in authored style and script blocks for maintainer notes.
  The build trims these before substitution and hashing. `packPayload` in build.mjs
  ships the history as changes only and each take once, and the page's script unpacks
  them; a test holds two months of quiet reads to 12 KB. Tests limit the tracker to
  `PAGE_LIMIT` (384 KiB raw, 96 KiB gzipped), and static pages to 80 and 16 KiB.
  `npm run status` warns from 85% of the limit, because a page past it stops publishing.
  **Windows on dated content** (2026-12-21, from the audit). The page had gone from 53.5 to
  59.2 KiB gzipped in five days and would have passed 80 between January 9 and the end of
  February. Hotfixes alone past four weeks saved only 3 KiB, so creator takes got the same
  window and score history got eight weeks. Measured with made-up data at the pace of
  December 14 to 21, the busiest week on file: 96 KiB after three months with the hotfix window alone,
  77 after two months and after four with all three. The gzip limit went from 80 to 96 in the
  same change, because 77 sits above 85% of 80 and the warning would have shown every day.
  Not chosen: moving creator takes to the spec pages. A test builds the page two and four
  busy months ahead and fails if it nears a limit or keeps growing.
  **That test uses made-up days only** (2026-12-24). It drew its words, authors and starting
  letters from the live files, so one new creator take moved it from under its 30 KiB limit to 31
  and failed a morning pull request whose real page had got smaller. The deploy and the hotfix
  job run it too, so on `main` it would have stopped publishing. Now only the roster, outlets
  and scales are real, and the days come round in a fixed order. Two more busy months add 3.5
  KiB, the same on five days' data and with either line ending, and 48 to 69 with one window
  taken out. The limit is 16. Not chosen: a higher limit, which the next take could pass too.
  `test/landing-ui.test.mjs` checks keyboard and touch
  navigation at 320px, rankings at DOM ready and the first role filter by the
  next frame. Timings are local diagnostics.
- **A page per role** (2026-12-12). `src/render-role-pages.mjs` builds a script-free
  comparison for DPS, Tank and Healer. Each links to its specs, the other roles and the
  filtered tracker. Reuse the tracker's ranks and votes. Compare raid medians,
  sample sizes and within-role ranks for DPS and healers. Tank damage cannot
  establish survival rankings, so tank pages omit those numbers. Show the read
  date, stated page date and last known letter change separately. A recently checked
  list can still predate the raid, and an unknown change date stays unknown.
  Show the latest adjacent pair of checks with a score change, however long ago
  (2026-12-25; until then only the last five checks were searched). Link the largest rise and fall, including ties, to the matching
  spec histories. Skip unpaired scores and label gaps.
- **A page per spec** (2026-12-08; `src/render-spec-page.mjs`,
  `src/spec-page-template.html`). One static, script-free page per spec in `dist/specs/`,
  28 today, named spec first: `frost-mage.html`. Feral Druid is two rows, so those two
  carry their role, `feral-druid-dps.html` and `feral-druid-tank.html`; a role is added
  only where two rows share a spec and class, and `specPagePlan` throws if two pages would
  still share a name. Each page has its own title ("Frost Mage DPS Tier List | WoW: Forever
  PvE"), description, role-specific read dates, breadcrumb markup, canonical link and Open Graph tags, and a
  policy that allows no script at all (`default-src 'none'`, inline and Google Fonts
  styles, gstatic fonts, same-origin and `data:` images, and the visit counter's endpoint
  as an image). Everything on it is read off the
  payload: the consensus letter, score and rank, then one row per outlet that has a list
  for the role, with its letter (or "not on this list"), the day its letters last changed,
  the page's own date, the day it was read, the **pre-raid** tag and a link to the list.
  The raid-unlock and newer-hotfix paragraphs appear on the same conditions as on the
  tracker. Breadcrumbs lead through the matching role. The history gives the newest
  check and the last five where a list changed its letter for the spec or joined (the
  last five checks, until 2026-12-25), with rank, grade, score and carried votes. Each
  page includes the newest Blizzard hotfix day for that spec, its last targeted change
  and its last buff or nerf. Edited and unsummarised posts link back for review.
  The newest creator take, up to three more since the raids and every current expert
  note retain their dates, scope and attribution. Mark pre-raid context. Include applicable bug reports, review dates,
  pending checks and confirmed fixes. The full history stays in the tracker
  (`../index.html#spec=<id>`). The tracker links every page twice: from the static
  table, and from a folded "Spec pages" list in a `<nav>` under the footer, which the
  script does not redraw. `writeSite` in build.mjs writes the whole of `dist/`, and the
  sitemap is built from the list of pages it wrote. The spec-page template is presentation
  only, like `template.html`, and a test holds its mark and letter colours to the
  tracker's. At launch each page was about 16 KB. The tracker page grew from 185,280 to 198,226 bytes
  (38,624 to 41,099 gzipped) and is 26px taller on a desktop and 41px on a phone, all of
  it under the footer.
- **Visit counting** (2026-12-08, owner choice: GoatCounter, which sets no cookie). This
  tracker has its own GoatCounter site, `wowspectracker-forever`, separate from the retail
  tracker's, because GoatCounter records only a page's path; never use the retail code
  here. `src/analytics.mjs` is the only place the site code, the script's address and its
  hash are written, and it holds the reasons. The tracker page loads the pinned
  `count.v5.js` with its `sha384` hash, injected by its own script so the count of
  authored script tags is unchanged; its policy gains exactly that script file in
  `script-src` and the endpoint in `connect-src` and `img-src`. Each spec page stays
  script-free and carries a 1x1 image for its own path and link name (`visitPixelHTML`),
  pinned to the page's top-left corner so it adds no height; its `img-src` gains the
  endpoint and nothing else. Every counted page says so in its footer. **Every browser
  test wraps its browser in `withoutVisitCounting`, and a new browser test file must do
  the same**, because a pixel fires wherever its page is opened; the "visit counter"
  browser test proves the block. A spec page previewed locally in an ordinary browser
  does record a visit (the script on the tracker page declines localhost; a pixel does
  not). Not verified until the site is live: a visit appearing on the dashboard.
- **Fan-site notice** (2026-12-08, owner go-ahead). Both footers already said the site is
  a personal project, not affiliated with Blizzard or any outlet listed. Each now ends
  with one more paragraph: World of Warcraft and Blizzard Entertainment are Blizzard's
  trademarks, and a correction or removal request goes to this repository's public issues
  page. The paragraph is written out in `src/template.html` and in
  `src/spec-page-template.html`; a build test holds the two to the same words, once each.
  Left out on purpose: terms of use (no accounts, nothing sold), a cookie notice (no
  cookies) and a privacy page (the visit-counting line is the whole of it).
- **Getting found** (2026-12-09, owner go-ahead). On that day this site's visit counter
  read 0 while the retail tracker's read 11; the counter itself worked (one test load of
  a spec page showed on the dashboard two minutes later). One link on the web pointed
  here, the retail masthead switch. Two changes:
  - **Switching versions on spec and role pages** (2026-12-12). Each page offers
    a Retail link in the header. The 25 identical names link directly, as does
    Feral DPS to Retail Feral. Feral Tank and Combat Rogue label their role
    destinations explicitly. Role pages go to the same role. Keep the list in
    `src/render-spec-page.mjs` and the `RETAIL_LINKED_PAGES` test aligned with
    Retail's `src/sister-site.mjs` when changing the roster.
  - **IndexNow.** `src/indexnow.mjs`. After the served-page check, `deploy.yml`'s last
    job, `announce`, reads the live sitemap and posts every address in it to
    `api.indexnow.org`, which Bing takes (and through Bing's index DuckDuckGo and ChatGPT
    search). Google does not take IndexNow; it reads the sitemap. The build writes the
    key file to the site root: the key and nothing else. The key is public on purpose
    (it only proves the sender can put a file on this host), so it is a constant in the
    module and not a repository secret. The job checks the live key file before it
    sends, sends only this site's own addresses, refuses a sitemap past
    `INDEXNOW_MAX_URLS`, makes one attempt, may read the repository and nothing more,
    and is `continue-on-error`: a refusal or an outage shows as a failed `announce` job
    in a run that still passes. Its one log line says what happened. The `verify` job
    is unchanged and still holds no permission. `test/indexnow.test.mjs` runs the
    submission against stand-in fetches, and `test/workflows.test.mjs` pins the job's
    shape; no test talks to the network.
- **Masthead.** One 60px bar: mark, name, patch chip, the Retail / Forever switch (in the
  same place as Retail's; under 1100px only the link shows, as a chip), then Compare and
  `?` (opens "How to read it"). On a phone it is two lines.
- **Above the tables.** Keep the ranking scale and raid timing close to the controls.
  The all-role view puts outlet dates in "How to read it". A role filter shows that
  role's dates directly. Always surface partial reads. What changed and Hotfixes share
  one line until opened. Lead with changes to consensus grades before score-only moves.
- **Spec drawers.** `src/grade-context.mjs` names changed votes and new lists from the
  published comparison, separately from hotfixes. Recompute the grade without each
  counted list in turn. The filtered view uses its remaining votes and hides movement.
- **Raid unlock.** When a list predates the unlock, keep the date in view, explain
  pre-raid predictions in "How to read it" with the Blizzard link and tag those lists
  in the footer. Keep missing and pre-raid lists visible by role.
- **Rows.** A CSS grid with ARIA table roles: star and rank, spec (class bar, BUG mark, note
  count), class, consensus (bar, score, letter, move arrow and ⚑ in fixed slots so a mark
  never shifts a letter), one column per outlet with its "changed" date under the header,
  a notes line (the two lists furthest apart on a split spec, then each moved letter), and
  ＋ compare and ▸ open. The notes column drops from 860 to 1099px (to 1019px until 2026-12-25);
  under 860px rows are cards, the column headers are hidden and every letter carries its own
  label (Grade, WH, IV, MB, AR). Anything explained by a `title` also has visible text. The Consensus header
  says how many outlets that role's table averages ("of 3 outlets" for tanks, which Archon
  does not rate).
- **Starred**: ☆ per row, kept in `localStorage` (`fst-starred`), and a Starred filter.
  **Compare**: ＋ picks up to three specs (a fourth replaces the oldest); the sheet is a
  focus-trapped dialog with role, rank, consensus, each outlet, spread, what moved, open
  bugs and note count. Mixed roles get a line saying ranks are within a role.
  The tray distinguishes roles that share a name. The comparison table keeps its
  row and column labels visible while scrolling. The dialog returns focus to its opener.
  Since 2026-12-22 (audit item 12), Tab also scrolls the table until the focused link is clear
  of those labels and the edges. A browser's own focus scroll skips a link that is partly in
  view or under a pinned cell: the first link was hidden at 320px, the third cut off at 360 to 390px.
- **Links.** `#dps`, `#tank` and `#healer` pick a role, on arrival and on Back.
  `#spec=<id>` (2026-12-08, the link each spec page uses) shows every role, clears the
  Starred filter, opens that spec's row when it has something to open, scrolls it to just
  under the sticky column header and puts focus on its ▸ or ☆ button; an id that is not
  in the roster is ignored. The comparison link preserves two or three IDs
  in selection order (`#compare=<id>,<id>[,<id>]`). Sort, stars and the
  outdated-list filter stay local.
- **Touch.** Under `pointer: coarse` every control is at least 24px both ways and the main
  ones 40px. Motion follows the OS reduced-motion setting.

**Asked for on 2026-12-07.** The hotfix feed is built (`data/hotfixes.json` above), and so
is the creator-take lane (`data/creators.json` above, `.claude/skills/watch-creators/`):
wanted most once the raids open on 2026-12-09. Owner decisions for it, same day: a scheduled
Claude run locally (not an Action) distils new creator videos into short cited takes
and opens a pull request, which the maintainer merges, so nothing is published unattended; takes are
display only; and the creators to track are proposed to the maintainer as a list and approved before
anyone is tracked. **The maintainer approved seven on 2026-12-08** (three guide authors and four
general channels; the list is `data/creators.json`, each with its `approved` date), and the
scheduled review runs the skill each morning after the
hotfix Action. Names the maintainer was shown and did not pick stay out until the maintainer says otherwise.
**Since 2026-12-11 (owner decision) the same morning run reads the tier lists and the
Warcraft Logs medians** (step 4 of the skill, through the `refresh-tiers` skill's
"Scheduled run" section) and puts the read in the same pull request.

## Sources (as of 2026-11-30; Archon added 2026-12-12)

| Outlet | Pages | Scale | Dates | Access |
|---|---|---|---|---|
| Wowhead | DPS, Tank, Healer PvE rankings | S-D | "Updated" line + changelog table | plain fetch and Chrome both work |
| Icy Veins | PvE (raid) DPS, Tank, Healer | S-D | changelog ("15 Nov. 2026: ...") | HTTP 403 to automated fetch; read in Chrome |
| Mobalytics | DPS, Tanking, Healing | S-C | "Updated on" only, no changelog | client-rendered; read in Chrome |
| Archon | Hyjal Summit DPS, Healer (Throughput); no tank page | S-C | daily rebuild time, no changelog | `__NEXT_DATA__` in Brave |

Left out (recorded in `notListed`): Mobalytics "by Progress" lists (one vote per outlet),
wow.gg (no Forever list found), PvP lists (out of v1 scope, owner decision), boosting or
gold-selling sites, and Archon's other lists (Popularity, Barrow Deeps, tanks; below).
(Warcraft Logs numbers sat on this list until they were added on 2026-12-10; see below.)

**Archon as an outlet, owner decision 2026-12-12** ("Add as recommended", after a read of
all six of its lists in Brave and a simulation of each against the consensus).
- **What it publishes**: DPS, Tank and Healer lists for Hyjal Summit (20-player) and Barrow
  Deeps (10-player), each by two metrics, Popularity (the view a page opens on) and
  Throughput, built from Warcraft Logs Forever data over the last 14 days and rebuilt daily
  at 12:00 UTC. Letters S to C. No Onyxia list and, despite a "Dungeon tier lists" heading,
  no dungeon list. The data is in each page's `__NEXT_DATA__`; the procedure and the traps
  are in the refresh-tiers skill, "Archon".
- **What counts**: Hyjal's Throughput lists for DPS and healers. Throughput because
  Popularity measures what is played, not how it performs (it matched today's consensus
  letter on 8 of 25 specs; Throughput on 20 of 25). Hyjal because one outlet gets one vote
  (hard rule 2) and it is Archon's default and its largest sample (218,562 DPS parses that
  day against Barrow's 143,078). **No tank page**: Archon's tank Throughput list ranks tanks
  by the damage they deal, which is why the Warcraft Logs lane shows tanks nothing.
- **What it moved on landing**: 2 consensus letters (Frost Mage D+ to C, Restoration Druid
  A+ to S) and 4 ranks; 22 consensus scores shifted within their letters.
- **Two things to know**. It is log-derived like the Warcraft Logs lane, but that lane is
  display only, so nothing is counted twice; it is still a data-driven vote beside three
  hand-written lists. And it has no changelog, so "letters changed" reads "not stated"
  and its page date is the day of its newest rebuild, which means it never reads as older
  than a hotfix.
- **The page with four outlets** (measured with web fonts against the three-outlet build,
  same data otherwise): the first row sits where it did at 1440x900, 1024x768, 1020 and
  375x812, 2px higher at 860 to 900 and 19 to 49px higher at 800 and 360. To get there:
  the grid's fixed columns were trimmed (id 46px, class 64px, outlets 82px, actions 56px,
  gap 8px; spec keeps a 180px floor from 1020px, where the notes column is 8px narrower
  than before), and at 860 to 1019px every row had overflowed by about 40px until the
  same trim; the phone card's letter line has narrower gaps and a 20px bar, so all five
  letters stay on one line; outlets with no changelog are named together on the "Letters
  last changed" line, and under 1020px that clause folds away (column headers say "no
  changelog" from 860px, and the footer gives it everywhere); the Hotfixes chip leaves off
  outlets at 0 (Archon always is); the status line gives the read date short and the
  outlet count per role ("3–4 outlets" with every role shown). Left as it is: at 860 to
  1019px, two more long spec names end in an ellipsis than before.

**Archon's build pages, as read 2026-12-11** (in Brave, after the maintainer pointed at
`https://www.archon.gg/wow-forever`).
- No tier list: `/wow-forever/tier-list` answered 404, and its 12-09 news post on the
  raids announced none. Its Forever section is "Meta builds for every spec": one dungeon
  page per spec, the most popular talents, gear and consumables from Warcraft Logs data over
  the last 14 days (the top 50% of parses). There is no raid build mode. Its "Class & Spec
  Balance" and "Raid Rankings" links go to Warcraft Logs' Forever statistics and rankings
  pages, which the WCL lane already reads.
- 28 build pages, one per talent tree plus **Guardian** (the bear tank; "feral" is the cat).
  The short address `/builds/<spec>/<class>` answered 404, so a link names the full view
  the class page links: `/builds/<spec>/<class>/leveling-dungeons/overview/dungeon/endgame-dungeons`
  until 2026-12-12 (the raid view since; below).
- **Owner decision 2026-12-11, "Link per spec + watch".** Each spec's drawer (its last
  line) and spec page (a "Builds" section) link that spec's Archon page. `src/archon.mjs`
  holds the slugs, read off Archon's Classes & Specs page that day, and the reasons; the
  payload carries the address as `spec.archon`, which nothing reads for a letter or a
  number. The morning run checks whether its 28 build addresses still match (refresh-tiers,
  "Scheduled run"). (Until 2026-12-12 Archon was in `notListed` and the watch looked for a
  tier list; it found one that morning, and the outlet above followed.)
- **Owner decision 2026-12-12, "Switch to raid view".** That day the class page linked a
  Hyjal Summit (20-player) view instead of the dungeon view above, so `ARCHON_VIEW` is now
  `20-player/overview/normal/all-bosses` and every link is the spec's "Hyjal Build" page:
  the most popular talents, consumables, enchants, professions, race and crafted gear in
  Hyjal over 14 days. All 28 answered with their own "<Spec> <Class> Hyjal Build" title.
  Archon answers 200 for an address it does not know (with a generic title), so the title
  is the check. The drawer and the spec page call it "Archon's Hyjal Summit build page" and
  say it is "not Archon's tier list"; a build test pins the view.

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
  not known; ask the maintainer before probing again.
- **Owner decision 2026-11-30: add WCL numbers after the 12-09 unlock.** v1 ships with the
  letters only. Once the raids are open (and only when the maintainer asks), a session reads WCL's
  Forever pages in Brave and proposes which numbers to show, plan-first, under hard rule 7.
  The local API client is used only if the maintainer OKs it at that point.

**Warcraft Logs, as read 2026-12-10** (the day after the unlock, the maintainer's go-ahead that day).
- All six statistics pages (three raids, damage and healing) loaded in Brave with no
  challenge, and each listed every DPS and healer spec. The API was not used.
- Defaults on `zone/statistics/<zone>`: "All Percentiles", "Over a Range of 2 Weeks",
  "Current Standings", "Aggregate Using Normalized Scores". The median is `dataset=50`.
- Tanks appear only under damage, so the tracker shows them nothing (the data model section).
  The DPS bear is "Feral"; "Guardian" is the tank.
- **Owner decision 2026-12-10: "Median per raid"**, read with each tier refresh (every
  morning since 2026-12-11). The procedure is step 7 of the `refresh-tiers` skill.

## Refresh

Every morning in the scheduled run, since 2026-12-11 (owner decision), and in Claude in
Chrome whenever the maintainer asks: `.claude/skills/refresh-tiers/SKILL.md` is the procedure, with
the per-outlet extraction scripts and their traps. Its "Scheduled run" section says what the
morning run does differently: Brave picked by device id, the diff in the pull request
instead of the chat, the apply on the branch, and Warcraft Logs all or nothing.

The class Discords are a separate pass, `.claude/skills/discord-scan/SKILL.md`: the server
table (guild ids, Forever channels, which roles count, which servers open on a ban-trap
channel), the safety rules and the reading recipe. First run 2026-12-07: eight servers read, ten
notes, seven bugs.

Creators are a third pass, `.claude/skills/watch-creators/SKILL.md`: approved creators'
YouTube feeds, captions through yt-dlp, takes into `data/creators.json`, any unsummarised
hotfix day filled in, the open bugs held against each new hotfix day, the morning tier read
(since 2026-12-11), and a pull request for the maintainer. It never pushes to `main`.

## Left out of v1 on purpose

PTR tracking, forecasts, WCL numbers beyond the per-raid medians (per boss, per bracket, tank
damage, the API), and a refresh that publishes letters without review, with the retail
tracker's gates. (The morning read since 2026-12-11 is not one: it lands in a pull request,
and the maintainer's merge is the review.)
Add any of them only when the maintainer asks. (A GitHub remote and hosting were on this list until
the maintainer asked for them on 2026-12-07; the Discord lane, the hotfix feed, whose daily Action
reads no outlet and moves no letter, and the creator-take lane were added the same day.
Takes are display only: they are not an expert panel and feed no forecast.) The community
bug tracker several servers point to, `github.com/ClassicWoWCommunity/forever-bugs`, is not
a source; adding it is an owner decision.

## Layout

```
data/     specs.json · sources.json · scales.json · reads/<date>.json ·
          reviews/<date>.json (morning checks, including unchanged reads) ·
          discord.json (expert notes and known bugs from the class Discords, display only) ·
          hotfixes.json (Blizzard's class hotfixes by day, display only) ·
          creators.json (approved creators and their takes, display only) ·
          warcraftlogs.json (median log score per raid for DPS and healers, display only)
src/      normalize.mjs (scores, bands, consensusFor) · validate.mjs · apply-ratings.mjs ·
          warcraftlogs.mjs (the log lane's addresses, validator and per-spec view) ·
          archon.mjs (each spec's Archon build page: the slugs and the address) ·
          load.mjs · changes.mjs (what moved between reads) · hotfixes.mjs (thread parser,
          merge, the page's feed) · fetch-hotfixes.mjs (reads the thread and the approved posts) ·
          tuning-posts.mjs (the morning look for posts outside the thread) · build.mjs (payload, CSP,
          the static table, writeSite) · template.html ·
          spec-page-plan.mjs (page addresses and closest ranked peer by role) ·
          render-spec-page.mjs + render-role-pages.mjs + render-raid-page.mjs + spec-page-template.html ·
          analytics.mjs (counter settings and visit pixel) ·
          daily-status.mjs · check-morning.mjs · recover-read.mjs ·
          serve.mjs (preview the tracker, assets and generated static pages) ·
          indexnow.mjs (the IndexNow key, its key file's name, and the deploy's last job:
          post the live sitemap's addresses to api.indexnow.org, never failing a deploy) ·
          assets/ (brandmark.svg, apple-touch.svg, the two PNGs and favicon.ico drawn from them;
          og-card.html and the og-card.png drawn from it)
test/     normalize · validate · apply-ratings · changes · build · discord · hotfixes · indexnow ·
          workflows (action pins, the deploy check's shape, README and LICENSE) ·
          creators (+ fixtures/creators.mjs, made-up creators for the tests) ·
          fixtures/warcraftlogs.mjs (made-up log medians for the validate, build, spec-page
          and browser tests) ·
          spec-pages (one table row and one page per spec, every letter against the
          payload, the sitemap against the files written, hostile names as text) · serve ·
          raid-page (the pre-raid page against its two reads and the benchmark) ·
          ui and landing-ui (browser tests of the interactive tracker and landing pages) ·
          daily-review and morning-check (morning branch receipts and scheduled verification)
.claude/  skills/refresh-tiers/, skills/discord-scan/ and skills/watch-creators/ (each
          SKILL.md + log.md) ·
          launch.json (serve on 8318)
README.md · LICENSE (MIT, as the retail repo; both added 2026-12-08, and a test holds the
          README to the live address and the commands)
.github/  workflows/deploy.yml (push to main, test, build, publish, verify home
          and every static page, then attempt IndexNow) ·
          workflows/ci.yml (Chromium, Firefox and WebKit on pull requests, main pushes
          and manual runs. The regular suite runs in deploy.yml on main pushes.) ·
          workflows/morning-review.yml (daily independent coverage check, read only) ·
          workflows/hotfixes.yml (daily: read the hotfix thread, commit data/hotfixes.json
          when it changed, start the deploy; the one workflow that pushes to main)
dist/     index.html + favicon-192.png + apple-touch-icon.png + favicon.ico + og-card.png + robots.txt + the IndexNow key file +
          sitemap.xml + specs/<slug>.html + roles/<role>.html + raids/pre-raid-lists.html (generated, gitignored)
```
