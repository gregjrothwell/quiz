# Tracing (D26)

> **Owner: Greg Rothwell. Last updated: 17 December 2026. Budget: 250 lines.**
> **Status: decided 17 December 2026, not built.** Greg: "sounds good — finish up and this work can
> go later". Build ticket **PROJ-242**, phase 1 (PROJ-226). Page with the calls:
> https://claude.ai/artifact/Rskn6VTUyjd7f45NrT2XB7 (private). Plan of record:
> [`public-launch.md`](public-launch.md), D26.

## What was measured, 17 December 2026

Admin SDK, read only, about 130 reads (scripts in `.cache/tracing/`).

- `clientErrors` (the error beacon, live since 26 Oct): **40 rows**, of which **24 are `check-rules`'
  probe** and **16 are real errors**, on 5 builds, every one from Windows (the office's machines), and 14
  with a room code. About two a week.
- 7 of the 16 were one tab on 28 Oct, failing to load a chunk a deploy had removed. The beacon found it,
  and PROJ-77's reload (`src/lib/staleChunk.ts`, `f71aaba`, 29 Oct) fixed it: none since.
- 6 are "Answers stopped reaching this device (Missing or insufficient permissions)" on the final
  screen, on 4 builds since 3 Nov, about once a week. Not investigated: **PROJ-243**.
- 3 are bare permission notices, 13 and 18 Nov.

**The finding: catching works; being told does not.** A new error is unseen until somebody runs
`read-errors` on the Mac.

## Greg's calls, 17 December 2026

All seven as recommended ("sounds good"). Calls 2 and 6 amend D26 as decided on 15 Dec.

| | Call | Decided |
|---|---|---|
| 1 | Story and criteria A1–C1 | Approved |
| 2 | Sentry | **Phase 5** (PROJ-230), at the first public link. The beacon stays until then. Free plan: 5,000 errors a month, one user; EU storage is chosen at sign-up and "can't be changed" |
| 3 | How alerts reach Greg | **A red scheduled run, and GitHub's own email.** No new account |
| 4 | Uptime | **Hourly in the ops job**, office hours. Not UptimeRobot |
| 5 | Report a problem | **A button plus an optional note of up to 200 characters** |
| 6 | Cookie-free analytics | **Phase 2** (PROJ-227): Cloudflare Web Analytics with the move. Check its storage against the ICO's statistical exception first |
| 7 | The final-screen notice | **Its own ticket**, PROJ-243 |

## The story

As the person who runs the quiz, I want to be told, without running anything, when the site is down,
when players hit a new error or report a problem, and when a pack is running out, so that I can fix it
before the next round, and not hear about it at the end of one.

## Acceptance criteria

- **A1** A scheduled `ops` workflow in GitHub Actions: hourly 08:00–18:00 UK on weekdays for the site check,
  Monday 08:00 for the summary, and on demand.
- **A2** Site check: the live `index.html` loads, every script and stylesheet it names loads, and the bundle
  is the one master last built. Anything else is red.
- **A3** The weekly summary sits on the run's page: rounds and seats this week, errors by kind with new
  kinds marked, problem reports, packs under two weeks' runway, and the vault's last seed. Counts and the
  app's own messages only, never a player's name: the repository's logs are public.
- **A4** The run goes red, so GitHub emails Greg, on a failed site check, a new error kind, a problem report,
  or a pack under two weeks. Otherwise it is green and silent.
- **A5** Keyless: a read-only account, `ops-reader`, through the W2 pool (master only). Greg's Cloud Shell
  step, as for D23; the role name is checked against Google's pages before he gets it.
- **A6** The Mac's 08:00 freshness notification keeps running until A3 has done its job for two Mondays.
- **B1** "Report a problem" on the final screen and in the error notice: room, phase, build, device, the last
  error message, and an optional note of up to 200 characters.
- **B2** A new create-only rule with a fixed shape, like `clientErrors`, never readable by a client. Allow
  and deny cases on the emulator; `check-rules` both ways live.
- **B3** One report per tab every ten minutes. `read-errors` shows reports.
- **C1** The beacon stays. The summary and `read-errors` leave out `check-rules`' probe rows.

**Order:** two PRs, the ops job first (no rules), then the report button. Proof both ways: a green run
against the live site and a red one against an address that does not exist; the red run must reach
Greg's inbox.

## Outside facts, fetched 17 December 2026

- **GitHub** (docs.github.com): scheduled runs at most every 5 minutes, "can be delayed during periods of
  high loads" and "some queued jobs may be dropped". In public repositories they are disabled after 60 days
  with no activity. Two GitHub pages disagree on who gets the email: the workflow's creator, or whoever
  last changed the cron. Both are Greg's account here. Whether every run or only failures are emailed
  depends on his notification settings.
- **UptimeRobot** free plan: 50 monitors, 5-minute checks, "personal and commercial projects".
- **Cloudflare Web Analytics**: "available on all plans"; enabling it on a Pages project adds the snippet
  on the next deploy; also works as a snippet on any site. Its pages are silent on cookies and storage.
- **ICO**: the statistical exception lets a site store or access for statistics without consent, if the
  data is aggregate, there is no ad purpose, and there is "a simple means of objecting". The guidance was
  finalised on 29 April 2026. No commencement date was found on those pages.

## Not covered

- No stack traces until Sentry. No paging: hourly at best, and GitHub may delay or drop a run.
- Whether Greg's GitHub settings email him on a failed scheduled run: unproved until the first red run.
- The weekly summary's Firestore reads: about `read-owed`'s, once a week (estimate).
