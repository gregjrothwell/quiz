# Pack freshness — knowing before a round is all repeats

> **Owner: Greg Rothwell. Last updated: 18 December 2026. Budget: 250 lines.**

**Greg, 5 October 2026:** "we need a regular check for if question packs are
exhausted to keep them fresh." On that day Catchphrase (30 of 30 asked) and
Sleeves (105 of 104) were both spent, and nothing had said so: Sleeves had
simply stopped being picked after 30 September.

## What is already there

- `seasons/{season}/asked/{packId}`: the ids each pack has served this season,
  read and merged when a round starts. It is capped at 500 (`ASKED_LIMIT`) and
  resets with the season.
- `npm run asked-probe` prints those counts, but **not the pack sizes beside
  them**, so "30 ids" reads the same for a pack of 30 as for one of 1,500.
- `npm run read-games` shows the last rounds by pack and length.
- The office plays about **two rounds a working day**, mostly around 08:50 and
  14:00–15:00, at 10–25 questions.

## The story — approved by Greg, 5 October 2026

> As Greg, I want to be told when a pack the office plays is running out of
> unseen questions, so I can grow it before a round turns into repeats.

1. **`npm run freshness`** prints, per pack: its size, the ids asked this
   season, how many are unseen, and **fresh rounds left** (unseen divided by the
   median length of that pack's recent rounds, or 15). It also shows the rounds
   played in the last 14 days. It is read-only, through the Admin SDK, at about
   30 reads.
2. **Low** means a pack played in the last 14 days has fewer than **two fresh
   rounds** left. Packs nobody plays are listed but never flagged, as the
   growth rule says.
3. **It runs on its own every weekday at 08:30 on this Mac**, before the
   morning round, through a launchd agent; a missed run happens on wake. **If
   anything is low, a macOS notification** names the packs. Nothing is shown
   when all is well. The full table goes to `.cache/freshness-latest.txt`.
   *This is a standing job on Greg's Mac, so it needs his explicit yes.*
4. **Proved both ways:** a run with the threshold forced above a pack's count
   notifies and names it; a normal run with nothing low stays silent.
5. No change to the app, the rules or the season documents.

**Not in v1:** telling the quizmaster in the app ("about one fresh round of
Sleeves left") at the end of a round. That costs nothing in reads, because the
asked list is already in hand at the start of a round, but it is a client change
and reaches whoever hosts, not necessarily Greg. A good second step.

## Built — 5 October 2026

`scripts/freshness-core.ts` (pure, 11 tests) and `scripts/freshness.ts`,
`npm run freshness`. **First live reading, the same afternoon:** Catchphrase
0.0 fresh rounds, Sleeves 0.8, both LOW; nothing else under 1.6. Sleeves shows
92 asked of 104, not 105, because 13 asked ids have since left the pack. That is
why unseen is worked out from ids and not from the two counts. Catchphrase's 30
of 30 matches `asked-probe`.

**Proved by hand:** today's stamp makes `--if-due` do nothing; without it the
check runs, notifies and stamps. A missing key notifies once (`freshness-failed`)
and writes no stamp, so the next run tries again.

**Changed while building: launchd could not do it.** A launchd agent was
installed and failed at once with `/bin/zsh: can't open input file`. macOS
privacy protection keeps background jobs out of `~/Documents` without a Full
Disk Access grant, and the repo lives there. (Greg's T212 agents work because
they live in `~/clawd`.) The agent was unloaded and removed. Separately, in a
clean environment `node` was not on the PATH at all, because it comes from nvm.

**Greg chose a Claude scheduled task instead**, `quiz-pack-freshness`: weekdays
at 08:00, which the app runs at **08:12** because of its fixed offset
(`jitterSeconds` 725), and **on next launch if the app was closed**. The
guard moved from 08:30 to 08:00 so the warning lands before the morning round,
which has started as early as 08:47. Each run is a short Claude session, which
costs a little usage every weekday.

**Corrected the same evening: it read this checkout's packs.** With Sleeves grown to 168 on
the branch, the check called Sleeves fresh while the live site still served the 104 the
office had run through. It now fetches the live site's packs; `--local` reads the
checkout. Shown both ways: live Sleeves 104 / 0.8 LOW, local 168 / 5.0.

## Random Round's share — 27 November 2026 (PROJ-204)

**Blind until now.** A Random Round is kept as `packId: random`, with no source on its
questions, and no pack row is called `random`, so the check counted it against nothing.
Random Round is the office's most played round, so the 08:00 alarm could not flag a pack
drawn on only through it: Sleeves read "played 0". `asked` was already right, because the
host records asked ids per source (`src/host/prepare.ts`); only `played` and the rate were
missing.

**Now** each Random Round in the window gives every source its quota, from the engine's own
`quotasFor` over `RANDOM_SOURCES` (15 is 3,3,3,2,2,2; 10 is 2,2,2,2,1,1). `played` reads
`own+random`, and two columns are new: **per week** (questions taken both ways) and
**weeks left** (unseen over per week). A pack outside `RANDOM_SOURCES` (Fine Art, Theme
Tunes, Classical, Flags) gets nothing from them; tested. The quota is what the deal asks
of a source: one that ran short supplied less, which the record cannot show.

**Why a per-week column and not the share in the median.** A share is 2 or 3 questions
and a pack's own rounds are 10 to 20, so a median over both is the share. Measured on the
live fortnight: Catchphrase's own rounds were 10 and 20, its three shares 2 each; the
median of the five is 2, which would read **22.0 fresh rounds instead of 2.9**, and the
alarm would wait for fewer than 4 unseen. Fresh rounds stay "rounds of this pack alone";
per week and weeks left carry the real rate.

**The LOW rule is unchanged** (played, and under two fresh rounds). What changed is that
played now includes Random Rounds, so a pack used only that way can be flagged.

**Live, 27 November 2026, 20:46 before and 20:48 after**, `season-2`, the last 14 days
(11 kept rounds, 3 of them Random: 10, 15, 10):

| Pack | Unseen | Fresh rounds | Played (before → after) | Per week | Weeks left | LOW |
|---|---|---|---|---|---|---|
| Sleeves | 42 | 2.8 | 0 → 0+3 | 3.5 | 12.0 | no |
| Catchphrase | 44 | 2.9 | 2 → 2+3 | 18.0 | 2.4 | no |

Nothing else changed LOW: Fine Art (own rounds only) is LOW before and after. This
fortnight held three Random Rounds; the four-week hand count behind PROJ-203 had ten, so
per week moves with the window (Sleeves read about 7 a week there, 3.5 here).

## Ladder levels — 18 December 2026 (PROJ-244)

**Greg, 18 December:** Best of British warned "Out of easy questions" in The Ladder while
that morning's check called it fresh. It was: 1,306 unseen, **every one medium** (0 of 54
easy, 0 of 44 hard). The check counted a pack whole; The Ladder asks for about 30% easy
and 30% hard (`rampPlan`).

**Now** the table has easy, medium and hard unseen columns. A level is **short** — starred,
the row LOW, the notification says "out of easy and hard for The Ladder" — when fewer are
unseen than one Ladder round of this pack's own length asks for (5/5/5 at 15, 3/4/3 at 10),
on a pack that **has** that level and played **its own** round in the window. Random Round
never climbs, so its shares do not arm it; `games/` does not record which level a round was
played at, so any own round does. Greg's calls: the fallback stays as it is (2a), more
rated easy and hard questions later (3).

**Live, 18 December 10:06**, `season-2`: Best of British **0\* / 1296 / 0\*, LOW**, the only
row starred. Also out of a level but not armed, because only Random Round or nobody drew
on them in the fortnight: Catchphrase easy 0, Sport hard 0, Name that Tune hard 0. Every
other pack has a Ladder round of each level left. **Not covered:** whether a round was
played as a Ladder at all, so a pack played only as Mixed can be flagged for a level it
never needed.

