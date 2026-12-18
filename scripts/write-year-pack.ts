/**
 * Writes `public/packs/year-2026.json` — Full Fat Quiz of the Year 2026 — and
 * its answers to `content/answers/year-2026.json`, which CI seeds on merge.
 *
 * Refuses while `scripts/year-data.ts` reports any problem: a question that
 * breaks a rule never reaches the pack. The month is the category, which is
 * the chip on screen and the order a round walks (`chronologicalOrder`).
 *
 * Blind (Greg, 18 Dec 2026): it prints counts and slugs, never a question.
 * docs/decisions/quiz-of-the-year.md.
 *
 * Run: `npx tsx scripts/write-year-pack.ts`
 */

import { checkYear, loadYear, MONTHS, yearCounts, type YearEntry } from './year-data';
import { stableId } from './write-hand-packs';
import { writeSealedPack } from './write-sealed-pack';
import { PACK_META, sealQuestion, type Pack } from '../src/questions/types';

export const YEAR_PACK_ID = 'year-2026';

/** The pack and its answers from the month files. Pure, so it is tested offline. */
export function buildYearPack(byMonth: ReadonlyMap<number, readonly YearEntry[]>): {
  pack: Pack;
  answers: Record<string, string>;
} {
  const answers: Record<string, string> = {};
  const questions = [...byMonth].flatMap(([month, entries]) =>
    entries.map((entry) => {
      const id = stableId(entry.slug);
      answers[id] = entry.correct.trim();
      return sealQuestion({
        id,
        source: 'hand',
        question: entry.question.trim(),
        correct: entry.correct.trim(),
        incorrect: entry.incorrect.map((option) => option.trim()),
        category: MONTHS[month - 1] ?? String(month),
        difficulty: entry.difficulty,
      });
    }),
  );
  return { pack: { id: YEAR_PACK_ID, ...PACK_META[YEAR_PACK_ID], questions }, answers };
}

async function main(): Promise<void> {
  const byMonth = loadYear();
  for (const line of yearCounts(byMonth)) console.log(line);
  const problems = checkYear(byMonth);
  if (problems.length > 0) {
    for (const problem of problems) console.error(`  ${problem.slug}: ${problem.rule}`);
    throw new Error(`${problems.length} problem(s); nothing written`);
  }
  const { pack, answers } = buildYearPack(byMonth);
  await writeSealedPack(pack, answers, `${YEAR_PACK_ID}.json`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  });
}
