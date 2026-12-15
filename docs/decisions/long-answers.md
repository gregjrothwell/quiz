# Long questions, long answers, and the picks on the reveal

> **Owner: Greg Rothwell. Last updated: 15 December 2026. Budget: 250 lines.**

**Status: built 15 December 2026, not live.** Greg, that morning: one question in the last round hid
everyone's answer reveal because the answer was too long; too much scrolling to select answers,
worse with long questions or answers; worse again "when the answers are all on the right hand side
of the screen, eg for catchphrase, or when there's a large picture on the left".

## The case

Science, `C4H5`, 15 Dec, question 4: a 207-character prompt, options of 36, 50, 80 and 75
characters. Its median answer was the full 15.0s. The gallery has its shape, invented so no vault
answer reaches the bundle: **Question · a long question, long answers**, **Reveal · long answers**,
and **Reveal · a picture, eight picks** (scenes 81–83 of `#/preview`).

## Three causes

1. **The prompt was display type at any length** (`--display-question`, up to 48px): six lines and
   331px for that prompt on a 1536 × 730 laptop.
2. **At the reveal the room's picks squeezed the option.** `.tile__text` gives way to the crowd beside
   it (`flex-shrink: 100`), so three picks beside an 80-character option left it 109px wide and the
   lectern 318px tall. That is what put the picks under the bottom bar.
3. **Picture rounds stack four lecterns in a third of the stage** (`.qsplit--split`). Taller than
   the picture beside them before anybody answered; with picks, far taller.

## What changed

| Change | Where |
|---|---|
| A prompt over 100 characters steps down to `--display-question-long`, over 160 to `--display-question-longer` (24% and 5.5% of prompts as shipped) | `src/lib/textFit.ts`, `.prompt--long`, `.prompt--longer` |
| An option over 40 characters sets every lectern's text at `--text-md` on a laptop | `.podium--wordy` |
| The picks get a row of their own under the option when the two cannot share one; the option keeps at least 9rem beside them, so one pick beside a short option is unchanged | `.tile--crowd` (set by `PodiumTile` when there are arrivals) |
| Picture rounds: tighter lecterns, no hover key hint (the legend still says A–D), a tighter picks row | `.qsplit--split` at 64rem |

## Measured (gallery, 15 Dec 2026)

How far the last lectern's bottom sits below the sticky bottom bar, in px; negative is on screen.
The gallery's own heading is taken off, so this is the live page's position.

| Scene | 1536 × 730 before | after | 1490 × 706 after | 1912 × 914 after |
|---|---|---|---|---|
| Question · sleeves | +50 | −124 | | |
| Question · screens | +11 | −128 | | |
| Question · catchphrase, from halfway | +107 | −133 | −110 | |
| Question · a long question, long answers | +110 | −146 | −122 | |
| Reveal · long answers | +322 | −90 | −66 | −268 |
| Reveal · a picture, eight picks | +379 | −10 | **+13** | −188 |
| Reveal · wrong answer / what a player sees | −129 / −126 | −129 / −126 | | |
| Reveal · thirty | +3 | **+28** | | −150 |

Window sizes are the ones `read-traces` has recorded: 1912 × 914 most often, laptops 1490–1536 wide
and 695–826 tall. **Still over:** a picture reveal with eight picks at 1490 × 706 (the last lectern's
picks row), and a thirty-seat reveal at 1536 × 730, which got 25px worse because its picks now take
full rows; no room over eleven has played.

`src/design/global.test.ts` still passes: every size is a scale token, and two display tokens were
added for the steps.
