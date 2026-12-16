# Catchphrase — the eighth batch

> **Owner: Greg Rothwell. Last updated: 16 December 2026. Budget: 250 lines.**

Sixty more puzzles, **300 → 360 specs**, on the rules of
[`catchphrase-batch-7.md`](catchphrase-batch-7.md) and its mix. **Greg plays this round
blind**, so this file holds the batch's shape only; the puzzles live in
`scripts/hand-catchphrase-data.ts`. Ticket PROJ-238.

## Why — 16 December 2026

- **Asked for in this work's brief:** live `npm run freshness` that morning had Catchphrase at
  **62 of 284 unseen**, taken at about 11 a week (direct rounds plus its share of Random
  Round): about 5.6 weeks left. Sixty specs written, drawn, picked and shipped, aiming at about
  fifty in, as batch 7 did (60 written, 51 shipped): about ten weeks. Written by a subagent, as
  batches 3 to 7 were, in the same checkout as two other packs' agents.
- **Batch 7 went live 27 November, 21:17 GMT** (#218: 51 in, 9 dropped, pack 284).

### Measured — read-only, 16 December 2026

`read-games -- --last 100`, then `--game` on every round kept since #218 merged, ids mapped to
specs through `stableId`. **Hit** is right over seats: a silent seat is a miss. The `--game`
output was saved to files and read by a script that prints counts only.

23 rounds were kept since then; 3 were harness runs (`rank-harness`) and were left out. Of the
other 20, **12 served Catchphrase, every one a Random Round**; the 8 rounds of single other
packs served none. **There has been no direct Catchphrase round since 27 November**, so no
bonus slot either. **33 Catchphrase questions, 205 seat-answers**, no question served twice.

| Since 27 Nov | Questions | Seat-answers | Hit | Answered | Right of answered |
|---|---|---|---|---|---|
| **All** | **33** | **205** | **71%** | **96%** | **74%** |
| Batch 4 (91–120) | 3 | 21 | 57% | 90% | 63% |
| Batch 5 (121–180) | 4 | 24 | 63% | 88% | 71% |
| Batch 6 (181–240) | 7 | 41 | 68% | 95% | 72% |
| **Batch 7 (241–300)** | **19** | **119** | **76%** | **98%** | **77%** |
| Scene | 7 | 46 | 80% | 93% | 86% |
| Rebus | 11 | 73 | 70% | 97% | 72% |
| Lettered | 4 | 25 | 68% | 96% | 71% |
| Sound-alike | 11 | 61 | **66%** | 95% | 69% |
| Labelled medium | 9 | 59 | 85% | 97% | 88% |
| Labelled hard | 24 | 146 | 65% | 95% | 68% |

**Batch 7 alone, by kind:** scene 3 questions, 76%; rebus 9, 70%; lettered 2, 91%;
sound-alike 5, **81%**, none under 50%. Medium 4, 86%; hard 15, 73%. Exactly: **90 right of
119 seats, 75.6%**. Of its 19 questions, 7 went 100% and 2 under 50%. **19 of its 51 shipped
puzzles have been served.** The seven shipped "weaker than written": 3 served, 17
seat-answers, 76%.

What it says, and what it cannot:

- **Batch 7 landed in band:** 75.6%, over the band's ~75% top but under the ~78% push-harder
  line, and everything served since is 71%. Batch 6 had read 78% on the same measure.
- **Sound-alike is no longer the outlier in batch 7:** 81% on 5 questions, against 49% across
  all batches at the last count. Writing every pun on things easy to name and draw worked, as
  far as five questions say. Across the window it is 66%, within 4 points of rebus and
  lettered; 2 of its 11 questions went under 50%, against 10 of 19 last time.
- **The labels separate now:** medium 85%, hard 65% across the window (batch 7: 86%, 73%).
- **All of it is Random Round. n is 33 questions in 12 rounds, 19 of them batch 7's;** none
  from batches 1–3. Thin below the whole.

### The mix — Claude's assumption, for Greg to overrule

The rule in the brief, as batch 7's: aim for **~60–75%**; in band, keep the mix; below ~55%,
ease off; above ~78%, push harder; too thin, keep the mix.

- **In band on both readings (75.6% and 71%), so batch 7's mix is kept, count for count:**
  12 scene, 20 rebus, 12 lettered, 16 sound-alike; 48 hard and 12 medium. A test holds the
  kind mix to the seventh's.
- **Sound-alikes written as batch 7's:** one thing easy to name and draw; no wrong option that
  sounds like it.

## Built — 16 December 2026: 300 → 360 specs

| Kind | Count | Hard | Mr Fries |
|---|---|---|---|
| Scene (one literal saying) | 12 | 8 | 10 |
| Rebus (two things make it) | 20 | 14 | 16 |
| Lettered (a word or number) | 12 | 10 | 12 |
| Sound-alike | 16 | 16 | 14 |
| **Total** | **60** | **48** | **52** |

- **48 hard, 12 medium, no easy:** 80%, batch 7's share exactly. **Literal scenes: 12.**
- **12 carry lettering**, all the lettered kind, all of it digits; none of it is the answer.
  Four answers are titles (a song and three books), one a Shakespeare line, three bingo or
  darts calls.
- **Mr Fries in 52 of 60.** Left out of 8, where another figure or object is the clue or a
  cast stands where he would.
- **Batch 6 and 7's lessons, applied to all sixty:** any figure beside him is described first;
  the 9 numbers that act say so first; 21 scenes say their object is plain or carries no
  writing, 3 of them lettered; piles are described by their look.
- **Order in the file as batch 7:** sound-alike 301–316, rebus –336, lettered –348, scene –360.

## Checks before drawing

Every check is case- and punctuation-folded, with a leading article ignored. All read local
files only; nothing touched live Firebase except the read-only game reads above. The checker
prints spec numbers, option positions and a code per check, never a phrase.

- **The answers were chosen from a checked pool.** 345 candidate answers were run through every
  answer check below before any wrong option was written, in three rounds; 174 passed, and the
  sixty came from those. The pool check printed one merged pass list, never a reason per
  candidate.
- **Wrong options, first run: 60 of 180 failed, across 40 puzzles.** By check (one can fail
  several): 49 already in the pack, 14 the right answer in another pack's vault, 12 a string in
  another hand pack's data, 9 carrying a pack answer inside them, 3 carrying a Blankety Blank
  phrase, 2 on the 2 October list, 1 used twice in the batch. One slug was already taken; renamed.
  79 replacements were checked in three more rounds; 19 failed. **60 wrong options swapped.**
- **One answer swapped after the first test run.** `no wrong answer is the right answer to
  another puzzle` caught a one-word answer sitting inside an earlier spec's wrong option: the
  one direction the checker had not looked. It was replaced by a rebus of the same difficulty
  and Mr Fries setting, and the checker gained that direction (the pool re-run: 168 of 345).
- **Final run, all sixty: 0 hits on every check.** No option the pack already uses (all 300
  earlier specs, the 16 dropped included; within the batch too). None on the 2 October list
  (`c113e46`). **No answer or wrong option carries a Blankety Blank phrase**
  (`overlapsWith`). **None is the right answer in another pack**: `.cache/vault.json` (15,969
  ids, 2 November) and `.cache/hand-vault.json` (2,785 entries, rewritten by other work at
  09:00 that day and re-checked after), and every string in the other hand packs' data. *Not
  re-read from the live vault.* No wrong option holds an answer; no earlier wrong option holds
  a new answer.
- **Kept, as batches 4 to 7 did:** 3 answers and 5 wrong options appear as an option in another
  published pack, never its right answer.
- **Earlier Quiz chats: not checked.** The harness refused the read of the Claude Code and
  Cursor transcript folders (its auto-mode classifier, "Unauthorized Access"), and the brief
  did not name that check, so it was not worked around. **What is not covered:** whether any
  answer or option appears in an earlier chat that mentioned Catchphrase (decision 1 below).
- **No prompt names its answer, no lettering is its answer** (clean on the first run); no new
  slug is an earlier one, and no new id is already in either vault cache.

## Tests

`hand-catchphrase-data.test.ts`:

- **The seventh batch is now bounded** at `SEVENTH_END`: its `added` and its Mr Fries check stop
  at its own end. Its prompts were already pinned by hash when it was picked; unchanged.
- The seventh batch's *is sixty puzzles* failed with the sixty on the end and before the bound
  (`expected 120 to be 60`), with the one answer clash above: the gate.
- **The eighth batch** block, thirteen tests: sixty; **its 60 prompts pinned by hash before the
  draw**; never easy; mostly hard and no smaller a share of hard than the seventh; **the
  seventh's kind mix, count for count** (new); every kind set and at most a third one literal
  scene; each harder kind used; Mr Fries in more than half of this batch alone; no option the
  pack already uses; the repeat check reaching the seventh (deny and allow); no Blankety Blank
  phrase; only the lettered kind lettered (deny and allow); seeds absent or 1–3.
- **Proved on the data:** setting one sound-alike's kind to rebus turned the kind-mix test red
  (`expected [ 12, 21, 12, 15 ] to deeply equal [ 12, 20, 12, 16 ]`); the file restored byte
  for byte, green again.
- **Blind by construction:** new assertions report counts or spec numbers only.

## Drawn — 16 December 2026

**60 puzzles, 180 versions, all on the MacBook, in one run: 0 failed, 0 pauses**, 09:02–18:24
UTC (9 h 22 min, the Vision read included). 301–343 drew at a median 5.3 min a puzzle
(5.1–11.6). From about 13:10 the Mac was swapping hard (about 34 of 35.8 GB used) while other
jobs ran, including a local model this work did not start and left alone: 344–352 took
21.9–46.6 min each, 242 min together. 353–360 drew at 8.8–9.2 min. A restart between puzzles
was asked for and then called off; the draw was left to finish. **Battery 57–61% on AC all
day**, at times "not charging"; never near the 20% pause line. `draw.log` and `run.json`
carry no slug (counted); mflux's console, which names each file, went to a scratch file
never printed.

## Picked — 16 December 2026

From contact sheets numbered as `draw-overnight`'s are, then every picked version at full size,
copied to numbered files so that no path named a slug. **The four checks, as batches 3 to 7;
where no version passed, dropped, not redrawn.**

| Specs 301–360 | Count |
|---|---|
| **Shipped** | **39** |
| Version 1 / 2 / 3 | 16 / 13 / 10 |
| Redrawn | 0 |
| Dropped, `misdrawn` | 21: numbers 303, 304, 313, 318, 320, 321, 322, 326, 329, 333, 335, 336, 337, 344, 345, 346, 348, 351, 353, 357, 358 |
| Dropped, `spoiled` | 0 |

**Drops, by the check no version passed:**

- **Reads as the phrase: 15.** In 9 (304, 320, 321, 326, 333, 335, 351, 353, 357) the one
  detail the puzzle turns on was missing or drawn as something else; 304 and 333 also drew a
  second figure like him, and 353 drew him off model. In 6 (303, 318, 322, 329, 336, 358) a
  wrong option described the picture as well as the answer.
- **A lettered puzzle lost its number in every version: 5** (337, 344, 345, 346, 348). In 344
  the one version that kept it merged him into the number. Five of the nine acting numbers
  failed, against batch 7's one lettered drop of this kind: the form "standing like a person"
  held less well this time.
- **Only the asked-for lettering: 1** (313). Every version put numerals on clock faces in a
  scene that said nothing carries writing; batch 7's 258 was dropped the same way.
- **Mr Fries on model, no look-alike: 0** drops on that alone.

**Versions set aside where another passed**, where that decided the pick: Mr Fries off model or
merged 9 in 7 puzzles; lettering 4 in 2 (clock numerals, a numbered dartboard); the rest on
reading.

**Weaker than written, shipped: 15** (302, 306, 307, 310, 311, 312, 314, 323, 324, 331, 342,
343, 347, 349, 356). A detail the scene asked for is missing or changed, but the picture still
supports the answer over the wrong options; 342, 343 and 347 are lettered and show their
number, not acting. The first to relabel or retire once played.

**By kind, shipped:** scene 8 of 12, rebus 11 of 20, lettered 7 of 12, sound-alike 13 of 16;
32 hard and 7 medium; Mr Fries in 35.

**Vision, and a look by eye, on the 39 shipped:**

- **7 lettered:** 5 read only their asked-for characters; 1 (338) read nothing; 1 (341) read its
  number plus stray letters and digits, checked by eye at twice the size: grass tufts and
  stumps, no other writing.
- **32 unlettered:** 29 read nothing; 3 (305, 306, 323) carry a stray read, each checked by eye
  at twice the size: a shawl's fringe, grass dots and rings. Marks, not writing.
- **None names its answer** (`write-catchphrase-pack` refuses one that does;
  `catchphrase-gate.test.ts` holds it offline). Every shipped version was looked at whole for
  writing Vision missed: none.

## Written — 16 December 2026

- **Published Catchphrase: 284 → 323** (8 easy, 112 medium, 203 hard). 39 new stills under
  `public/packs/images/`, 91–172 KB, named by hash; none removed. **The 284 earlier questions
  are byte-identical and in the same order.** `index.json` changed only Catchphrase's count and
  split; `ATTRIBUTION.md` not at all. The writer ran inside the shared lock, held only for the
  writer; its log carries 0 lines with "rror".
- **Sealed:** no question carries an answer field; `src/questions/seal.test.ts` passes.
- **`.cache/hand-vault.json`: 2,870 → 2,909 entries**: 39 added, one per new published id;
  none removed or changed. **Not seeded.**
- **`catchphrase-gate.test.ts`, both ways:** between the pick and the writer it failed once
  (*every picked spec shipped a drawing that was read*: the new picks had no picture text yet), and
  passed once the writer ran. Unchanged.
- **Runway:** 62 unseen at the morning's count plus 39 is about 101, about 9 weeks at 11 a week,
  short of the ten aimed for because 21 were dropped against batch 7's 9.

## Go-live, not done

1. `seed-vault -- --pack catchphrase`, then `host-room -- 10 --pack catchphrase`.
2. Ships in that day's release PR (CLAUDE.md). Merging deploys: Greg's words.

## For Greg

1. **The earlier-chats check was not run** (above). Allow the read and it can be run against
   the sixty before go-live, or accept the gap.
2. **A top-up toward fifty shipped:** 39 shipped, against batch 7's 51. With the coordinator.
3. **313's clock numerals:** dropped under the rule, as batch 7's 258 was. Keep the rule, or
   ship its best version.

## Evidence — 16 December 2026

- **Specs:** catchphrase tests, 6 files, 141 passed; typecheck and eslint clean on the changed
  files. The measurement read Firestore through `read-games` only and wrote nothing.
- **Pick and pack:** `src/questions/seal.test.ts` 114 passed; the six catchphrase test files
  (`hand-catchphrase-data`, `catchphrase-gate`, `catchphrase-draw`, `write-catchphrase-pack`,
  `catchphraseBonus`, `blanks-core`) 141 passed; `npm run typecheck` clean; eslint clean on
  the three changed scripts. **Not run here:** the full `npm test`, `build`, `check-bundle` and
  e2e (the lead's). No live Firebase read or written after the measurement.
