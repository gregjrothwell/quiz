/**
 * Which packs the office is running out of. Run with:
 *
 *   npm run freshness                 the table, nothing else
 *   npm run freshness -- --notify     and a macOS notification if a played pack is low
 *   npm run freshness -- --if-due     only on a weekday from 08:00, once a day
 *   npm run freshness -- --low-below 100 --notify   force the alarm, to prove it
 *   npm run freshness -- --local      against this checkout's packs, not the live site's
 *
 * A Claude scheduled task, `quiz-pack-freshness`, runs `--if-due --notify` on
 * weekdays at 08:00, and on next launch if the app was closed. Not launchd:
 * macOS will not let a background job read ~/Documents without a privacy grant,
 * found on 5 October 2026. docs/decisions/pack-freshness.md.
 *
 *
 * Read-only, through the Admin SDK: listing the `asked` subcollections and
 * querying `games/` are both refused to clients. What it reads, and how, is
 * `scripts/freshness-read.ts`, shared with the ops summary. Never imports
 * `src/firebase.ts`.
 */

import { execFile } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { cert, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import {
  LOW_BELOW,
  WINDOW_DAYS,
  freshness,
  isDue,
  localDay,
  notificationFor,
  type FreshnessRow,
} from './freshness-core';
import { currentAsked, keptRounds, publishedPacks } from './freshness-read';
import type { Difficulty } from '../src/questions/types';

const ROOT = join(import.meta.dirname, '..');
const CACHE = join(ROOT, '.cache');
const LATEST = join(CACHE, 'freshness-latest.txt');
const STAMP = join(CACHE, 'freshness-stamp');
const FAILED_STAMP = join(CACHE, 'freshness-failed');

const execFileAsync = promisify(execFile);

function flag(name: string): boolean {
  return process.argv.includes(name);
}

function lowBelow(): number {
  const at = process.argv.indexOf('--low-below');
  const value = at >= 0 ? Number(process.argv[at + 1]) : LOW_BELOW;
  if (!Number.isFinite(value) || value <= 0) throw new Error('--low-below takes a positive number');
  return value;
}

async function readText(path: string): Promise<string | null> {
  return readFile(path, 'utf8').then((text) => text.trim(), () => null);
}

/** Unseen at one level, starred when The Ladder is short of it. */
function levelCell(row: FreshnessRow, level: Difficulty, width: number): string {
  const unseen = row.unseenByLevel?.[level];
  const cell = unseen === undefined ? '—' : `${unseen}${row.shortLevels.includes(level) ? '*' : ''}`;
  return cell.padStart(width);
}

/** Own rounds, then `+N` for the Random Rounds that dealt from it. */
function playedCell(row: FreshnessRow): string {
  const own = row.played - row.playedRandom;
  return row.playedRandom > 0 ? `${own}+${row.playedRandom}` : String(own);
}

function table(rows: FreshnessRow[], season: string, at: Date): string {
  const lines = [
    `Pack freshness, ${at.toLocaleString('en-GB')} — ${season}, rounds from the last ${WINDOW_DAYS} days`,
    '',
    '  pack                 size  asked  unseen  easy  medium  hard  round  fresh rounds  played  per week  weeks left',
    ...rows.map(
      (row) =>
        `  ${row.title.padEnd(19)}${String(row.size).padStart(6)}${String(row.asked).padStart(7)}`
        + `${String(row.unseen).padStart(8)}${levelCell(row, 'easy', 6)}${levelCell(row, 'medium', 8)}${levelCell(row, 'hard', 6)}`
        + `${String(row.roundLength).padStart(7)}`
        + `${row.freshRounds.toFixed(1).padStart(14)}${playedCell(row).padStart(8)}`
        + `${row.perWeek.toFixed(1).padStart(10)}${(row.weeksLeft === null ? '—' : row.weeksLeft.toFixed(1)).padStart(12)}`
        + (row.low ? '  LOW' : ''),
    ),
    '',
    '  round and fresh rounds: this pack\'s own rounds. played: own + Random Rounds that dealt from it.',
    '  per week: questions taken both ways; Random Round\'s share is its quota (PROJ-204).',
    '  easy, medium, hard: unseen at each level. * = fewer than one Ladder round of this pack asks for.',
  ];
  return `${lines.join('\n')}\n`;
}

/** AppleScript string literal: backslashes and double quotes escaped, nothing else interpreted. */
async function notify(title: string, message: string): Promise<void> {
  const quote = (text: string) => `"${text.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
  await execFileAsync('osascript', ['-e', `display notification ${quote(message)} with title ${quote(title)}`]);
}

async function main(): Promise<void> {
  const now = new Date();
  await mkdir(CACHE, { recursive: true });
  if (flag('--if-due') && !isDue(now, await readText(STAMP))) return;

  try {
    const keyPath = process.env['GOOGLE_APPLICATION_CREDENTIALS'];
    if (!keyPath) throw new Error('No GOOGLE_APPLICATION_CREDENTIALS in .env.local');
    const key: unknown = JSON.parse(await readFile(keyPath, 'utf8'));
    const app = initializeApp({ credential: cert(key as Parameters<typeof cert>[0]) }, 'freshness');
    const db = getFirestore(app);

    const [packs, { season, asked }, rounds] = await Promise.all([
      publishedPacks(flag('--local') ? 'local' : 'live'),
      currentAsked(db),
      keptRounds(db, now.getTime() - WINDOW_DAYS * 86_400_000),
    ]);
    const rows = freshness({ packs, asked, rounds, now: now.getTime(), lowBelow: lowBelow() });
    const report = table(rows, season, now);
    process.stdout.write(report);
    await writeFile(LATEST, report);
    await writeFile(STAMP, `${localDay(now)}\n`);

    const message = notificationFor(rows);
    if (flag('--notify') && message) await notify('Quiz: packs running low', message);
  } catch (error: unknown) {
    // No stamp, so the next hourly or login run tries again. One notification
    // a day at most, so a key that has gone missing is heard about rather
    // than retried in silence for ever.
    const reason = error instanceof Error ? error.message : String(error);
    if (flag('--notify') && (await readText(FAILED_STAMP)) !== localDay(now)) {
      await writeFile(FAILED_STAMP, `${localDay(now)}\n`);
      await notify('Quiz: freshness check failed', reason.slice(0, 200));
    }
    throw error;
  }
}

main().catch((error: unknown) => {
  console.error('freshness failed:', error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
