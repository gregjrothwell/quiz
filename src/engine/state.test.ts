import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import {
  DURATION_CHOICES,
  LEGACY_DURATION_SECS,
  MAX_DURATION_SECS,
  MIN_DURATION_SECS,
  buildQuizQuestions,
  isDurationAllowed,
  ladderFallbackNotices,
  rampPlan,
  resolveQuizmaster,
  seatBehind,
  selectQuestions,
  shuffle,
} from './state';
import {
  sealQuestion,
  type Difficulty,
  type Question,
  type SealedQuestion,
} from '../questions/types';
import { mergeAsked } from './askedHistory';

/** Deterministic pseudo-random source so shuffles are reproducible in tests. */
function seededRng(seed: number): () => number {
  let value = seed;
  return () => {
    value = (value * 1_103_515_245 + 12_345) % 2_147_483_648;
    return value / 2_147_483_648;
  };
}

const SOURCE: Question[] = [
  {
    id: 'a',
    question: 'Which river flows through London?',
    correct: 'Thames',
    incorrect: ['Severn', 'Mersey', 'Tyne'],
    category: 'Geography',
    difficulty: 'easy',
    source: 'opentdb',
  },
  {
    id: 'b',
    question: 'Which element has the symbol Fe?',
    correct: 'Iron',
    incorrect: ['Lead', 'Tin', 'Zinc'],
    category: 'Science & Nature',
    difficulty: 'easy',
    source: 'opentdb',
  },
  {
    id: 'c',
    question: 'How many players are in a rugby union team?',
    correct: '15',
    incorrect: ['11', '13', '17'],
    category: 'Sports',
    difficulty: 'medium',
    source: 'opentdb',
  },
];

/**
 * What the app actually loads. Written as source questions and sealed here
 * rather than declared sealed, so the fixtures still say which answer is right
 * and the tests below can assert that the sealed form does not.
 */
const POOL = SOURCE.map(sealQuestion);

describe('resolveQuizmaster', () => {
  test('picks the longest-present player', () => {
    // #given three players who joined at different times
    const players = {
      late: { name: 'Alex', joinedAt: 300 },
      first: { name: 'Greg', joinedAt: 100 },
      middle: { name: 'Sam', joinedAt: 200 },
    };

    // #when the quizmaster is resolved
    const result = resolveQuizmaster(players);

    // #then the earliest joiner holds the role regardless of key order
    expect(result).toBe('first');
  });

  test('breaks a joinedAt tie on uid so all clients agree', () => {
    // #given two players with identical join timestamps
    const players = {
      zoe: { name: 'Zoe', joinedAt: 100 },
      adam: { name: 'Adam', joinedAt: 100 },
    };

    // #when the quizmaster is resolved
    const result = resolveQuizmaster(players);

    // #then the lower uid wins, deterministically on every device
    expect(result).toBe('adam');
  });

  test('returns null for an empty room', () => {
    // #given a room with nobody in it
    const players = {};

    // #when the quizmaster is resolved
    const result = resolveQuizmaster(players);

    // #then there is no quizmaster
    expect(result).toBeNull();
  });
});

describe('seatBehind', () => {
  test('uses the arriving clock when it is already the latest', () => {
    // #given a room whose newest player joined before now
    const players = { greg: { name: 'Greg', joinedAt: 100 } };

    // #when a newcomer takes a seat
    const result = seatBehind(players, 500);

    // #then their own reading stands
    expect(result).toBe(500);
  });

  test('seats a slow clock behind everyone already present', () => {
    // #given a device whose clock reads earlier than the host's join
    const players = {
      greg: { name: 'Greg', joinedAt: 1_000 },
      sam: { name: 'Sam', joinedAt: 1_200 },
    };

    // #when it joins reading an hour ago
    const result = seatBehind(players, 400);

    // #then it lands after the newest player rather than before the host
    expect(result).toBe(1_201);
  });

  test('leaves the quizmaster with the room after a mid-round join', () => {
    // #given a round under way, and a browser carrying a timestamp it earned in
    // an earlier room — the shape of Double D in room 6JA5
    const players = {
      greg: { name: 'Greg', joinedAt: 1_786_963_005_566 },
      amier: { name: 'Amier', joinedAt: 1_786_963_034_402 },
    };

    // #when that browser joins mid-round with the stale reading as its clock
    const players2 = {
      ...players,
      doubled: { name: 'Double D', joinedAt: seatBehind(players, 1_786_962_000_000) },
    };

    // #then the chair does not move
    expect(resolveQuizmaster(players2)).toBe('greg');
  });

  test('seats the first arrival at their own clock in an empty room', () => {
    // #given a room with nobody in it
    const players = {};

    // #when somebody joins
    const result = seatBehind(players, 900);

    // #then nothing is pushed back
    expect(result).toBe(900);
  });
});

describe('shuffle', () => {
  test('preserves every element', () => {
    // #given a list of items
    const items = [1, 2, 3, 4, 5];

    // #when it is shuffled
    const result = shuffle(items, seededRng(7));

    // #then the same elements are present
    expect([...result].sort()).toEqual([1, 2, 3, 4, 5]);
  });

  test('leaves the original array untouched', () => {
    // #given a list of items
    const items = [1, 2, 3, 4, 5];

    // #when it is shuffled
    shuffle(items, seededRng(7));

    // #then the caller's array is unmodified
    expect(items).toEqual([1, 2, 3, 4, 5]);
  });
});

describe('sealQuestion', () => {
  test('keeps every option but not which one is right', () => {
    // #given a source question whose answer is known
    const source = SOURCE[0];
    if (!source) throw new Error('fixture missing');

    // #when it is sealed for publication
    const sealed = sealQuestion(source);

    // #then all four options survive
    expect([...sealed.options].sort()).toEqual(['Mersey', 'Severn', 'Thames', 'Tyne']);
    // #and nothing on the published shape names the answer
    expect(Object.keys(sealed)).not.toContain('correct');
    expect(JSON.stringify(sealed)).not.toContain('"correct"');
  });

  test('orders the options independently of which is correct', () => {
    // #given two questions whose correct answer sorts differently
    const first = sealQuestion({
      id: 'x',
      question: 'q',
      correct: 'Alpha',
      incorrect: ['Bravo', 'Charlie', 'Delta'],
      category: 'c',
      difficulty: 'easy',
      source: 'opentdb',
    });
    const second = sealQuestion({
      id: 'y',
      question: 'q',
      correct: 'Delta',
      incorrect: ['Alpha', 'Bravo', 'Charlie'],
      category: 'c',
      difficulty: 'easy',
      source: 'opentdb',
    });

    // #when their published option orders are compared
    // #then they are identical, so position leaks nothing about correctness
    expect(first.options).toEqual(second.options);
  });
});

describe('buildQuizQuestions', () => {
  test('carries no answer, because no device has one yet', () => {
    // #given a pool of sealed questions
    const built = buildQuizQuestions(POOL, 3, 'mixed', seededRng(42));

    // #when the built questions are inspected
    const answers = built.map((question) => question.correctIndex);

    // #then every one is still sealed — the vault fills these in at the reveal
    expect(answers).toEqual([null, null, null]);
  });

  test('keeps every option of the question it was built from', () => {
    // #given a pool of sealed questions
    const built = buildQuizQuestions(POOL, 3, 'mixed', seededRng(42));

    // #when the options of the Thames question are collected
    const thames = built.find((question) => question.prompt.includes('London'));

    // #then shuffling changed the order without losing or inventing an option
    expect([...(thames?.options ?? [])].sort()).toEqual(['Mersey', 'Severn', 'Thames', 'Tyne']);
  });

  test('keeps the order of a question whose options are ordered', () => {
    // #given a price question, its options low to high
    const prices: SealedQuestion = {
      id: 'price',
      question: 'In August 2026, a toy boat cost about £2. What did it cost in August 2016?',
      options: ['90p', '£1.20', '£1.60', '£2.10'],
      category: '10 years ago',
      difficulty: 'easy',
      ordered: true,
    };

    // #when it is built, many times over
    const orders = [1, 2, 3, 4, 5, 6].map(
      (seed) => buildQuizQuestions([prices], 1, 'mixed', seededRng(seed))[0]?.options,
    );

    // #then every room sees them low to high — a price ladder shuffled is just noise
    for (const order of orders) expect(order).toEqual(['90p', '£1.20', '£1.60', '£2.10']);
  });

  test('takes only the requested number of questions', () => {
    // #given a pool of three questions
    const built = buildQuizQuestions(POOL, 2, 'mixed', seededRng(42));

    // #when two are requested
    const count = built.length;

    // #then only two are returned
    expect(count).toBe(2);
  });

  test('returns the whole pool when more are requested than exist', () => {
    // #given a request for more questions than the pool holds
    const built = buildQuizQuestions(POOL, 99, 'mixed', seededRng(42));

    // #when the result is counted
    const count = built.length;

    // #then it caps at the pool size
    expect(count).toBe(3);
  });

  test('returns nothing when zero questions are requested', () => {
    // #given a request for no questions
    const built = buildQuizQuestions(POOL, 0, 'mixed', seededRng(42));

    // #when the result is counted
    const count = built.length;

    // #then the result is empty
    expect(count).toBe(0);
  });

  test('gives every question four options', () => {
    // #given built questions from a pool with three distractors each
    const built = buildQuizQuestions(POOL, 3, 'mixed', seededRng(1));

    // #when option counts are collected
    const counts = built.map((question) => question.options.length);

    // #then each has four tiles to render
    expect(counts).toEqual([4, 4, 4]);
  });

  test('copies melody, picture and iTunes fields off a sealed question', () => {
    const voices = [{ type: 'triangle' as const, from: 440, start: 0, duration: 0.3, gain: 0.7, cutoff: 2400 }];
    const sealed = sealQuestion({
      id: 'hand-1',
      question: 'Name this.',
      correct: 'A',
      incorrect: ['B', 'C', 'D'],
      category: 'Melody',
      difficulty: 'easy',
      source: 'hand',
      voices,
      image: 'aaa.jpg',
      credit: 'Photo: someone, CC BY 2.0',
      jigsaw: true,
      previewUrl: 'https://audio-ssl.itunes.apple.com/itunes-assets/x.m4a',
      storeUrl: 'https://music.apple.com/gb/album/x/1?i=2',
      trackId: 2,
      previewStart: 4,
      previewSeconds: 9,
      artworkUrl: 'https://is1-ssl.mzstatic.com/image/thumb/Music/v4/x/600x600bb.jpg',
      posterCrop: true,
    });
    const [built] = buildQuizQuestions([sealed], 1, 'mixed', seededRng(1));
    expect(built?.voices).toEqual(voices);
    expect(built?.image).toBe('aaa.jpg');
    expect(built?.credit).toBe('Photo: someone, CC BY 2.0');
    expect(built?.jigsaw).toBe(true);
    expect(built?.previewUrl).toBe('https://audio-ssl.itunes.apple.com/itunes-assets/x.m4a');
    expect(built?.storeUrl).toBe('https://music.apple.com/gb/album/1?i=2');
    expect(built?.trackId).toBe(2);
    expect(built?.previewStart).toBe(4);
    expect(built?.previewSeconds).toBe(9);
    expect(built?.artworkUrl).toContain('mzstatic.com');
    expect(built?.posterCrop).toBe(true);
    expect(built?.correctIndex).toBeNull();
  });
});

/** A pool with a known spread: `easy` easy, `medium` medium, `hard` hard. */
function spread(counts: Record<Difficulty, number>): SealedQuestion[] {
  const pool: SealedQuestion[] = [];
  for (const level of ['easy', 'medium', 'hard'] as const) {
    for (let i = 0; i < counts[level]; i += 1) {
      pool.push(
        sealQuestion({
          id: `${level}-${i}`,
          question: `A ${level} question numbered ${i}?`,
          correct: 'Yes',
          incorrect: ['No', 'Maybe', 'Perhaps'],
          category: 'General Knowledge',
          difficulty: level,
          source: 'opentdb',
        }),
      );
    }
  }
  return pool;
}

describe('rampPlan', () => {
  test('always sums to the requested count', () => {
    // #given a range of round lengths
    const lengths = [1, 5, 10, 15, 20, 25, 37];

    // #when each is planned
    const sums = lengths.map((length) => {
      const plan = rampPlan(length);
      return plan.easy + plan.medium + plan.hard;
    });

    // #then no plan loses or invents a question
    expect(sums).toEqual(lengths);
  });

  test('puts the bulk of a round in the middle', () => {
    // #given a fifteen-question round
    const plan = rampPlan(15);

    // #when the ends are compared with the middle
    const result = { easy: plan.easy, medium: plan.medium, hard: plan.hard };

    // #then the two ends are equal and the middle carries the rest
    expect(result).toEqual({ easy: 5, medium: 5, hard: 5 });
  });
});

describe('ladderFallbackNotices', () => {
  test('says nothing when the ramp climbed as planned', () => {
    // #given a pack with plenty of every level
    const pool = spread({ easy: 40, medium: 40, hard: 40 });

    // #when a ramp is dealt
    const picked = selectQuestions(pool, 15, 'ramp', seededRng(9));

    // #then there is nothing to confess
    expect(ladderFallbackNotices(picked, 15)).toEqual([]);
  });

  test('a spent hard bucket is named, and still not repeated', () => {
    /*
      #given the shape the office is playing: hard already served, medium
      still deep. Same rule as the selection test above — a repeat of a hard
      question is not what fills the gap.
    */
    const pool = spread({ easy: 20, medium: 100, hard: 5 });
    const asked = new Set(
      pool.filter((question) => question.difficulty === 'hard').map((question) => question.id),
    );

    // #when a ramp of ten is built
    const picked = selectQuestions(pool, 10, 'ramp', seededRng(4), asked);

    // #then the round is full, contains no hard question the room has seen,
    // and says where the missing hard ones went
    expect(picked).toHaveLength(10);
    expect(picked.filter((question) => asked.has(question.id))).toEqual([]);
    expect(picked.filter((question) => question.difficulty === 'hard')).toEqual([]);
    expect(ladderFallbackNotices(picked, 10)).toEqual([
      'Out of hard questions in this pack — using medium',
    ]);
  });

  test('names every level that came up short, and the level that filled them', () => {
    // #given a pack with no easy or hard questions at all
    const pool = spread({ easy: 0, medium: 40, hard: 0 });

    // #when a ramp is dealt
    const picked = selectQuestions(pool, 15, 'ramp', seededRng(3));

    // #then one line covers both ends, and names medium because that is what was used
    expect(ladderFallbackNotices(picked, 15)).toEqual([
      'Out of easy and hard questions in this pack — using medium',
    ]);
  });

  test('says "not enough" when some of the wanted level were still there', () => {
    // #given a pack with a few easy and hard questions, and a deep middle
    const pool = spread({ easy: 2, medium: 40, hard: 1 });

    // #when a fifteen-question ramp is dealt — the plan wants five of each
    const picked = selectQuestions(pool, 15, 'ramp', seededRng(3));

    // #then the line does not claim the pack had none
    expect(ladderFallbackNotices(picked, 15)).toEqual([
      'Not enough easy and hard questions in this pack — using medium',
    ]);
  });

  test('a level that starts level with another is named once it is drawn too', () => {
    // #given easy and medium equally deep, and no hard questions. The plan
    // takes one more medium than easy, so easy leads by one, gives that one,
    // and the rest of the gap is split.
    const pool = spread({ easy: 20, medium: 20, hard: 0 });

    // #when a ramp is dealt
    const picked = selectQuestions(pool, 10, 'ramp', seededRng(1));

    // #then the notice names both levels that actually filled the gap
    expect(ladderFallbackNotices(picked, 10)).toEqual([
      'Out of hard questions in this pack — using easy and medium',
    ]);
  });

  test('repeating a question of the wanted difficulty is not a fallback', () => {
    // #given four fresh and four already served at every level
    const pool = spread({ easy: 8, medium: 8, hard: 8 });
    const asked = new Set(
      pool.filter((question) => /-[4-7]$/.test(question.id)).map((question) => question.id),
    );

    // #when a ramp of fifteen needs one repeat at each level to meet the plan
    const picked = selectQuestions(pool, 15, 'ramp', seededRng(2), asked);

    // #then it climbed, repeats and all, and says nothing
    expect(picked.some((question) => asked.has(question.id))).toBe(true);
    expect(ladderFallbackNotices(picked, 15)).toEqual([]);
  });

  test('a pack smaller than the round is not described as a swap', () => {
    // #given five questions in total
    const pool = spread({ easy: 2, medium: 2, hard: 1 });

    // #when twenty were asked for
    const picked = selectQuestions(pool, 20, 'ramp', seededRng(9));

    // #then the round is just short. Nothing was substituted.
    expect(picked).toHaveLength(5);
    expect(ladderFallbackNotices(picked, 20)).toEqual([]);
  });

  test('a picture pack with no hard rung is out of hard questions and uses easy', () => {
    // #given Fine Art's shape until 16 December 2026: 27 easy, 22 medium, none hard.
    // This test read the published picture.json until PROJ-238 gave the pack a
    // hard rung; the shape is kept here so the fallback stays covered.
    const pool = spread({ easy: 27, medium: 22, hard: 0 });

    // #when the lobby's default ramp of fifteen is dealt
    const picked = selectQuestions(pool, 15, 'ramp', seededRng(1));

    // #then the notice is the one the question screen will show. Easy still
    // has more left than medium after the plan takes its share, so the top-up
    // is easy — not medium, which is what a text pack does.
    expect(ladderFallbackNotices(picked, 15)).toEqual([
      'Out of hard questions in this pack — using easy',
    ]);
  });

  test('Fine Art on The Ladder climbs without a substitute now it has a hard rung', () => {
    // #given the published pack since PROJ-238: 41 easy, 78 medium, 33 hard
    const pack = JSON.parse(readFileSync(new URL('../../public/packs/picture.json', import.meta.url), 'utf8')) as {
      questions: SealedQuestion[];
    };

    // #when the lobby's default ramp of fifteen is dealt
    const picked = selectQuestions(pack.questions, 15, 'ramp', seededRng(1));

    // #then nothing is swapped, so the question screen says nothing
    expect(picked).toHaveLength(15);
    expect(ladderFallbackNotices(picked, 15)).toEqual([]);
  });
});

describe('selectQuestions', () => {
  test('a flat level returns only that level', () => {
    // #given a pool holding all three levels
    const pool = spread({ easy: 10, medium: 10, hard: 10 });

    // #when a hard round is selected
    const levels = new Set(
      selectQuestions(pool, 6, 'hard', seededRng(3)).map((q) => q.difficulty),
    );

    // #then nothing else is served
    expect([...levels]).toEqual(['hard']);
  });

  test('a flat level is capped by what the pack actually holds', () => {
    // #given a pack with only four hard questions
    const pool = spread({ easy: 40, medium: 40, hard: 4 });

    // #when twenty hard questions are requested
    const count = selectQuestions(pool, 20, 'hard', seededRng(3)).length;

    // #then the round is as long as the pack allows, not twenty
    expect(count).toBe(4);
  });

  test('a ramp climbs from easy to hard', () => {
    // #given a pool with plenty of every level
    const pool = spread({ easy: 40, medium: 40, hard: 40 });

    // #when a ramped round is selected
    const ranks = selectQuestions(pool, 15, 'ramp', seededRng(9)).map((q) =>
      ({ easy: 0, medium: 1, hard: 2 })[q.difficulty],
    );

    // #then difficulty never decreases as the round goes on
    expect(ranks).toEqual([...ranks].sort((a, b) => a - b));
  });

  test('a ramp stays full length when a level is missing entirely', () => {
    // #given a pack with no hard questions at all
    const pool = spread({ easy: 40, medium: 40, hard: 0 });

    // #when a fifteen-question ramp is selected
    const selected = selectQuestions(pool, 15, 'ramp', seededRng(9));

    // #then the shortfall is made up from the levels that do exist
    expect(selected.length).toBe(15);
  });

  test('a ramp cannot exceed the pool', () => {
    // #given a pool smaller than the requested round
    const pool = spread({ easy: 2, medium: 2, hard: 1 });

    // #when twenty questions are requested
    const count = selectQuestions(pool, 20, 'ramp', seededRng(9)).length;

    // #then it returns everything available and stops
    expect(count).toBe(5);
  });

  test('a ramp never repeats a question', () => {
    // #given a pack thin enough to force top-ups from other levels
    const pool = spread({ easy: 3, medium: 40, hard: 1 });

    // #when a twenty-question ramp is selected
    const selected = selectQuestions(pool, 20, 'ramp', seededRng(4));

    // #then every question in it is distinct
    expect(new Set(selected.map((q) => q.id)).size).toBe(selected.length);
  });

  test('mixed leaves the pack as it comes', () => {
    // #given a pool that is mostly easy
    const pool = spread({ easy: 30, medium: 3, hard: 3 });

    // #when a mixed round is selected
    const levels = new Set(selectQuestions(pool, 20, 'mixed', seededRng(5)).map((q) => q.difficulty));

    // #then more than one level is served
    expect(levels.size).toBeGreaterThan(1);
  });
});

describe('selectQuestions with a season history', () => {
  test('prefers questions the season has not served', () => {
    // #given a pool of thirty, twenty of which have been asked before
    const pool = spread({ easy: 30, medium: 0, hard: 0 });
    const asked = new Set(pool.slice(0, 20).map((question) => question.id));

    // #when a round of ten is selected
    const picked = selectQuestions(pool, 10, 'mixed', seededRng(5), asked);

    // #then none of them are repeats, because ten fresh ones existed
    expect(picked.filter((question) => asked.has(question.id))).toEqual([]);
  });

  test('still fills a round when a thin pack has too few fresh questions', () => {
    // #given a pack of twelve with all but four already served
    const pool = spread({ easy: 12, medium: 0, hard: 0 });
    const asked = new Set(pool.slice(0, 8).map((question) => question.id));

    // #when ten are requested
    const picked = selectQuestions(pool, 10, 'mixed', seededRng(5), asked);

    // #then the round is full length rather than truncated to the four fresh ones
    expect(picked).toHaveLength(10);
  });

  test('uses every fresh question before falling back on a repeat', () => {
    // #given a pack of twelve with all but four already served
    const pool = spread({ easy: 12, medium: 0, hard: 0 });
    const fresh = pool.slice(8);
    const asked = new Set(pool.slice(0, 8).map((question) => question.id));

    // #when ten are requested
    const picked = selectQuestions(pool, 10, 'mixed', seededRng(5), asked);
    const ids = new Set(picked.map((question) => question.id));

    // #then all four unseen questions are in the round
    expect(fresh.every((question) => ids.has(question.id))).toBe(true);
  });

  test('a ramped round still climbs when it has to reuse questions', () => {
    // #given a pack whose fresh questions cannot fill a ramp on their own
    const pool = spread({ easy: 6, medium: 6, hard: 6 });
    const asked = new Set(pool.slice(0, 12).map((question) => question.id));

    // #when a ramped round of twelve is built
    const picked = selectQuestions(pool, 12, 'ramp', seededRng(9), asked);
    const ranks = picked.map((question) => ['easy', 'medium', 'hard'].indexOf(question.difficulty));

    // #then it is full length and never steps back down a level
    expect(picked).toHaveLength(12);
    expect([...ranks].sort((a, b) => a - b)).toEqual(ranks);
  });

  test('a ramped round uses every fresh question before reaching for a repeat', () => {
    // #given a pack whose fresh questions cannot fill a ramp on their own
    const pool = spread({ easy: 6, medium: 6, hard: 6 });
    const asked = new Set(pool.slice(0, 12).map((question) => question.id));
    const fresh = pool.filter((question) => !asked.has(question.id));

    // #when a ramped round of twelve is built
    const picked = selectQuestions(pool, 12, 'ramp', seededRng(9), asked);
    const ids = new Set(picked.map((question) => question.id));

    // #then not one of the six unseen questions was passed over for a repeat.
    // The ramp used to shuffle fresh and seen questions together inside each
    // difficulty, so a repeat could be served while a fresh one sat there.
    expect(fresh.every((question) => ids.has(question.id))).toBe(true);
  });

  test('an exhausted difficulty is substituted, not repeated', () => {
    /*
      #given a pack whose hard bucket the season has served in full while the
      rest is barely touched. Measured on the live history, 2 September 2026:
      Best of British had served 54 of its 54 easy questions and General
      Knowledge 48 of its 59 hard ones, against medium buckets still over a
      thousand deep. This is the shape the office is actually playing.
    */
    const pool = spread({ easy: 20, medium: 20, hard: 5 });
    const asked = new Set(
      pool.filter((question) => question.difficulty === 'hard').map((question) => question.id),
    );

    // #when a ramped round of ten is built
    const picked = selectQuestions(pool, 10, 'ramp', seededRng(4), asked);

    /*
      #then it is full length and contains no repeat at all. The ladder loses its
      top rung, which is a real cost — but serving a hard question the room saw
      last week, every week, is the louder one, and with buckets this thin that
      is exactly what a per-difficulty fallback to repeats would do.
    */
    expect(picked).toHaveLength(10);
    expect(picked.filter((question) => asked.has(question.id))).toEqual([]);
  });

  /*
    The history as the app actually holds it: `recordAsked` writes
    `mergeAsked(thisRound, previous)`, and `loadAsked` reads the array back into
    a Set in the same order. Built that way here rather than by hand, so the
    tests below fail if the storage order ever stops being newest first.
  */
  function historyOf(...rounds: SealedQuestion[][]): ReadonlySet<string> {
    let ids: string[] = [];
    for (const round of rounds) {
      ids = mergeAsked(round.map((question) => question.id), new Set(ids));
    }
    return new Set(ids);
  }

  test('a spent pack repeats what it served longest ago, not last round', () => {
    /*
      #given a pack of twenty the season has served in full over two rounds.
      Measured 26 September 2026: Sleeves had 7 of 44 left and Fine Art 24 of
      49, so this is the next round on both. Repeats were drawn at random from
      everything served, so yesterday's question was as likely as last month's.
    */
    const pool = spread({ easy: 20, medium: 0, hard: 0 });
    const older = pool.slice(0, 10);
    const lastRound = pool.slice(10);
    const asked = historyOf(older, lastRound);

    for (let seed = 1; seed <= 20; seed += 1) {
      // #when a round of ten is selected
      const picked = selectQuestions(pool, 10, 'mixed', seededRng(seed), asked);

      // #then every repeat comes from the older round
      expect(picked.map((question) => question.id).sort()).toEqual(
        older.map((question) => question.id).sort(),
      );
    }
  });

  test('a part-spent pack takes its fresh questions, then the oldest repeats', () => {
    // #given twelve questions: four served two rounds ago, four last round, four fresh
    const pool = spread({ easy: 12, medium: 0, hard: 0 });
    const oldest = pool.slice(0, 4);
    const asked = historyOf(oldest, pool.slice(4, 8));
    const expected = [...oldest, ...pool.slice(8)].map((question) => question.id).sort();

    for (let seed = 1; seed <= 20; seed += 1) {
      // #when a round of eight is selected
      const picked = selectQuestions(pool, 8, 'mixed', seededRng(seed), asked);

      // #then it is the four fresh ones and the four served longest ago
      expect(picked.map((question) => question.id).sort()).toEqual(expected);
    }
  });

  test('a ramped round on a spent pack repeats the oldest at every level', () => {
    // #given a pack of twelve, half served two rounds ago and half last round
    const pool = spread({ easy: 4, medium: 4, hard: 4 });
    const older = pool.filter((question) => question.id.endsWith('-0') || question.id.endsWith('-1'));
    const lastRound = pool.filter((question) => !older.includes(question));
    const asked = historyOf(older, lastRound);

    for (let seed = 1; seed <= 20; seed += 1) {
      // #when a ramped round of six is built
      const picked = selectQuestions(pool, 6, 'ramp', seededRng(seed), asked);
      const ranks = picked.map((question) => ['easy', 'medium', 'hard'].indexOf(question.difficulty));

      // #then it still climbs, and every question in it is from the older round
      expect([...ranks].sort((a, b) => a - b)).toEqual(ranks);
      expect(picked.map((question) => question.id).sort()).toEqual(
        older.map((question) => question.id).sort(),
      );
    }
  });

  test('an empty history behaves exactly as before', () => {
    // #given a pool and no history at all
    const pool = spread({ easy: 20, medium: 0, hard: 0 });

    // #when a round is selected with and without an empty set
    const withArg = selectQuestions(pool, 8, 'mixed', seededRng(3), new Set());
    const without = selectQuestions(pool, 8, 'mixed', seededRng(3));

    // #then the selection is identical
    expect(withArg.map((q) => q.id)).toEqual(without.map((q) => q.id));
  });
});

/**
 * The answer window is enforced in two places that cannot import each other:
 * this module, and firestore.rules — which is pasted into the Firebase console
 * by hand. `npm run check-rules` proves the *published* ruleset behaves, but it
 * needs the network and a project. These read the repo copy, so a change that
 * puts the two out of step fails in the test run that made it.
 */
describe('the answer window agrees with the security rules', () => {
  const RULES = readFileSync(new URL('../../firestore.rules', import.meta.url), 'utf8');

  test('the fallback for a room with no window matches the rules', () => {
    // #given the rules' default, written as `get('durationSecs', <n>)`
    const defaults = [...RULES.matchAll(/get\('durationSecs',\s*(\d+)\)/g)].map(([, n]) =>
      Number(n),
    );

    // #then every one of them is the legacy fallback this module applies —
    // not the lobby's default, which is a different number and unrelated
    expect(defaults.length).toBeGreaterThan(0);
    expect([...new Set(defaults)]).toEqual([LEGACY_DURATION_SECS]);
  });

  test('the bounds match the rules', () => {
    // #given the floor and ceiling the rules enforce
    const floor = /function minDuration\(\) \{ return (\d+); \}/.exec(RULES)?.[1];
    const ceiling = /function maxDuration\(\) \{ return (\d+); \}/.exec(RULES)?.[1];

    // #then they are the ones this module checks against before a round starts
    expect({ floor: Number(floor), ceiling: Number(ceiling) }).toEqual({
      floor: MIN_DURATION_SECS,
      ceiling: MAX_DURATION_SECS,
    });
  });

  test('every window the lobby offers is one the rules accept', () => {
    // #then no option can start a round the vault would refuse to open
    expect(DURATION_CHOICES.filter((secs) => !isDurationAllowed(secs))).toEqual([]);
  });
});

describe('the room update pin agrees with the security rules', () => {
  const RULES = readFileSync(new URL('../../firestore.rules', import.meta.url), 'utf8');

  test('questions may only change in the lobby', () => {
    expect(RULES).toMatch(/function questionsPinned\(\)/);
    expect(RULES).toMatch(/resource\.data\.phase == 'lobby'/);
    expect(RULES).toMatch(/&& questionsPinned\(\)/);
  });

  test('an existing joinedAt cannot be rewritten', () => {
    expect(RULES).toMatch(/function ownJoinedAtOk\(\)/);
    expect(RULES).toMatch(/function joinedAtGraceMs\(\) \{ return 300000; \}/);
    expect(RULES).toMatch(/&& ownJoinedAtOk\(\)/);
  });
});
