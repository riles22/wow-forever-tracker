# watch-creators log

Newest first. One entry per run: videos read by outcome, takes added, hotfix scopes
summarised, anything blocked.

## 2026-12-11: 29 takes from four Perfect Gaming Weather videos, two trap bugs fixed, tier read

Scheduled run. Seven creators polled, all seven feeds answered. 26 videos were new (on or
after 2026-12-01, not in `seen`): the newest 12 were taken, as the skill caps it.

- **Read, by outcome (11):** `takes` 4 (Perfect Gaming Weather: `JUKOd3LED88`, the Dec 8
  sim tier list of all 20 DPS specs; `-8YdMMzZWHo` mage builds; `eHYrdpcYgTA` rogue builds;
  `bTauJbayNVk` hunter builds); `none` 6 (`Isud8g1YFf4` raid difficulty news and
  `nBbPvfUTx3U` tier tokens, both Good Game Azeroth shorts; `ebqHhFnunw4` healing UI,
  `LAQKljwPiOM` and `ehh7NUdSG4Y` Doublezug healer guides; `wZYs3wXjp7w` Resto Shaman raid
  prep: how to play, no view of standing); `stream` 1 (`RHKEF6T1i0Y`, Riyani, 8.6 hours).
- **Left unseen (1):** `Cb6VfIhT86Y` (Riyani) was live at read time (`is_live`), so it is
  neither a recording nor captioned yet.
- **Past the cap (14), left unseen:** `uGwDZ4ctu-Y`, `lG_5H4fuN5I`, `duQv42p8eGI`,
  `I9ZUsFniPSc`, `wHq6IKwey2M`, `GztyBcWfspo`, `zsSNPOWMmDM`, `gEIyAurR9_0`, `5kpT-sdNdJ0`,
  `VzXWeh8ohbQ`, `MtyUx1C94KY`, `9roIZpVwvMA`, `hdn8ha6-ahI`, `BmabsA63iMI`.
- **Takes added (29), all Perfect Gaming Weather:** 20 from the Dec 9 tier list, one per DPS
  spec; 9 from the newer build videos (rogue, hunter and mage specs), which supersede that
  creator's tier-list take on the same 9 specs. Live: 20.
- **Captions:** one track (`en-orig`) per video with `--sleep-subtitles 4`; all ten
  downloaded, no 429.
- **Hotfix scopes summarised (1):** 2026-12-10 (post 23): Hunter `fix` (Explosive Trap and
  Frost Trap), class-wide, no `reach`; plus a day note on the raid tuning. Post 22 (Dec 9)
  has no class lines and no day on file; it was read whole for the bugs anyway.
- **Open bugs held against Dec 10 (and post 22):** `hunter-explosive-trap-first-hit` and
  `hunter-explosive-trap-overwrite` marked fixed (Blizzard's notes say the trap now hits
  consistently, triggers Entrapment, and stacks from several Hunters). The other five
  (Feign Death threat, Lone Wolf resummon, pet Claw autocast, power-shift macros, Vanguard
  charge macro): nothing. `scan.hotfixesThrough` and every open bug's `hotfixesChecked` to
  2026-12-10.
- **Tier read:** all nine lists in Brave, 24 letters moved (Icy Veins' Dec 10 "Raid Launch
  data" update: 15 DPS, 3 Tank, 3 Healer; Mobalytics DPS, dated Dec 10: 3); 19 consensus
  letters moved. Wowhead unchanged. Warcraft Logs: all six pages read, every row changed
  (parse counts roughly tripled since 12-10). Archon: no tier list; 28 build paths match.
- **Test failure, not a data fault:** `test/validate.test.mjs` line 141 validates the live
  data with `today` pinned to 2026-12-10, so every date of 2026-12-11 reads as in the
  future. Left for Riley (a run may not edit tests).

## 2026-12-09: hotfix day Dec 8 summarised, reach written, bugs walked back (by hand)

Not a scheduled run; done in an interactive session alongside the `reach` and
`hotfixesChecked` change. No creator feed was polled.

- **Hotfix scopes summarised (3):** 2026-12-08 (post 21): Hunter mixed, Paladin fix,
  Warlock mixed, plus a day note on the stamina change. `npm run hotfixes` added the day.
- **`reach` written on 15 older scopes**, from the lines' own words and the Forever talent
  trees read live, Nov 6 to Dec 7: Priest's Shadow Focus, Vampiric Embrace and Shadowform
  lines to Shadow; the bear lines under Druid to Feral Tank; Protection's lines under
  Paladin; and others. Left class-wide: Mind Vision, Divine Spirit, the Hunter pet lines,
  the Shaman imbues, Hurricane and other abilities every spec or hybrid builds use.
- **Open bugs:** all seven held against every day from their own report through Dec 8;
  none fixed (details in the discord-scan log, same date).

## 2026-12-08: first run, 5 takes from one video pair, captions rate-limited

Scheduled run. Seven creators polled, all seven feeds answered. 19 videos were new (on or
after 2026-12-01, none seen before): the newest 12 were taken, as the skill caps it.

- **Read, by outcome (5):** `stream` 1 (`YgFxnIFiodc`, a 7.9-hour recording, not read);
  `takes` 2 (`qGcOCS8wai4`, `8wEXdO7ihgo`, both Good Game Azeroth); `none` 2
  (`iRmyp1FWQok`, `vningyPuHYk`: the stamina hotfix by class while leveling and in PvP, no
  view of a spec's raid or dungeon standing).
- **Takes added (5), all Good Game Azeroth:** Subtlety, Combat and Assassination Rogue and
  Survival Hunter from the 12-07 video; one Subtlety take from the 12-05 short, already
  superseded by the 12-07 one (same view, two days older).
- **Blocked (7), left unseen:** YouTube answered HTTP 429 on the caption download for
  `lG_5H4fuN5I`, `ivO2P1Wy2AM`, `duQv42p8eGI`, `I9ZUsFniPSc`, `wHq6IKwey2M`, `GztyBcWfspo`
  and `zsSNPOWMmDM`. One slower retry (one track, stopped at the first 429) was refused
  too. Their metadata read fine; none is a stream. They stay out of `seen`.
- **Past the cap (7), left unseen:** `gEIyAurR9_0`, `5kpT-sdNdJ0`, `VzXWeh8ohbQ`,
  `MtyUx1C94KY`, `9roIZpVwvMA`, `hdn8ha6-ahI`, `BmabsA63iMI`.
- **Hotfixes:** `npm run hotfixes -- --dry` read 20 posts, no change. Every scope has a
  summary and no post's `version` is above its `summaryVersion`. Nothing written.
- **Open bugs:** no hotfix day after `scan.hotfixesThrough` (2026-12-07, the newest on
  file), so the seven open bugs were held against nothing new. `data/discord.json`
  untouched.

Gotchas for the skill (not edited here: a run commits only the data files and this log):
- `--sub-langs "en.*"` asks for three tracks a video (`en`, `en-en`, `en-orig`), and the
  429s began on the second video. One track is enough; this run read `en-orig`, the
  auto-caption.
- yt-dlp here is 2026.07.04 and warns that it has no JavaScript runtime and no
  impersonation target. Captions still downloaded when not rate-limited.

## 2026-12-07: lane built, no creator approved yet

The data file, validation, page section and this skill were added. `creators` is empty: the
candidate list goes to Riley for approval first. No feed was read and no take was written.
