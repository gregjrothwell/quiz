# What went live, and when

> **Owner: Greg Rothwell. Last updated: 15 December 2026. Budget: 250 lines.**

Split out of [`HANDOVER.md`](../HANDOVER.md) on 24 October 2026, at 150 lines
against a 150 budget. **Moved verbatim; only where it lives has changed.** The
handover keeps the current live bundle and the checks still owed; the chain of
bundles before it, and the release records that were sitting in its Outstanding
list, are here. Links were relative to `docs/`, so `decisions/` is dropped from them.

## `index-CBzWr_Ng`, live until 15 December 2026

Verbatim from the handover when #230 replaced it; only the links changed.

**Live is `index-CBzWr_Ng`** (#226, 15 Dec, merge `d57ef83` 18:51:37Z, gh-pages `bcde384`, Pages 19:03:13Z; `index.html` and 11/11 JS/CSS byte-identical to master's build; rules republished unchanged; `rank-harness` green, room X44J): **Vite 8.3.5 → 8.4.4**, the KEV-listed dev-server hole (PROJ-221); players only re-download the app once. A headless Chrome seat is refused by App Check on the live site (403 at the token exchange, like the built-in browser), so the first office round is the browser check. Earlier: #223 `index-DKFI5LWZ` ([`live-history.md`](live-history.md)). **Owed, after the first office rounds:** `read-games` — how many reveals came early (the `reveal` gate column), and Random Round's hit rate by source for Theme Tunes, Name the Artist, General Knowledge and Fine Art; still from #218 and #217: `read-games --pack themes`, the gap against 11.5s, `read-traces` (PROJ-180), `read-owed`. **Not proven live:** an early reveal or a boot in a real office room (the check is the live rules plus the emulator's two-browser spec); the one press from a reveal into the next question; a phone. **CI's Jira token (PROJ-76)** is still missing, so tickets move by hand.

## `index-DKFI5LWZ`, live until 15 December 2026

Verbatim from the handover when #226 replaced it; only the links changed.

**Live is `index-DKFI5LWZ`** (#223, 15 Dec, merge `62159cc` 12:28:35Z, gh-pages `028309b`, Pages 12:32:25Z; `index.html` and 11/11 JS/CSS byte-identical; **rules published by CI**; `check-rules` **177/0**, the early reveal's allow and the boot live; `rank-harness` green; `sync-harness 10` 10/10): **the answer comes up once everyone has locked in**, and **the quizmaster boots a silent seat** (PROJ-222, rules: `locks`, `benched` — [`early-reveal.md`](early-reveal.md)); **long questions and answers fit** (PROJ-223, [`long-answers.md`](long-answers.md)); **Sleeves retired; Random Round deals eight weighted sources, no prices** (PROJ-224, [`random-round.md`](random-round.md)). Earlier: #218 `index-B3ms84tt` ([`live-history.md`](live-history.md)). **Owed, after the first office rounds:** `read-games` — how many reveals came early (the `reveal` gate column), and Random Round's hit rate by source for Theme Tunes, Name the Artist, General Knowledge and Fine Art; still from #218 and #217: `read-games --pack themes`, the gap against 11.5s, `read-traces` (PROJ-180), `read-owed`. **Not proven live:** an early reveal or a boot in a real office room (the check is the live rules plus the emulator's two-browser spec); the one press from a reveal into the next question; a phone. **CI's Jira token (PROJ-76)** is still missing, so tickets move by hand.

## `index-B3ms84tt`, live until 15 December 2026

Verbatim from the handover when release #223 replaced it; only the links changed.

**Live is `index-B3ms84tt`** (release #218, 27 Nov, merge `c45f67b`, gh-pages `39e8229`, Pages 21:19:43Z; `index.html`, 11/11 JS/CSS and the three changed pack files byte-identical; rules unchanged): **Theme Tunes 65 → 109** and **Catchphrase 233 → 284** (PROJ-203, both blind; vault seeded 95 added / 0 changed, read back 393/393; [`tv-themes.md`](tv-themes.md), [`catchphrase-batch-7.md`](catchphrase-batch-7.md)); **`freshness` counts Random Round's share** of its six sources (PROJ-204, [`pack-freshness.md`](pack-freshness.md)). Earlier: #217 `index-Cnx77XAE` ([`live-history.md`](live-history.md)). **Owed, after the first office rounds:** `read-games --pack themes` (about 46% expected; a hard theme near 100% means its clip gives the title away) and batch 7's Catchphrase hit rate; from #217, `read-games` for the gap between questions against 11.5s (182's criterion 5), `read-traces` for window sizes (PROJ-180 open until then), `read-owed`. **Not proven live:** a new id's reveal in a real round (`host-room` not run); the one press from a reveal into the next question; the stakes table in a browser; a phone (none in any trace); #168 in a real room (PROJ-75). **CI's Jira token (PROJ-76)** is still missing, so tickets move by hand.

## `index-Cnx77XAE`, live until 27 November 2026

Verbatim from the handover when release #218 replaced it; only the links changed.

**Live is `index-Cnx77XAE`** (release #217, 26 Nov, merge `ab5c0b0`, gh-pages `7516601`, Pages 12:56:37Z; `index.html` and 11/11 JS/CSS byte-identical; `check-rules` **171/0**; `rank-harness` green; `sync-harness 10` 10/10): **a lead-in before each question** (PROJ-179, [`question-lead-in.md`](question-lead-in.md)); **your own line on the reveal, the table only at the breaks** (PROJ-182, [`reveal-line.md`](reveal-line.md)); **Fastest finger names each player once** (PROJ-181); **the question-one trace records the window** (PROJ-180, rules, [`window-size.md`](window-size.md)); **the lobby starts from the last round** (PROJ-183, [`house-round.md`](house-round.md)). Earlier: #206 `index-Bg-3T0nl` ([`live-history.md`](live-history.md)). **Owed, after the first office round:** `read-games` for the gap between questions against 11.5s (182's criterion 5; then whether the show runs on a timer goes back to Greg); `read-traces` for window sizes (PROJ-180 open until then); `read-owed`. **Not proven live:** the one press from a reveal into the next question (`rank-harness` plays one question); the stakes table in a browser; a phone (none in any trace); #168 in a real room (PROJ-75). **CI's Jira token (PROJ-76)** is still missing, so tickets move by hand.

## `index-Bg-3T0nl`, live until 26 November 2026

Verbatim from the handover when release #217 replaced it; only the links changed.

**Live is `index-Bg-3T0nl`** (release #206, 13 Nov, merge `96fde81`, gh-pages `8235e7b`; 15/15 assets and `index.html` byte-identical; `check-rules` **167/0**; `rank-harness` green; `sync-harness 10` 10/10; unchanged by #209 / PROJ-189, CI only, 17 Nov, merge `7420191`, [run 44066609625](https://github.com/gregjrothwell/quiz/actions/runs/44066609625)): **the question screen holds still** (PROJ-178, [`question-screen.md`](question-screen.md)) — **played in 10 office rounds, 16–25 Nov, two on a 10s clock; Greg, 25 Nov: "fine"**; **answers may only name the open question** (#201, PROJ-119, ticket kept open); vault read-back under lock timeouts (#200); the November UI/UX review (PROJ-177, [`ui-ux-review.md`](ui-ux-review.md)); Playwright 1.65.1 and the hono/xml advisories in the toolchain. Earlier: #199 `cdad107`, #190 `index-5KgGMvMQ` ([`live-history.md`](live-history.md)). **Owed:** a phone (none in any trace); `read-owed` after a round that follows a deploy (PROJ-77); #168 in a real room (PROJ-75); **CI's Jira token (PROJ-76)** — on 25 Nov the `jira` environment held `JIRA_EMAIL` and no `JIRA_API_TOKEN`, so CI still moves no ticket. The token that was added on 28 Oct is the Mac's Keychain one, for the session hook.

## `index-5KgGMvMQ`, live until 13 November 2026

Verbatim from the handover when release #206 replaced it; only the links changed.
#199 (gh-pages `cdad107`, 7 Nov) went live in between without this line being
replaced, so it is recorded in TOTAL-RECALL and the handover's pick-up note.

**Live is `index-5KgGMvMQ`** (release #190, 2 Nov, merge `5e8240c`, gh-pages `410c17a`, Pages 13:45:05Z; 28/28 files byte-identical; rules unchanged): **question cleanup** (PROJ-96) — harvested prompts that lost their quote and US-only subjects filtered, seven retired by hand ([`question-votes.md`](question-votes.md)); **Theme Tunes 21 out, 21 in, 65** (blind; numbers only in `THEMES_DROPPED`, nobody has listened — the office round is the check); **"not locked"** on the reveal for an unlocked pick (PROJ-78; Greg kept lock-in, [`lock-in.md`](lock-in.md)); PROJ-97 hook test fix. Earlier: #182 styling pass, `index-0q-ot5PS`. **Owed from #179:** the office's first locked round and a phone (`read-games`); `read-owed` after a round that follows a deploy (PROJ-77); rivals backfill re-run about 31 Oct (PROJ-73); #168 in a real room (PROJ-75); `JIRA_API_TOKEN` (PROJ-72) — CI's Jira job moves nothing until then.

## `index-DusPPoDJ`, live until 30 October 2026

Verbatim from the handover when #182 replaced it; only the links changed.

**Live is `index-DusPPoDJ`** (release #179, 29 Oct 19:24 GMT, merge `726443a`, gh-pages `1598b08`; 15/15 assets byte-identical; rules unchanged; `check-rules` **164/0**): **lock it in** — a pick is free, Enter or a second tap locks it, unlocked picks auto-lock at 2s left and rank last ([`lock-in.md`](lock-in.md)); answers timed at the press (the 0ms); stale-chunk reload once (PROJ-77); rivals caption needs a lead of 2+, up to three names; test rounds not banked, readers skip them ([`test-runs.md`](test-runs.md)); `read-owed` prints errors and the Slop Cannon. **Owed:** the office's first locked round and a phone (`read-games`: no sub-1s first touches changed later); `read-owed` after a round that follows a deploy (PROJ-77); rivals backfill re-run about 31 Oct (PROJ-73); #168 in a real room (PROJ-75); `JIRA_API_TOKEN` (PROJ-72) — CI's Jira job moves nothing until then.

## `index-3smqKauF`, live until 29 October 2026

Verbatim from the handover when release #179 replaced it; only the links changed.

**Live is `index-3smqKauF`** (release #168, 28 Oct 14:25 GMT, merge `f698090`, gh-pages `74687ee`; rules from CI; `check-rules` **164/0**; `sync-harness 10` 10/10): **Rivals** caption on the season table and podium ([`rivals.md`](rivals.md), late joiners excluded); **lobby vote on the RTDB** under `lobbyVote/{code}/{voteGen}` ([`lobby-vote.md`](lobby-vote.md)); podium speech repeat fixed, voice still off; CI's `jira` job (no token yet, warns); qs/express. **Rivals backfill** written 28 Oct: 24 rows, harness and hand-test rounds skipped. 10 test season/week rows deleted the same day (backup `.secrets/backups/test-season-rows-2026-10-28.json`). **Owed:** re-run the backfill about 31 Oct (PROJ-73); test runs still reach prod (PROJ-74, fix in #175); #168 not yet seen in a real room (PROJ-75); `JIRA_API_TOKEN` (PROJ-72).

## The live chain before `index-3smqKauF`, moved 29 October 2026

Verbatim from the handover, at 148 lines against 150; only the link changed.

Before it `index-CtEv5OcI` (#158 + #159, 27 Oct 16:55 GMT, merge `bc7cbff`, gh-pages `153e9f2`), and #156 + #157 (27 Oct 15:04, gh-pages `7b19c39`). This file missed both until 28 Oct.
Before them `index-B-mCNyGu` (#154, 26 Oct 20:48 GMT, merge `e2fab8c`, gh-pages `4ea6796`; `check-rules` 147/0): **the Slop Cannon and the error beacon** ([`slop-cannon.md`](slop-cannon.md)); `clientErrors/` from every page. Earlier live states: TOTAL-RECALL.

## The live chain, newest first, as of 22 October 2026

**#91 live 17 Oct 21:34 BST** (merge `9017238`, gh-pages `f6268e6`): packs only, so the bundle is unchanged; live check is the first office round of each.
**Live is `index-gzyAYqlA`** (#138, 22 Oct 22:49 BST, merge `a410e22`, gh-pages `4ef3623`, 16 files byte-identical, `check-rules` 136/0): **the Commentator's voice off** (captions stay), **the drum roll rebuilt** — it was the "staccato" sound ([`game-show-moments.md`](game-show-moments.md#the-drum-roll-rebuilt--22-october-2026)), **the podium caption on the frozen table**. Before it `index-BK-1i2u1` (release #136, 22 Oct 21:03 BST, merge `d8771be`, gh-pages `79633da`, 13 files byte-identical, `check-rules` 136/0, `rig/` RTDB rules 2 allow + 3 deny live, `rank-harness` K859): **the host in `src/host/`** ([`host-loop.md`](host-loop.md)), **the rig check** (Friday phone run still to do — [`rig-in-your-hand.md`](rig-in-your-hand.md)), **Beat the Chaser**, **the Commentator** (lines are drafts for Greg to cut), **Quiz Wrapped** (hidden until 5 Dec). Before it `index-CgiLmoB3` (release #131, 22 Oct 16:33 BST, merge `8ca1cba`, gh-pages `f3c478b`, 12 assets byte-identical, `check-rules` 136/136): **rounds bank again** (#121, the season rule was over Firestore's 1,000-expression limit — [`finals-history.md`](finals-history.md#22-october-2026-nobodys-round-banked)), **Survey Says** (#130, [`survey-says.md`](survey-says.md)), audit fixes #124–#127, drifted docs #123. Before it `index-CYR8cluB` (#111: **the security sweep**, [`security-sweep-oct-2026.md`](security-sweep-oct-2026.md); #114: What's new lines; 22 Oct 08:46 BST, merges `8fe1628` and `0556d32`, gh-pages `324a6bd`, 14/14 assets byte-identical; `check-rules` 133/133; `rank-harness` EBSW). **#113 live 22 Oct** (`1f5fb8a`, CI only, bundle unchanged): master runs in ~1½ min on the PR's build ([`lead-time.md`](lead-time.md)). Before it `index-BmjDGoTc` (#110: landing links beside Join, the sound check stops), `index-Blr7sNEQ` (#107: What's new page + #90's W3 scripts), `index-DnncXodV` (#104: finals history on the seats, call it on Catchphrase), #100 (`index-DYv-seCH`, the game-show moments), #98 (the Q1 trace), #96 (`index-BAaZqtS-`, **The Price is Right**, 81, blind).
Before it `index-DLJOhSAP` (#94, 08:47: Random Round never ends on a sleeve or a price; the lobby shelves), then `index-C__7fXbz` (#88 + #87, 15 Oct: W1, W2, W3; `check-rules` 119/119, `sync-harness 30` 30/30). **Live checks: the first office round under W3** (`read-games`), #79's long name, #77's lobby reload, #94's first Random Round (`read-games --pack random`) and **#96's first Price is Right** (`read-games --pack tags`), and **#104's first final and first Catchphrase call**. **Finals backfill written 21 Oct** (12 rows, read back); re-run the dry run in a few days, since an old bundle erases its own tallies. Firebase chunk `firebase-DwYnjfYh` since #111 (Vite 8.3.5), so returning players fetch it once.

## Release records from the Outstanding list, as of 23 October 2026

16. **#67 live 6 Oct 08:15:** Catchphrase 60→90 (blind), Sleeves 168→212, On the box 296→445, Tunes 268→424; seeded 378, read back 1,171/1,171. **The first rounds played are the live check** (the harder Catchphrase batches, step 9 of [`go-live-oct-2026.md`](go-live-oct-2026.md)). Plan for Greg's feedback: [`pack-growth-plan.md`](pack-growth-plan.md). Freshness weekdays 08:12.
17. **#69 live 6 Oct 13:05 BST** (after `RRGM`): Blankety Blank 148 (21 American out, 29 British in); **The Price Was Right**, 95 ONS prices, blind ([`price-was-right.md`](price-was-right.md)), `ordered` options; the chair seats a tie touching the podium; Bonus Catchphrase options from frame one. Seeded 124, read back 243/243; `host-room --pack prices` (`P3E9`) revealed from the vault in 0.28s. **Played `XRUE` 7 Oct (47%); 6 of 95 gave the answer away. #71 live 7 Oct: all options under today's price, 8 decoys over it, no reseed; podium ties; `npm run draw-overnight` (Greg runs it, never opens the sheets) — [`office-feedback-7-oct.md`](office-feedback-7-oct.md).** `AGENTS.md`: world-famous American is fine, needing American knowledge is not.
18. **#94 live 21 Oct:** the lobby's two card grids shelved, show rounds first ([`lobby-shelves.md`](lobby-shelves.md), was "the category page"); Random Round never ends on a sleeve or a price ([`random-round.md`](random-round.md#20-october-2026--the-last-question-is-never-a-sleeve-or-a-price)). **#96 live 21 Oct: The Price is Right** (`tags`, blind, a picture and today's price; seeded 81/81, `host-room` revealed) — [`price-is-right.md`](price-is-right.md). **Both checked live 21 Oct:** 3U48 played The Price is Right, 8/8 answering all ten, reveals ≤0.6s, no retries; 79YX's Random Round ended on a tune. Not in Random Round until Greg says. Lint is red locally only from stale `.claude/worktrees`; `eslint . --ignore-pattern '.claude/**'` is clean.

## Seeded 27 September 2026

Moved verbatim from the handover on 25 November 2026.

**Seeded 27 September** — screens, sleeves and tunes: 270 added, 1 changed (an
id seeded earlier from an unpublished spec), read back 680/680. The seed only
ever adds, so anything still live keeps working.
