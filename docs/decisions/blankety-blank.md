# Blankety Blank — fill the blank

> **Owner: Greg Rothwell. Last updated: 16 December 2026. Budget: 250 lines.**

Greg's idea, parked 5 October 2026 as #1 in [`parked-ideas.md`](parked-ideas.md), picked up
6 October once #66 and #67 were live. **Version chosen by Greg, 6 October: a four-option pack
through the existing vault** — not the show's own rule, where you score by matching the room.
That one changes the reveal and scoring, and is recorded below as a later idea, not built.

**Greg plays it blind** (6 October), as he does Catchphrase: no phrase, answer or brand from
the pack appears in this file, in chat or in a commit message. Slugs are numbers
(`blank-014`), never the phrase. The examples below are deliberately **not** in the pack.
The puzzles live in `scripts/hand-blanks-data.ts` only.

## Why this shape

- **No engine change, no rules paste.** `firestore.rules` and `database.rules.json` name no
  pack ids (`grep` for `flags|sleeves|catchphrase` over both: nothing), so a new pack is
  data plus one entry in `PACK_IDS`. Friday 9 October's 30-seat game is untouched by it.
- **Four options, not typed answers.** Catchphrase settled this on 2 October from
  `read-games`: the office picks rounds it can get, and the rank race does the deciding
  ([`catchphrase.md`](catchphrase.md#why-this-round)).
- **Wiktionary is the source, and it checks both directions.** Every phrase is a Wiktionary
  entry title, so the right answer is a page that exists. Every wrong option, put back in the
  phrase, must be a page that **does not** exist — which is what catches a distractor that is
  really a known variant ("shepherd's" against "sailor's"). Probed 6 October: *every cloud has
  a silver lining* exists, *… silver spoon* is `missing`.

## Story

**As** an office player, **I want** a round where I complete a well-known saying, ad slogan or
TV catchphrase from four options, **so that** there is a quick, everyone-can-play round that
is not trivia recall.

Scope widened by Greg on 6 October from sayings alone to all three kinds. Slogans and
catchphrases carry a clue (the brand, the character or the show) unless the phrase already
names it, and the clue never contains the answer.

### Acceptance criteria

1. **A pack called Blankety Blank** appears in the lobby picker, with at least **60
   questions** and at least **15 at each of easy, medium and hard**, so every level fills a
   default round.
2. **Each question is a saying with one word blanked** as `_____`, and four options. The
   blanked word occurs exactly once in the saying, as a whole word, so the blank is
   unambiguous.
3. **Every phrase has a source that says it** (`npm run blanks-check`, live, kept out of
   `npm test`). A saying is an exact Wiktionary entry title; a slogan or catchphrase appears
   verbatim (case and punctuation aside) in the text of a named Wikipedia article. The date
   and result are recorded here.
4. **No wrong option is a real variant** (the same check). Put in the blank, a saying's
   distractor must not be a Wiktionary entry, and a slogan's or catchphrase's must not appear
   in its source article. A distractor that is a real variant is a second right answer.
5. **Sealed.** `public/packs/blanks.json` holds no answer; `seal.test.ts` passes over it
   unchanged.
6. **No overlap with Catchphrase.** No Blankety Blank saying contains a Catchphrase answer,
   or the reverse, so neither round gives the other away. The test reports a count, never
   the phrase, because Greg plays Catchphrase blind.
7. **Slugs cannot collide** with any other hand pack (the `am` bug: one vault id, two
   answers). All slugs carry a `blank-` prefix and the existing cross-pack test includes them.
8. **Seeded before it ships.** `npm run seed-vault -- --pack blanks` writes every answer and
   reads them back, before the deploy. An unseeded pack stalls at the first reveal.
9. **Played end to end** before it is called done: `host-room --pack blanks` (taught the
   pack here; it knew only sleeves and catchphrase) reaches a reveal that marks the right
   option.

## Evidence, 6 October 2026

| AC | Result |
|---|---|
| 1 | **140** questions: 64 sayings, 33 slogans, 43 catchphrases; **64 easy, 50 medium, 26 hard** |
| 2, 6, 7 | `blanks-core.test.ts`, 20 tests; the cross-pack slug test includes `blank-*`. `npm test` 1,311/1,311 |
| 3, 4 | `npm run blanks-check`: **140/140**, canary first (a known entry found, a known non-entry not) |
| 5 | `seal.test.ts` over 18 packs; `blanks.json` holds `id/question/options/category/difficulty` only |
| 8 | `seed-vault -- --pack blanks`: 140 added; re-run: **140/140 already correct** |
| 9 | `host-room -- 15 --pack blanks`, room `N9AS`, the local build joined in the browser pane: the vault refused three options and took one, the reveal marked it, the player scored +1,000. Question 2 rendered; no console errors |

**The first source run was 121/149, and what it caught is the reason it exists.** Three
distractors were real variants, each a second right answer: two words that make another
Wiktionary entry when put in one saying's blank, and two companion phrases that their own
show's or brand's article quotes beside the real one. Five sayings were near-misses of their
Wiktionary title and were corrected to it. Ten quoted phrases pointed at the wrong article
and moved to one that says them. **Nine had no article that says them and were dropped**,
not bent to pass. One more was dropped earlier for containing a Catchphrase answer. Dropped
numbers stay as gaps, since a slug is a vault id.

**Live 6 October 2026, 09:04** — #68, merge `28263ec`, gh-pages `3fbc003`. Live `index.json`
lists it at 140 (64/50/26); `blanks.json` carries no answer field.

**Not covered:** whether the office finds it fun, and whether the difficulty labels hold.
Both are judgements until a round is played (`read-games` after it).
**Spoiled for the test session only:** the first two questions in pack order were on screen
in `N9AS`. Greg did not see them.

## The American slant — 6 October 2026, branch `office-feedback-6-oct`

**Greg, after the first office round** (`RRGM`, 6 seats, 15 questions): "good but it felt like
there was an American slant". Read off `games/`: 6 of the 15 were slogans or catchphrases and
**4 of those 6 were American**, question 1 among them. Across the pack, **21 of 140**.

- **Dropped**, gaps kept: slogans 110–114, 116, 125, 126, 131, 132, 137; catchphrases
  224–228, 234, 235, 237, 238, 247. The test was where the brand, the campaign or the show is
  American. Kept as British in practice: 103, 124 and 133 (US-origin campaigns that ran for
  decades here) and every British version of a format (210, 216, 217, 229).
- **Added**, British: slogans 139–157 and catchphrases 249–265. Nine more drafted and
  **dropped before shipping** for want of an article that says them: 138, 143, 146, 148, 150,
  153, 155, 262, 266.
- `blanks-check`: the first run over the new specs was **141/157**; seven re-pointed to an
  article that quotes them, one distractor the source also quotes was swapped, nine dropped
  rather than bent. Then **148/148**, canary first. Levels **56/58/34**.
- **Not seeded and not deployed.** 29 new ids: `seed-vault -- --pack blanks` must run first.
- **Labels are judgements.** `RRGM`'s hard sayings went 1/6 on three of five; nothing new has
  been played.

## Batch 2 — 16 December 2026, PROJ-238

**Why.** Live `npm run freshness`, 16 December: **38 of 148 unseen** this season. The pack is
dealt only through Random Round, about 7.5 a week, so about five weeks were left. Target about
50 new, for roughly ten more weeks. Counts only below: Greg still plays this pack blind (D24).

**Do the labels hold?** `read-games -- --last 40`, then `--game` on each of the 18 Random
Rounds in it (verified 16 Dec, read-only): 42 Blankety Blank questions dealt, hit rate
**easy 88% (17), medium 76% (12), hard 54% (13)**. The levels order correctly, so the same
judgement was used. Hard catchphrases were the weakest cell (3 questions, 35%), so this batch
holds only 4 of them.

**Shipped: 54**, numbered on from each kind's last slug (`blank-066`–`086`, `158`–`173`,
`267`–`283`; `blank-266` stays a gap from October).

| Kind | Drafted | Shipped | Easy / medium / hard |
|---|---|---|---|
| Sayings | 50 | 21 | 5 / 8 / 8 |
| Ad slogans | 70 | 16 | 3 / 7 / 6 |
| TV catchphrases | 63 | 17 | 6 / 7 / 4 |
| **Total** | **183** | **54** | **14 / 22 / 18** |

Pack now **202**: 85 sayings, 51 slogans, 66 catchphrases; levels **70 / 80 / 52**. Hard was
the thinnest level (34) and the one the Ladder's finale draws, so it grew the most.

**Dropped, by reason** (drafts are not slugs; none was ever written to the data file):

- **No source that says it**, so refused by AC3 before it reached the file: 35 slogans and
  32 catchphrases. A drafted wording that the brand's own article words differently was
  rewritten to the article's wording (3 slogans) or re-pointed to the article that has it
  (1 slogan); none was bent to pass.
- **Would give a blind Catchphrase puzzle away**: 3 sayings. Each sat inside a *wrong* option
  of a Catchphrase puzzle, which `blanks-core.test.ts` does not look at (it checks answers)
  but `hand-catchphrase-data.test.ts` does from the sixth batch on, and it failed on one.
  Replaced with three other sayings. All 54 now screened against **every** Catchphrase option,
  right or wrong, all batches: 0 touch one.
- **Distractor a real variant**: 2 saying drafts had one that makes another Wiktionary entry.
  Both were later cut as editorial, and are counted there.
- **American**: 1 slogan that passed its source check (a US-company brand). American brands,
  campaigns and shows were not drafted at all.
- **Editorial**, so the batch stays near 50 and leans medium and hard: 26 sayings, 18 slogans,
  14 catchphrases. Reasons: an easy blank where the pool has most, two drafts that cue each
  other, too many from one product category, a second puzzle from a show already in the batch, a blank the
  grammar gives away.

**American share** (the 6 October test: the brand, campaign or show is American):
**0 of 148 before, 0 of 202 after.** The three US-origin campaigns kept then as British in
practice are unchanged, so that share falls from 3/148 to 3/202. One new slogan is a brand
owned by a US company with a British-made campaign, counted British as the existing
chocolate-bar slogan from a US company is. One new catchphrase is from the British version of
a US format, counted British under the October rule. Sayings are not part of the test.

**Checks, 16 December** (verified):

- `npm run blanks-check`: canary first, then **201/202**. All 54 new pass in both directions.
  The one refusal is **`blank-120`, shipped 6 October**: its distractor 2 now appears in its
  source article, which has changed since. Pre-existing and not touched here — the fix is one
  distractor swap, and it needs an owner's decision because the puzzle is live.
- **16 December 2026, Greg's call:** `blank-120`'s distractor 2 swapped for a new wrong option; answer, slug and vault answer unchanged. `blanks-check` **202/202**; the other 201 questions byte-identical to `f48b209`.
- `write-blanks-pack`: 202 questions written; `blanks.json` keeps
  `id/question/options/category/difficulty` only.
- `seal.test.ts` and every test that touches the pack (9 files, 299 tests): pass.
  `npm run typecheck`: clean.
- **Not seeded and not deployed.** 54 new ids: `seed-vault -- --pack blanks` must run first.
- **Not covered:** whether the new labels hold. Nothing new has been played.

### Not in v1

- **Match the room** — the show's actual rule. The modal pick is derivable on every client
  (they already hold every answer document), but the reveal and the scoring both change.
