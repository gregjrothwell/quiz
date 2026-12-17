# Public launch — the plan of record

> **Owner: Greg Rothwell. Last updated: 17 December 2026. Budget: 250 lines.**
> **Status: PLAN, decided 15 December 2026.** Jira epic **PROJ-225**. Greg answered all 27 calls of the
> production review (a private page: https://claude.ai/artifact/6EZucYiUqYa31ASkkgBeVd), then four on the site
> move (https://claude.ai/artifact/2tpJst85YfS6VEow4rvwuF), then three on an office edition
> (https://claude.ai/artifact/EQDRv3a189eyGaQZ8XGvaR). Decisions run D7–D39, after [`public-scale.md`](public-scale.md)'s D1–D6. **This file replaces W4 and the
> "Additive, on a trigger" table there.** W1–W3 are history; **W5 (re-fetch every TMDB still) stays
> due 1 March 2027** while On the box is live for the office.

## What was asked

Greg, 15 Dec 2026: review every round type and mode to decide what goes in the final version; check
scale; leave nothing specific to the office; let users create teams; give quizmasters control of the
season; only quizmasters need accounts; ad revenue and other money that fits a product with no users
outside the office; a small marketing test; enough share prompts; a pack refresh fit for all-day public
play; tracing, updating and maintaining at higher numbers. The office will be recreated afterwards as
ordinary public use, **without repeating questions its players have already had**.

## What was measured — 15 December 2026

Admin SDK, read-only, against the live project. Test runs left out by `testRunOf`.

- **Play:** 115 real rounds, 9 Sep – 15 Dec (98 days, 8 a week), 84 rooms, 29 names, 6.8 seats on
  average, 11 at most. 16 more were test runs.
- **By pack** (rounds, % right): Random Round 36 (62%); On the box 10 (84%); Catchphrase 9 (84%);
  Name that Tune 9 (76%); Sleeves 6 (48%, retired); General Knowledge 6 (44%); Best of British 5
  (41%); Theme Tunes 5 (57%); Video Games 4 (26%); Science 4 (45%); Fine Art 4 (63%); Odds & Ends 3
  (34%); Blankety Blank, The Price Was Right, Flags, Geography 2 each; TV & Film, History, Name the
  Artist, Classical, Higher or Lower, The Price is Right 1 each; Survey Says, Music, Sport 0.
- **Licensed share:** 460 of 1,685 questions answered came from iTunes or TMDB packs' own rounds
  (27%); with about half of Random Round on top, **about 44%** (estimate: Random Round's sources varied).
- **Modes** (of 115): wager 50, Share or Shaft final 41, Steal 22 (19 of the last 31), The Double 5,
  Jigsaw 1 (9 Sep), Slop Cannon 0. Beat the Chaser is not on the game record: on in 1 of the 78
  rooms still in `rooms/` that played a round.
- **Runway** (`npm run freshness`): Fine Art 0 unseen; Blankety Blank 5.0 weeks; Catchphrase 5.6;
  Theme Tunes 4.6. A fresh group at the office's pace spends Fine Art in about 3 weeks, Blankety
  Blank in about 20, Catchphrase in about 26.
- **Tests:** `npx vitest run`, 187 files, 2,706 passed.

The one-off fold scripts are in `.cache/production-review/` (gitignored), with their output.

## What the review found

1. **The most played rounds are licensed.** Apple's terms fail the music rounds on (i) and (v)
   whatever the site earns ([`known-limits.md`](known-limits.md)). TMDB allows On the box only
   non-commercially ([`public-scale.md`](public-scale.md)).
2. **Everything is one office.** `SEASON = 'season-2'`, `SQUADS` in `src/engine/squad.ts`, and a
   global repeat history, vote set and games log.
3. **The free plan is the ceiling.** 100 RTDB connections project-wide is about 16 six-seat rooms;
   the host's heartbeat (about 240 writes an hour per open room) against 20,000 writes a day is 83
   room-hours ([`cost.md`](cost.md), [`host-authority.md`](host-authority.md)).
4. **Running it needs this MacBook**: pack builds, vault seeding with a key in `.secrets/`, freshness as
   a macOS notification, errors read only when someone runs `read-errors`. No product analytics.
5. **Sharing has no way back**: the result card says VIBE QUIZ but carries no link; no link preview
   tags in `index.html`; nothing asks a player to run their own.
6. **Ads are the wrong first money**: about 240 seats a month, and ads make the site commercial
   (which removes the licensed rounds and GitHub Pages) and need a certified consent platform for
   UK visitors.

## Greg's decisions — 15 December 2026

| | Call | Decided |
|---|---|---|
| D7 | Licensed rounds | On the box, Name that Tune, Theme Tunes, Name the Artist **out of the public game. No enquiry to TMDB or PRS** |
| D8 | First clean replacement | **Drawn film and TV**, Catchphrase's pipeline: the plot only, never a character, logo or still |
| D9 | Random Round | Clean sources only, weighted |
| D10 | Trivia shelf | General Knowledge, Best of British, Science, Odds & Ends; the other six fold into General Knowledge |
| D11 | Survey Says, The Price is Right, Classical | **Six weeks' probation, then cut what is still unplayed** (PROJ-232, 26 Jan 2027) |
| D12 | Jigsaw, Slop Cannon | Cut |
| D13 | The Double, Beat the Chaser | Off by default for the public game; both recorded; decided on 1 Mar 2027 (PROJ-233) |
| D14 | Wager, Share or Shaft, Steal | Kept; PROJ-118 (Steal's tied lead) closes first |
| D15 | TV-format round names | **Check the UK trademark register first**, then rename |
| D16 | Accounts | One-off games need no account; a group needs its owner to sign in. Players stay anonymous |
| D17 | Sign-in | Google, or an emailed link |
| D18 | Teams | Hosts create them; players pick one when they join; "no fixed team" replaces the Lurkers rule |
| D19 | Seasons | Per group, rolling monthly, quarterly or never; the owner can end one early or rename it |
| D20 | Beta history | The office's asked history moves into its group; its board becomes Season 1 |
| D21 | Blaze | **At the first public link**, not in phase 1 |
| D22 | Closing the room | PROJ-201, six-character codes and a host's room lock, phase 1 |
| D23 | Questions as data | Phase 1, in this repo (D34) |
| D24 | Who checks content | **Greg owns content and stops playing blind** |
| D25 | Private repo, Cloudflare | **Start of phase 2, on the final name** (amended the same evening, below) |
| D26 | Tracing | Sentry, report-a-problem, uptime check, weekly ops email, cookie-free analytics, phase 1. **Amended 17 Dec** ([`tracing.md`](tracing.md)): Sentry to phase 5, analytics to phase 2 with the move; alerts by a red scheduled run; PROJ-242, built later |
| D27 | Money | Free first; a host plan and an event pass once **25 groups we did not invite** each play two weeks running, or a monthly bill passes a backstop set at phase 5 |
| D28 | Sharing | All five points (phase 4) |
| D29 | Marketing | Friendly groups, then about £250 over four weeks, after phase 4 |
| D30 | Market | UK first; soft launch in spring 2027; push for Christmas 2027 |
| D31 | Public shell | Phase 4 |
| D32 | Order | As proposed; phase 1 starts now |
| D33 | Record | This file and the PROJ-225 epic |
| D34 | Split the answers out early | **No.** They stay in this repo until it goes private at the move |
| D35 | Handover | Joining the group: pick your name from the office's moved-across board; a host confirms. **Superseded by D36**: the office does not move |
| D36 | The office after launch | **Two editions of one codebase.** The office keeps `quiz-d686e`, its address and the licensed rounds; the public edition is the same commit on a new Firebase project with clean rounds |
| D37 | Where the office edition lives | A new public repo, `gregjrothwell.github.io`, with the office build in `quiz/`: the same site, so every player keeps their record |
| D38 | Release order | Office first, public a day later, unless a fix is urgent |
| D39 | Room lock | Off by default; the host can lock a room. Anyone can join a round already running, as today (`planJoin`) |

## What the decisions changed

**D21 takes Blaze out of phase 1**, so nothing in phase 1 may need it. The weekly ops email runs as a
GitHub Actions schedule (with the keyless sign-in W2 set up), not a Cloud Function. The daily cap on room
creation moves to the Blaze step in phase 5. Room pruning stays manual (`prune-rooms`), since TTL needs
billing. Whether email-link sign-in (D17) works on Spark is unverified: read Google's docs before
phase 2's story, not memory.

**D25 against [`cloudflare-move.md`](cloudflare-move.md).** That analysis (25 Nov) found three costs
the review page did not repeat:

1. Identity lives per web address. A new address makes every player a stranger: 11 of 13 regulars
   had no recovery code or claim.
2. A private repo pays for CI: 3,781 job-minutes in the month to 25 Nov, about $22.70, $10.70 over
   GitHub Free's allowance.
3. GitHub Free drops the `jira` and `github-pages` environments on a private repo.

**Amended by Greg the same evening** (the site-move page): the move happens **once, at the start of
phase 2, on the final name and domain**, where joining the group is the handover (D35). Flip the same
repo to private then, never a new one: rules publishing trusts its `repository_id`. No temporary
`pages.dev` address. The old address keeps a plain redirect page for a few weeks, served from a small
public repo, since GitHub Free unpublishes Pages on a private one.

**D34 reverses the 25 Nov "C first"** (Greg's call that day, in PROJ-153), on a count: **21 test files
import an answer file** (15 Dec; "at least ten" on 25 Nov), and a second repo needs its own Google trust.
Repo traffic on 15 Dec: 0 forks, 0 stars, 0 page views in 14 days, 92 clones including CI's own. The
answers have been readable since August and stay so through phase 1. D23 is built in this repo.

**What it moves:** the name and domain, with D15's register check, are now decided **before phase 2**
(from phases 3–4). CI on a private repo costs about $10.70 a month over GitHub Free at Oct–Nov's rate;
Free or Pro is decided at the move (Free drops the environments; the "require CI" ruleset on a private
Free repo is unverified).

**D7 with D20** (*superseded by D36 the same evening: the office edition keeps them*). The office loses the four licensed rounds when phase 3 ships. Until then they stay live
for it, and W5 stays due 1 March 2027 unless phase 3 ships first. *Corrected the same evening: this said
"recreated as a group (phase 5)"; the office joins its group in phase 2.*

**D24.** The blind rule (answers to Catchphrase, Blankety Blank, both price packs, Higher or Lower,
Pointless and the TV themes stay out of chat and docs) **stays in force until Greg says he has stopped
playing them.**

## Two editions — Greg, 15 December 2026, evening

Greg asked whether to keep the current stack for private games. Decided as recommended (D36–D38).
An edition is mostly configuration: the app takes its Firebase project from `VITE_FIREBASE_*` at build
(`src/firebase.ts`) and its pack list from `index.json` at runtime (`src/lib/usePacks.ts`); 17 scripts
take the project from settings.

- **Office edition:** `quiz-d686e`, `gregjrothwell.github.io/quiz/`, the licensed rounds, the free plan.
  The office becomes a group inside its own project, keeping its player ids, so D20 has no claiming
  step and D35 is not needed. W5 becomes a six-monthly re-fetch for as long as On the box is in it.
  Apple's terms fail for a quiz whatever it earns: that risk is now permanent here. Whether TMDB counts
  a free office edition beside a paid product as commercial is **not verified**.
- **Public edition:** a new Firebase project (no office data, no pre-W3 rule), the new name on
  Cloudflare, clean packs only, Blaze at the first public link.
- **Greg's first brief changes:** "nothing specific to my office" now holds for the public edition and
  the codebase; the office edition is office-specific by design.
- **Costs:** about 2–3 sessions in phase 2 (estimate); then two deploys, two rules publishes and two
  live checks per release, CI doing the deploys.
- **Not verified:** which of the project site and a user-site `quiz/` folder wins while both exist;
  test it before the repo goes private. CI pushing to the second repo needs a token.

## The phases

Each ships on its own; sizes are estimates. About 25–37 sessions.

| Phase | Ticket | What | Size |
|---|---|---|---|
| 1 · Plumbing | PROJ-226 | PROJ-221 (Vite CVE, **live 15 Dec**, #226); PROJ-201; six-character codes; room lock; Beat the Chaser and The Double on the game record; questions as data, in this repo (**built 17 Dec**, PROJ-241, [`questions-as-data.md`](questions-as-data.md)); report-a-problem, uptime, weekly ops summary and alerts (decided 17 Dec, built later: PROJ-242). No Blaze | 6–9 |
| 2 · Two editions, then groups | PROJ-227 | Name, domain and register check first; the public Firebase project (App Check, sign-in, CI's keyless trust); edition settings and two deploys; public edition on Cloudflare; office build to `gregjrothwell.github.io/quiz/`; the repo private; owner sign-in; groups, invite links, co-hosts; teams; rolling seasons; per-group history, board, votes; the office a group in its own project; Cloudflare Web Analytics (D26, moved 17 Dec) | 9–13 |
| 3 · Public content | PROJ-228 | D7–D14 and D24 in the public edition's pack list; renames on the register check; first drawn film and TV round | 3–4, plus drawing |
| 4 · Public shell | PROJ-229 | Landing page; five sharing points; privacy, terms, deletion, age line, name filter; phone pass; accessibility audit; office copy out | 4–6 |
| 5 · Soft launch | PROJ-230 | Blaze on the public project, alerts, room cap, the bill backstop; 5–10 friendly groups; the £250 test; Sentry (D26, moved 17 Dec) | 3–5 |
| 6 · Money | PROJ-231 | Host plan and event pass, on D27's trigger | later |

**Phase 1's order**: PROJ-221 first (small, a security fix); then the rules work (PROJ-201, codes, the
room lock, the game record), which shares `firestore.rules` and goes as one change; then questions as
data; then tracing. One session at a time on the rules: they are the riskiest file here
([`postmortem-the-pin-that-refused-the-reveal.md`](postmortem-the-pin-that-refused-the-reveal.md)).

**Office-specific code to remove** (found 15 Dec, by searching `src/` and `index.html`): `SQUADS` and
the Lurkers "playing with" rule (`squad.ts`, `Landing.tsx`); `SEASON` (`season.ts`); global `asked`,
`questionVotes`, `games`; "the office quiz" in `index.html`; "The office versus the house"
(`Lobby.tsx`); "We asked the office…" (`QuestionScreen.tsx`); the `Europe/London` clock
(`newRounds.ts`); What's new history (`updates.ts`); `#/preview`, with Greg's name in its fixtures,
public; the address.

## Not verified, not covered

- **Placeholders:** TMDB's price; whether PRS's replacement licences cover games; the Firestore read rate
  in europe-west1; what App Check does past 10,000 assessments a month; trademarks on the round names;
  whether "Vibe Quiz" is free to use; the ICO fee; SpeedQuizzing's and Kahoot's prices; that ONS data is
  under the Open Government Licence (not re-checked).
- **Verified 15 Dec, via search of the providers' own pages:** Blaze's 200,000 RTDB connections per
  database; Firebase Auth free to 50,000 monthly active users; Google's certified-consent requirement for
  personalised ads in the UK since 16 January 2024; H5 Games Ads a closed beta by application;
  CrazyGames allows only its own SDK's ads; Sentry free to 5,000 errors a month.
- **Not covered:** an accessibility audit; a phone or a 30-person room live; load past 30; legal advice;
  ad rates; what a paid channel costs.
