/**
 * Quiz of the Year: the question data and the rules every entry must meet.
 *
 * One JSON file per month under `scripts/year-2026/` (`01.json` … `12.json`),
 * each an array of {@link YearEntry}. Written by research, checked by a second
 * pass, built into `public/packs/year-2026.json` by `write-year-pack.ts`.
 * docs/decisions/quiz-of-the-year.md.
 *
 * **Blind (Greg, 18 Dec 2026).** Every message here names a slug and a rule,
 * never a question, an option or a source, so a failing test or a validator
 * run cannot spoil the pack. Keep it that way.
 *
 * Run: `npx tsx scripts/year-data.ts` prints counts and any problems by slug.
 */

import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { MONTH_NAMES, type Difficulty } from '../src/questions/types';

export const YEAR = 2026;
export const YEAR_DIR = join(import.meta.dirname, `year-${YEAR}`);

/**
 * The last day an event may fall on. December is unfinished when the pack is
 * built: nothing after this can be asked. Moves only with a December top-up.
 */
export const YEAR_CUTOFF = '2026-12-18';

/** The chip each question wears, and the order a round walks. */
export const MONTHS = MONTH_NAMES;

export type MonthName = (typeof MONTHS)[number];

export const TOPICS = [
  'news',
  'politics',
  'sport',
  'tv',
  'music',
  'film',
  'books',
  'royals',
  'science',
  'money',
  'weather',
  'viral',
  'deaths',
] as const;

export type Topic = (typeof TOPICS)[number];

export interface YearSource {
  url: string;
  publisher: string;
}

export interface YearEntry {
  /** `y26-MM-NN`: the month and a number, never a word from the question. */
  slug: string;
  question: string;
  correct: string;
  incorrect: string[];
  difficulty: Difficulty;
  topic: Topic;
  /** When it happened, `YYYY-MM-DD`, inside the file's month. */
  eventDate: string;
  sources: YearSource[];
  /** When the sources were read, `YYYY-MM-DD`. */
  checked: string;
}

/** Target per month; cuts from the independent check may leave fewer. */
export const YEAR_TARGET_PER_MONTH = 15;
/** Floor per month, January to November, after the check's cuts. */
export const YEAR_MIN_PER_MONTH = 12;
/** December is unfinished at build time. */
export const YEAR_MIN_DECEMBER = 4;

export const MAX_QUESTION_CHARS = 160;
export const MAX_OPTION_CHARS = 48;

const SLUG = /^y26-(\d{2})-(\d{2})$/;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Words a question may not use: the chip shows the month, and "current" goes stale. */
const BANNED_IN_QUESTION: readonly RegExp[] = [
  /\bcurrent(ly)?\b/i,
  /\b(which|what) (month|date|day)\b/i,
  /\bon what day\b/i,
  /\bwhen did\b/i,
];

/**
 * Pairs where a prompt names another question's answer and it gives nothing
 * away: an everyday name (a country, a club, the Prime Minister) that the
 * room would think of anyway. Each was looked at, 18 December 2026.
 * `asking>answered`.
 */
export const HINTS_REVIEWED: ReadonlySet<string> = new Set([
  'y26-01-03>y26-06-01',
  'y26-02-06>y26-03-02',
  'y26-02-15>y26-03-02',
  'y26-03-01>y26-05-03',
  'y26-03-06>y26-03-02',
  'y26-03-11>y26-03-02',
]);

export interface Problem {
  slug: string;
  rule: string;
}

export function monthFile(month: number): string {
  return join(YEAR_DIR, `${String(month).padStart(2, '0')}.json`);
}

/** Every month's entries that exist so far, keyed 1–12. Missing files are empty. */
export function loadYear(dir: string = YEAR_DIR): Map<number, YearEntry[]> {
  const byMonth = new Map<number, YearEntry[]>();
  for (let month = 1; month <= 12; month += 1) {
    const path = join(dir, `${String(month).padStart(2, '0')}.json`);
    byMonth.set(month, existsSync(path) ? (JSON.parse(readFileSync(path, 'utf8')) as YearEntry[]) : []);
  }
  return byMonth;
}

function norm(text: string): string {
  return text.trim().toLowerCase().replace(/\s+/g, ' ');
}

function hostOf(url: string): string | null {
  try {
    return new URL(url).hostname.toLowerCase();
  } catch {
    return null;
  }
}

/** The rules one entry must meet in its month's file. Slugs and rule names only. */
export function checkEntry(entry: YearEntry, month: number, cutoff: string = YEAR_CUTOFF): Problem[] {
  const problems: Problem[] = [];
  const slug = typeof entry.slug === 'string' ? entry.slug : '(no slug)';
  const fail = (rule: string): void => {
    problems.push({ slug, rule });
  };

  const match = SLUG.exec(slug);
  if (!match) fail('slug is not y26-MM-NN');
  else if (Number(match[1]) !== month) fail('slug month is not the file month');

  const question = typeof entry.question === 'string' ? entry.question.trim() : '';
  if (!question) fail('question is empty');
  if (question && !question.endsWith('?')) fail('question does not end with ?');
  if (question.length > MAX_QUESTION_CHARS) fail(`question over ${MAX_QUESTION_CHARS} characters`);
  for (const banned of BANNED_IN_QUESTION) {
    if (banned.test(question)) fail(`question uses a banned phrase (${banned.source})`);
  }

  const correct = typeof entry.correct === 'string' ? entry.correct.trim() : '';
  const incorrect = Array.isArray(entry.incorrect) ? entry.incorrect : [];
  if (!correct) fail('answer is empty');
  if (incorrect.length !== 3) fail('needs exactly three wrong options');
  const options = [correct, ...incorrect.map((option) => (typeof option === 'string' ? option.trim() : ''))];
  if (options.some((option) => !option)) fail('an option is empty');
  if (new Set(options.map(norm)).size !== options.length) fail('two options are the same');
  if (options.some((option) => option.length > MAX_OPTION_CHARS)) fail(`an option is over ${MAX_OPTION_CHARS} characters`);
  if (options.some((option) => MONTHS.some((name) => norm(option) === norm(name)))) {
    fail('an option is a month name');
  }
  if (correct.length >= 4 && norm(question).includes(norm(correct))) fail('the answer appears in the question');

  if (!['easy', 'medium', 'hard'].includes(entry.difficulty)) fail('difficulty is not easy, medium or hard');
  if (!(TOPICS as readonly string[]).includes(entry.topic)) fail('topic is not one of TOPICS');

  const eventDate = typeof entry.eventDate === 'string' ? entry.eventDate : '';
  if (!ISO_DATE.test(eventDate)) fail('eventDate is not YYYY-MM-DD');
  else {
    if (Number(eventDate.slice(0, 4)) !== YEAR) fail(`eventDate is not in ${YEAR}`);
    if (Number(eventDate.slice(5, 7)) !== month) fail('eventDate is not in the file month');
    if (eventDate > cutoff) fail('eventDate is after the cut-off');
  }

  const sources = Array.isArray(entry.sources) ? entry.sources : [];
  if (sources.length === 0) fail('no source');
  const hosts = sources.map((source) => (source && typeof source.url === 'string' ? hostOf(source.url) : null));
  if (hosts.some((host) => host === null)) fail('a source url does not parse');
  if (sources.some((source) => !source || typeof source.url !== 'string' || !source.url.startsWith('https://'))) {
    fail('a source url is not https');
  }
  if (sources.some((source) => !source || typeof source.publisher !== 'string' || !source.publisher.trim())) {
    fail('a source has no publisher');
  }
  if (hosts.length > 0 && hosts.every((host) => host === null || host.endsWith('wikipedia.org'))) {
    fail('no source other than Wikipedia');
  }

  const checked = typeof entry.checked === 'string' ? entry.checked : '';
  if (!ISO_DATE.test(checked)) fail('checked is not YYYY-MM-DD');
  else if (checked < `${YEAR}-12-18`) fail('checked predates this research');

  return problems;
}

/** The whole year: every entry's rules, then the counts the pack needs (A1). */
export function checkYear(byMonth: ReadonlyMap<number, readonly YearEntry[]>, cutoff: string = YEAR_CUTOFF): Problem[] {
  const problems: Problem[] = [];
  const seen = new Set<string>();
  for (const [month, entries] of byMonth) {
    const label = MONTHS[month - 1] ?? String(month);
    for (const entry of entries) {
      problems.push(...checkEntry(entry, month, cutoff));
      if (seen.has(entry.slug)) problems.push({ slug: entry.slug, rule: 'slug used twice' });
      seen.add(entry.slug);
    }
    const floor = month === 12 ? YEAR_MIN_DECEMBER : YEAR_MIN_PER_MONTH;
    if (entries.length < floor) problems.push({ slug: label, rule: `${entries.length} questions, needs ${floor}` });
    for (const level of ['easy', 'hard'] as const) {
      if (!entries.some((entry) => entry.difficulty === level)) {
        problems.push({ slug: label, rule: `no ${level} question` });
      }
    }
  }
  // One question must not give away another's answer. Found by the check,
  // 18 Dec: a January prompt named the February answer. A round plays in
  // calendar order, so only a prompt asked no later than the answer's month
  // can spoil it. Short answers are left out, as words too common to mean it.
  const all = [...byMonth.values()].flat();
  const monthOfSlug = (slug: string): number => Number(SLUG.exec(slug)?.[1] ?? 0);
  for (const asking of all) {
    const prompt = norm(typeof asking.question === 'string' ? asking.question : '');
    for (const other of all) {
      const answer = norm(typeof other.correct === 'string' ? other.correct : '');
      if (other === asking || answer.length < 5) continue;
      if (monthOfSlug(asking.slug) > monthOfSlug(other.slug)) continue;
      if (HINTS_REVIEWED.has(`${asking.slug}>${other.slug}`)) continue;
      if (new RegExp(`\\b${answer.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`).test(prompt)) {
        problems.push({ slug: asking.slug, rule: `names the answer to ${other.slug}` });
      }
    }
  }
  return problems;
}

/** Counts by month and level: all a blind report may say. */
export function yearCounts(byMonth: ReadonlyMap<number, readonly YearEntry[]>): string[] {
  const lines: string[] = [];
  let total = 0;
  for (const [month, entries] of byMonth) {
    const count = (level: Difficulty): number => entries.filter((entry) => entry.difficulty === level).length;
    lines.push(
      `${(MONTHS[month - 1] ?? String(month)).padEnd(10)} ${String(entries.length).padStart(3)}  ` +
        `easy ${count('easy')}, medium ${count('medium')}, hard ${count('hard')}`,
    );
    total += entries.length;
  }
  lines.push(`${'Total'.padEnd(10)} ${String(total).padStart(3)}`);
  return lines;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const byMonth = loadYear();
  for (const line of yearCounts(byMonth)) console.log(line);
  const problems = checkYear(byMonth);
  if (problems.length === 0) console.log('\nNo problems.');
  else {
    console.log(`\n${problems.length} problem(s):`);
    for (const problem of problems) console.log(`  ${problem.slug}: ${problem.rule}`);
  }
}
