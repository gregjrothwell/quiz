import { describe, expect, test } from 'vitest';
import { isBonusCatchphrase } from './catchphraseBonus';
import { optionsAtMs } from './optionsHold';
import {
  dealRandomRound,
  FINALE_SOURCES,
  questionPack,
  perSource,
  quotasFor,
  randomPackSummary,
  randomQuotas,
  RANDOM_WEIGHTS,
  THEME_CLIP_SECS,
  withRandomPack,
  type RandomAsked,
  type RandomPools,
  type RandomSource,
  RANDOM_SOURCES,
} from './randomRound';
import { reduce } from './reducer';
import { songClueAtMs } from './songClue';
import { buildQuizQuestions, createRoom, type QuizQuestion, type RoomState } from './state';
import type { PackId, PackSummary, SealedQuestion } from '../questions/types';

/** Deterministic pseudo-random source so two deals can be compared. */
function seededRng(seed: number): () => number {
  let value = seed;
  return () => {
    value = (value * 1_103_515_245 + 12_345) % 2_147_483_648;
    return value / 2_147_483_648;
  };
}

function sealed(
  id: string,
  extra: Partial<SealedQuestion> = {},
): SealedQuestion {
  return {
    id,
    question: 'Which one?',
    options: ['Alpha', 'Bravo', 'Charlie', 'Delta'],
    category: 'Mixed',
    difficulty: 'medium',
    ...extra,
  };
}

function pool(source: RandomSource, count: number, extra: Partial<SealedQuestion> = {}): SealedQuestion[] {
  return Array.from({ length: count }, (_, index) =>
    sealed(`${source}-${index}`, { difficulty: index % 3 === 0 ? 'easy' : index % 3 === 1 ? 'medium' : 'hard', ...extra }),
  );
}

function pools(): RandomPools {
  return {
    screens: pool('screens', 6, { image: 'still.jpg' }),
    catchphrase: pool('catchphrase', 6, { image: 'phrase.jpg', question: 'Say what you see' }),
    tunes: pool('tunes', 6, { previewUrl: 'https://example.test/tune.m4a' }),
    blanks: pool('blanks', 6),
    // Two clips of the kind the pack ships, one with its own shorter cut.
    themes: [
      ...pool('themes', 4, { previewUrl: 'https://example.test/theme.m4a' }),
      ...[0, 1].map((index) =>
        sealed(`themes-cut-${index}`, { previewUrl: 'https://example.test/theme.m4a', previewSeconds: 10.6 }),
      ),
    ],
    artists: pool('artists', 6, { previewUrl: 'https://example.test/artist.m4a' }),
    'general-knowledge': pool('general-knowledge', 6),
    picture: pool('picture', 6, { image: 'painting.jpg' }),
  };
}

/** Deep enough for a round of 25, with every level in every source. */
function bigPools(): RandomPools {
  return perSource((source) => pool(source, 30));
}

function asked(): RandomAsked {
  return perSource(() => new Set<string>());
}

function summary(id: PackSummary['id'], count: number, easy: number, medium: number, hard: number): PackSummary {
  return {
    id,
    title: id,
    blurb: id,
    count,
    counts: { easy, medium, hard },
  };
}

const TEXT: QuizQuestion = {
  id: 'q',
  prompt: 'Which one?',
  options: ['Alpha', 'Bravo', 'Charlie', 'Delta'],
  correctIndex: null,
  category: 'Mixed',
  difficulty: 'medium',
};

describe('quotasFor', () => {
  test('equal weights are the even split the deal always had', () => {
    expect(quotasFor(15, [1, 1, 1, 1, 1, 1])).toEqual([3, 3, 3, 2, 2, 2]);
    expect(quotasFor(10, [1, 1, 1, 1, 1, 1])).toEqual([2, 2, 2, 2, 1, 1]);
  });

  test('every source once, the rest by weight, ties to the earlier source', () => {
    // 4,4,4,2,2,2,1,1: one each is 8; the other 7 of 15 go 28/20, 14/20, 7/20.
    expect(quotasFor(15, [4, 4, 4, 2, 2, 2, 1, 1])).toEqual([3, 2, 2, 2, 2, 2, 1, 1]);
  });

  test('a round shorter than the sources goes to the heaviest', () => {
    expect(quotasFor(3, [4, 4, 2, 1])).toEqual([1, 1, 1, 0]);
  });

  test('always adds up to the round', () => {
    for (const count of [1, 4, 8, 10, 13, 15, 20, 25]) {
      expect(randomQuotas(count).reduce((sum, quota) => sum + quota, 0)).toBe(count);
    }
  });
});

describe('what Random Round deals from (Greg, 15 Dec 2026)', () => {
  test('eight sources: no Sleeves, no The Price Was Right, no Higher or Lower', () => {
    expect([...RANDOM_SOURCES]).toEqual([
      'screens', 'catchphrase', 'tunes', 'blanks', 'themes', 'artists', 'general-knowledge', 'picture',
    ]);
    for (const out of ['sleeves', 'prices', 'higher']) expect(RANDOM_SOURCES as readonly string[]).not.toContain(out);
  });

  test('weighted to what plays well: a round of 10, 15, 20 and 25', () => {
    expect(randomQuotas(10)).toEqual([2, 2, 1, 1, 1, 1, 1, 1]);
    expect(randomQuotas(15)).toEqual([3, 2, 2, 2, 2, 2, 1, 1]);
    expect(randomQuotas(20)).toEqual([4, 3, 3, 2, 2, 2, 2, 2]);
    expect(randomQuotas(25)).toEqual([4, 4, 4, 3, 3, 3, 2, 2]);
    expect(RANDOM_WEIGHTS.screens).toBeGreaterThan(RANDOM_WEIGHTS.themes);
    expect(RANDOM_WEIGHTS.themes).toBeGreaterThan(RANDOM_WEIGHTS.picture);
  });

  test('the four the round may end on are unchanged', () => {
    expect([...FINALE_SOURCES].sort()).toEqual(['blanks', 'catchphrase', 'screens', 'tunes']);
  });
});

describe('dealRandomRound', () => {
  test('writes a source pack on every question', () => {
    const dealt = dealRandomRound(pools(), asked(), 8, 'mixed', seededRng(1));
    expect(dealt).toHaveLength(8);
    expect(new Set(dealt.map((question) => question.sourcePack))).toEqual(new Set(RANDOM_SOURCES));

    const painting = dealt.find((question) => question.sourcePack === 'picture');
    expect(painting?.image).toBe('painting.jpg');

    const tune = dealt.find((question) => question.sourcePack === 'tunes');
    expect(tune?.previewUrl).toBe('https://example.test/tune.m4a');
    expect(songClueAtMs(tune ?? {}, 10_000)).toBe(0);

    const blank = dealt.find((question) => question.sourcePack === 'blanks');
    expect(songClueAtMs(blank ?? {}, 10_000)).toBeNull();

    const ordinary = buildQuizQuestions([sealed('plain')], 1, 'mixed', seededRng(1));
    expect(ordinary[0]?.sourcePack).toBeUndefined();
  });

  test('a Catchphrase question holds and bonuses from its own pack, not the room', () => {
    const questions: QuizQuestion[] = RANDOM_SOURCES.map((source, index) => ({
      ...TEXT,
      id: source,
      sourcePack: source,
      ...(index === 4 ? {} : {}),
    }));
    // Fifth slot (index 4) is Catchphrase; the room's pack is the mix.
    questions[4] = { ...TEXT, id: 'catchphrase', sourcePack: 'catchphrase' };
    questions[0] = { ...TEXT, id: 'catchphrase-early', sourcePack: 'catchphrase' };
    questions[3] = { ...TEXT, id: 'screens', sourcePack: 'screens' };

    expect(questionPack('random', questions[4])).toBe('catchphrase');
    expect(isBonusCatchphrase(questionPack('random', questions[4]), 4)).toBe(true);
    expect(optionsAtMs(questionPack('random', questions[4]), 4, 10_000)).toBe(0);

    expect(isBonusCatchphrase(questionPack('random', questions[0]), 0)).toBe(false);
    expect(optionsAtMs(questionPack('random', questions[0]), 0, 10_000)).toBe(5_000);

    expect(isBonusCatchphrase(questionPack('random', questions[3]), 4)).toBe(false);
    expect(optionsAtMs(questionPack('random', questions[3]), 4, 10_000)).toBe(0);

    // An ordinary Catchphrase round has no source pack, and the room's pack stands.
    expect(questionPack('catchphrase', TEXT)).toBe('catchphrase');
    expect(isBonusCatchphrase(questionPack('catchphrase', TEXT), 4)).toBe(true);
  });

  test('the same rng deals the same list, and a different rng does not', () => {
    const first = dealRandomRound(pools(), asked(), 12, 'mixed', seededRng(4));
    const again = dealRandomRound(pools(), asked(), 12, 'mixed', seededRng(4));
    const other = dealRandomRound(pools(), asked(), 12, 'mixed', seededRng(9));
    expect(again).toEqual(first);
    expect(other.map((question) => question.id)).not.toEqual(first.map((question) => question.id));
  });

  test('two clients see the list that was written, not a second deal', () => {
    const dealt = dealRandomRound(pools(), asked(), 12, 'mixed', seededRng(4));
    const redealt = dealRandomRound(pools(), asked(), 12, 'mixed', seededRng(9));

    const room = reduce(
      reduce(createRoom('ABCD'), { type: 'join', uid: 'host', name: 'Greg', at: 1 }),
      {
        type: 'selectPack',
        packId: 'random',
        packTitle: 'Random Round',
        questions: dealt,
        wagerEnabled: false,
        stealEnabled: false,
      },
    );

    const clientA = room.questions;
    const clientB = room.questions;
    expect(clientA).toEqual(dealt);
    expect(clientB).toEqual(clientA);
    expect(clientB.map((question) => question.id)).not.toEqual(redealt.map((question) => question.id));

    for (let index = 0; index < clientA.length; index += 1) {
      expect(questionPack('random', clientA[index])).toBe(questionPack('random', clientB[index]));
      expect(optionsAtMs(questionPack('random', clientA[index]), index, 10_000)).toBe(
        optionsAtMs(questionPack('random', clientB[index]), index, 10_000),
      );
      expect(isBonusCatchphrase(questionPack('random', clientA[index]), index)).toBe(
        isBonusCatchphrase(questionPack('random', clientB[index]), index),
      );
      expect(clientA[index]?.options).toEqual(clientB[index]?.options);
    }
  });

  test('The Ladder still deals every source, then climbs', () => {
    const dealt = dealRandomRound(pools(), asked(), 12, 'ramp', seededRng(3));
    expect(new Set(dealt.map((question) => question.sourcePack))).toEqual(new Set(RANDOM_SOURCES));
    const ranks = dealt.map((question) => DIFFICULTY_RANK[question.difficulty]);
    expect(ranks).toEqual([...ranks].sort((a, b) => a - b));
  });

  test('ends on one of the four, and never deals a sleeve or a price, at any level or length', () => {
    for (const level of ['mixed', 'medium', 'ramp'] as const) {
      for (const count of [10, 15, 20, 25]) {
        for (let seed = 1; seed <= 40; seed += 1) {
          const dealt = dealRandomRound(bigPools(), asked(), count, level, seededRng(seed));
          const last = dealt[dealt.length - 1]?.sourcePack;
          expect(last === undefined ? false : FINALE_SOURCES.includes(last as RandomSource)).toBe(true);
          expect(last).not.toBe('prices');
          expect(dealt.some((question) => question.sourcePack === 'sleeves')).toBe(false);
        }
      }
    }
  });

  test('a theme clip stops at fifteen seconds whatever the window, or sooner if it was cut', () => {
    // The pack runs at ten because a sung theme sings its name; Random Round
    // runs at the lobby's window, and the title audit listened over fifteen.
    for (let seed = 1; seed <= 20; seed += 1) {
      const dealt = dealRandomRound(pools(), asked(), 25, 'mixed', seededRng(seed));
      for (const theme of dealt.filter((question) => question.sourcePack === 'themes')) {
        expect(theme.previewSeconds).toBe(theme.id.startsWith('themes-cut') ? 10.6 : THEME_CLIP_SECS);
      }
      const tune = dealt.find((question) => question.sourcePack === 'tunes');
      expect(tune?.previewSeconds).toBeUndefined();
    }
    expect(THEME_CLIP_SECS).toBe(15);
  });

  test('the last question counts against its source, so every share holds', () => {
    for (let seed = 1; seed <= 40; seed += 1) {
      const dealt = dealRandomRound(bigPools(), asked(), 15, 'ramp', seededRng(seed));
      expect(dealt).toHaveLength(15);
      expect(new Set(dealt.map((question) => question.id)).size).toBe(15);
      const shares = RANDOM_SOURCES.map(
        (source) => dealt.filter((question) => question.sourcePack === source).length,
      );
      expect(shares).toEqual(randomQuotas(15));
    }
  });

  test('The Ladder ends on a hard question when a fair source has one fresh', () => {
    for (let seed = 1; seed <= 40; seed += 1) {
      const dealt = dealRandomRound(bigPools(), asked(), 20, 'ramp', seededRng(seed));
      const ranks = dealt.map((question) => DIFFICULTY_RANK[question.difficulty]);
      expect(ranks).toEqual([...ranks].sort((a, b) => a - b));
      expect(dealt[dealt.length - 1]?.difficulty).toBe('hard');
    }
  });

  test('a fair source whose hard questions are all served is passed over on The Ladder', () => {
    const served: RandomAsked = {
      ...asked(),
      screens: new Set(bigPools().screens.filter((q) => q.difficulty === 'hard').map((q) => q.id)),
      tunes: new Set(bigPools().tunes.filter((q) => q.difficulty === 'hard').map((q) => q.id)),
      blanks: new Set(bigPools().blanks.filter((q) => q.difficulty === 'hard').map((q) => q.id)),
    };
    for (let seed = 1; seed <= 20; seed += 1) {
      const dealt = dealRandomRound(bigPools(), served, 10, 'ramp', seededRng(seed));
      const last = dealt[dealt.length - 1];
      expect(last?.sourcePack).toBe('catchphrase');
      expect(last?.difficulty).toBe('hard');
    }
  });

  test('prefers a question the season has not served', () => {
    const source = pools();
    const seen: RandomAsked = { ...asked(), screens: new Set(['screens-0']) };
    const dealt = dealRandomRound(source, seen, 6, 'mixed', seededRng(2));
    const fromScreens = dealt.filter((question) => question.sourcePack === 'screens').map((question) => question.id);
    expect(fromScreens).not.toContain('screens-0');
  });
});

const DIFFICULTY_RANK = { easy: 0, medium: 1, hard: 2 } as const;

describe('a mixed Catchphrase scores from the question', () => {
  function revealed(sourcePack: PackId, index: number): RoomState {
    const questions: QuizQuestion[] = Array.from({ length: 5 }, (_, position) => ({
      ...TEXT,
      id: `q${position}`,
      sourcePack: position === index ? sourcePack : 'blanks',
    }));
    const room: RoomState = {
      ...createRoom('ABCD'),
      phase: 'question',
      packId: 'random',
      packTitle: 'Random Round',
      players: { guest: { name: 'Sam', joinedAt: 1 } },
      scores: { guest: 0 },
      durationSecs: 10,
      questions,
      index,
      answers: { guest: { optionIndex: 1, elapsedMs: 0 } },
    };
    return reduce(room, { type: 'reveal', correctIndex: 1, questionId: questions[index]?.id ?? '' });
  }

  test('the fifth question doubles when it came from Catchphrase', () => {
    expect(revealed('catchphrase', 4).lastDeltas).toEqual({ guest: 2000 });
  });

  test('the fifth question does not double when it came from somewhere else', () => {
    expect(revealed('screens', 4).lastDeltas).toEqual({ guest: 1000 });
  });

  test('an earlier Catchphrase question does not double', () => {
    expect(revealed('catchphrase', 0).lastDeltas).toEqual({ guest: 1000 });
  });
});

describe('randomPackSummary', () => {
  // The index as shipped on 15 Dec 2026.
  const sources = [
    summary('screens', 445, 105, 261, 79),
    summary('catchphrase', 284, 8, 105, 171),
    summary('tunes', 424, 177, 196, 51),
    summary('blanks', 148, 56, 58, 34),
    summary('themes', 109, 23, 30, 56),
    summary('artists', 259, 131, 98, 30),
    summary('general-knowledge', 1500, 158, 1283, 59),
    summary('picture', 49, 27, 22, 0),
  ];

  test('is what the scarcest source can supply at the share it is asked for, and absent when one is missing', () => {
    // Count: Fine Art's 49 at its 1 of 10 is 490. Medium: Fine Art's 22 at 1 of
    // 10 is 220. Easy: Catchphrase's 8 at 2 of 10 is 40. Hard: Fine Art has none.
    expect(randomPackSummary(sources)).toMatchObject({
      id: 'random',
      title: 'Random Round',
      count: 490,
      counts: { easy: 40, medium: 220, hard: 0 },
    });
    expect(randomPackSummary(sources.slice(0, 7))).toBeNull();
    // A retired Sleeves row in an old cached index, and a Prices row, change nothing.
    expect(
      randomPackSummary([...sources, summary('sleeves', 1, 1, 0, 0), summary('prices', 1, 1, 0, 0)])?.count,
    ).toBe(490);
  });

  test('replaces a row already in the index rather than listing two', () => {
    const listed = withRandomPack([...sources, summary('random', 1, 0, 1, 0)]);
    expect(listed.filter((pack) => pack.id === 'random')).toHaveLength(1);
    expect(listed.at(-1)?.count).toBe(490);
  });
});
