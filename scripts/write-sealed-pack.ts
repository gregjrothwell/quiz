/**
 * Shared write-out for a sealed hand pack: JSON, its answers file, index row.
 */

import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { unanswered, writeAnswerFile } from './answers';
import { OUT_DIR, summaryFor, upsertPackSummary } from './write-hand-packs';
import { sizeQuestions } from './still-dimensions';
import type { Pack, PackSummary } from '../src/questions/types';

const CACHE_DIR = join(import.meta.dirname, '..', '.cache');

export async function writeSealedPack(
  pack: Pack,
  answers: Record<string, string>,
  filename: string,
): Promise<void> {
  await mkdir(OUT_DIR, { recursive: true });
  await mkdir(CACHE_DIR, { recursive: true });
  // Every still is measured on the way out, so a question can never publish
  // an image without the size the client needs to reserve its box. See
  // `scripts/still-dimensions.ts`; `seal.test.ts` refuses a pack that skipped it.
  const { missing } = sizeQuestions(pack.questions, join(OUT_DIR, 'images'));
  if (missing.length > 0) {
    throw new Error(`Could not read the size of ${missing.length} still(s): ${missing.join(', ')}`);
  }
  // The answers file holds exactly this pack's questions: one missing stalls a
  // reveal, and one extra is an answer nothing asks. Ids only in the message.
  const gaps = unanswered([pack], answers);
  const asked = new Set(pack.questions.map((question) => question.id));
  const extra = Object.keys(answers).filter((id) => !asked.has(id));
  if (gaps.length > 0 || extra.length > 0) {
    throw new Error(`${pack.id}: ${gaps.length} question(s) with no answer, ${extra.length} answer(s) with no question`);
  }
  await writeFile(join(OUT_DIR, filename), `${JSON.stringify(pack)}\n`);
  await writeAnswerFile(pack.id, answers);

  const raw = await readFile(join(OUT_DIR, 'index.json'), 'utf8');
  const index = JSON.parse(raw) as PackSummary[];
  const next = upsertPackSummary(index, summaryFor(pack));
  await writeFile(join(OUT_DIR, 'index.json'), `${JSON.stringify(next, null, 2)}\n`);

  console.log(`${pack.title}: ${pack.questions.length} → public/packs/${filename}`);
  console.log(`Answers: ${Object.keys(answers).length} → content/answers/${pack.id}.json`);
}
