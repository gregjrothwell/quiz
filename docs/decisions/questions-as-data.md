# Questions as data (D23)

> **Owner: Greg Rothwell. Last updated: 17 December 2026. Budget: 250 lines.**
> **Status: live 17 December 2026** (#234, merge `3b69342`, run 50131552561), with the baseline
> correction ([below](#corrected-17-december-gh-pages-was-the-wrong-baseline)) live the same evening (#235,
> merge `dfd093f`, run 50135404333: "Last seeded from `3b69342` (run 50131552561)", 0 written). Ticket PROJ-241, phase 1 (PROJ-226), plan of record
> [`public-launch.md`](public-launch.md) D23 and D34.

## What it does

Every answer the vault needs is committed, one file per pack, under `content/answers/`
(question id → answer). CI's new `vault` job writes the answers a merge adds or corrects into
the live vault, after the rules publish and before the site deploys:

```
verify → e2e → rules → vault → deploy
                       vault-ci.ts --dry-run          (checks; no credential yet)
                       google-github-actions/auth     (keyless, vault-seeder)
                       vault-ci.ts --project quiz-d686e
```

Going live with a new pack is now: build it on the Mac (drawing stays there), commit the pack and
its answers file, PR, "go live", merge. Nothing to run first.

## Greg's calls, 17 December 2026

Page: https://claude.ai/artifact/2S2fq41kbJQzqvKDNf1XDW (private). All six as recommended.

| | Call | Decided |
|---|---|---|
| 1 | Story and criteria A1–C2 | Approved |
| 2 | Which answers go into the public repo now | **All of them**, harvested included. The hand-built ones were already readable in `scripts/hand-*-data.ts`; the harvested come from Open Trivia DB, which is public. The repo goes private at phase 2 (D25) |
| 3 | The account CI writes with | **A second keyless account, `vault-seeder`**, so the rules job cannot touch data and the vault job cannot publish rules |
| 4 | Does a content-only merge need "go live"? | **Yes, still.** Merging deploys; the non-negotiable is unchanged |
| 5 | The laptop path | **The anonymous path and `firestore.seed.rules` deleted.** `seed-vault` with the key stays as the fallback and for emulators |
| 6 | Packs and the site | **Packs keep shipping with the site** until phase 2's move. A content merge is a site deploy |

## What was measured, 17 December 2026

Counts only; some packs are played blind. Master `44c0a2f`.

- 16,901 pack questions in 24 files. **14,158** harvested answers existed only in `.cache/vault.json`
  (gitignored, this Mac, 2 Nov). **2,691** hand-built ones in `.cache/hand-vault.json`, rebuilt from
  `scripts/hand-*-data.ts`. **12** were in the live vault and in no file (Admin `getAll`, read only).
  **40** Survey Says questions have none by design.
- Written to `content/answers/`: 23 pack files and `harness.json`, **16,145 unique answers**. 720 ids sit
  in two packs (all with `uk-leaning`); no id is answered two ways. 608 KB.
- Against live: 46 of 46 sampled ids (two per pack) match. The live vault holds **16,460**; the 315
  surplus are orphans from revised questions, which `vault.md` expects. 58 reads and one aggregate.

## Corrected 17 December: gh-pages was the wrong baseline

Found on go-live, in the first master run (50131552561). **gh-pages only commits when the site
changes** (`gh-pages` `lib/git.js`: `commit` runs only if `diff-index --quiet HEAD` fails). #234 changed
no site file, so gh-pages still named `1a1b269`, from before the answer files. Every later run would
have called itself a first run and written nothing, **including the next content merge**, whose new
questions would then have stalled at reveal: the failure this whole change exists to stop. Nothing was
harmed: the site was unchanged and the vault already held every answer. The emulator proof used
`--baseline`, so it never exercised the gh-pages path; the shallow-clone check only showed the commit
could be fetched.

**The fix** (`fix/vault-baseline-PROJ-241`): the baseline is the commit in the job's own
`ops/vault-seed` record, the last commit it seeded from. One read per run. No record: refuse
(`--baseline` starts one). A run older than the one that wrote the record is refused, so a late re-run
or the slower of two merges cannot put back answers a newer merge corrected (`staleRun`, GitHub run
numbers). The script fetches the baseline into the shallow checkout itself. Proved on the emulator from
a fresh shallow clone (`proof2.log`): no record refused; the baseline commit fetched; **one new answer
with the record pointing at `3b69342` wrote exactly one**; a stale run refused, record unchanged; a
re-run allowed. The live record already names `3b69342`, so no bootstrap is needed. The section below is
kept as first written.

## How the job decides what to write

**From what is live, not from the previous commit.** gh-pages' head is `Deploy <sha>`, written by
`ci.yml`'s Publish step. The job fetches that commit and diffs `content/answers/` there against this
commit's. If a run failed, before or after seeding, the next one still measures from what players
actually have. A different gh-pages message stops the job: it does not guess.

- **Added**: ids with no answer at the live commit. **Changed**: ids whose answer differs (a
  correction). Nothing is deleted; an id that goes leaves an orphan, as before.
- **Reads nothing.** The diff already says what is new. #232 would have written 290 answers and read
  none (it read 1,325 by hand). A re-sort that moves ids between packs writes nothing.
- **Refuses first.** Before any credential exists, `--dry-run` checks every question in every
  published pack has an answer (Survey Says excepted) and no id is answered two ways. Either fails
  the job, and `deploy` needs `vault`, so the site is held back.
- **Prints counts, file names and ids, never an answer.** The repo and its CI logs are public.
- **Writes `ops/vault-seed` every run**: when, commit, live commit, first run or not, added, changed,
  files, run id. Every run proves the write works. No client rule matches `ops/`, so clients cannot
  read it.
- **The first run has no baseline**: the live commit predates `content/answers/`. It writes only the
  record and says so. The files and the live vault were shown to agree above.

## Proved on the branch, 17 December 2026

- `npm test` 2,759 passed; typecheck and lint clean; `check-bundle` (CI=true) passes with the new
  workflow.
- **A3** (`scripts/answers.test.ts`): every published question has an answer. **A4**
  (`scripts/content-imports.test.ts`): nothing under `src/` names the answer files. Each was broken on
  a real file and restored: 1 failed, then all passed.
- **The job's script on the Firestore emulator** (`--project demo-quiz`; driver and log in
  `.cache/questions-as-data/`):
  1. first run, baseline `44c0a2f`: 0 written, record `firstRun: true`;
  2. unchanged, baseline HEAD: 0 written, record written;
  3. **allow**: one corrected and one new answer: exactly 2 written, values matching;
  4. **deny**: one published question's answer removed: exit 1, "Nothing written", record unchanged;
  5. **deny**: a baseline that is not a commit: exit 1, nothing written.
- The job's fetch block, run in a fresh shallow clone from GitHub, found live `1a1b269`.

## Greg's step — before the merge

**In Google Cloud Shell** (console.cloud.google.com, the `>_` button). The pool and provider exist
since W2; this adds a second account and lets the same pool use it. The commands are W2's, which ran
on 15 Oct ([`rules-from-ci.md`](rules-from-ci.md#gregs-step--before-the-merge)), with one new role:
`roles/datastore.user`, which Google describes as "Read/write access to data in a Firestore database",
intended for service accounts (Firestore IAM page, fetched 17 Dec). Repo id re-read 17 Dec. Paste as
one block:

```bash
PROJECT_ID=quiz-d686e
REPO_ID=1318504643   # gregjrothwell/quiz, numeric, re-read 17 Dec
SA="vault-seeder@${PROJECT_ID}.iam.gserviceaccount.com"
gcloud config set project "$PROJECT_ID"
PROJECT_NUMBER=$(gcloud projects describe "$PROJECT_ID" --format='value(projectNumber)')

# The account the vault job acts as. Never create a key for it.
gcloud iam service-accounts create vault-seeder --display-name="Vault seeder (CI)"
gcloud projects add-iam-policy-binding "$PROJECT_ID" --member="serviceAccount:${SA}" --role=roles/datastore.user --condition=None

# Let this repository's identities in the W2 pool act as it. The provider admits master only.
gcloud iam service-accounts add-iam-policy-binding "$SA" --role=roles/iam.workloadIdentityUser \
  --member="principalSet://iam.googleapis.com/projects/${PROJECT_NUMBER}/locations/global/workloadIdentityPools/github/attribute.repository_id/${REPO_ID}"

echo "GCP_VAULT_SERVICE_ACCOUNT=${SA}"
```

Then **on the Mac**, a repository variable (it names an account; it authorises nothing):

```bash
gh variable set GCP_VAULT_SERVICE_ACCOUNT --body "vault-seeder@quiz-d686e.iam.gserviceaccount.com"
```

**Merging before this step** fails the `vault` job at sign-in, writes nothing, and holds that merge's
site deploy back until it is done. If any command errors, stop and paste the error back.

## Going live, in order

1. Greg's step above.
2. "Go live" → merge → watch `vault`. Expected: *The live commit predates `content/answers/`*,
   *To write: 0 added, 0 changed*, *Written: 0 answer(s), and the `ops/vault-seed` record*. That is
   sign-in and a write, proved.
3. Read the record back with the Admin key (one read).
4. `npm run check-rules`, both ways: `firestore.rules` changed in its comments only, but the
   postmortem's rule is to check after any rules merge.
5. **The full proof is the next content PR**: CI seeds it with no laptop step, the job summary gives
   the counts, an Admin read-back confirms them, and the office's first round of that pack confirms
   it in play (`read-games`).

## Not covered

- **The key stays on the Mac.** `read-games`, `audit-players`, `fold-votes`, the backfills and
  `read-owed` use it. This takes the key out of going live, not off the laptop.
- **CI's account can write any Firestore document.** Google documents scoping a role to a whole
  database, never to one collection (Firestore IAM and "Manage databases" pages, 17 Dec). The rules
  publisher already has that order of power.
- **Not verified until the first master run:** that the Admin SDK accepts the keyless credential, and
  whether the account also needs `roles/serviceusage.serviceUsageConsumer`, as firebase-tools did in
  W2. Either failure turns `vault` red and holds the site; `seed-vault` still works from the Mac.
- A pull request cannot test against the live vault: the pool admits only master.
- Seeding the public edition's new project from empty is phase 2's. The job takes the project as an
  argument so it can run once per edition.
- The hand-built data stays TypeScript in `scripts/` (21 test files import it).
