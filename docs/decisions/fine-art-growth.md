# Fine Art — grown once it was played

> **Owner: Greg Rothwell. Last updated: 16 December 2026. Budget: 250 lines.**

Fine Art is the picture pack (`picture.json`), written by hand in
`scripts/hand-picture-data.ts` and built by `npm run write-hand-packs`. Every still is a
PD-Art file on Wikimedia Commons, fetched once and hashed onto Pages. The earlier history,
including the 53 added and reverted on 26 September, is in [`questions.md`](questions.md).

## Why — 16 December 2026 (PROJ-238)

Greg: "we need to refresh some answer packs", then Fine Art among five.

- **Spent.** Live `npm run freshness` at 08:34: 49 of 49 asked this season, 0 unseen.
- **Played**, which it was not in September: three direct rounds since 23 November
  (`read-games -- --pack picture --last 120`: MHVJ 23 Nov 63%, A666 twice on 11 Dec, 55%
  and 62%; 30 questions, 60% right, 99% answered), and one question in each Random Round
  since 15 December. About 11 a week. So the growth rule ([[grow-what-is-played]]) now
  points here, where in September it pointed away.

## What was done

| Step | Pack | New | Easy / medium / hard |
|---|---|---|---|
| Restored the 53 reverted on 26 Sep (`713cc56`) | 49 → 102 | 53 | 8 / 25 / 20 |
| Fifty more (`0a6eb9f`) | 102 → 152 | 50 | 6 / 31 / 13 |
| **The pack now** | **152** | **103 unseen** | 41 / 78 / 33 |

**The restore.** Specs, images and `picture.json` taken from `d9efbea`, then
`write-hand-packs` run on today's writer. The 49 existing questions came out
byte-identical to master's `picture.json`. It gives the pack its first hard rung.

**The fifty.** Chosen to lean medium and British, since the played set runs at 60% and
the restore added 20 hard. 18 are British works (Hogarth, Blake, Millais, Frith, Raeburn,
Lady Butler, Yeames, Fildes, Watts, Constable, Dadd, Ford Madox Brown, Holman Hunt,
Reynolds), with the Bayeux Tapestry and the Book of Kells besides. *(`0a6eb9f`'s message
says seventeen; it is eighteen.)* Each file is the lead image of the painting's English
Wikipedia article, checked to be on Commons and public domain; the Commons search API
was unreliable for this (multi-word queries returned nothing).

**Runway.** 103 unseen at about 11 a week is about nine weeks.

## Checked

- **Every new still looked at** on a contact sheet, then zoomed where text showed.
  - *Proserpine* (Rossetti) **dropped**: the sonnet painted on it names her. Replaced
    with Caillebotte's *Paris Street; Rainy Day*.
  - **Where a signature shows the artist** (Monet, Caillebotte, Courbet, van Gogh), all
    four options are that artist's, so the signature gives nothing away. *The Gare
    Saint-Lazare* had Turner and Manet among its options and was changed.
  - *The Death of Marat* was never added: "À MARAT" is painted on the box.
- **Apple Vision OCR** over all 103 new stills: nothing that names a title (Latin,
  dates, signatures). Not a gate on its own (see
  [`screens-growth.md`](screens-growth.md#the-fifth-batch--16-december-2026-featpack-refresh-proj-238)).
- **No slug shared** with any other hand pack, blind ones counted only.
- `seal.test.ts`, `write-hand-packs.test.ts`, `hand-picture-data.test.ts`,
  `still-dimensions.test.ts`: green.

**Office taste**, kept as judgement calls (Greg: OK, 16 Dec): classical nudes in *The Last Judgment*,
*The Garden of Earthly Delights*, *Newton* and the Ghent Altarpiece's Adam and Eve, which
sit alongside *The Birth of Venus*, already in the pack. Reclining nudes (*Olympia*, the
*Grande Odalisque*, the *Venus of Urbino*, the *Rokeby Venus*) were left out on purpose.
*Saturn Devouring His Son* is grim but famous.

## Not done

- ~~**A person has not looked.**~~ **Greg looked, 16 December**, on the PROJ-238 review page: none of the 103 refused, and OK to the office-taste calls (the nudes, *Saturn*).
- `seed-vault -- --pack picture` before go-live: unseeded ids break at reveal.
