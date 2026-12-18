# Handover — Vibe Quiz

> **Owner: Greg Rothwell. Last updated: 18 December 2026. Budget: 150 lines.**

Real-time office quiz. Static site on GitHub Pages, Firebase for live rooms.
Built to replace Polly in Teams.

- **Live:** https://gregjrothwell.github.io/quiz/
- **Repo:** https://github.com/gregjrothwell/quiz (public, `master`, from `gh-pages`)
- **Firebase project:** `quiz-d686e` (Firestore + Realtime Database in europe-west1 + Anonymous auth)

**This file is the way in, not the record.** It was 2,422 lines until 20 August
2026. Depth is in `decisions/`; the spine is `TOTAL-RECALL.md` ([`recall/`](recall/) holds the older half).

## Read this before changing

| If you're changing | Read |
|---|---|
| repeats and the question history; staking points on the last question; **the Share or Shaft final** (live with #60, 24 Sep); **finals on the seats** (live 21 Oct, #104) | [`repeats.md`](decisions/repeats.md) · [`wager.md`](decisions/wager.md) · [`share-or-shaft.md`](decisions/share-or-shaft.md) · [`final-tie-break.md`](decisions/final-tie-break.md) · [`finals-history.md`](decisions/finals-history.md) |
| the vault, reveals, answer secrecy, **the answer window**, and **a reveal that stalls**; **everyone locked in reveals at once** (15 Dec, not live — [`early-reveal.md`](decisions/early-reveal.md)) | [`vault.md`](decisions/vault.md) · [`questions-as-data.md`](decisions/questions-as-data.md) · [`answer-window.md`](decisions/answer-window.md) · [`reveal-delays.md`](decisions/reveal-delays.md) |
| the season table, squads, `recordGame`, anything called `team`; the August board; squads **during** a round; **who you've beaten or lost to most** | [`season.md`](decisions/season.md) · [`season-shipped.md`](decisions/season-shipped.md) · [`live-squads.md`](decisions/live-squads.md) · [`rivals.md`](decisions/rivals.md) |
| **the end of a round**, half-time, what the lobby remembers, How it ends; **why Geekend's option went** (PROJ-116) | [`round-end.md`](decisions/round-end.md) · **the lobby's one line, and what a device remembers** (PROJ-183, draft): [`house-round.md`](decisions/house-round.md) |
| the opening titles, honours, rosettes | [`form-and-awards.md`](decisions/form-and-awards.md) |
| `playerId`, recovery codes, claiming, the anonymous-account purge | [`identity.md`](decisions/identity.md) |
| the clock and the countdown, and whose clock it runs on | [`clock.md`](decisions/clock.md) · [`shared-clock.md`](decisions/shared-clock.md) |
| joining, room codes, links, presence; **the lobby vote** (live 12 Oct, #73); **the lobby's pack shelves** (20 Oct); **six-character codes, the room lock, W3's contract half** (live 15 Dec, #230) | [`decisions/joining.md`](decisions/joining.md) · [`lobby-vote.md`](decisions/lobby-vote.md) · [`lobby-shelves.md`](decisions/lobby-shelves.md) · [`room-closing.md`](decisions/room-closing.md) |
| scoring an answer that lands late; the review panel and the replay | [`late-answers.md`](decisions/late-answers.md) · [`review-replay.md`](decisions/review-replay.md) |
| packs, harvesting, classification, **On the box / TMDB stills**; **Blankety Blank** and **The Price Was Right** (both blind); **Name the Artist** (259, seeded 12 Oct) | [`questions.md`](decisions/questions.md) · [`blankety-blank.md`](decisions/blankety-blank.md) · [`price-was-right.md`](decisions/price-was-right.md) · [`name-the-artist.md`](decisions/name-the-artist.md) · **Catchphrase drawing, the Mini:** [`catchphrase-batch-5.md`](decisions/catchphrase-batch-5.md) |
| **a picture that does not turn up**, preloading, the box a still gets | [`decisions/picture-loading.md`](decisions/picture-loading.md) |
| **Sleeves, retired 15 Dec** ([`random-round.md`](decisions/random-round.md#15-december-2026--sleeves-out-what-else-is-in-it-is-gregs-call)); **an album cover that names its own album**, the sleeve audit; **a song from the album at half the clock** (live 29 Sep, #62) | [`decisions/sleeves-gate.md`](decisions/sleeves-gate.md) · [`sleeves-song.md`](decisions/sleeves-song.md) |
| voting on a question, retiring one; **first real data 14 Oct — 88 prompts cut off at a colon** | [`question-votes.md`](decisions/question-votes.md#the-first-real-data--14-october-2026) |
| rules and App Check — Firestore and RTDB, then **auth**, then the debug token and why a deploy must not come off `master` | [`security.md`](decisions/security.md) · [`app-check-auth.md`](decisions/app-check-auth.md) · [`debug-token-leak.md`](decisions/debug-token-leak.md) |
| **the vault oracle, `joinedAt`, the `at` stamp, presence names** | [`security-round-sept-2026.md`](decisions/security-round-sept-2026.md) |
| **tightening any rule, gate or permission** — read this one *first*, it is why #56 broke the game | [`postmortem-the-pin-that-refused-the-reveal.md`](decisions/postmortem-the-pin-that-refused-the-reveal.md) |
| **the CI deploy, the secret check, Playwright, the emulator**; anything that adds reads or writes | [`lead-time.md`](decisions/lead-time.md) (**go-live: Plan job, PR build reused, What's new gate**) · [`ci-speed.md`](decisions/ci-speed.md) (**PR wait 8m25s → 6m11s: shards on the build, cached installs, 7 shards, master warms the cache, pre-push hook — live 31 Oct, #184**) · [`ci-deploy.md`](decisions/ci-deploy.md) · [`rules-from-ci.md`](decisions/rules-from-ci.md) · [`emulators.md`](decisions/emulators.md) (each e2e spec wipes first, 23 Oct, live with #140) · [`cost.md`](decisions/cost.md) · [`audit-backlog.md`](decisions/audit-backlog.md) |
| — before assuming a style choice, a bug, or a claim in here | [`gotchas.md`](decisions/gotchas.md) · [`known-limits.md`](decisions/known-limits.md) · [`state-of-play.md`](decisions/state-of-play.md) |
| what a question is worth, and why it is not a speed curve; **calling a Catchphrase** before the options (live 21 Oct, #104) | [`decisions/scoring.md`](decisions/scoring.md) · [`typed-answers.md`](decisions/typed-answers.md) |
| the shareable result card, and how it gets to the player; **the What's new page** (live 22 Oct, #107; lobby link, New stickers, and the Beat the Chaser intro that opens question one after a few seconds — players see “Get ready — question one is coming up”, 23 Oct; live 23 Oct, #140) | [`decisions/final-card.md`](decisions/final-card.md) · [`updates-page.md`](decisions/updates-page.md) |
| what to build next, what each idea costs, what was turned down; **the 22 Oct direction review** (security sweep, the Lab, five wow ideas); **the Slop Cannon and the error beacon** (live 26 Oct, #154) | [`slop-cannon.md`](decisions/slop-cannon.md) · [`direction-oct-2026.md`](decisions/direction-oct-2026.md) · [`what-to-build-next.md`](decisions/what-to-build-next.md) · [`picking-up.md`](decisions/picking-up.md) · [`ideas-review.md`](decisions/ideas-review.md) · [`scope.md`](decisions/scope.md) |
| picture, music, jigsaw or steal rounds, **negative points**, why melody played badly; **a random round** (five sources since 15 Dec; the rest is Greg's call); **Survey Says** (live 22 Oct, #131 — [`survey-says.md`](decisions/survey-says.md)); **Beat the Chaser**, **the Commentator**, **Quiz Wrapped** (live 22 Oct, #136 — [`beat-the-chaser.md`](decisions/beat-the-chaser.md), [`commentator.md`](decisions/commentator.md), [`quiz-wrapped.md`](decisions/quiz-wrapped.md)) | [`round-types.md`](decisions/round-types.md) · [`melody-round.md`](decisions/melody-round.md) · [`random-round.md`](decisions/random-round.md) |
| **Name that Tune** clips that give it away; **the volume slider and the two autoplay gates**; **the lobby sound check**; **the Apple Music badge and Apple's terms**; **Name the Artist**; **Theme Tunes** (blind, 114 since 16 Dec) | [`tunes-round.md`](decisions/tunes-round.md) · [`tv-themes.md`](decisions/tv-themes.md) · [`tunes-title-gate.md`](decisions/tunes-title-gate.md) · [`audio-stack.md`](decisions/audio-stack.md) · [`sound-check.md`](decisions/sound-check.md) · [`known-limits.md`](decisions/known-limits.md) · [`name-the-artist.md`](decisions/name-the-artist.md) |
| whether an answer can change and the spam exploit; `firstMs` and the snap guess | [`answer-spam.md`](decisions/answer-spam.md) · [`first-touch.md`](decisions/first-touch.md) |
| what a finished round left behind, and reading it back | [`decisions/game-record.md`](decisions/game-record.md) |
| upgrading `package.json`; the studio set and lighting cues; **the game-show moments** (reveal, podium, wipe — live 21 Oct, #100); **long questions and long answers, and the picks on the reveal** (15 Dec, [`long-answers.md`](decisions/long-answers.md)); **the question header's clock cell, the verdict in it, the entrance order** (PROJ-178) | [`dependencies.md`](decisions/dependencies.md) · [`lighting.md`](decisions/lighting.md) · [`game-show-moments.md`](decisions/game-show-moments.md) · [`question-screen.md`](decisions/question-screen.md) |

## State as of 29 October 2026

> **READ FIRST — the Friday 9 October game of 30 did not happen.**
> - The biggest room ever played is still 11. Thirty answering at once is untested.
> - #65 (live 2 Oct) folds a crowded lectern into "+N" past 12 chips and keeps
>   the standings' Next on screen. `sync-harness 30`: 30/30.
> - A future 30-player round is still one of ≤20 questions (14.6k–32.7k reads,
>   [`cost.md`](decisions/cost.md)). Two such rounds go past 50k. The 9 October blackout is lifted.
> - **Catchphrase: Greg plays it blind, so keep its answers out of docs and chat.**
>   **#72 live 12 Oct: Catchphrase 90 → 178, Random Round, Name the Artist 259.** The first office round of each is the live check (`read-games`); the Catchphrase hold inside Random was never seen live. Parked: an automated growth loop for all popular packs — [`catchphrase-batch-5.md`](decisions/catchphrase-batch-5.md).
>   **9 Oct:** two 5-seat rounds that morning cost ~1.2k reads, so one 30-player round of ≤20 still fits ([`office-feedback-9-oct.md`](decisions/office-feedback-9-oct.md)).
> - **PROJ-153: Cloudflare, no rush (Greg, 25 Nov)**; what it costs, and two smaller moves: [`cloudflare-move.md`](decisions/cloudflare-move.md). **Greg to decide:** answering after the music stops; the two lead-time cuts ([`ci-deploy.md`](decisions/ci-deploy.md)).
>   **Public launch: plan of record 15 Dec** (Greg's 27 calls, D7–D33, epic **PROJ-225**, phases PROJ-226–231) — [`public-launch.md`](decisions/public-launch.md); it replaces W4. Licensed rounds out of the public game; groups with owner sign-in; Blaze at the first public link.
>   **Phase 1 (plumbing, PROJ-226)**: PROJ-221 live 15 Dec (#226); the rules release (PROJ-201, 235, 236, 237) live 15 Dec (#230, [`room-closing.md`](decisions/room-closing.md)); **questions as data (D23, PROJ-241) live 17 Dec** (#234, merge `3b69342`; [`questions-as-data.md`](decisions/questions-as-data.md)); its baseline correction #235 live 17 Dec (`dfd093f`): the vault job measures from its own `ops/vault-seed` record; **tracing (D26) decided 17 Dec** (PROJ-242, [`tracing.md`](decisions/tracing.md)): Sentry to phase 5, analytics to phase 2; **PR 1, the ops job** (hourly site check, Monday summary, red = GitHub's email) **live 17 Dec** (#239, `3080544`): on master the site check went green, a dead address red, the summary green as keyless `ops-reader`; GitHub's schedule never fired (with or without `timezone:`), so **the Mac mini's launchd starts both** (18 Dec, `docs/ops-mini/`); **PR 2, report a problem, live 18 Dec** (#247, `12e5f06`, live `index-BjcNxLrS`): `check-rules` both ways, PROJ-242 Done. Red-run email from the mini reached Greg (18 Dec); first unattended slot 17:07 green. Owed: a live press in a real browser; Monday's 08:03 summary. Dependabot: PROJ-215 (none in the shipped site). **Two editions** (D36): the office keeps this project, address and the licensed rounds; the public edition gets a new project and name at phase 2. W1–W3 live 15 Oct; W5 by 1 Mar 2027 ([`public-scale.md`](decisions/public-scale.md#the-plan-15-october-2026)).

**Live is `index-DGl0RESh`** (#244, 18 Dec, merge `637ccc6`, gh-pages `7c5b777`, Pages 13:05:14Z): **Full Fat Quiz of the Year 2026** (PROJ-245, [`quiz-of-the-year.md`](decisions/quiz-of-the-year.md)): 167 sourced, independently checked questions, a round that walks the months in order, no Ladder, a Christmas set; vault job wrote 167, read back 167/167; `index.html`, 11/11 JS/CSS and both pack files byte-identical to master's build. Owed: its first office round (`read-games --pack year-2026`). Before it `index-C9990Bas`; #234 and #239 (17 Dec, `3b69342`, `3080544`) changed no site file, so gh-pages stays `f67fa80`: rules republished (comments only), the vault job's first run wrote only `ops/vault-seed`, `check-rules` passed, live byte-identical to master's build. Built by #232 (16 Dec, merge `1a1b269`, gh-pages `f67fa80`: the five refreshed packs, PROJ-238; vault seeded first, 290 added, read back 1,325/1,325; `index.html`, 11/11 JS/CSS and 6 pack files byte-identical to master's build). Before it **`index-CsTXakzL`** (#230, 15 Dec, merge `7539348`, rules published by CI 20:09:56Z, gh-pages `cf54008`, Pages 20:12:51Z; `index.html` and 11/11 JS/CSS byte-identical to master's build; `check-rules` **185/0**; `rank-harness` green in six-character room NRG69U; `sync-harness 10` 10/10): **W3's contract half** (a room with no host is read-only; `check-rules` runs on its own hosted room), **six-character codes** (four still join until 14 Jan 2027), **the quizmaster's lock** (off by default), **Chaser and Double on `games/`** (PROJ-201, 235, 236, 237 — [`room-closing.md`](decisions/room-closing.md)). Earlier: #226 `index-CBzWr_Ng` ([`live-history.md`](decisions/live-history.md)). **Owed, after the first office rounds:** `read-errors` (a six-character code typed on a phone), the first lock and first Chaser or Double round in `read-games`; from #223: how many reveals came early, Random Round's hit rate by source; from #218 and #217: `read-games --pack themes`, the gap against 11.5s, `read-traces` (PROJ-180), `read-owed`. **Not proven live:** `host-room` (needs a browser joiner; App Check refuses this machine's automated browsers); the lock, an early reveal or a boot in a real office room; a phone. **CI's Jira token (PROJ-76)** is still missing, so tickets move by hand.
Earlier live states: [`live-history.md`](decisions/live-history.md), then TOTAL-RECALL.
**Owed for #154:** the first round with Mr Fries or the Double → `npm run read-cannon` shows its Keep/Bin (none played since; 0 shots, 29 Oct). **The beacon is proved live** — on 28 Oct it caught a tab open across #168's deploy failing to load the share card and Season (PROJ-77: reload once on `vite:preloadError`).
**Live checks still owed** — `npm run read-owed` prints them. Settled 29 Oct: the Double (SC46, 26 Oct); Higher or Lower 81% right, inside 55–85; Theme Tunes, four rounds by 25 Nov: easy 67%, medium 55%, hard 38%, in the right order. W3 has had 34 office rounds since 23 Oct. Still owed: #79's long name; #77's lobby reload; **#104's first final and first Catchphrase call**. **Finals backfill written 21 Oct** (12 rows, read back); re-run the dry run in a few days, since an old bundle erases its own tallies. Firebase chunk `firebase-DwYnjfYh` since #111 (Vite 8.3.5), so returning players fetch it once.
**22 packs** (**Full Fat Quiz of the Year 2026**, 167, first on the shelf, New until 9 Jan) + **Random Round** (eight packs dealt into one, weighted, since 15 Dec); **The Price Was Right 154**, **The Price is Right 81** and **Blankety Blank 148** (all blind); **Catchphrase 284** (every 5th a double-scoring bonus); **Name that Tune 424**; **Name the Artist 259**; synth **Classical**; **On the box 445**
(hashed TMDB stills, at most 8 titles before 1990); **Flags** 76; **Sleeves 212** (retired 15 Dec,
not offered); picture is **Fine Art** 49. **PROJ-238, live 16 Dec (#232):** Fine Art 152, On the box 534, Blankety Blank 202, Catchphrase 323, Theme Tunes 114 ([`fine-art-growth.md`](decisions/fine-art-growth.md), [`screens-growth.md`](decisions/screens-growth.md), [`catchphrase-batch-8.md`](decisions/catchphrase-batch-8.md), [`tv-themes-batch-3.md`](decisions/tv-themes-batch-3.md)). Owed: each pack's first office round (`read-games`; blind ones by anchored `host-room` lines).

**What the office plays** — On the box, Sleeves and Tunes, at 4–11 seats: content binds, not
Firebase, except at thirty ([`cost.md`](decisions/cost.md)). **Check `read-games`, not the prose.**

**Otherwise:** `appcheck-probe` refuses at sign-in; reveal ~0.5s after the clock; scoring 500 + rank 500/400/300/200/100.

## Outstanding

1. **Two contact sheets want a person**: On the box (109 new) and Sleeves (60
   new), sent 26–27 September. Only a model has looked, and on sleeves a model
   has missed a third of printed titles before. Refuse in `sleeve-refusals.ts`;
   drop a still from `hand-screens-data.ts`. Ratings are judgements.
2. **Ask Bret whether it was one picture or the lot.** `M9YU` has eight questions
   at 6/6, so he was not blind throughout
   ([`picture-loading.md`](decisions/picture-loading.md)).
3. **3 sleeve albums will not resolve** — Melody A.M., Nostalgia, Ultra, Weezer
   (Blue Album). The rest now carry `collectionId`s from the artist's catalogue.
4. **29 of 30 season rows carry an *estimated* `form`**, seeded by
   `npm run backfill-form` — the scores it is defined over were never stored, so
   these are invented and decay as people bank. Real ones were not overwritten
   ([`season.md`](decisions/season.md)).
5. **Closed 29 Oct — a quizmaster dropping out mid-round** is W3's expand half, live 15 Oct, harnesses green live; what is left is the contract half, after 14 Nov (State, above) — [`host-authority.md`](decisions/host-authority.md#what-was-built-15-october-2026).
6. **No Content-Security-Policy.** Deliberate: a `<meta http-equiv>` CSP breaks
   the live app silently and the stale CDN makes that painful to diagnose.
7. **Three things still want a second person**: the review panel, a quizmaster
   handover, two squads on one board. **Not the rank bonus or the wager** —
   [`round-types.md`](decisions/round-types.md#the-prose-was-wrong-and-that-is-a-finding).
8. **The Ladder stops climbing** once a pack's thin `easy`/`hard` bucket is
   spent — it still substitutes, and says so (live 23 Oct, #140; [`repeats.md`](decisions/repeats.md)).
   A fold of `games/` does not fix it ([`beat-the-chaser.md`](decisions/beat-the-chaser.md)).
   Re-rating plan, not chosen: [`ladder-rerating.md`](decisions/ladder-rerating.md).
9. **Closed 29 Oct — rules are published by CI on `master`** since W2 (15 Oct, [`rules-from-ci.md`](decisions/rules-from-ci.md)); hand-pasting
   is over. `check-rules` **164/0** after #168 (28 Oct); run it after any rules merge. Read [`security.md`](decisions/security.md) first.
10. **Seed before any new ids ship** — `seed-vault -- --pack <id>`; unseeded breaks at reveal. **CI seeds on merge since #234 and #235** (17 Dec): a content PR needs no laptop step. All seeded 17 Oct, with
    `release-17-oct` (#91): Prices 95→154, Catchphrase 178→233, both blind ([`price-was-right.md`](decisions/price-was-right.md), [`catchphrase-batch-6.md`](decisions/catchphrase-batch-6.md)).
11. **`firstMs` is not deterring** ([`first-touch.md`](decisions/first-touch.md)). 29 Oct, Y86U (GK, 10s): one player's first touch
    was under 1s on 14 of 15 questions (5 of 15 the day before), changed after on 10; another snapped 11 of 15 and kept
    seven finals under 1s. **Closed 29 Oct: lock it in is live** (#178, Greg); the 0ms was the clock's 100ms tick (#176).
12. **Closed 25 Nov — question one's slow write.** Keep-warm (live 5 Nov, #196): **0 of 118 writes over 1.5s since, slowest 0.8s**, against 10 of 105 before; at 80s or more in the room 0 of 60 against 10 of 60. Cass 13 of 13 at 0.1s or less, five of them past 80s (119–653s), which meets the closing test in
    [`cass-q1-cold-write.md`](decisions/cass-q1-cold-write.md#the-result--25-november-2026). **Open beside it:** a slow write in mid-round — 3R5J, 18 Nov, question 7: Cass and Bret have no answer, the 3s hold ran, and one write was refused at 14.1s. The error row names nobody.
13. **Closed 29 Oct — reveal over Firestore Lite (#71)**: Y86U's 15 reveals, vault step median 51ms (37–122ms, one
    1,077ms), against 71ms in a browser on 7 Oct ([`office-feedback-7-oct.md`](decisions/office-feedback-7-oct.md#4-the-slow-reveal)).
14. **Loose ends from 26–27 September**: five new tunes transcribed to nothing
    and want an ear (`live-forever`, `golden-touch`, `build-me-up-buttercup`,
    `call-the-shots`, `gangnam-style`); **expired rooms pruned 29 Oct**
    (194, read back, none left; `--go` hung on exit, fixed in #173, PROJ-79); reCAPTCHA's monthly count is unmeasured (10k free per organisation).
15. **Sleeve songs (#62, #63) have been played** — `XDUF` at half the clock, then
    from the first frame ([`sleeves-song.md`](decisions/sleeves-song.md)). Five songs
    still want an ear; *Reasonable Doubt* and *Future Nostalgia* show a **single's**
    artwork (`titleMatches` takes a prefix). **Stopped 6 Oct:** that `host-room` (since 30 Sep),
    two more from 6 Oct, and six Vite servers from 4–9 Sep (5173–5175, 5277, 5288).

## Where things are

`src/engine/` pure TS rules, no React or Firebase — all the logic worth testing.
`src/lib/` Firebase wiring, packs, clock, audio, stills, and the name / squad /
sound / volume preferences. `src/screens/` one per phase, plus `Preview`.

Commands: the table in [`AGENTS.md`](../AGENTS.md), plus `fetch-questions`,
`fetch-otqa`, `asked-probe`, `take-stock`, `prune-rooms`, `write-*-pack`,
`check-bundle`, `read-games`, `read-owed`, `audit-players`, and two new ones — **`sleeve-audit`** (Mac + `uv`;
reads what is printed on each album cover) and **`still-dimensions`** (sizes
every still in the packs). `npm test` covers `src/` plus the pure parts of
`scripts/`; anything touching the network stays out, so it runs offline — a test
importing `read-games` or `read-owed` breaks that, since each calls `main()` at import.

## If you're picking this up cold

**#223 is live (15 Dec)**, on Greg's "go live": PROJ-222, 223 and 224 Done; its first office rounds are the check (`read-games`). **Release #218 is live (27 Nov)**, on Greg's "go live": PROJ-203 (Theme Tunes 109, Catchphrase 284) and PROJ-204 Done; its first rounds are the check (`read-games`). **Release #217 (26 Nov)**: PROJ-179, 182, 181 and 183 Done; **PROJ-180 stays open** until one office round
is read with `read-traces`. After that round: `read-games` (182's gap against 11.5s), `read-traces`, `read-owed`. Next, not started: **PROJ-201**
(W3's contract half, due since 14 Nov), **PROJ-202** (a more premium lock, gong and clock). Parked by Greg, do not start: PROJ-153, PROJ-76.
Seen, no ticket: at 375px the volume slider sits over the clock cell. Pick-up: the 26 Nov entries of the clawd log.

**The token leak is closed and the gate is on `master`**, so a CI deploy is
safe. If rules matter: `npm run check-rules`, then `npm run sync-harness 30`.
**PROJ-119 live 7 Nov** (#199, gh-pages `cdad107`): a previous round's answer is
dropped when its server `at` is before the question's `openedAt`. No `at` still
scores. Open follow-ups are on the ticket (In Progress), not here.

Bitten more than once: **the rules were published by hand** (CI from W2), so the repo copy
was not what Firebase ran ([`security.md`](decisions/security.md)); **the answer
window lives in `firestore.rules` as well as the client**
([`answer-window.md`](decisions/answer-window.md)).
