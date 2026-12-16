# Theme Tunes, batch 3

> **Owner: Greg Rothwell. Last updated: 16 December 2026. Budget: 250 lines.**

**PROJ-238, branch `feat/pack-refresh-PROJ-238`. Built 16 December 2026, not live,
not seeded.** Its own file because [`tv-themes.md`](tv-themes.md) stood at 246 of
250 lines; that file keeps a pointer. Same rules as batches 1 and 2: D1 originals
only, and **blind**, so numbers only here. Scripts and working files:
`.cache/tv-themes/b3/`.

## Greg's call, 16 December 2026: hold the hard ones

> "These already seem quite hard so need a better balance" — Greg, on the 26
> below, the same day.

**Only the 5 easy and medium ship: 245, 246, 284, 287, 303** (easy 2 / medium 3;
2 British, 3 American). **Held, not deleted, 25**: the 21 new hard themes (234,
236, 250, 255, 256, 257, 261, 262, 264, 266, 268, 269, 270, 274, 275, 292, 293,
295, 296, 297, 299) and the 4 Americans below (281, 282, 290, 300). Each is in
`b3/held3.json` with its reason and Greg's words. Their specs are out of
`hand-themes-data.ts`, but every measurement, steer and audit offset stays in
`b3/`, so one comes back by adding its number to `b3/ship3.json` and running
`b3/emit3.ts`, then the writer.

- **Pack: 109 → 114 (easy 25 / medium 33 / hard 56).** The 109 earlier
  questions are byte-identical and in place: the live file (`master`) is a byte
  prefix of the new one.
- **Unseen after**, against the 13:15 reading: **8 easy / 13 medium / 32 hard
  (53)**, from 6 / 10 / 32 (48). The hard share of the unseen pool goes from 67%
  to 60%.
- **Title audit on the 114:** 113 clean, 1 shifted (005, already offset), 0 cut.
  None of the 5 is a clip with no words heard; 246 keeps its 1.9s start.
- **The American share rises: 15 of 109 (13.8%) → 18 of 114 (15.8%).** That is
  inside the one-in-six test (both tests in `hand-pack-quality.test.ts` pass), but
  above batch 2's share, which the brief said must not rise. With 2 British, no
  American fits under the old share. The way to keep it would be to hold 284, 287
  and 303 too, leaving 2 shipped and 15 of 111 (13.5%). **Open for Greg.**
- The 4 held Americans stay held. Under the one-in-six test alone, one more
  (19 of 115) would pass; a second (20 of 116) would not.

Everything below is the build as first reported: 26 shipped, before this call.

## Why

`npm run freshness`, 16 December 08:34: 58 of 109 unseen. Split by difficulty the
same morning (read-only Admin SDK, `b3/unseen.ts`): **7 easy / 12 medium / 39
hard**. Mixed rounds deal at random from the unseen pool (`selectQuestions` in
`src/engine/state.ts`), so the hard share of what is unseen is how hard a mixed
round runs. Brief: up to about 40 new originals, leaning easy and medium.

## Candidates

140 rows written by Claude, British first, in three waves (126, 11, 3). **68 were
not new**: 26 batch 1 had measured as re-recordings only, 1 as nothing, 3 batch-1
originals already cut or flagged, 29 batch 2 had measured as re-recordings only,
3 batch-2 cuts, 6 batch-2 nothings. **72 new candidates**, `theme-232` to
`theme-303`: 54 British, 18 American; drafted 5 easy / 20 medium / 47 hard. The
famous themes were taken or covers-only, as batch 2 found; what is left leans hard.

## Coverage

Batch 1/2's client, searches and classification (`b3/measure3.ts`), plus one
widening: where the spec's own search found no original, two more searches looked
for a recording by the credited artist or a listed co-credit. **The widening found
nothing the spec's own search had not**, so it changed no count.

| | Themes |
|---|---|
| **The original recording has a GB preview** | **49** |
| Only a re-recording by someone else | 16 |
| Nothing | 7 |

41 of the 49 match the credit exactly, 8 on a partial credit; the writer picks 48.
**The instrument was checked first:** a live spec classifies as *original* from
the cache, a Name that Tune song as *original* on a fresh search, and an invented
programme by an invented artist as *nothing*.

## The live-recording guard

Batch 2 asked for one before batch 3 ([`tv-themes.md`](tv-themes.md), "Found on
the way"). `pickThemeRecording` now refuses a recording whose **track or album
name** marks it live: "(Live)", "- Live", "Live at/from/in/on", "in Concert". The
album matters: one of batch 2's two live cuts says so only there.

- **Deny, on real data:** both batch-2 live cuts (133, 154) are refused from the
  cached search, one by track and album, one by album alone.
- **Allow:** `write-themes-pack.test.ts` gains three cases. With the guard line
  removed, the deny case **and** "takes the studio recording when the store lists
  a live one first" fail; with it, all pass. The third case, a title that merely
  holds the word, passes both ways, which is its job.
- **Nothing moved:** the 109 live specs rebuilt in memory with the guard
  (`b3/samepack.ts`) are byte-identical to the committed pack.

## Vetted before the audit

Booleans, categories and numbers only (`b3/vet3.ts`, `b3/detail3.ts`): credit
shape, re-record/live/remix/arrangement words, length, release year, every
alternative recording. **18 cut** (`b3/cut3.json`):

| Reason | Cut |
|---|---|
| Not the broadcast recording, or a later re-version | 6 (247, 276, 280, 288, 298, 302) |
| Unsure which recording: no release from the theme's era, or inconclusive | 6 (238, 254, 260, 263, 277, 278) |
| The theme cannot be pinned inside the recording (suite, excerpt, wrong cue) | 4 (251, 258, 272, 289) |
| Greg's 2 November three-flag rule | 1 (237) |
| The guarded writer picks nothing | 1 (291) |

**One steered:** 274's spec now names the credit of the theme's own era, so the
writer takes that recording rather than a later one by the same artist.

**A same-recording check, and it lied twice first.** `scratchpad/b3tools/samerec.py`
cross-correlates two previews. Its first version returned -1 for every pair (a
band-edge bug); its second could not tell a re-release (0.87) from two unrelated
orchestral tracks (0.62). The third correlates how each band moves in time, and
was calibrated before any reading was used: the same file 1.000, the same
recording on two releases **0.894**, the same band studio against live
**0.219 / 0.295**, unrelated tracks **0.053 / 0.069**. Then: 293's pick against
its 1972 release **0.969**, kept; 302's two picks against the 1966 original
**0.292 / 0.338**, cut, since the writer could not be steered to it; 263
**0.114**, cut as unsure, because previews of one recording can be different
thirty seconds and a low score alone does not prove a re-recording.

## The title audit

`tune-audit -- --pack themes`, 15s window, medium.en, over the 31 that passed
vetting: **30 clean, 1 shifted (283), 0 trimmed, 0 cut.** Over the whole pack
then (140): 138 clean, 2 shifted (005, already offset; 283).

**A stricter blind check** (`b3/partial3.ts`, batch 2's single-word check
retargeted): any one title word of 4+ letters inside 15s. Its control, 005,
is caught. It flagged 4 of the 31. The audit's own `chooseClip` was then run over
full-title and single-word hits together (`b3/clip3.ts`; its control reproduces
005's 2.5s / 10.6s exactly):

| | Verdict |
|---|---|
| 246 | shifted, starts at 1.9s |
| 250 | trimmed, stops at 12.6s |
| 300 | trimmed, stops at 13s (then held, below) |
| 283 | **unavoidable**, cut: its shifted clip still holds a title word |

24 of the 31 had words heard. **No words heard in 7** even with the silence
detector off (255, 262, 270, 274, 281, 282, 295), so nothing was looked at in them.

## The American share

**Before: 15 of 109 (13.8%).** 23 British themes passed everything, and with 23
the share stays at or under 13.8% only with **3** American. Taken: the easy one
and two mediums (284, 287, 303). **Held, audit-clean, 4** (281, 282, 290, 300).
**After: 18 of 135 (13.3%).** Both tests in `hand-pack-quality.test.ts` pass.

## Shipped: 26

*Superseded the same day: 21 of these are held (Greg's call, above).*

**Easy 2 / medium 3 / hard 21**: 23 British, 3 American. The pack goes from 109 to
**135 (easy 25 / medium 33 / hard 77)**. The 109 earlier questions are
byte-identical and in place: the old file is a byte prefix of the new one. By
kind: drama 9, children's 6, sitcom 4, factual 3, sci-fi 2, music 1,
entertainment 1.

Numbers: 234, 236, 245, 246, 250, 255, 256, 257, 261, 262, 264, 266, 268, 269,
270, 274, 275, 284, 287, 292, 293, 295, 296, 297, 299, 303. Three of them had an
option swapped before the audit (`b3/overrides3.json`): 299 because the
programme named had a theme by the same composer in the same style (AC4), 250
and 303 for an option a British office would know.

**Unseen after**, measured against the live season at 13:15 the same day: **8
easy / 13 medium / 53 hard (74)**. Before, at the same moment: 6 / 10 / 32 (48;
ten more had been asked since the morning's 58). The hard share of the unseen
pool goes from 67% to 72%.

**Drops by reason, all 72:** 16 re-recordings only, 7 nothing, 18 vetting, 1
title audit, 4 American share, 26 shipped.

## Wants an ear

- No words heard: 255, 262, 270, 274, 295.
- Recordings over 4½ minutes, where Apple's 30 seconds may miss the theme: 255, 275.
- Steered to the era's credit: 274.
- As before, the first office round's hit rate is the check; Greg cannot listen
  without spoiling them.
- *After Greg's call every number above is held; none of the 5 that ship is here.*

## Open for Greg

1. **The batch leans hard (21 of 26), so mixed rounds get a little harder**: the
   opposite of the aim. Of the 25 new easy and medium candidates, 8 passed and 5
   ship; the other 17 were covers-only, nothing, or cut in vetting or by the
   audit. Holding the 21 hard ones leaves 2 British, and the American share then
   allows none of the 3.
2. **Four audit-clean Americans are held** (281, 282, 290, 300). The first needs
   3 more British themes to ship without the share rising, each after it 6.

*Point 1 decided 16 December: hold the 21 (Greg's call, above).*

**Left for the release:** a What's new line; `seed-vault -- --pack themes`, then
`host-room --pack themes` on the last two ids (anchored lines only). *Correction,
16 December: after Greg's call the last two ids are 287 and 303, not 299 and 303.*
