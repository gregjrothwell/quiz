import { describe, expect, test } from 'vitest';
import { buildQuizQuestions, selectChronological, selectQuestions, type Rng } from './state';
import { availableFor, HOUSE_DEFAULTS, planRound } from './houseRound';
import { RANDOM_SOURCES } from './randomRound';
import { SHOW_ROUNDS } from '../questions/shelves';
import {
  chronologicalOrder,
  MONTH_NAMES,
  type Difficulty,
  type PackSummary,
  type SealedQuestion,
} from '../questions/types';

/*
  Full Fat Quiz of the Year 2026 (PROJ-245, docs/decisions/quiz-of-the-year.md).
  A round walks the months in order, spread across all of them. Synthetic packs
  only: the real one is played blind.
*/

const LEVELS: readonly Difficulty[] = ['easy', 'medium', 'hard'];

/** `perMonth` questions in every month, levels in rotation. */
function yearPool(perMonth: number): SealedQuestion[] {
  return MONTH_NAMES.flatMap((month, m) =>
    Array.from({ length: perMonth }, (_, n) => ({
      id: `m${m + 1}-q${n + 1}`,
      question: `Synthetic ${month} ${n + 1}?`,
      options: ['A', 'B', 'C', 'D'],
      category: month,
      difficulty: LEVELS[n % LEVELS.length] ?? 'medium',
    })),
  );
}

/** A seeded generator, so a failure replays. */
function seeded(seed: number): Rng {
  let state = seed;
  return () => {
    state = (state * 1103515245 + 12345) % 2147483648;
    return state / 2147483648;
  };
}

function monthIndex(question: Pick<SealedQuestion, 'category'>): number {
  return MONTH_NAMES.indexOf(question.category as (typeof MONTH_NAMES)[number]);
}

function perMonth(questions: readonly Pick<SealedQuestion, 'category'>[]): number[] {
  const counts = MONTH_NAMES.map(() => 0);
  for (const question of questions) counts[monthIndex(question)] = (counts[monthIndex(question)] ?? 0) + 1;
  return counts;
}

describe('selectChronological — A4: January first, December last, spread', () => {
  test('a round of 20 covers all twelve months, none more than twice, in calendar order', () => {
    // #given a full year, 15 a month, and many seeds
    const pool = yearPool(15);
    for (let seed = 1; seed <= 200; seed += 1) {
      // #when a round of 20 is drawn
      const round = selectChronological(pool, 20, 'mixed', seeded(seed), new Set(), MONTH_NAMES);

      // #then it is 20, every month is in it, none three times, in order
      expect(round).toHaveLength(20);
      const counts = perMonth(round);
      expect(Math.min(...counts)).toBe(1);
      expect(Math.max(...counts)).toBe(2);
      const months = round.map(monthIndex);
      expect(months).toEqual([...months].sort((a, b) => a - b));
      expect(new Set(round.map((question) => question.id)).size).toBe(20);
    }
  });

  test('25 gives every month at least two; 10 takes ten different months', () => {
    const pool = yearPool(15);
    const full = selectChronological(pool, 25, 'mixed', seeded(7), new Set(), MONTH_NAMES);
    expect(Math.min(...perMonth(full))).toBe(2);
    expect(Math.max(...perMonth(full))).toBe(3);

    const short = selectChronological(pool, 10, 'mixed', seeded(7), new Set(), MONTH_NAMES);
    expect(perMonth(short).filter((count) => count === 1)).toHaveLength(10);
  });

  test('which months get the second question changes from round to round', () => {
    const pool = yearPool(15);
    const doubled = new Set<string>();
    for (let seed = 1; seed <= 30; seed += 1) {
      const counts = perMonth(selectChronological(pool, 20, 'mixed', seeded(seed), new Set(), MONTH_NAMES));
      doubled.add(counts.map((count) => (count === 2 ? 'x' : '.')).join(''));
    }
    expect(doubled.size).toBeGreaterThan(5);
  });

  test('fresh questions are spent before any repeat, and the spread holds across the two', () => {
    // #given every month's questions asked except one in each of eight months
    const pool = yearPool(3);
    const fresh = new Set(MONTH_NAMES.slice(0, 8).map((_, m) => `m${m + 1}-q1`));
    const asked = new Set(pool.map((question) => question.id).filter((id) => !fresh.has(id)));

    // #when a round of 20 is drawn
    const round = selectChronological(pool, 20, 'mixed', seeded(3), asked, MONTH_NAMES);

    // #then all eight fresh questions are in it, and the repeats still spread
    expect(round.filter((question) => fresh.has(question.id))).toHaveLength(8);
    expect(Math.max(...perMonth(round))).toBe(2);
    expect(Math.min(...perMonth(round))).toBe(1);
  });

  test('a thin December still lands last; a month with none is skipped, not stalled', () => {
    const pool = yearPool(15).filter((question) => question.category !== 'December' || question.id.endsWith('-q1'));
    const noJune = pool.filter((question) => question.category !== 'June');
    const round = selectChronological(noJune, 20, 'mixed', seeded(11), new Set(), MONTH_NAMES);
    expect(round).toHaveLength(20);
    expect(round.at(-1)?.category).toBe('December');
    expect(perMonth(round)[5]).toBe(0);
  });

  test('a single level draws only that level; the Ladder is played as it comes', () => {
    const pool = yearPool(15);
    const hard = selectChronological(pool, 20, 'hard', seeded(5), new Set(), MONTH_NAMES);
    expect(hard.every((question) => question.difficulty === 'hard')).toBe(true);

    const ramp = selectChronological(pool, 20, 'ramp', seeded(5), new Set(), MONTH_NAMES);
    const mixed = selectChronological(pool, 20, 'mixed', seeded(5), new Set(), MONTH_NAMES);
    expect(ramp.map((question) => question.id)).toEqual(mixed.map((question) => question.id));
  });

  test('the round is the same whether reached through selectQuestions or buildQuizQuestions', () => {
    const pool = yearPool(15);
    const direct = selectChronological(pool, 15, 'mixed', seeded(9), new Set(), MONTH_NAMES);
    const viaSelect = selectQuestions(pool, 15, 'mixed', seeded(9), new Set(), MONTH_NAMES);
    const viaBuild = buildQuizQuestions(pool, 15, 'mixed', seeded(9), new Set(), MONTH_NAMES);
    expect(viaSelect.map((question) => question.id)).toEqual(direct.map((question) => question.id));
    expect(viaBuild.map((question) => question.category)).toEqual(direct.map((question) => question.category));
  });
});

describe('A5: no other pack draws differently', () => {
  test('with no order, selectQuestions is the draw it always was', () => {
    const pool = yearPool(15);
    for (const level of ['mixed', 'ramp', 'medium'] as const) {
      const before = selectQuestions(pool, 20, level, seeded(21), new Set());
      const after = selectQuestions(pool, 20, level, seeded(21), new Set(), null);
      expect(after.map((question) => question.id)).toEqual(before.map((question) => question.id));
    }
  });

  test('only the year pack walks the calendar', () => {
    expect(chronologicalOrder('year-2026')).toEqual(MONTH_NAMES);
    for (const id of ['general-knowledge', 'uk-leaning', 'random', 'screens', 'survey']) {
      expect(chronologicalOrder(id)).toBeNull();
    }
  });
});

describe('A6: not in Random Round, no Ladder, first on the show shelf', () => {
  const year: PackSummary = {
    id: 'year-2026',
    title: 'Full Fat Quiz of the Year 2026',
    blurb: '',
    count: 180,
    counts: { easy: 60, medium: 80, hard: 40 },
  };

  test('Random Round never deals it', () => {
    expect((RANDOM_SOURCES as readonly string[]).includes('year-2026')).toBe(false);
  });

  test('the Ladder has nothing to offer it, so the house default plays as it comes', () => {
    expect(availableFor(year, 'ramp')).toBe(0);
    expect(availableFor(year, 'mixed')).toBe(180);
    expect(HOUSE_DEFAULTS.level).toBe('ramp');
    const plan = planRound(HOUSE_DEFAULTS, { pack: year, jigsaw: false, double: false, shots: [] });
    expect(plan.level).toBe('mixed');
    expect(plan.count).toBe(HOUSE_DEFAULTS.count);
  });

  test('every other pack still offers the Ladder', () => {
    const gk: PackSummary = { ...year, id: 'general-knowledge' };
    expect(availableFor(gk, 'ramp')).toBe(180);
  });

  test('it is first on the show shelf', () => {
    expect(SHOW_ROUNDS[0]).toBe('year-2026');
  });
});
