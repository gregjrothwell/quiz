/**
 * CI's `vault` job (PROJ-241, D23): writes the answers a merge adds or corrects
 * into the live vault, after the rules publish and before the site deploys.
 *
 *   npx tsx scripts/vault-ci.ts --project quiz-d686e
 *   npx tsx scripts/vault-ci.ts --project demo-quiz --baseline <sha>   # emulator
 *   npx tsx scripts/vault-ci.ts --dry-run                              # no Firestore
 *
 * **What it writes.** The difference between `content/answers/` here and at
 * the commit the vault was last seeded from, which this job's own
 * `ops/vault-seed` record names. One read. Not the previous master commit: a
 * run that failed is caught up by the next. Not the commit gh-pages names
 * either, as first built: gh-pages only commits when the site changes, so a
 * merge that changed no site file left it naming a commit from before the
 * answer files existed, and the next content merge would have written nothing
 * (17 Dec 2026, run 50131552561). A merge that changes no answer writes
 * nothing; a re-sort that moves ids between packs writes nothing.
 *
 * **What else it refuses.** No record: it will not guess where the vault
 * stands (`--baseline <commit>` once, to start one). And a run older than the
 * one that wrote the record — a late re-run, or the slower of two merges —
 * which would put back answers a newer merge corrected.
 *
 * **What it refuses.** Any question in any published pack without an answer,
 * checked before Firestore is touched. That pack would deploy and stall at its
 * first reveal.
 *
 * **What it prints.** Counts, file names and question ids. Never an answer:
 * this repository is public, and so are its CI logs.
 *
 * **Who it is.** Application Default Credentials. In CI that is the keyless
 * `vault-seeder` account, through the W2 pool that admits only master
 * (`google-github-actions/auth` writes the credentials file). Against the
 * emulator, `FIRESTORE_EMULATOR_HOST` and no credentials at all.
 *
 * Every run that gets past the checks writes the record afresh, so every run
 * proves it can write, and the Admin scripts can say what was seeded last. No
 * client rule matches `ops/`, so no client can read it.
 */

import { execFileSync } from 'node:child_process';
import { appendFileSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { initializeApp } from 'firebase-admin/app';
import { FieldValue, getFirestore } from 'firebase-admin/firestore';
import {
  diffAnswers,
  filesTouched,
  mergeAnswerFiles,
  readAnswerFiles,
  staleRun,
  unanswered,
  type Answers,
  type PackQuestions,
} from './answers';

const ROOT = join(import.meta.dirname, '..');
const PACKS_DIR = join(ROOT, 'public', 'packs');
const BATCH_SIZE = 500;

function arg(name: string): string | undefined {
  const at = process.argv.indexOf(name);
  return at === -1 ? undefined : process.argv[at + 1];
}

function git(...args: string[]): string {
  // stderr piped, not inherited: an expected miss (a commit not fetched yet)
  // would otherwise print git's "fatal:" into a log that then succeeds.
  return execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] });
}

function summary(line: string): void {
  console.log(line);
  const file = process.env['GITHUB_STEP_SUMMARY'];
  if (file) appendFileSync(file, `${line}\n`);
}

function publishedPacks(): PackQuestions[] {
  return readdirSync(PACKS_DIR)
    .filter((name) => name.endsWith('.json') && name !== 'index.json')
    .map((name) => JSON.parse(readFileSync(join(PACKS_DIR, name), 'utf8')) as PackQuestions);
}

/** Makes sure a commit is in this (shallow) checkout. The repository is public. */
function ensureCommit(sha: string): string {
  try {
    git('cat-file', '-e', `${sha}^{commit}`);
  } catch {
    git('fetch', '--no-tags', '--depth=1', 'origin', sha);
  }
  return git('rev-parse', '--verify', `${sha}^{commit}`).trim();
}

interface SeedRecord {
  readonly commit?: string;
  readonly run?: string;
}

/** `content/answers/` at a commit, or null if that commit predates it. */
function answerFilesAt(sha: string): Record<string, Answers> | null {
  const names = git('ls-tree', '--name-only', sha, 'content/answers/')
    .split('\n')
    .filter((path) => path.endsWith('.json'));
  if (names.length === 0) return null;
  const files: Record<string, Answers> = {};
  for (const path of names) {
    const name = path.slice('content/answers/'.length, -'.json'.length);
    files[name] = JSON.parse(git('show', `${sha}:${path}`)) as Answers;
  }
  return files;
}

async function main(): Promise<void> {
  const dryRun = process.argv.includes('--dry-run');
  const projectId = arg('--project') ?? '';
  if (!dryRun && projectId === '') throw new Error('--project is required unless --dry-run.');

  const files = await readAnswerFiles();
  const { answers, conflicts } = mergeAnswerFiles(files);
  if (conflicts.length > 0) {
    throw new Error(`${conflicts.length} question id(s) answered two ways in content/answers/: ${conflicts.slice(0, 10).join(', ')}`);
  }

  const gaps = unanswered(publishedPacks(), answers);
  if (gaps.length > 0) {
    const packs = [...new Set(gaps.map((gap) => gap.pack))].join(', ');
    throw new Error(
      `${gaps.length} question(s) in ${packs} have no answer in content/answers/ `
        + `(first: ${gaps.slice(0, 10).map((gap) => gap.id).join(', ')}). Nothing written; the site is held back.`,
    );
  }

  const head = git('rev-parse', 'HEAD').trim();
  const given = arg('--baseline');
  summary(`### Vault: ${dryRun ? 'dry run' : projectId}`);
  summary(`- This commit \`${head.slice(0, 7)}\`: ${Object.keys(answers).length} answers in ${Object.keys(files).length} files; every published question has one`);
  if (dryRun && !given) {
    summary('- What to write is measured after sign-in, from the `ops/vault-seed` record');
    return;
  }

  const db = dryRun ? null : getFirestore(initializeApp({ projectId }, 'vault-ci'));
  const recordRef = db?.collection('ops').doc('vault-seed');
  const record = recordRef ? ((await recordRef.get()).data() as SeedRecord | undefined) : undefined;
  const thisRun = process.env['GITHUB_RUN_ID'];
  if (staleRun(thisRun, record?.run)) {
    throw new Error(`Run ${thisRun} is older than run ${record?.run}, which seeded commit ${record?.commit ?? '?'}. `
      + 'Writing would undo newer answers. Nothing written; that run deploys this one\'s changes too.');
  }
  const from = given ?? record?.commit;
  if (!from) {
    throw new Error(`No ops/vault-seed record in ${projectId}: cannot tell what the vault holds. `
      + 'Run once with --baseline <a commit whose answers the vault already holds>.');
  }
  const baseline = ensureCommit(from);
  const before = answerFilesAt(baseline);
  const firstRun = before === null;
  const { added, changed } = firstRun
    ? { added: [] as string[], changed: [] as string[] }
    : diffAnswers(mergeAnswerFiles(before).answers, answers);
  const ids = [...added, ...changed];
  const touched = filesTouched(files, ids);

  summary(`- Last seeded from \`${baseline.slice(0, 7)}\`${given ? ' (given)' : ` (run ${record?.run ?? '?'})`}`);
  if (firstRun) {
    summary('- That commit predates `content/answers/`: nothing to measure from, so no answers written');
  }
  summary(`- To write: ${added.length} added, ${changed.length} changed${touched.length > 0 ? ` (${touched.join(', ')})` : ''}`);

  if (!db || !recordRef) return;

  for (let start = 0; start < ids.length; start += BATCH_SIZE) {
    const batch = db.batch();
    for (const id of ids.slice(start, start + BATCH_SIZE)) {
      batch.set(db.collection('vault').doc(id), { a: answers[id] });
    }
    await batch.commit();
  }

  await recordRef.set({
    at: FieldValue.serverTimestamp(),
    commit: head,
    baseline,
    firstRun,
    added: added.length,
    changed: changed.length,
    files: touched,
    run: thisRun ?? 'local',
  });
  summary(`- Written: ${ids.length} answer(s), and the \`ops/vault-seed\` record`);
}

main().then(
  () => process.exit(0),
  (error: unknown) => {
    console.error(`vault-ci: ${error instanceof Error ? error.message : String(error)}`);
    process.exit(1);
  },
);
