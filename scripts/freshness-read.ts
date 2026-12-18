/**
 * What `freshness` and the ops summary read from the live project, in one
 * place so the two cannot drift (PROJ-242, docs/decisions/tracing.md). Moved
 * out of `scripts/freshness.ts` unchanged, except that a kept round now also
 * carries how many seats it had.
 *
 * Read-only, through the Admin SDK: listing the `asked` subcollections and
 * querying `games/` are both refused to clients. Never imports `src/firebase.ts`.
 */

import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { Timestamp, type Firestore } from 'firebase-admin/firestore';
import { liveSeason, type PackIds, type PlayedRound } from './freshness-core';
import type { Difficulty } from '../src/questions/types';
import { seatedNames, testRunOf } from '../src/engine/testRun';

const PACKS = join(import.meta.dirname, '..', 'public', 'packs');
export const LIVE_PACKS = 'https://gregjrothwell.github.io/quiz/packs';

/** A kept round in `games/`, test runs left out. */
export interface KeptRound extends PlayedRound {
  /** Players on the `players` map. A count only: no name leaves this module. */
  seats: number;
}

/**
 * Every published pack, from the same index the lobby reads.
 *
 * **The live site's by default, not this checkout's.** Found on 5 October 2026:
 * with Sleeves grown to 168 on a branch, the local files called it fresh while
 * the office was still being served the 104 it had run through. What matters is
 * what is being played. `local` reads the checkout, for planning.
 */
export async function publishedPacks(from: 'live' | 'local'): Promise<PackIds[]> {
  const read = async (name: string): Promise<unknown> => {
    if (from === 'local') return JSON.parse(await readFile(join(PACKS, name), 'utf8'));
    const response = await fetch(`${LIVE_PACKS}/${name}`);
    if (!response.ok) throw new Error(`${LIVE_PACKS}/${name}: HTTP ${response.status}`);
    return response.json();
  };
  const index = (await read('index.json')) as { id: string; title: string }[];
  return Promise.all(
    index.map(async ({ id, title }) => {
      const pack = (await read(`${id}.json`)) as { questions: { id: string; difficulty?: unknown }[] };
      const levels: Record<string, Difficulty> = {};
      for (const { id: question, difficulty } of pack.questions) {
        if (difficulty === 'easy' || difficulty === 'medium' || difficulty === 'hard') levels[question] = difficulty;
      }
      return { id, title, ids: pack.questions.map((question) => question.id), levels };
    }),
  );
}

/**
 * The asked ids of the season most recently written to. The client's `SEASON`
 * lives in a module that loads Firebase, which a script must never import, and
 * a hardcoded copy goes stale — `take-stock` learned that. The live season is
 * the one rounds are writing to, which {@link liveSeason} picks.
 */
export async function currentAsked(db: Firestore): Promise<{ season: string; asked: Record<string, string[]> }> {
  const parents = await db.collection('seasons').listDocuments();
  const seasons = await Promise.all(
    parents.map(async (parent) => {
      const docs = (await parent.collection('asked').get()).docs;
      const latest = Math.max(0, ...docs.map((entry) => {
        const at = entry.get('at') as unknown;
        return typeof at === 'number' ? at : 0;
      }));
      const asked = Object.fromEntries(
        docs.map((entry) => {
          const ids = entry.get('ids') as unknown;
          return [entry.id, Array.isArray(ids) ? ids.filter((id): id is string => typeof id === 'string') : []];
        }),
      );
      return { season: parent.id, latest, asked };
    }),
  );
  const live = seasons.find((entry) => entry.season === liveSeason(seasons));
  if (!live) throw new Error('No season has an asked history');
  return { season: live.season, asked: live.asked };
}

/** Rounds kept since `since` (ms), test runs left out. */
export async function keptRounds(db: Firestore, since: number): Promise<KeptRound[]> {
  const snapshot = await db.collection('games').where('finishedAt', '>=', Timestamp.fromMillis(since)).get();
  return snapshot.docs.flatMap((game) => {
    const names = seatedNames(game.get('players'));
    // A test round is not the office playing a pack (PROJ-74).
    if (testRunOf(game.id, names)) return [];
    const packId = game.get('packId') as unknown;
    const finishedAt = game.get('finishedAt') as unknown;
    const questions = game.get('questions') as unknown;
    if (typeof packId !== 'string' || !(finishedAt instanceof Timestamp) || !Array.isArray(questions)) return [];
    return [{ packId, finishedAt: finishedAt.toMillis(), questions: questions.length, seats: names.length }];
  });
}
