/**
 * The ops job (PROJ-242, D26): docs/decisions/tracing.md. Run by
 * `.github/workflows/ops-site.yml` hourly and `ops-summary.yml` on Mondays.
 *
 *   npx tsx scripts/ops.ts site                     # the live site, against gh-pages
 *   npx tsx scripts/ops.ts site --url <address>     # another address: the red-run proof
 *   npx tsx scripts/ops.ts summary --project quiz-d686e
 *   ... summary --project quiz-d686e --runway-weeks 5    # force the pack alarm, to prove it
 *
 * **Exit 1 is the alarm.** A red run is what makes GitHub email Greg (call 3:
 * no new account). The site check goes red when the page, or anything it
 * names, does not load, or when it is not the build master last made. The
 * summary goes red on a new error kind or a played pack under two weeks.
 *
 * **site** reads nothing from Firebase. It compares the live `index.html`
 * with `gh-pages`' copy, read from git: `--built <ref>`, `origin/gh-pages` by
 * default. The workflow fetches that ref; locally, `git fetch origin gh-pages`
 * first. Never `--depth=1` in a full checkout: that marks it shallow
 * (17 December 2026; undone by deleting `.git/shallow`, every object present).
 *
 * **summary** reads through Application Default Credentials. In CI that is
 * the keyless `ops-reader` account (`roles/datastore.viewer`, read only),
 * through the W2 pool that admits only master. Locally, the Admin key:
 * `npx tsx --env-file=.env.local scripts/ops.ts summary --project quiz-d686e`.
 * About 100 reads a week (estimate): the week's games and a fortnight's,
 * the season's asked lists, half a year of `clientErrors`, one vault record.
 *
 * Prints to the log and to the run's summary page (`GITHUB_STEP_SUMMARY`).
 * Both are public: see `scripts/ops-core.ts` on what may appear.
 */

import { execFileSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import { join } from 'node:path';
import { initializeApp } from 'firebase-admin/app';
import { Timestamp, getFirestore } from 'firebase-admin/firestore';
import { parseErrorRow, parseReportRow, type ErrorRow, type ReportRow } from './error-report';
import { WINDOW_DAYS, freshness } from './freshness-core';
import { currentAsked, keptRounds, publishedPacks } from './freshness-read';
import {
  HISTORY_DAYS,
  RUNWAY_WEEKS,
  SITE,
  WEEK_MS,
  assetsIn,
  judgeSite,
  summarise,
  type Built,
  type Fetched,
  type VaultSeed,
} from './ops-core';

const ROOT = join(import.meta.dirname, '..');
const TIMEOUT_MS = 20_000;

function arg(name: string): string | undefined {
  const at = process.argv.indexOf(name);
  return at === -1 ? undefined : process.argv[at + 1];
}

function print(lines: readonly string[]): void {
  const text = `${lines.join('\n')}\n`;
  process.stdout.write(text);
  const file = process.env['GITHUB_STEP_SUMMARY'];
  if (file) appendFileSync(file, text);
}

async function get(url: string): Promise<Fetched & { body: string }> {
  try {
    const response = await fetch(url, { redirect: 'follow', signal: AbortSignal.timeout(TIMEOUT_MS), headers: { 'cache-control': 'no-cache' } });
    const body = await response.text();
    return { url, status: response.status, bytes: Buffer.byteLength(body), body };
  } catch {
    return { url, status: 0, bytes: 0, body: '' };
  }
}

function builtFrom(ref: string): Built | null {
  try {
    const git = (...args: string[]) => execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
    const [commit, seconds] = git('log', '-1', '--format=%H %ct', ref).trim().split(' ');
    if (!commit || !seconds) return null;
    return { commit, at: Number(seconds) * 1000, html: git('show', `${ref}:index.html`) };
  } catch {
    return null;
  }
}

async function site(): Promise<boolean> {
  const address = arg('--url') ?? SITE;
  const page = await get(address);
  const names = page.status === 200 ? assetsIn(page.body, page.url) : [];
  const assets = await Promise.all(names.map(async (url): Promise<Fetched> => {
    const { status, bytes } = await get(url);
    return { url, status, bytes };
  }));
  const verdict = judgeSite({
    index: { url: page.url, status: page.status, bytes: page.bytes, html: page.body },
    assets,
    built: builtFrom(arg('--built') ?? 'origin/gh-pages'),
    now: Date.now(),
  });
  print([`### Ops: the site — ${verdict.ok ? 'green' : 'red'}`, '', `- Checked \`${address}\``, ...verdict.lines]);
  return verdict.ok;
}

/** `--runway-weeks <n>`: the alarm's threshold, raised by hand to prove the red path on real data. */
function runwayWeeks(): number {
  const given = arg('--runway-weeks');
  const value = given === undefined ? RUNWAY_WEEKS : Number(given);
  if (!Number.isFinite(value) || value <= 0) throw new Error('--runway-weeks takes a positive number');
  return value;
}

async function summary(): Promise<boolean> {
  const projectId = arg('--project');
  if (!projectId) throw new Error('summary needs --project');
  const db = getFirestore(initializeApp({ projectId }, 'ops'));
  const now = Date.now();

  const [packs, { season, asked }, rounds, errorDocs, reportDocs, seed] = await Promise.all([
    publishedPacks('live'),
    currentAsked(db),
    keptRounds(db, now - WINDOW_DAYS * 86_400_000),
    db.collection('clientErrors').where('at', '>=', Timestamp.fromMillis(now - (HISTORY_DAYS + 7) * 86_400_000)).get(),
    db.collection('problemReports').where('at', '>=', Timestamp.fromMillis(now - WEEK_MS)).get(),
    db.collection('ops').doc('vault-seed').get(),
  ]);
  const reports: ReportRow[] = reportDocs.docs.flatMap((snapshot) => {
    const data = snapshot.data();
    const row = parseReportRow(data, data['at'] instanceof Timestamp ? data['at'].toMillis() : null);
    return row ? [row] : [];
  });

  const errors: ErrorRow[] = errorDocs.docs.flatMap((snapshot) => {
    const data = snapshot.data();
    const row = parseErrorRow(data, data['at'] instanceof Timestamp ? data['at'].toMillis() : null);
    return row ? [row] : [];
  });

  const record = seed.data();
  const text = (key: string) => (typeof record?.[key] === 'string' ? (record[key] as string) : null);
  const count = (key: string) => (typeof record?.[key] === 'number' ? (record[key] as number) : null);
  const vault: VaultSeed | null = record
    ? { commit: text('commit'), run: text('run'), at: record['at'] instanceof Timestamp ? record['at'].toMillis() : null, added: count('added'), changed: count('changed') }
    : null;

  const verdict = summarise({
    now,
    rounds,
    titles: Object.fromEntries(packs.map((pack) => [pack.id, pack.title])),
    errors,
    reports,
    freshness: freshness({ packs, asked, rounds, now }),
    season,
    vault,
    runwayWeeks: runwayWeeks(),
  });
  print(verdict.lines);
  return verdict.ok;
}

const mode = process.argv[2];
const run = mode === 'site' ? site : mode === 'summary' ? summary : null;
if (!run) {
  console.error('ops: say `site` or `summary`.');
  process.exit(2);
}
run().then(
  (ok) => process.exit(ok ? 0 : 1),
  (error: unknown) => {
    console.error(`ops: ${error instanceof Error ? error.message : String(error)}`);
    process.exit(1);
  },
);
