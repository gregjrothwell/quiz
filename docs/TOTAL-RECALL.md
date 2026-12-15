# TOTAL-RECALL

> **Owner: Greg Rothwell. Last updated: 15 December 2026. Budget: 300 lines.**

The dated spine. Newest first, a few lines per entry. When one needs more room
than that it moves to `decisions/<topic>.md` and the entry here keeps a pointer —
depth goes outward, chronology stays central.

Append; do not rewrite an earlier entry to make it look as if we always knew. A
correction is a new dated note that says what changed, and the wrong claim stays
visible.

**Split eight times, 28 August to 29 September 2026** — every time this file hit
300. Entries move *verbatim* to [`recall/2026-08.md`](recall/2026-08.md) or
[`recall/2026-09.md`](recall/2026-09.md) and leave a dated pointer here, so the
chronology still reads end to end. Shortening an old entry to make the number go
down is the thing the paragraph above forbids.

Two lessons the next split will meet again. **A split's numbers go stale if it
sits unmerged** — the 4 September one was cut at 350, landed on the 8th at 360,
and described the wrong file until re-checked. And **an entry moved a directory
down breaks every relative link in it**: fourteen were, repaired 21 September.

*Six paragraphs of split history condensed to this on 21 September — process
notes, not chronology; every entry they described is still listed below by date.*

## 2026-12-15 — Two editions: the office keeps its stack (D36–D38)

Greg asked whether to keep the current stack for private games, and chose two editions of one codebase. The office keeps `quiz-d686e`, `gregjrothwell.github.io/quiz/` (served from a new public `gregjrothwell.github.io` repo once this one is private) and the licensed rounds, and gets each release a day before the public. The public edition is the same commit on a new Firebase project. This supersedes the office's move and handover (D35) and the licensed-round cut for the office; W5 becomes six-monthly; Apple's risk is now permanent for the office edition. [`public-launch.md`](decisions/public-launch.md#two-editions--greg-15-december-2026-evening).

## 2026-12-15 — The site moves once, at phase 2 (D25 amended, D34, D35, D27)

Greg asked for the trade-offs, then took all four calls as recommended. The move to Cloudflare happens at the start of phase 2 on the final name, flipping this repo private; joining the group is the handover (pick your name, a host confirms). No early split of the answers: 21 test files import one, which reverses the 25 Nov "C first". Paid-plan trigger: 25 groups we did not invite, each playing two weeks running, or a bill backstop. The review page had recommended phase 1 without carrying `cloudflare-move.md` forward. [`public-launch.md`](decisions/public-launch.md).

## 2026-12-15 — Public launch: Greg's 27 calls become the plan of record (PROJ-225)

Greg asked for a full production review. Measured live: 115 real rounds since 9 Sep, Random Round 36; about 44% of questions answered came from iTunes or TMDB; Jigsaw played once, the Slop Cannon never; the free plan caps the project at about 16 rooms at once. Greg answered all 27 calls: licensed rounds out of the public game with no enquiries; groups owned by a signed-in host, players anonymous; per-group rolling seasons; the office's asked history migrated; Blaze at the first public link; he owns content and stops playing blind (the rule holds until he says so). Six phases, PROJ-226–231; dated checks PROJ-232 (26 Jan) and PROJ-233 (1 Mar). D25's move to Cloudflare in phase 1 clashes with `cloudflare-move.md` (identity is per address): amendment proposed. [`public-launch.md`](decisions/public-launch.md).

## 2026-12-15 — Live: #223 (gh-pages `028309b`): early reveal and the boot, long answers, Random Round's eight

On Greg's "go live". First CI run failed one spec still voting for the retired Sleeves card (fixed, `bd60c8c`); auto-merge then merged `62159cc` at 12:28:35Z. Rules published by CI; live `index-DKFI5LWZ` byte-identical to master; `check-rules` 177/0 with the six new checks; `rank-harness` green; `sync-harness 10` 10/10. PROJ-222/223/224 Done by hand (PROJ-76).

## 2026-12-15 — Greg's calls: the boot, and Random Round's eight

Answered on the calls page. **The boot**: the quizmaster taps a silent name twice; built as `benched` on the room (host-only, counted as in by the reveal rule), not a removal, which would drop their season points and be undone by an open tab — [`early-reveal.md`](decisions/early-reveal.md#the-boot--greg-15-dec-2026-let-quiz-master-boot-them). **Random Round**: Prices out; Theme Tunes, Name the Artist, General Knowledge, Fine Art in; weighted 4/4/4/2/2/2/1/1, every source once; a theme clip stops at 15s — [`random-round.md`](decisions/random-round.md).

## 2026-12-15 — Built, not live: the early reveal, long answers that fit, Sleeves retired

Greg: reveal as soon as everyone has locked in; a long answer hid the room's picks; too much scrolling, worst on picture rounds; drop the album round; rethink Random Round. **Early reveal** needs the rules: `locks/{questionId}` (own field, this opening's `openedAt`, only after your answer lands) and `windowClosed() || everyoneLocked()` — [`early-reveal.md`](decisions/early-reveal.md); 87% of 814 questions had every seat in, median 2.8s saved. **Layout:** prompt steps by length, picks on their own row, compact picture lecterns — [`long-answers.md`](decisions/long-answers.md). **Sleeves** retired (`RETIRED_PACK_IDS`); Random Round is five sources; Prices hits 32% inside it, near a blind 25% — Greg's call, [`random-round.md`](decisions/random-round.md).

## 2026-11-27 — Live: #218 (gh-pages `39e8229`): Theme Tunes 109, Catchphrase 284, freshness counts Random Round

On Greg's "go live". #219 (PROJ-204, from a side session) was merged into `release-2026-11-27` with its own merge commit so all three changes went out in one deploy. Merge `c45f67b` at 21:17:49Z, Pages built 21:19:43Z, live bundle `index-B3ms84tt`. `index.html`, 11/11 JS/CSS and the three changed pack files are byte-identical to gh-pages. Auto-merge was on (the ruleset requires CI), and the merge landed 6s after the last check went green (21:17:43Z). `freshness` now gives each Random Round source its share of every Random Round: live it reads Catchphrase 5.2 weeks left and Theme Tunes 13.6 (14-day window). The entry below says "not live"; it was written before this one.

## 2026-11-27 — Built, not live: Theme Tunes 65 → 109, Catchphrase 233 → 284 (PROJ-203)

Greg: "refresh question packs, prioritising the lowest". Weeks left, Random Round's draw counted (`freshness` counts only direct rounds, which hides most of what Sleeves and a third of what Catchphrase serve): Theme Tunes 2.4, Catchphrase 3.4, Fine Art 5.6, Sleeves 5.8, the rest 14+. Greg chose the top two, both blind, written by subagents, counts only. **Theme Tunes +44** (theme-129 up; 48 originals from 103 new candidates, since the famous themes were already in and 45 exist only as covers). Unseen is now 10 easy / 16 medium / 42 hard, so a mixed round runs about 46% right against 55% (Greg: "ok"). The live pack was over one in six American (11 of 65); it is now 15 of 109, and a test holds it. **Catchphrase batch 7**: 60 specs written harder (Greg: "keep harder"), 51 shipped. The draw paused when the MacBook came off the charger. Moving it to the Mini without Greg's OK was wrong: the Mini has crashed on draws. It was stopped two minutes in. `PAUSE_BELOW` 30 → 20 (Greg). [`tv-themes.md`](decisions/tv-themes.md) · [`catchphrase-batch-7.md`](decisions/catchphrase-batch-7.md).

## 2026-11-26 — Release #217 live: the lead-in, your own line, fastest finger once, the window size, the house round

Greg answered the eight open calls on one page (all "ok", Auto-fix off), then "go live". `release-2026-11-26`, one merge commit each: 179, 182, 181, 180, 183, no conflicts. #216 had been red on its first run (two specs read text now behind Change; four unit tests over 5s on CI), fixed at `4bd1a25`. Merge `ab5c0b0` 12:54:53Z; rules 12:55:32Z; gh-pages `7516601`, Pages built 12:56:37Z, 1m44s from merge; `index-Cnx77XAE`, `index.html` and 11/11 JS/CSS byte-identical; `check-rules` **171/0** (180's four new cases among them); `rank-harness` green; `sync-harness 10` 10/10. Tickets to Done by hand (no CI token). A release title naming PROJ-180 would have closed it: `jira-done.sh` reads title keys. **Owed:** 182's gap against 11.5s and 180's `read-traces`, after the first office round.

## 2026-11-25 — Built, not live: PROJ-182 and PROJ-181; the lead-in's sounds heard (PROJ-179)

Greg listened to PROJ-179 on a board playing the branch's own code: the cue "ok for now", a tune after two seconds "ok"; a more premium lock, gong and clock is PROJ-202. **PROJ-182** (#212, on #211): your place and movement on the reveal, one press to the next question, the table every five questions, before stakes, before a final and at the end; no rules change. The question screen now stays up between questions, so Next waits for the verdict, two buttons are keyed apart and a question opens at the top; `decisions/reveal-line.md` on that branch. **PROJ-181** (#213): one name once. PROJ-180 (#215, rules) and PROJ-183 (#216, the lobby) were built the same evening in sessions of their own, same release.

## 2026-11-25 — Question one's slow write closed; Cloudflare costed; the handover caught up

Keep-warm (#196): 0 of 118 question-one writes over 1.5s since, 10 of 105 before; Cass 13 of 13 ([`cass-q1-cold-write.md`](decisions/cass-q1-cold-write.md#the-result--25-november-2026)). A slow write in mid-round stays open (3R5J, 18 Nov). Greg on #206 after 10 rounds: "fine". PROJ-153: Greg chose Cloudflare, no rush; it makes every player a stranger (2 of 32 rows have a code) and puts CI's 3,781 minutes a month on the bill ([`cloudflare-move.md`](decisions/cloudflare-move.md)). W3's contract half has a ticket, PROJ-201: no room made since 19 Oct lacks a host. PROJ-177 and PROJ-178 moved to Done by hand. **Correction to 13 Nov's log:** a docs-only merge does not deploy (`ci-plan.sh`, #210's run skipped both publishes).

## 2026-11-13 — Release #206 live: the question screen, answers bound to the open question, the UI/UX review

Greg: "you decide on the fixes and let's go live", with #202 and #203 beside #205; parked mid-CI on "save for pickup", then "Go live". Merged `96fde81` 14:08:40Z on green; rules 14:09:27Z; gh-pages `8235e7b`, Pages built 14:10:43Z; `index-Bg-3T0nl` and 15 assets byte-identical with a local build. `check-rules` 167/0 — the open-question deny, the one FAIL against live before, now PASS. `rank-harness` green (seven answers land in one open question), `sync-harness 10` 10/10. CI's Jira step ran with an empty `JIRA_API_TOKEN` (PROJ-72). Not yet played by the office.

## 2026-11-13 — PROJ-178 built, not live: the reveal holds still, the verdict where the clock was

The clock left the header at the reveal and took its cell with it: prompt 147.4px → 89.3px at 1366×768, the review's 58px jump. The cell now stays for the whole question and holds your points and verdict; 147.4px either side, all 29 gallery scenes. The pop over the right answer is gone, also-rans fade to 0.45 not 0.1, the right answer is named for a screen reader, and a question arrives picture, prompt, then answers (last answer at rest at 966ms, was 599ms). A real round on the emulators was filmed from a player's seat: nothing moved on three reveals. On a phone the verdict is set small in the clock's own 57.6px: reserving its width cost 34.8px of header. Measurements and what is not covered: [`question-screen.md`](decisions/question-screen.md).

## 2026-11-07 — PROJ-119 built, not live: last round's answer no longer scores in this one

Cursor's review (PROJ-119) found answers matched on question number alone, and numbers repeat each round: a seated player who sat a round out kept scoring their old pick. Reproduced on the emulators — 1,000 points for a question never seen. Fixed by dropping an answer whose server `at` is before the question's server `openedAt`; no rules change. No `at` still scores (older bundles). Branch `claude/PROJ-119-review`, on Cursor's `762455d`.

## 2026-11-06 — Live: #197 (gh-pages `cd5900f`): a tie for the final goes to most right, then fastest

Merged `2eead60` 15:26Z. The Pages build hung at `building`, re-requested once, live 15:34Z, bundle byte-identical to gh-pages. `rank-harness` `PQYA`: the count on the room, live. CI's Done step passed but moved nothing: no Jira secrets (PROJ-72). Owed: a live tied final.

## 2026-11-06 — Built, not live: a tie for the final goes to most right, then fastest (PROJ-117)

`3ESY` played correctly, but the coin decided 5 of 29 finals and nothing said so. Greg chose most right, then fastest; the coin stays for level on both. The final says who tied and why: [`final-tie-break.md`](decisions/final-tie-break.md).

## 2026-11-05 — Built, not live: Geekend's option goes, the end of a round told once (PROJ-116)

Greg: "remove geekend - do what's most logical on the rest and flag if unsure." Never played; the squad stays. Lobby remembers, one How it ends, plain half-time, straight to the podium with no final. [`round-end.md`](decisions/round-end.md).

## 2026-11-05 — Question one's slow write reopened: it follows the lobby, not Cass (nothing built)

Correction to Outstanding 12's close of 29 Oct: those four fast rounds were short lobbies. No write under 80s in the room took over 1.5s (0 of 43); Cass 7 of 7 at 80s or more. SB88 lost two answers, one to the fold, one to `arrivalOk`, the first refusal measured. [`cass-q1-cold-write.md`](decisions/cass-q1-cold-write.md).

## 2026-11-02 — Live: #190 (gh-pages `410c17a`): question cleanup, Theme Tunes swap, "not locked"

Greg's first round back (Theme Tunes E3JM): 22 of 99 answers auto-locked at 10.0s, five of seven players, and read as a broken clock; he kept lock-in and the reveal now says "not locked" (#189, [`lock-in.md`](decisions/lock-in.md)). #187 (PROJ-96): `lacksItsMaterial` (266 of 43,269 pool) and `US_SUBJECT` filters, seven retired by hand, 97 text ids seeded; Theme Tunes 21 out (041 heard as a random song, 20 from a private metadata review) and 21 in (101–128, privately found and second-reviewed, numbers only), still 65, seeded. #188 (PROJ-97): a worktree push had flipped the real repo to `bare`. On "go live": `release-2026-11-02`, merged `5e8240c`, rules unchanged, Pages 13:45:05Z, live `index-5KgGMvMQ`, 28/28 byte-identical. A sed during the theme work printed answers to themes 001, 003, 005 in a collapsed tool result. [`question-votes.md`](decisions/question-votes.md).

## 2026-10-31 — Live: #184 (no new gh-pages commit): PR CI 8m25s → 6m11s (PROJ-93)

Alfred's brief, on Jira only (his notes never reached the Mac). Verify split so the shards wait on the build alone; `node_modules` and Chromium cached (`actions/cache` v5.1.0, pinned); seven shards, the Commentator's 258s the floor. First PR run 8m35s, **worse**, because dropping setup-node's `~/.npm` made a miss fetch from the registry (72–80s); restored. Cache hit 6m11s. Greg, "yeah to all": a master `warm` job, since master never builds and so never saved a cache, and `.githooks/pre-push` (installed by `prepare`, docs-only pushes skip, 15s green). The classifier refused auto-merge as a production deploy; on "go live", merged `8b9ebea`; Plan reused the PR's dist; site bytes unchanged, so gh-pages stays `b7871e4`, live `index-0q-ot5PS.js`. Master caches saved 17:55Z. PROJ-93 Done by hand. Rules files untouched, so no `check-rules`. [`ci-speed.md`](decisions/ci-speed.md).

## 2026-10-30 — Live: #182 (gh-pages `b7871e4`): the styling pass (PROJ-83)

Greg: "go live". One PR, three commits: the review's fixes (NEW sticker cascade, `color-scheme`, hover gated, focus ring, text floor, Start's hint), then the follow-ups (the "New leader" stamp wraps on phones; drawCard's `INK_DIM` and the select chevron caught up with the AA raise; **a `--ink: var(--ink)` cycle the first commit's token sweep had made**, caught by the drawCard colour test), then the scale (52 font-size declarations → 28, four breakpoints, 119 `rgb()` → `var()`/`color-mix()`, explicit Chakra Petch 600, dashed disabled buttons). Measured by snapshotting all 6,062 gallery elements before and after at 375 and 1280px — the snapshot caught the wordmark −15%, eyebrows +13%, the laptop question +10% and the podium numbers +15% before commit, all restored. Auto-merge on the `master: require CI` ruleset; merged `053af7e` 15:34Z; push run started itself; rules republished unchanged; Pages built 15:36:53Z, no hang. Live `index-0q-ot5PS.js`, 16/16 byte-identical; `check-rules` 164/0. PROJ-83 moved to Done by hand. Not seen in a live room.

## 2026-10-29 — Live: release #179 (gh-pages `1598b08`): lock it in, and five more

Greg: "go live". `release-2026-10-29`, one merge commit each: #173 (PROJ-77 stale-chunk reload; prune-rooms exits, PROJ-79), #174 (PROJ-80 rivals caption: a lead of 2+, up to three names, Greg), #175 (PROJ-74 test rounds off the board), #177 (`read-owed` folds), #176 (PROJ-78 answers timed at the press: the 0ms was the 100ms tick), #178 (**lock it in**: a pick is local, Enter or a second tap locks it, final; unlocked auto-locks at 2s left, ranked last — [`lock-in.md`](decisions/lock-in.md)). On the branch: both What's new lines, and Enter in `test-run.spec.ts`. PR CI green; merged `726443a` 19:22Z; push run started itself; rules republished unchanged; Pages built 19:24:51Z, no hang. Live `index-DusPPoDJ.js`, 15/15 assets byte-identical; `check-rules` 164/0. CI's Jira job has no token, so the five tickets were moved by hand. Owed: the office's first locked round (`read-games`), and a phone.

## 2026-10-29 — The beacon's first real catch: a tab open across a deploy (PROJ-77)

`read-errors --since 4d`: 3KVN, 28 Oct 14:30, five minutes after #168 went live — one Windows tab still on `index-CtEv5OcI` failed 6× on `drawCard-BsAE5-Jk.js` and once on `Season-…js`, because `gh-pages -d dist` deletes the old chunks. Fix on `proj-77-stale-chunk-reload`: reload once on `vite:preloadError`, guarded for 30s in session storage so a chunk that is really gone cannot loop (`src/lib/staleChunk.ts`). Proved on a built `dist/` with Preview's chunk removed: one automatic reload, then none. Keeping old chunks on gh-pages was turned down: a deploy would then never remove anything. Same read: Higher or Lower 81%, the Double played, Cass's write 0.1–0.2s four days running — HANDOVER item 12 closed (Greg).

## 2026-10-02 to 2026-10-28 — archived, one line each

- **2026-10-28** — [Rivals backfill written, test rounds left out](recall/2026-10.md#2026-10-28--rivals-backfill-written-test-rounds-left-out)
- **2026-10-28** — [Release #168 live: Rivals, lobby vote on the RTDB, podium repeat, Jira auto-Done](recall/2026-10.md#2026-10-28--release-168-live-rivals-lobby-vote-on-the-rtdb-podium-repeat-jira-auto-done)
- **2026-10-28** — [Rivals: a seat is not a game played](recall/2026-10.md#2026-10-28--rivals-a-seat-is-not-a-game-played)
- **2026-10-28** — [A PR names its Jira ticket (PROJ-66, live)](recall/2026-10.md#2026-10-28--a-pr-names-its-jira-ticket-proj-66-live)
- **2026-10-27** — [The lobby vote moves onto the Realtime Database](recall/2026-10.md#2026-10-27--the-lobby-vote-moves-onto-the-realtime-database)
- **2026-10-27** — [Rivals backfill, from games/](recall/2026-10.md#2026-10-27--rivals-backfill-from-games)
- **2026-10-27** — [Rivals: who you've beaten or lost to most](recall/2026-10.md#2026-10-27--rivals-who-youve-beaten-or-lost-to-most)
- **2026-10-27** — [Greg decided the cards](recall/2026-10.md#2026-10-27--greg-decided-the-cards)
- **2026-10-27** — [Opening titles and the cards after a round](recall/2026-10.md#2026-10-27--opening-titles-and-the-cards-after-a-round)
- **2026-10-27** — [A missed cut-off stays visible](recall/2026-10.md#2026-10-27--a-missed-cut-off-stays-visible)
- **2026-10-26** — [The Lab, unshelved as the Slop Cannon](recall/2026-10.md#2026-10-26--the-lab-unshelved-as-the-slop-cannon)
- **2026-10-25** — [Release 25 Oct: The Double, Theme Tunes, Higher or Lower](recall/2026-10.md#2026-10-25--release-25-oct-the-double-theme-tunes-higher-or-lower)
- **2026-10-23** — [The Ladder says when it substitutes](recall/2026-10.md#2026-10-23--the-ladder-says-when-it-substitutes)
- **2026-10-22** — [#138 live: the Commentator's voice off, the drum roll rebuilt, the podium caption on the frozen table](recall/2026-10.md#2026-10-22--138-live-the-commentators-voice-off-the-drum-roll-rebuilt-the-podium-caption-on-the-frozen-table)
- **2026-10-22** — [Release #136 live: the host in `src/host/`, rig check, Beat the Chaser, the Commentator, Quiz Wrapped](recall/2026-10.md#2026-10-22--release-136-live-the-host-in-srchost-rig-check-beat-the-chaser-the-commentator-quiz-wrapped)
- **2026-10-22** — [Release 2026-10-22-3 live: rounds bank again, Survey Says, four audit fixes](recall/2026-10.md#2026-10-22--release-2026-10-22-3-live-rounds-bank-again-survey-says-four-audit-fixes)
- **2026-10-22** — [Survey Says built, not live](recall/2026-10.md#2026-10-22--survey-says-built-not-live)
- **2026-10-22** — [No round banked today: the season rule hit 1,000 expressions](recall/2026-10.md#2026-10-22--no-round-banked-today-the-season-rule-hit-1000-expressions)
- **2026-10-22** — [#113 live: master ran in 1m21s on the PR's own build](recall/2026-10.md#2026-10-22--113-live-master-ran-in-1m21s-on-the-prs-own-build)
- **2026-10-22** — [Live: #111 security sweep, #114 What's new lines (gh-pages `324a6bd`)](recall/2026-10.md#2026-10-22--live-111-security-sweep-114-whats-new-lines-gh-pages-324a6bd)
- **2026-10-22** — [#110 live: landing links beside Join, the sound check stops (#109)](recall/2026-10.md#2026-10-22--110-live-landing-links-beside-join-the-sound-check-stops-109)
- **2026-10-22** — [Landing links beside Join; the sound check stops on a second press](recall/2026-10.md#2026-10-22--landing-links-beside-join-the-sound-check-stops-on-a-second-press)
Moved verbatim to [`recall/2026-10.md`](recall/2026-10.md) on 7 October, at 300 lines; the first two on 12 October, at 294; the three from 5 October on 14 October, at 299; Mr Fries' choice on 15 October, at 303; Sleeves 168 the same day, at 303 again; the two 6 October pack-growth entries the same day again, at 306 with W3's; #68 and Blankety Blank built the same night, at 309 with the W3 release entry; the first office rounds of #67 and #68 the same night again, at 304 with the go-live; The Price Was Right built on 17 October, at 302 with #91's go-live; #70 and #69 on 20 October, at 296, with the Random Round, lobby and Price is Right entry; the two 7 October entries on 21 October, at 302 with #98's go-live; the two 12 October go-lives on 21 October, at 306 with #104's go-live; the 8 and 14 October lobby-vote entries on 22 October, at 302 with #107's go-live; the two 15 October vote-taps entries the same day, at 301 with #110's go-live; the two 15 October reveal-name entries the same day, at 301 with #113's go-live; W1's TMDB branch and the productionisation plan, both 15 October, the same day, at 300 with release 2026-10-22-3's go-live; W2's `rules-from-ci` branch, 15 October, the same night, at 297 with #138's go-live; #91's go-live and the three 15 October W3 entries on 24 October, at 299, ahead of a release carrying five spine entries; the 20 October entry and #94's and #96's go-lives, 21 October, on 28 October, at 306 with #160's rivals entries; the question-one trace and Cass's question one, 21 October, the same day, at 301 with #161's in release 2026-10-28; the game-show moments and #98's go-live, 21 October, the same day again, at 303 with the rivals backfill; #100's go-live, 21 October, on 29 October, at 301 with PROJ-77; finals history built, 21 October, the same day, at 302 with release #179's go-live; call it built, 21 October, on 30 October, at 303 with #182's go-live; #104's go-live and the finals backfill, both 21 October, on 31 October, at 304 with #184's; #107's go-live and its release, both 22 October, on 2 November, at 302 with #190's; the 22 October season-rule entry on 7 November, at 303 with PROJ-119's.

- **2026-10-22** — [#107 live: What's new page + #90 (W3 scripts)](recall/2026-10.md#2026-10-22--107-live-whats-new-page--90-w3-scripts)
- **2026-10-22** — [Release: What's new page + #90 (W3 scripts), not live](recall/2026-10.md#2026-10-22--release-whats-new-page--90-w3-scripts-not-live)
- **2026-10-21** — [Finals backfill written: 12 season-2 rows](recall/2026-10.md#2026-10-21--finals-backfill-written-12-season-2-rows)
- **2026-10-21** — [Live: #104 (gh-pages `860e6a5`): finals history and call it](recall/2026-10.md#2026-10-21--live-104-gh-pages-860e6a5-finals-history-and-call-it)
- **2026-10-21** — [Built, not live: call it on Catchphrase](recall/2026-10.md#2026-10-21--built-not-live-call-it-on-catchphrase)
- **2026-10-21** — [Built, not live: finals history on the seats](recall/2026-10.md#2026-10-21--built-not-live-finals-history-on-the-seats)
- **2026-10-21** — [Live: #100 (gh-pages `821e754`): the game-show moments](recall/2026-10.md#2026-10-21--live-100-gh-pages-821e754-the-game-show-moments)
- **2026-10-21** — [Built, not live: the game-show moments (branch `premium-motion`)](recall/2026-10.md#2026-10-21--built-not-live-the-game-show-moments-branch-premium-motion)
- **2026-10-21** — [Live: #98 (gh-pages `18adffe`): the question-one trace](recall/2026-10.md#2026-10-21--live-98-gh-pages-18adffe-the-question-one-trace)
- **2026-10-21** — [The question-one trace: built, PR open, not live](recall/2026-10.md#2026-10-21--the-question-one-trace-built-pr-open-not-live)
- **2026-10-21** — [Cass's question one is the 10-second window; #94 and #96 checked live](recall/2026-10.md#2026-10-21--casss-question-one-is-the-10-second-window-94-and-96-checked-live)
- **2026-10-21** — [Live: #96 (gh-pages `dbe92b1`): The Price is Right, 81, blind](recall/2026-10.md#2026-10-21--live-96-gh-pages-dbe92b1-the-price-is-right-81-blind)
- **2026-10-21** — [Live: #94 (gh-pages `3b00a0e`): Random Round's last question, the lobby shelves; The Price is Right seeded](recall/2026-10.md#2026-10-21--live-94-gh-pages-3b00a0e-random-rounds-last-question-the-lobby-shelves-the-price-is-right-seeded)
- **2026-10-20** — [Random Round's last question, the lobby shelves, The Price is Right begun](recall/2026-10.md#2026-10-20--random-rounds-last-question-the-lobby-shelves-the-price-is-right-begun)
- **2026-10-17** — [Live: #91 (gh-pages `f6268e6`): The Price Was Right 154, Catchphrase 233](recall/2026-10.md#2026-10-17--live-91-gh-pages-f6268e6-the-price-was-right-154-catchphrase-233)
- **2026-10-15** — [Live: #88 + #87 (gh-pages `7d42c0e`): W1, W2 and W3 in one deploy](recall/2026-10.md#2026-10-15--live-88--87-gh-pages-7d42c0e-w1-w2-and-w3-in-one-deploy)
- **2026-10-15** — [W3 finished; the release with W2 and W3 built, not live](recall/2026-10.md#2026-10-15--w3-finished-the-release-with-w2-and-w3-built-not-live)
- **2026-10-15** — [Branch `w3-host-authority` (PR #86): W3, host authority, built and not live](recall/2026-10.md#2026-10-15--branch-w3-host-authority-pr-86-w3-host-authority-built-and-not-live)
- **2026-10-15** — [Branch `rules-from-ci`: W2, CI publishes both rulesets, keyless](recall/2026-10.md#2026-10-15--branch-rules-from-ci-w2-ci-publishes-both-rulesets-keyless)
- **2026-10-15** — [Branch `tmdb-credit`: W1, TMDB's logo and notice; D6 added](recall/2026-10.md#2026-10-15--branch-tmdb-credit-w1-tmdbs-logo-and-notice-d6-added)
- **2026-10-15** — [Productionisation plan: five work items, five decisions for Greg, a TMDB gap](recall/2026-10.md#2026-10-15--productionisation-plan-five-work-items-five-decisions-for-greg-a-tmdb-gap)
- **2026-10-15** — [Live: #79 (gh-pages `54fb8d8`): long names cut on the reveal chips](recall/2026-10.md#2026-10-15--live-79-gh-pages-54fb8d8-long-names-cut-on-the-reveal-chips)
- **2026-10-15** — [Branch `reveal-name-truncate`: long names cut on the reveal chips](recall/2026-10.md#2026-10-15--branch-reveal-name-truncate-long-names-cut-on-the-reveal-chips)
- **2026-10-15** — [Live: #77 (gh-pages `3b63b5a`): a reload no longer resets the vote lock](recall/2026-10.md#2026-10-15--live-77-gh-pages-3b63b5a-a-reload-no-longer-resets-the-vote-lock)
- **2026-10-15** — [Branch `vote-taps-on-room`: a reload no longer resets the vote lock](recall/2026-10.md#2026-10-15--branch-vote-taps-on-room-a-reload-no-longer-resets-the-vote-lock)
- **2026-10-14** — [Live: #75 (gh-pages `21ccbd5`): the lobby vote locks after two taps](recall/2026-10.md#2026-10-14--live-75-gh-pages-21ccbd5-the-lobby-vote-locks-after-two-taps)
- **2026-10-08** — [Lobby vote built on `lobby-vote`, not deployed, held past Friday's 30](recall/2026-10.md#2026-10-08--lobby-vote-built-on-lobby-vote-not-deployed-held-past-fridays-30)
- **2026-10-12** — [Live: #73 + #58 (gh-pages `ed0bac5`): the lobby vote, dead code out](recall/2026-10.md#2026-10-12--live-73--58-gh-pages-ed0bac5-the-lobby-vote-dead-code-out)
- **2026-10-12** — [Live: #72 (gh-pages `70535a6`): Catchphrase 178, Random Round, Name the Artist](recall/2026-10.md#2026-10-12--live-72-gh-pages-70535a6-catchphrase-178-random-round-name-the-artist)
- **2026-10-07** — [Live: #71 (gh-pages `f89a603`): Lite reveal, podium ties, price decoys](recall/2026-10.md#2026-10-07--live-71-gh-pages-f89a603-lite-reveal-podium-ties-price-decoys)
- **2026-10-07** — [Office feedback from `XRUE`: Price Was Right options rebuilt, four planned](recall/2026-10.md#2026-10-07--office-feedback-from-xrue-price-was-right-options-rebuilt-four-planned)
- **2026-10-06** — [Live: #70 (gh-pages `d3266ae`): the vault stops at the hit](recall/2026-10.md#2026-10-06--live-70-gh-pages-d3266ae-the-vault-stops-at-the-hit)
- **2026-10-06** — [Live: #69 (gh-pages `51a30de`): The Price Was Right, British Blankety Blank, 19 packs](recall/2026-10.md#2026-10-06--live-69-gh-pages-51a30de-the-price-was-right-british-blankety-blank-19-packs)
- **2026-10-06** — [The Price Was Right built; "nothing American" written down (`office-feedback-6-oct`)](recall/2026-10.md#2026-10-06--the-price-was-right-built-nothing-american-written-down-office-feedback-6-oct)
- **2026-10-06** — [First office rounds of #67 and #68: chair, bonus, Blankety Blank](recall/2026-10.md#2026-10-06--first-office-rounds-of-67-and-68-chair-bonus-blankety-blank-office-feedback-6-oct)
- **2026-10-06** — [Live: #68 (gh-pages `3fbc003`): Blankety Blank, 18 packs](recall/2026-10.md#2026-10-06--live-68-gh-pages-3fbc003-blankety-blank-18-packs)
- **2026-10-06** — [Blankety Blank built and seeded, 140 questions, played blind](recall/2026-10.md#2026-10-06--blankety-blank-built-and-seeded-140-questions-played-blind)
- **2026-10-06** — [Live: #67 (gh-pages `9124fc0`): every played pack grown](recall/2026-10.md#2026-10-06--live-67-gh-pages-9124fc0-every-played-pack-grown)
- **2026-10-06** — [Overnight: every played pack grown, nothing live](recall/2026-10.md#2026-10-06--overnight-every-played-pack-grown-nothing-live)
- **2026-10-05** — [#66 live: Catchphrase 60, Bonus Catchphrase, Sleeves 168](recall/2026-10.md#2026-10-05--66-live-catchphrase-60-bonus-catchphrase-sleeves-168)
- **2026-10-05** — [Catchphrase 60, everything prepped, and the batch named in chat](recall/2026-10.md#2026-10-05--catchphrase-60-everything-prepped-and-the-batch-named-in-chat)
- **2026-10-05** — [Sleeves 168, a freshness check, and the harder batch half drawn](recall/2026-10.md#2026-10-05--sleeves-168-a-freshness-check-and-the-harder-batch-half-drawn)
- **2026-10-05** — [Mr Fries: the bean chosen, and the hook for him built](recall/2026-10.md#2026-10-05--mr-fries-the-bean-chosen-and-the-hook-for-him-built)
- **2026-10-05** — [Mr Fries researched: prompt-only holds, movement is charm](recall/2026-10.md#2026-10-05--mr-fries-researched-prompt-only-holds-movement-is-charm)
- **2026-10-05** — [Bonus Catchphrase built, local only (`106863d`)](recall/2026-10.md#2026-10-05--bonus-catchphrase-built-local-only-106863d)
- **2026-10-05** — [Catchphrase: the office agrees, and a Bonus Catchphrase is next](recall/2026-10.md#2026-10-05--catchphrase-the-office-agrees-and-a-bonus-catchphrase-is-next)
- **2026-10-02** — [Live: `index-RzBR8yIZ` (#65, gh-pages `a49f801`): ready for thirty](recall/2026-10.md#2026-10-02--live-index-rzbr8yiz-65-gh-pages-a49f801-ready-for-thirty)
- **2026-10-02** — [Public scale: target B chosen; PLAN written, not confirmed](recall/2026-10.md#2026-10-02--public-scale-target-b-chosen-plan-written-not-confirmed)
- **2026-10-02** — [Catchphrase's first round: 10 of 10, too easy](recall/2026-10.md#2026-10-02--catchphrases-first-round-10-of-10-too-easy)
- **2026-10-02** — [Live: `index-DPum3N0P` (#64, gh-pages `7a8dc6f`)](recall/2026-10.md#2026-10-02--live-index-dpum3n0p-64-gh-pages-7a8dc6f)
- **2026-10-02** — [Catchphrase: options at halfway, and Greg plays it blind](recall/2026-10.md#2026-10-02--catchphrase-options-at-halfway-and-greg-plays-it-blind)
- **2026-10-02** — [Catchphrase: the pictures come from a free model on Greg's Mac](recall/2026-10.md#2026-10-02--catchphrase-the-pictures-come-from-a-free-model-on-gregs-mac)

## 2026-09-22 to 2026-09-30 — archived, one line each

Moved verbatim to [`recall/2026-09.md`](recall/2026-09.md) on 6 October, at 300 lines.

- **2026-09-30** — [Live: `index-frzpKPeW` (#63, gh-pages `9cf24c8`)](recall/2026-09.md#2026-09-30--live-index-frzpkpew-63-gh-pages-9cf24c8)
- **2026-09-30** — [Joe's missing points were not missing; the music rounds start at once](recall/2026-09.md#2026-09-30--joes-missing-points-were-not-missing-the-music-rounds-start-at-once)
- **2026-09-29** — [Live: `index-BJxsEAQd` (#62, gh-pages `f5a273b`)](recall/2026-09.md#2026-09-29--live-index-bjxseaqd-62-gh-pages-f5a273b)
- **2026-09-27** — [Live: `index-BJIHPrGR` (#61, gh-pages `6b06c51`)](recall/2026-09.md#2026-09-27--live-index-bjihprgr-61-gh-pages-6b06c51)
- **2026-09-22** — [Live: `index-BE_5Hyg5` (#59, gh-pages `7b72a40`)](recall/2026-09.md#2026-09-22--live-index-be_5hyg5-59-gh-pages-7b72a40)

## 2026-09-04 to 2026-09-24 — archived, one line each

*Collapsed from four-line stubs on 30 September 2026 to make room, and the
21 September stubs the same way on 5 October; every entry is verbatim in the
archive, and nothing was shortened. Four more (21–22 September) collapsed the
same way on the afternoon of 5 October, and the three of 24 September archived whole
that evening.*

- **2026-09-24** — [Live: `index-fy6Fyqpa` (#60, gh-pages `5bf6290`)](recall/2026-09.md#2026-09-24--live-index-fy6fyqpa-60-gh-pages-5bf6290)
- **2026-09-24** — [On the box: 54 to 187, stacked on Share or Shaft](recall/2026-09.md#2026-09-24--on-the-box-54-to-187-stacked-on-share-or-shaft)
- **2026-09-24** — [Split or Steal: a final after the last question, not a mode](recall/2026-09.md#2026-09-24--split-or-steal-a-final-after-the-last-question-not-a-mode)
- **2026-09-22** — [The store badge was handing out the answer, on both packs](recall/2026-09.md#2026-09-22--the-store-badge-was-handing-out-the-answer-on-both-packs)
- **2026-09-22** — [The pin refused the reveal: every round stuck on question one](recall/2026-09.md#2026-09-22--the-pin-refused-the-reveal-every-round-stuck-on-question-one) · depth: [`decisions/postmortem-the-pin-that-refused-the-reveal.md`](decisions/postmortem-the-pin-that-refused-the-reveal.md)
- **2026-09-21** — [Live: `index-OfECpKrx` (#56, gh-pages `f78379e`)](recall/2026-09.md#2026-09-21--live-index-ofecpkrx-56-gh-pages-f78379e)
- **2026-09-21** — [Vault oracle, joinedAt, and the `at` stamp](recall/2026-09.md#2026-09-21--vault-oracle-joinedat-and-the-at-stamp) · depth: [`decisions/security-round-sept-2026.md`](decisions/security-round-sept-2026.md)
- **2026-09-21** — [Live: `index-BHcNzJzP` (#54, gh-pages `026d7cd`)](recall/2026-09.md#2026-09-21--live-index-bhcnzjzp-54-gh-pages-026d7cd)
- **2026-09-21** — [Correction: the sleeve audit missed a third of them, and a person found the rest](recall/2026-09.md#2026-09-21--correction-the-sleeve-audit-missed-a-third-of-them-and-a-person-found-the-rest)
- **2026-09-21** — [The picture sits beside the answers now](recall/2026-09.md#2026-09-21--the-picture-sits-beside-the-answers-now)
- **2026-09-21** — [Sleeves: the cover was the answer key on 11 of 15](recall/2026-09.md#2026-09-21--sleeves-the-cover-was-the-answer-key-on-11-of-15)
- **2026-09-21** — [The pictures did not turn up, and it was never the files](recall/2026-09.md#2026-09-21--the-pictures-did-not-turn-up-and-it-was-never-the-files)

- **2026-09-11** — [#52 live: `index-n26s0ofl`](recall/2026-09.md#2026-09-11--52-live-index-n26s0ofl)
- **2026-09-11** — [The round was the best yet, and three things came out of it](recall/2026-09.md#2026-09-11--the-round-was-the-best-yet-and-three-things-came-out-of-it)
- **2026-09-10** — [Playwright prerequisites: jsdom, emulators, e2e job](recall/2026-09.md#2026-09-10--playwright-prerequisites-jsdom-emulators-e2e-job)
- **2026-09-10** — [Node 20 deprecation: the four actions clear it at three different majors](recall/2026-09.md#2026-09-10--node-20-deprecation-the-four-actions-clear-it-at-three-different-majors)
- **2026-09-10** — [Season form seeded on old rows, and they are estimates](recall/2026-09.md#2026-09-10--season-form-seeded-on-old-rows-and-they-are-estimates)
- **2026-09-10** — [Deploys come from CI now (`index-qJCbuGrA`)](recall/2026-09.md#2026-09-10--deploys-come-from-ci-now-index-qjcbugra)
- **2026-09-10** — [Three corrections the live project made to the docs](recall/2026-09.md#2026-09-10--three-corrections-the-live-project-made-to-the-docs)
- **2026-09-10** — [The season form ranking was live, then silently reverted](recall/2026-09.md#2026-09-10--the-season-form-ranking-was-live-then-silently-reverted)
- **2026-09-10** — [Deploy guard added; CI outlined for later](recall/2026-09.md#2026-09-10--deploy-guard-added-ci-outlined-for-later)
- **2026-09-10** — [Token revoked and reissued; leak closed](recall/2026-09.md#2026-09-10--token-revoked-and-reissued-leak-closed)
- **2026-09-10** — [Live: the debug-token gate (`index-V9wVdhyu`), and #40 for the rules](recall/2026-09.md#2026-09-10--live-the-debug-token-gate-index-v9wvdhyu-and-40-for-the-rules)
- **2026-09-10** — [Correction: the console was ahead of the repo, not behind](recall/2026-09.md#2026-09-10--correction-the-console-was-ahead-of-the-repo-not-behind)
- **2026-09-10** — [Live: volume, clip cuts, 177 songs (`index-C3jZR3XU`)](recall/2026-09.md#2026-09-10--live-volume-clip-cuts-177-songs-index-c3jzr3xu)
- **2026-09-10** — Name that Tune worked; volume, giveaways, 177 songs — [`recall/2026-09.md`](recall/2026-09.md) · depth: [`decisions/tunes-round.md`](decisions/tunes-round.md)
- **2026-09-09** — The whole day, archived — [`recall/2026-09.md`](recall/2026-09.md)
- **2026-09-08** — The whole day, archived — [`recall/2026-09.md`](recall/2026-09.md)
- **2026-09-04** — Three more entries archived — [`recall/2026-09.md`](recall/2026-09.md)
- **2026-09-04** — Three entries archived — [`recall/2026-09.md`](recall/2026-09.md)

## Earlier — the full chronology, archived

Forty-two entries, moved on 28 August, 2 September, 8 September 2026 (twice) and
9 September, unchanged. Newest first, as above.

- **2026-09-04** — [The hand-built answers are in the public repo](recall/2026-09.md#2026-09-04--the-hand-built-answers-are-in-the-public-repo)
- **2026-09-04** — [Live, and the CDN lied for a minute](recall/2026-09.md#2026-09-04--live-and-the-cdn-lied-for-a-minute)
- **2026-09-04** — [The mute button, and a squad nobody could pick](recall/2026-09.md#2026-09-04--the-mute-button-and-a-squad-nobody-could-pick)
- **2026-09-04** — [The first right answer steals from the leader](recall/2026-09.md#2026-09-04--the-first-right-answer-steals-from-the-leader)
- **2026-09-04** — [The chair seats everybody, and the prose was wrong](recall/2026-09.md#2026-09-04--the-chair-seats-everybody-and-the-prose-was-wrong)
- **2026-09-02** — [Both went live the same afternoon](recall/2026-09.md#2026-09-02--both-went-live-the-same-afternoon)
- **2026-09-02** — [The repeats, and a wager that had never existed](recall/2026-09.md#2026-09-02--the-repeats-and-a-wager-that-had-never-existed)
- **2026-08-29** — [A design review lands, and four of its six get built](recall/2026-08.md#2026-08-29--a-design-review-lands-and-four-of-its-six-get-built)
- **2026-08-28** — [The rig gets operated](recall/2026-08.md#2026-08-28--the-rig-gets-operated)
- **2026-08-28** — [A UI audit, and the verdict pills get a thumb](recall/2026-08.md#2026-08-28--a-ui-audit-and-the-verdict-pills-get-a-thumb)
- **2026-08-28** — [A dependency pass, and four majors held back](recall/2026-08.md#2026-08-28--a-dependency-pass-and-four-majors-held-back)
- **2026-08-28** — [Squads score during the round](recall/2026-08.md#2026-08-28--squads-score-during-the-round)
- **2026-08-28** — [A reload keeps your seat](recall/2026-08.md#2026-08-28--a-reload-keeps-your-seat)
- **2026-08-28** — [The ideas list re-sorted around what shipped](recall/2026-08.md#2026-08-28--the-ideas-list-re-sorted-around-what-shipped)
- **2026-08-28** — [Voting and auto-join are live, and proved on the deployed site](recall/2026-08.md#2026-08-28--voting-and-auto-join-are-live-and-proved-on-the-deployed-site)
- **2026-08-28** — [The office can vote a question out](recall/2026-08.md#2026-08-28--the-office-can-vote-a-question-out)
- **2026-08-28** — [The join link goes straight into the room](recall/2026-08.md#2026-08-28--the-join-link-goes-straight-into-the-room)
- **2026-08-28** — [The shared clock is live, and has been played](recall/2026-08.md#2026-08-28--the-shared-clock-is-live-and-has-been-played)
- **2026-08-20** — [host-room reads the answers, and scores them](recall/2026-08.md#2026-08-20--host-room-reads-the-answers-and-scores-them)
- **2026-08-20** — [The shared clock, and a harness that scores nothing](recall/2026-08.md#2026-08-20--the-shared-clock-and-a-harness-that-scores-nothing)
- **2026-08-20** — ["The Ladder" was already taken](recall/2026-08.md#2026-08-20--the-ladder-was-already-taken)
- **2026-08-20** — [The final screen makes a shareable card](recall/2026-08.md#2026-08-20--the-final-screen-makes-a-shareable-card)
- **2026-08-20** — [Scoring is a rank bonus, not a speed curve](recall/2026-08.md#2026-08-20--scoring-is-a-rank-bonus-not-a-speed-curve)
- **2026-08-20** — [Three directional decisions, and an ideas review](recall/2026-08.md#2026-08-20--three-directional-decisions-and-an-ideas-review)
- **2026-08-20** — [App Check on auth is enforcing after all, hours late](recall/2026-08.md#2026-08-20--app-check-on-auth-is-enforcing-after-all-hours-late)
- **2026-08-20** — [check-rules was not leaking; the three rows were older than the fix](recall/2026-08.md#2026-08-20--check-rules-was-not-leaking-the-three-rows-were-older-than-the-fix)
- **2026-08-20** — [take-stock had been under-reporting since weekly boards shipped](recall/2026-08.md#2026-08-20--take-stock-had-been-under-reporting-since-weekly-boards-shipped)
- **2026-08-20** — [The squad dropdowns were never styled](recall/2026-08.md#2026-08-20--the-squad-dropdowns-were-never-styled)
- **2026-08-20** — [The reveal was a coin flip, and the host's device always called it](recall/2026-08.md#2026-08-20--the-reveal-was-a-coin-flip-and-the-hosts-device-always-called-it)
- **2026-08-20** — [Anonymous account purge: reviewed, and the answer is don't](recall/2026-08.md#2026-08-20--anonymous-account-purge-reviewed-and-the-answer-is-dont)
- **2026-08-20** — [App Check enforced on the Realtime Database](recall/2026-08.md#2026-08-20--app-check-enforced-on-the-realtime-database)
- **2026-08-20** — [Build-time code moved out of `src/`, and two routes stopped shipping](recall/2026-08.md#2026-08-20--build-time-code-moved-out-of-src-and-two-routes-stopped-shipping)
- **2026-08-20** — [The pack seal was a convention, not a test](recall/2026-08.md#2026-08-20--the-pack-seal-was-a-convention-not-a-test)
- **2026-08-20** — [The handover was split, because it cost more than the code](recall/2026-08.md#2026-08-20--the-handover-was-split-because-it-cost-more-than-the-code)
- **2026-08-20** — [Correction: the room count, settled by measuring](recall/2026-08.md#2026-08-20--correction-the-room-count-settled-by-measuring)
- **2026-08-20** — [`host-room` had been dead for weeks](recall/2026-08.md#2026-08-20--host-room-had-been-dead-for-weeks)
- **2026-08-20** — [Squads, weekly boards and the average table went live](recall/2026-08.md#2026-08-20--squads-weekly-boards-and-the-average-table-went-live)
- **2026-08-19** — [`recordGame` proved against the live project](recall/2026-08.md#2026-08-19--recordgame-proved-against-the-live-project)
- **2026-08-17** — [A `joinedAt` from one room walked into another](recall/2026-08.md#2026-08-17--a-joinedat-from-one-room-walked-into-another)
- **2026-08-16** — [App Check enforcing on Cloud Firestore](recall/2026-08.md#2026-08-16--app-check-enforcing-on-cloud-firestore)
- **2026-08-15** — [Six wrong statements about Google's console in one afternoon](recall/2026-08.md#2026-08-15--six-wrong-statements-about-googles-console-in-one-afternoon)
- **2026-08-15** — [Rooms pruned, and TTL turned out to need billing](recall/2026-08.md#2026-08-15--rooms-pruned-and-ttl-turned-out-to-need-billing)
- **2026-08-15** — [Teams, then squads](recall/2026-08.md#2026-08-15--teams-then-squads)
- **2026-08-15** — [The security review](recall/2026-08.md#2026-08-15--the-security-review)
- **2026-08-14** — [The clock, heard rather than reasoned about](recall/2026-08.md#2026-08-14--the-clock-heard-rather-than-reasoned-about)
- **2026-08-13** — [A refused reveal stalled the round for minutes](recall/2026-08.md#2026-08-13--a-refused-reveal-stalled-the-round-for-minutes)
- **2026-08-13** — [The vault is ahead of the packs, not behind](recall/2026-08.md#2026-08-13--the-vault-is-ahead-of-the-packs-not-behind)
- **2026-08-03** — [`season-2` started with the office](recall/2026-08.md#2026-08-03--season-2-started-with-the-office)
