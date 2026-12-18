# Quiz of the Year 2026

> **Owner: Greg Rothwell. Last updated: 18 December 2026. Budget: 250 lines.**
> **Status: live 18 December 2026** (#244, merge `637ccc6`, `index-DGl0RESh`; vault 167/167). Ticket PROJ-245. Counts in chat by default; Greg is not precious about blindness here (18 Dec).

## The ask

**Greg, 18 December 2026:** "Big full fat quiz of the year — UK specific general knowledge
questions covering 2026 questions only starting from January and ending at December."

## The requirements, challenged

Each has a named owner: Greg, from the line above, unless marked.

1. **"2026 only"** means the *event* happened in 2026, between 1 January and the research cut-off.
   Not "something that exists in 2026". Anniversaries are out unless the 2026 event is the subject.
2. **"Starting from January and ending at December"** is the format, and it is what makes this
   more than another General Knowledge pack. **A round walks the year in order.** Today no round
   can: the plain draw is a shuffle and the Ladder sorts by level (`src/engine/state.ts`, the draw
   at about line 859 and `buildRamp`). So this needs an engine change, small but real (call 5).
3. **"UK specific"** is the house rule (`CLAUDE.md`, 6 Oct 2026) made stricter: someone in a UK
   office who followed the UK news could answer it. A world story counts if it was big here; US
   politics, US sport and US-only culture are out.
4. **"December"** is unfinished. Today is Friday 18 December. Nothing after the cut-off date can
   be asked: no Christmas number one, nothing over Christmas. December will be thinner than the
   other months, and the round says so in its blurb.
5. **"Big full fat"** is size, and maybe round length (calls 4 and 6). Size is bounded by how long
   the pack is any use: a 2026 quiz is played from Christmas week to mid-January, then it is stale.
   The office plays about **two rounds a working day** ([`pack-freshness.md`](pack-freshness.md)).

### The constraint nobody asked about: what Claude knows

**Claude's training data ends in June 2026.** Everything from July to December has to be found
now, from sources, and January to June is checked against sources too, because recall is not
evidence. A wrong answer in a year quiz is worse than in General Knowledge: the room *remembers*
the year and will know. So the build is research first, questions second, and an independent
check of every question before the PR. That is most of the effort, not the code.

## The story

> As a player in the office at Christmas, I want a round that walks through 2026 a month at a time
> with questions about the year we actually had here, so that the last quiz of the year is about
> the year.

## What it is

- **A new hand-built pack, `year-2026`**, text only, four options, like every other text pack.
  No pictures (news photographs are licensed, and pictures are where loading has bitten), no audio.
- **The month is the category.** `category` is already shown as the chip on the question screen
  (`QuestionScreen.tsx:765`), so "March" sits above a March question with no screen change.
- **Rated easy, medium, hard by hand**, so the level picker still works.
- **A round is spread across the months and plays them in order**: a 20-question round covers all
  twelve, no month more than twice; 25 covers each at least twice. December last.
- **Not dealt into Random Round.** A topical pack diluted into a mixed deal loses the walk.
- **The New sticker** for 14 days (`NEW_UNTIL`), and a What's new line.
- **No question asks for a month or a date**, since the chip would give it away; no question says
  "current" or "currently", since it may not be by the time it is played.

### What is in it — a starting mix, per month

Fifteen a month. Shares are a target, not a quota; a month gets what it actually had.

| Topic | Share | For example |
|---|---|---|
| UK news and politics | 20% | Elections, Budgets, laws that changed something you notice |
| Sport | 20% | The year's big tournaments and games, the home nations in them, the domestic seasons |
| TV and radio | 15% | What the country watched: finals, winners, the big dramas |
| Music | 10% | Number ones, Brits, Eurovision, festivals |
| Film, books, stage | 5% | BAFTAs, British winners abroad |
| Royals | 5% | Only what was news |
| Science, tech, space | 10% | Launches, discoveries, the gadget everyone got |
| Money and work | 5% | Prices, the pound in your pocket, companies everyone knows |
| Weather and nature | 5% | Named storms, records |
| Viral and words | 5% | What went round the office; words of the year |

The examples are the *kind* of thing, chosen before any research and kept vague on purpose: until
call 2 is answered, nothing that could be an answer goes in this file.

**Out:** tragedies and disasters with casualties; crimes with victims; anything still before a
court; a death's cause or circumstances (deaths are in, call 7); anything whose month is ambiguous (announced in one,
happened in another — the question names which); anything a source and a second source disagree on.

## How it is built

1. **Events first, per month, with sources.** Wikipedia's "2026 in the United Kingdom" is an index,
   never the only source. Every question cites at least one news organisation or official body
   (BBC, gov.uk, Official Charts, BAFTA, a governing body) and records the date it was checked.
2. **Questions from the events**, into `scripts/year-2026/01.json` … `12.json` (`YearEntry`,
   `scripts/year-data.ts`): `y26-MM-NN` slugs (numbers, so a test failure cannot spoil anything, as
   Blankety Blank does), question, answer, three wrong options, level, topic, event date, sources,
   date checked. `npx tsx scripts/year-data.ts` prints counts and problems by slug only. A writer script makes
   `public/packs/year-2026.json` (sealed) and `content/answers/year-2026.json`, the
   questions-as-data path ([`questions-as-data.md`](questions-as-data.md)): CI seeds the vault on merge.
3. **An independent check of every question** by a fresh agent with the data file and the sources
   and nothing else: the answer is right, each wrong option is wrong (not just unlikely), the month
   is right, it is answerable in a UK office. A disagreement cuts the question; it is not argued.
   Its report is counts and slugs only if the pack is blind (call 2).
4. **The engine change**: a pack can be marked chronological. Its draw spreads across categories in
   a fixed order and the round keeps that order. Unit-tested in `src/engine/`. The Ladder is not
   offered on it (call 8).

## Acceptance criteria

| | Criterion | Proved by |
|---|---|---|
| A1 | 180 written (15 a month); after the check's cuts at least 12 a month January to November and 4 in December, each month with an easy and a hard | Unit test on the data files |
| A2 | Every question carries an event date in 2026 in its own month, at least one source that is not Wikipedia, and a checked date | Unit test |
| A3 | Every question passed the independent check; the cut ones are gone | The check's log in `.cache/quiz-of-the-year/`, counts in the PR |
| A4 | A round on this pack plays January first and December last, spread: at 20, all twelve months, none more than twice | Engine unit tests, on a synthetic pack |
| A5 | No other pack's draw changes | Existing draw tests unchanged and green |
| A6 | Not in Random Round; Ladder not offered on it | Unit tests |
| A7 | Sealed, answered, seeded: `seal.test.ts`, the answers test, CI's vault job | CI on the PR and on `master` |
| A8 | No question asks for a month or date; none says "current"; British spelling | Unit test (the words), the check (the rest) |
| A9 | It plays end to end: a round of this pack shows its month chips in calendar order, reveals and scores | A Playwright spec on the emulator, reading chips and booleans, never option text |
| A10 | Live check: the first office round, % right by month, nothing voted out unexplained | `read-games`, `fold-votes` dry run |

`npm run typecheck && npm run lint && npm test` clean, as always. No rules change, so no
`check-rules`; no new reads or writes beyond any other pack.

## Cost and time

- **Reads:** the same as any pack of the same round length ([`cost.md`](cost.md)).
- **Time:** the research and the check are the bulk: roughly a long session for 180 sourced
  questions and their check, if web search behaves. The engine change and the pack plumbing are
  well under a session. One PR, since it is one feature (house rule, 22 Oct).
- **Shelf life:** about four weeks of fresh play, then it stays as an archive pack (call 9). A 2027 edition is the same
  pipeline with a new data file, which also fits the public edition's Christmas 2027 push (D30,
  [`public-launch.md`](public-launch.md)): plain-text news questions are not licensed content.

## Greg's calls — decided 18 December 2026

Page: https://claude.ai/artifact/DaJfTyGjBUHwLE655LQE3E (private). Reply pasted from its bar, so its
Copy button worked for Greg in claude.ai.

| | Call | Decided |
|---|---|---|
| 1 | When first played | **Christmas week.** The day was meant for the note and came through empty: asked again. Cut-off is the research date (`YEAR_CUTOFF`, `scripts/year-data.ts`) until then |
| 2 | Blind or not | **Blind.** No question, option, event or source in chat, docs, commits or the PR: counts and slugs only. Research and the check run in agents, out of the transcript |
| 3 | Name | **Full Fat Quiz of the Year 2026** |
| 4 | Size | **180, 15 a month** (not the recommended 120). Floor after the check's cuts: 12 a month January to November, 4 in December |
| 5 | Order | Month by month (engine change) |
| 6 | Round length | The lobby's choice, as now |
| 7 | Deaths | **In, plainly worded** (not the recommendation): at most one a month, never the cause or circumstances |
| 8 | Ladder on this pack | Not offered |
| 9 | After January | **Kept as an archive pack** (not retired) |
| 10 | Lobby | First on the show shelf |
| 11 | Story and A1–A10 | Approved |

## The Christmas set — Greg, 18 December 2026

"We should add some christmas styling to it also (only if we have time)." Built (`4a82729`): while
a round on this pack is on, `Stage` carries `data-season="festive"` (`isFestivePack`): berry red and
gold light columns, a gold halo, a holly-green floor, and slow snow behind everything, stopped by
`prefers-reduced-motion`. The lobby card gets a candy-stripe edge. Text colours untouched. Styling only.

## Built so far — 18 December 2026

- **The draw** (`f3d9252`): `selectChronological`, fewest-month-first with ties by chance, fresh
  before repeats, then calendar order. `availableFor` gives the Ladder 0 on this pack, so the house
  default plays as it comes. 13 engine tests; breaking the sort failed 2, breaking the spread 5.
- **The rules** (`scripts/year-data.ts`): A2 and A8 per entry, A1 per month, and (added after the
  check found one) **no prompt may name the answer to a question asked no earlier in the round**.
  Six everyday-name pairs reviewed and allowed (`HINTS_REVIEWED`).
- **Research and the check run in Sonnet agents**, one quarter each; the check fetches every source,
  fixes or cuts. January–March: 45 written, 2 cut for a spoiling report (before Greg said blindness
  is not precious), check 24 pass / 18 fixed / 1 cut, **42 left**. Log `.cache/quiz-of-the-year/`.
- **All four quarters checked**: Q1 42, Q2 45 (0 cut), Q3 41 (box-office run cut on review), Q4 39
  (drought counties cut on review). **167 in the pack** (`b44c0d6`): January 15, February 13, March 14,
  April–July 15 each, August 13, September 13, October 13, November 15, December 11. A test runs the
  rules over the real files. Logs `.cache/quiz-of-the-year/check-q1…q4.json`.
- **e2e** (`e2e/quiz-of-the-year.spec.ts`, shard 7) passed locally with random-round, house-round,
  ladder-notice and smoke, 8/8; it failed with month order switched off in the deal.
- **At go-live:** set the What's new date (`2026-12-21` placeholder) and `NEW_UNTIL` (go-live + 14).

## What is not covered

- Nothing here has been researched yet: the topic table is a plan, not a finding.
- Whether a news site's terms let a quiz *cite* it is not in question (a link is not a copy), and
  no article text goes into the pack.
- The engine change is described from `state.ts` as read on 18 December; the build reads the whole
  draw before touching it.
