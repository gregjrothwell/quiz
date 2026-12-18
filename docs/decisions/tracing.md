# Tracing (D26)

> **Owner: Greg Rothwell. Last updated: 18 December 2026. Budget: 250 lines.**
> **Status: decided 17 December 2026. PR 1, the ops job, live the same evening** (#239, merge
> `3080544`; [below](#live-17-december-2026)); its schedule **never fired** on 18 Dec, fix on
> `fix/ops-schedule-utc` ([below](#never-fired-18-december-2026)); **PR 2, the report button, built 18 Dec**
> ([below](#pr-2-report-a-problem--live-18-december-2026)). **Both live 18 Dec** (#247, merge `12e5f06`). PROJ-242 Done.
> Greg: "sounds good — finish up and this work can go later", then "carry on with productionisation".
> Build ticket **PROJ-242**, phase 1 (PROJ-226). Page with the calls:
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

## PR 1: the ops job — built 17 December 2026, not live

Branch `feat/ops-job-PROJ-242`. Two workflows, one script, nothing in `src/`, no rules.

- `.github/workflows/ops-site.yml` — weekdays, seven past each hour 08:07–18:07, `Europe/London`.
  No credential. Fetches `gh-pages`, then `scripts/ops.ts site`.
- `.github/workflows/ops-summary.yml` — Mondays 08:03 `Europe/London`. Keyless as `ops-reader`.
- `scripts/ops-core.ts` decides every verdict (tested in `ops-core.test.ts`); `scripts/ops.ts`
  fetches and prints; `scripts/freshness-read.ts` is what `freshness` read, moved so both share it.
- **One file per schedule**, so neither leans on `github.event.schedule`'s value under a time zone,
  which GitHub's docs show only by example.
- **A deploy in flight is not red**: a live page that is still the previous build is allowed for
  30 minutes after the `gh-pages` push (`max-age=600`, and a Pages build hung 13 minutes on 21 Oct).
- **New error kind** = this week's message with addresses and numbers taken out, not seen in the 182
  days before. **Public log**: the summary prints counts, pack titles and messages in a code span,
  addresses removed; never names, room codes or devices. A beacon message is text any signed-in
  client can write, so a stranger could put words in the log or turn a Monday red. Closed by the
  repository going private (phase 2); until then, said here.

**Proved locally, 17 Dec, against live** (outputs in the PR):

| Run | Expected | Got |
|---|---|---|
| `ops site` | green | green: `index-C9990Bas`, 5 assets, gh-pages `f67fa80`; exit 0 |
| `ops site --url …/quiz-does-not-exist/` | red | HTTP 404; exit 1 |
| `ops site --built origin/gh-pages~1` | red | "not the one master last built (`cf54008`)"; exit 1 |
| `ops summary` (Admin key, read only) | green | 17 rounds, 102 seats; 1 known kind; none short; vault `dfd093f`; exit 0 |
| `ops summary --runway-weeks 5` | red | 3 packs under 5 weeks (lowest 2.7); exit 1 |

Cross-check: the Mac's 08:12 freshness table had nothing under 3.0 weeks. Mutation: four verdicts
broken one at a time, each failed a test.

### Live, 17 December 2026

Greg ran the Cloud Shell block and set the variable; `ops-reader` read back with the Admin key (200;
its bindings 403, as for `vault-seeder`). "Go live" → #239 merged `3080544`; CI reused the PR's build,
republished the unchanged rules, the vault job wrote 0, gh-pages stayed `f67fa80`. Dispatched on master:

| Run | Expected | Got |
|---|---|---|
| `Ops — site` 50144384179 | green | green: `index-C9990Bas`, 5 assets, gh-pages `f67fa80` |
| `Ops — site` 50144524354, `…/quiz-does-not-exist/` | red, email | red: HTTP 404. **Greg: the email arrived** ("yes received", 17 Dec) |
| `Ops — summary` 50144690616 | green | green as keyless `ops-reader`: 17 rounds, 102 seats; vault `3080544` |

**Still owed:** the first *scheduled* runs (site Fri 18 Dec 08:07, summary Mon 21 Dec 08:03), which
prove the time zone and who GitHub emails for a scheduled run (a dispatched run notifies whoever
dispatched it; that email reached Greg, so his notification settings send failed runs). **Not proved:** that `ops-reader` is refused a write; only its role says so (Google's
page lists no write permission in it), and the script never tries one. CI's Jira step moved nothing (no
token, PROJ-72); once it has one, a PR titled with PROJ-242 would close the ticket before PR 2.

### Never fired, 18 December 2026

By 13:27 UK, 0 of the 6 weekday slots (08:07–13:07) had run; `gh run list --event schedule` was empty
for this repository and for every other repository on the account, so no schedule there has ever been
seen to fire. Checked: the workflow is `active` and on master since 17 Dec 19:57Z; the YAML is the shape
GitHub's docs show (`timezone:` beside `cron:`, re-read 18 Dec); githubstatus.com had no Actions incident
on 17 or 18 Dec. Not known: whether the `timezone:` key or something account-wide is the cause.

**Correction, 18 Dec 16:35:** "no schedule there has ever been seen to fire" compared against nothing:
no other repository on the account has a scheduled workflow (every `.github/workflows` read).

**Fix:** drop `timezone:`, keep the crons in UTC (GitHub's original form). UTC is London time until
29 March 2027; from then the site check runs 09:07–19:07 UK and the summary 09:03. The workflow test now
refuses a `timezone:` key. **Proof:** the first scheduled run after the merge. If none comes, the file was
not the cause, and the alarm needs a sender outside GitHub's scheduler (the Mac's `launchd`, as freshness).

**It did not work.** Live 14:26 (#247); the 15:07 and 16:07 UTC slots fired nothing either. Cause still
unknown (default branch is master; Actions enabled; workflow `active`).

**So the Mac mini starts them, 18 Dec 17:02** (Greg: "it's clearly not working", then "back at home").
`launchd` in his login session runs [`docs/ops-mini/quiz-ops-dispatch.sh`](../ops-mini/quiz-ops-dispatch.sh),
which calls `gh workflow run` as Greg: `com.gregrothwell.quiz-ops-site` weekdays 08:07–18:07 *UK* time (the
mini is on Europe/London, so no March shift), `com.gregrothwell.quiz-ops-summary` Mondays 08:03. Copies of
both plists sit beside the script; on the mini they live in `~/Library/LaunchAgents`, the script in
`~/.local/bin`, the log in `~/Library/Logs/quiz-ops-dispatch.log`. Over ssh `gh` cannot reach the keychain
and says it is signed out; from launchd it is signed in, with push. Proved through launchd itself:
site 50344768409 green, summary 50344768401 green, and site at `…/quiz-does-not-exist/` 50344985852 red
("answered HTTP 404"), started by `gregjrothwell`; **its email reached Greg** (18 Dec). First unattended slot: dispatched 17:07:07Z,
run 50345671675 green. **Not covered:** a failed
dispatch only reaches the mini's log, and nothing notices the mini being off. The `schedule:` lines stay:
if GitHub ever starts firing them, a slot runs twice, which is harmless.

### Greg's step — before going live

**In Google Cloud Shell.** Same pool as W2 and D23, a third account. The role is
`roles/datastore.viewer`, "Read access to all Firestore resources"; Google's Firestore IAM page (read
17 Dec) lists `datastore.entities.get`/`list` in it and no create, update or delete. Repo id re-read
17 Dec (`gh api`). Paste as one block:

```bash
PROJECT_ID=quiz-d686e
REPO_ID=1318504643   # gregjrothwell/quiz, numeric, re-read 17 Dec
SA="ops-reader@${PROJECT_ID}.iam.gserviceaccount.com"
gcloud config set project "$PROJECT_ID"
PROJECT_NUMBER=$(gcloud projects describe "$PROJECT_ID" --format='value(projectNumber)')

# The account the ops summary acts as. Read only. Never create a key for it.
gcloud iam service-accounts create ops-reader --display-name="Ops reader (CI)"
gcloud projects add-iam-policy-binding "$PROJECT_ID" --member="serviceAccount:${SA}" --role=roles/datastore.viewer --condition=None

# Let this repository's identities in the W2 pool act as it. The provider admits master only.
gcloud iam service-accounts add-iam-policy-binding "$SA" --role=roles/iam.workloadIdentityUser \
  --member="principalSet://iam.googleapis.com/projects/${PROJECT_NUMBER}/locations/global/workloadIdentityPools/github/attribute.repository_id/${REPO_ID}"

echo "GCP_OPS_SERVICE_ACCOUNT=${SA}"
```

Then on the Mac (it names an account; it authorises nothing):

```bash
gh variable set GCP_OPS_SERVICE_ACCOUNT --body "ops-reader@quiz-d686e.iam.gserviceaccount.com"
```

Without it the site check still runs; the summary fails at sign-in and goes red. If any command
errors, stop and paste the error back.

### Going live, in order

1. Greg's step. 2. "Go live" → merge (no site or rules change; CI still runs whole).
3. Dispatch `Ops — site` on master: green. 4. Dispatch it at `https://gregjrothwell.github.io/quiz-does-not-exist/`:
red, **and the email reaches Greg** — the one thing only he can see. 5. Dispatch `Ops — summary`:
green, and its page reads as above. 6. Two Mondays beside the Mac's 08:00 notification (A6).

## PR 2: report a problem — live 18 December 2026

Greg, 18 Dec: "continue and we go live after pr 2". Branch `feat/report-problem-PROJ-242`.

- **B1** `src/components/ReportProblem.tsx`: a ghost "Report a problem" button under any error notice
  (in a room, and the landing page's) and at the foot of the final screen. One press opens an optional
  note (`maxLength` 200); Send files room, phase, build, device and the last error this page showed or
  caught (`lastError` in `App.tsx`, kept even when the beacon's budget skipped the write). No uid, no name.
- **B2** `problemReports` in `firestore.rules`: auto-id, create only, `hasOnly` seven keys, note ≤200,
  error ≤300, server time; read, update and delete refused. `check-rules`: one allow (probe, build
  `rules-check`), two denies (a uid; a 201-character note). Emulator, `e2e/slop-cannon.spec.ts` beside the
  beacon's: allow first, then six denies and read, update, delete; the round there presses the button on
  Final and reads the row back with the room, `finished` and the error the page had just caught.
- **B3** One per tab every ten minutes, in `sessionStorage` so a reload does not reset it. Client-side
  only: with no uid the rules have nothing to key a limit on. `read-errors` prints every report in full.
- **A3, A4** The Monday summary counts reports, screens and builds, and goes red on any. **Never the
  note, room or error**: the note is a player's own words and the run log is public. Probes left out.
- **Live 18 Dec** ("go live"): #247 merged `12e5f06`; master run 50315347012 green; live `index-BjcNxLrS`,
  `ops site` green. `check-rules` live: the allow and both denies pass; `read-errors` read both probe
  reports back and skipped them. Not proved: a press on the live site in a real browser.
- **Not covered:** a report reaches Greg the Monday after, not the hour after: only the summary reads
  them (the site check holds no credential). A stranger can file reports, as with beacon rows.

## Not covered

- No stack traces until Sentry. No paging: hourly at best, and GitHub may delay or drop a run.
- Whether Greg's GitHub settings email him on a failed scheduled run: unproved until the first red run.
- That a schedule fires at all on this account: unproved. With `timezone:` none did (18 Dec, above).
- The weekly summary's Firestore reads: about `read-owed`'s, once a week (estimate).
