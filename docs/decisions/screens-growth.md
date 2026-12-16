# On the box — the fourth and fifth batches

> **Owner: Greg Rothwell. Last updated: 16 December 2026. Budget: 250 lines.**

The first three harvests, the untitled gate and why there is no refusal list are in
[`questions.md`](questions.md) (On the box sections). This file is the fourth batch,
planned in [`pack-growth-plan.md`](pack-growth-plan.md).

## Built — 6 October 2026, `sleeves-batch-7`, local

**296 → 445, so 149 new** (+9 easy / +116 medium / +24 hard; the pack is now
105 / 261 / 79). All first shown in 1990 or later, so the pre-1990 count is still 7
against the cap of 8.

| | n |
|---|---|
| Specs written | 159 |
| Unresolved on the first run, fixed | 3 — *Motherland*, *Cold Feet*, *Lewis*: TMDB dates the series a year after the pilot; year moved, `originCountry: 'GB'` added |
| Unresolved, dropped | 1 — *Who Wants to Be a Millionaire?*: no untitled image at all |
| Wrong show, fixed | 1 — *Big Brother* resolved to the **US** show (Julie Chen by a pool); now `originCountry: 'GB'`, and the still is the eye |
| Refused by eye | **9** |
| Shipped | **149** |

**Refused by eye**, dropped not swapped, as before:

- **Prints its answer:** *QI* (the logo on the screen and the desk card), *Would I Lie
  to You?* (on the card and the backdrop), *Deal or No Deal* (on the screen), *24* (the
  taxi meter reads 24), *Mr Bates vs The Post Office* ("SUPPORT OUR SUB-POSTMASTERS",
  the Aftersun rule: part of the title).
- **The title's own logo letter fills the frame**, judgement calls: *X-Men* (the X),
  *Chicago* (the neon C).
- **Not for an office screen:** *Calendar Girls* (the nude calendar shot), *Ghost*
  (bare-chested clinch), judgement call.

**A bug in the writer, fixed with a test both ways.** The duplicate-title guard compared
TMDB ids across films and TV, but TMDB numbers them separately: movie 95 is
*Armageddon*, tv 95 is *Buffy*. The whole build refused. Keyed by kind now; the new
test in `tmdb.test.ts` fails on the old guard (`same title: 1000, 1001…`) and passes
on the new, and two films on one number are still refused.

## What Greg must look at

`.cache/screens-check-fourth.png`, the 149 new stills, numbered. **The sheet was read by
a model**, as the last two were. Kept, but worth a glance — writing on screen that is not
the answer:

- *Anchorman* (NEWS / CHANNEL 4 on the backdrop), *Wreck-It Ralph* (SUGAR RUSH, FIX-IT
  FELIX, HERO'S DUTY signs), *Brassed Off* (GRIMLEY COLLIERY placard), *Pride* (LESBIANS
  & GAYS SUPPORT THE MINERS), *Loki* (TIME VARIANCE AUTHORITY), *Thelma & Louise* (a
  "filmmodo" watermark), *Have I Got News for You* (newsprint backdrop).
- Office taste: *Saw* (a grimy foot and hand, flecks of blood), *300* (bare-chested
  Spartans), *Benidorm* (swimwear).

A dropped one comes back by restoring its line in `hand-screens-data.ts` and re-running
`npm run write-screens-pack`; the orphaned stills were moved out of `public/`.

## Not done

- **`seed-vault`** — the 149 new answers are in `.cache/hand-vault.json`, not the vault.
  `npm run seed-vault -- --pack screens` before any deploy, never on a Friday.
- The deploy, and `docs/HANDOVER.md` (at its 150-line budget; "On the box 296" there is
  now 445 on this branch).
- Ratings are guesses, 79% medium: the specs came that way.

## The fifth batch — 16 December 2026, `feat/pack-refresh-PROJ-238`

**445 → 534, so 89 new** (PROJ-238). Live `freshness` that morning: 145 unseen at about
21 a week, so seven weeks; now about eleven. All first shown 1990 or later, so the
pre-1990 count is still 7 against the cap of 8. Half the TV is British: 90s sitcoms,
Sunday-night detectives, daytime property and antiques, CBeebies.

| | n |
|---|---|
| Specs written | 102 (50 films, 52 TV) |
| Unresolved on the first run, fixed | 5 — TMDB dates the series a year after the pilot (*Still Open All Hours*, *New Tricks*, *Endeavour*), files it as Irish (*The Fall*), or spells it "&" (*All Creatures Great & Small*) |
| Unresolved, dropped | 2 — *Pingu* (TMDB dates it 1986, over the cap), *The Weakest Link* (no date on the 2000 series) |
| Refused by eye | **11** |
| Shipped | **89** |

**Refused**, dropped not swapped:

- **Prints its answer:** *Bridget Jones's Diary* (DIARY), *Jumanji* (the board's lid),
  *WALL·E* (on the robot), *The Grand Budapest Hotel* (the facade), *Eddie the Eagle*
  (I'M EDDIE'S MUM), *Black Books* (the shop sign), *Robot Wars* and *Total Wipeout* (the
  logo), *MasterChef* (the M), *Charlie and Lola* (CHARLIE on his T-shirt).
- **Not for an office screen:** *St Trinian's* (stockings and suspenders on schoolgirls).

**Four of those had been refused before**: Bridget Jones and Jumanji in the first harvest,
WALL·E and the Grand Budapest on 26 September. The refusals were prose only, so a fresh
draft brought them back, and WALL·E and the Grand Budapest got past a 360px contact sheet
a second time; a 620px pass caught them. **There is a refusal list now:** `SCREENS_REFUSED`
in `hand-screens-data.ts`, all 21 titles refused so far with why, and
`hand-screens-data.test.ts` fails on any spec that answers with one, ignoring punctuation
and case. Proved both ways with a WALL-E spec put back. A refused title comes back only by
deleting its line, with a still checked to be clean.

**Apple Vision OCR is not a gate here.** It read all 90 kept stills (no title text), but it
also reads nothing on WALL·E or the Grand Budapest. Kept as a second signal only.

**`back-to-black` → `back-to-black-film`.** `hand-pack-quality.test.ts` caught the slug
shared with the retired Sleeves album: one stable id, one vault answer. Same answer string,
so nothing was corrupted; the convention is a suffix.

**Worth Greg's glance**, kept (Greg: OK, 16 Dec, both these and the two faceless stills): *Doctor Foster* (a camisole), *Megamind* (an M on Metro Man's
chest, not the title's), *Sherwood* (typewritten words over the image, none the title).
*Come Dine with Me* and *Bargain Hunt* were re-rated hard: neither still has a face.

**Not done here:** `seed-vault -- --pack screens` (before go-live), ~~and a person's look at
the 89~~. **Greg looked, 16 December**, on the PROJ-238 review page: none refused.
