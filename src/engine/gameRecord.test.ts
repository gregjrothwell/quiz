import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import type { QuestionRecord } from './awards';
import {
  GAME_DOCUMENT_KEYS,
  GAME_RECORD_KEYS,
  GAME_RECORD_OPTIONAL_KEYS,
  foldGameRecord,
  kindOf,
  type GameRecord,
  type RevealTiming,
} from './gameRecord';
import type { Standoff } from './standoff';
import { createRoom, type Player, type QuizQuestion, type RoomState } from './state';

const OPTIONS = ['A', 'B', 'C', 'D'];

function question(id: string, extra: Partial<QuizQuestion> = {}): QuizQuestion {
  return {
    id,
    prompt: `Question ${id}`,
    options: OPTIONS,
    correctIndex: null,
    category: 'General Knowledge',
    difficulty: 'medium',
    ...extra,
  };
}

const PLAYERS: Record<string, Player> = {
  greg: { name: 'Greg', joinedAt: 1, squad: 'Hermes' },
  sam: { name: 'Sam', joinedAt: 2 },
};

/** A two-question round as the reducer leaves it at the whistle. */
function finishedRoom(overrides: Partial<RoomState> = {}): RoomState {
  return {
    ...createRoom('ABCD'),
    phase: 'finished',
    players: PLAYERS,
    packId: 'science',
    packTitle: 'Science',
    questions: [question('q1'), question('q2')],
    index: 1,
    durationSecs: 15,
    scores: { greg: 1_900, sam: 500 },
    gameId: 'game-1',
    ...overrides,
  };
}

const WHOLE_LOG: QuestionRecord[] = [
  {
    index: 0,
    correctIndex: 2,
    answers: {
      greg: { optionIndex: 2, elapsedMs: 3_400 },
      sam: { optionIndex: 1, elapsedMs: 5_000, firstMs: 50 },
    },
    deltas: { greg: 1_000, sam: 0 },
  },
  {
    index: 1,
    correctIndex: 0,
    answers: {
      greg: { optionIndex: 0, elapsedMs: 4_100, wager: 100 },
      sam: { optionIndex: 0, elapsedMs: 6_200 },
    },
    deltas: { greg: 900, sam: 500 },
  },
];

describe('foldGameRecord', () => {
  test('keeps a whole round, question by question', () => {
    // #given
    const room = finishedRoom();

    // #when
    const record = foldGameRecord(room, WHOLE_LOG, 'greg');

    // #then
    const expected: GameRecord = {
      roomCode: 'ABCD',
      packId: 'science',
      packTitle: 'Science',
      durationSecs: 15,
      wagerEnabled: false,
      stealEnabled: false,
      jigsawEnabled: false,
      players: { greg: { name: 'Greg', squad: 'Hermes' }, sam: { name: 'Sam' } },
      scores: { greg: 1_900, sam: 500 },
      questions: [
        {
          id: 'q1',
          index: 0,
          category: 'General Knowledge',
          difficulty: 'medium',
          kind: 'text',
          correctIndex: 2,
          skipped: false,
          answers: {
            greg: { optionIndex: 2, elapsedMs: 3_400 },
            sam: { optionIndex: 1, elapsedMs: 5_000, firstMs: 50 },
          },
          deltas: { greg: 1_000, sam: 0 },
        },
        {
          id: 'q2',
          index: 1,
          category: 'General Knowledge',
          difficulty: 'medium',
          kind: 'text',
          correctIndex: 0,
          skipped: false,
          answers: {
            greg: { optionIndex: 0, elapsedMs: 4_100, wager: 100 },
            sam: { optionIndex: 0, elapsedMs: 6_200 },
          },
          deltas: { greg: 900, sam: 500 },
        },
      ],
      writtenBy: 'greg',
    };
    expect(record).toEqual(expected);
  });

  test('produces exactly the keys the ruleset is told about', () => {
    // #given
    const record = foldGameRecord(finishedRoom(), WHOLE_LOG, 'greg');

    // #then
    expect(Object.keys(record ?? {}).sort()).toEqual([...GAME_RECORD_KEYS].sort());
  });

  test('the stored document is the fold plus the server stamp', () => {
    expect(GAME_DOCUMENT_KEYS).toEqual([...GAME_RECORD_KEYS, 'finishedAt']);
  });

  /*
    The Double (docs/decisions/morning-double.md, rule 11): round two names
    round one, so `read-games` can print the pair. Optional, never written
    empty, because a bundle from before it has no such key and the rule
    must not refuse every round such a bundle keeps.
  */
  test('round two of a double names round one', () => {
    const room = finishedRoom({
      doubleEnabled: true,
      double: { gameId: 'round-one', scores: { greg: 4_000, sam: 2_000 } },
    });
    const record = foldGameRecord(room, WHOLE_LOG, 'greg');
    expect(record?.doubleOf).toBe('round-one');
    expect(Object.keys(record ?? {}).sort()).toEqual([...GAME_RECORD_KEYS, 'doubleOf', 'doubleEnabled'].sort());
  });

  test('round one of a double, and any ordinary round, carry no link', () => {
    for (const room of [finishedRoom({ doubleEnabled: true, double: null }), finishedRoom()]) {
      expect(foldGameRecord(room, WHOLE_LOG, 'greg')).not.toHaveProperty('doubleOf');
    }
  });

  test('the optional keys are the link, the Slop Cannon, Mr Fries and the Double', () => {
    expect(GAME_RECORD_OPTIONAL_KEYS).toEqual(['doubleOf', 'cannon', 'chaserEnabled', 'doubleEnabled']);
  });

  /*
    PROJ-237 (D13): 1 March decides whether Beat the Chaser and The Double
    stay, so both go on the record. Only ever `true`, never written `false`:
    an ordinary round writes the shape it always did.
  */
  test('a round against Mr Fries keeps the flag and his pick on each question', () => {
    // #given a finished round against Mr Fries: he took q1, the room took q2
    const room = finishedRoom({
      chaserEnabled: true,
      questions: [
        question('q1', { chaser: { pick: 1, roomTook: false } }),
        question('q2', { chaser: { pick: 3, roomTook: true } }),
      ],
    });

    // #when it is kept
    const record = foldGameRecord(room, WHOLE_LOG, 'greg');

    // #then the flag and both picks are on it
    expect(record?.chaserEnabled).toBe(true);
    expect(record?.questions.map((entry) => entry.chaser)).toEqual([
      { pick: 1, roomTook: false },
      { pick: 3, roomTook: true },
    ]);
  });

  test('round one of a double is marked too, with no link', () => {
    const record = foldGameRecord(finishedRoom({ doubleEnabled: true, double: null }), WHOLE_LOG, 'greg');
    expect(record?.doubleEnabled).toBe(true);
    expect(record).not.toHaveProperty('doubleOf');
  });

  test('an ordinary round writes neither flag, and no pick', () => {
    const record = foldGameRecord(finishedRoom(), WHOLE_LOG, 'greg');
    expect(record).not.toHaveProperty('chaserEnabled');
    expect(record).not.toHaveProperty('doubleEnabled');
    expect(record?.questions.some((entry) => 'chaser' in entry)).toBe(false);
  });

  test('keeps the Slop Cannon\'s shots when any were loaded, and writes nothing when none were (B5)', () => {
    expect(foldGameRecord(finishedRoom({ cannon: { 'test-shot': true } }), WHOLE_LOG, 'greg')?.cannon)
      .toEqual({ 'test-shot': true });
    expect(foldGameRecord(finishedRoom(), WHOLE_LOG, 'greg')).not.toHaveProperty('cannon');
  });

  test('carries the round flags the room was played under', () => {
    // #given
    const room = finishedRoom({ wagerEnabled: true, stealEnabled: true, jigsawEnabled: true });

    // #when
    const record = foldGameRecord(room, WHOLE_LOG, 'greg');

    // #then
    expect([record?.wagerEnabled, record?.stealEnabled, record?.jigsawEnabled]).toEqual([
      true,
      true,
      true,
    ]);
  });

  test('refuses a log with a question missing that was not skipped', () => {
    // #given — this device missed the first reveal
    const room = finishedRoom();
    const partial = WHOLE_LOG.slice(1);

    // #when
    const record = foldGameRecord(room, partial, 'greg');

    // #then
    expect(record).toBeNull();
  });

  test('records a question thrown out before its reveal as skipped, with no answer', () => {
    // #given — the quizmaster skipped q1 during the question, so it never revealed
    const room = finishedRoom({ skipped: ['q1'] });
    const log = WHOLE_LOG.slice(1);

    // #when
    const record = foldGameRecord(room, log, 'greg');

    // #then
    expect(record?.questions[0]).toEqual({
      id: 'q1',
      index: 0,
      category: 'General Knowledge',
      difficulty: 'medium',
      kind: 'text',
      correctIndex: null,
      skipped: true,
      answers: {},
      deltas: {},
    });
  });

  test('records a question thrown out after its reveal with its answers and the skip', () => {
    // #given — q1 revealed, then the quizmaster threw it out and the points came back
    const room = finishedRoom({ skipped: ['q1'] });

    // #when
    const record = foldGameRecord(room, WHOLE_LOG, 'greg');

    // #then
    expect(record?.questions[0]).toMatchObject({
      skipped: true,
      correctIndex: 2,
      answers: WHOLE_LOG[0]?.answers,
      deltas: WHOLE_LOG[0]?.deltas,
    });
  });

  test('a skipped question still leaves the rest of the round intact', () => {
    // #given
    const room = finishedRoom({ skipped: ['q1'] });

    // #when
    const record = foldGameRecord(room, WHOLE_LOG.slice(1), 'greg');

    // #then
    expect(record?.questions.map((entry) => [entry.id, entry.skipped])).toEqual([
      ['q1', true],
      ['q2', false],
    ]);
  });

  test('refuses a room with no pack, which is a lobby and not a round', () => {
    // #given
    const room = finishedRoom({ packId: null, packTitle: null, questions: [] });

    // #when
    const record = foldGameRecord(room, [], 'greg');

    // #then
    expect(record).toBeNull();
  });

  test('refuses a round with no questions, so an empty record is never written', () => {
    // #given
    const room = finishedRoom({ questions: [] });

    // #when
    const record = foldGameRecord(room, [], 'greg');

    // #then
    expect(record).toBeNull();
  });

  test('an unchanged answer carries no firstMs key at all', () => {
    // #given
    const record = foldGameRecord(finishedRoom(), WHOLE_LOG, 'greg');

    // #then — Firestore refuses `undefined`, so absent has to mean absent
    const greg = record?.questions[0]?.answers.greg;
    expect(greg !== undefined && 'firstMs' in greg).toBe(false);
  });

  test('an answer without an arrival stamp carries no at key at all', () => {
    const greg = foldGameRecord(finishedRoom(), WHOLE_LOG, 'greg')?.questions[0]?.answers.greg;
    expect(greg !== undefined && 'at' in greg).toBe(false);
  });

  test('an arrival stamp rides into the record as milliseconds', () => {
    const log: QuestionRecord[] = [
      {
        ...WHOLE_LOG[0]!,
        answers: {
          greg: { optionIndex: 2, elapsedMs: 3_400, at: 1_700_000_000_123 },
        },
      },
      WHOLE_LOG[1]!,
    ];

    const greg = foldGameRecord(finishedRoom(), log, 'greg')?.questions[0]?.answers.greg;
    expect(greg).toEqual({ optionIndex: 2, elapsedMs: 3_400, at: 1_700_000_000_123 });
  });

  test('a stray field on an answer does not reach the record', () => {
    // #given — whatever an older bundle or a curious player put in storage
    const log: QuestionRecord[] = [
      {
        ...WHOLE_LOG[0]!,
        answers: {
          greg: { optionIndex: 2, elapsedMs: 3_400, colour: 'red' } as unknown as QuestionRecord['answers'][string],
        },
      },
      WHOLE_LOG[1]!,
    ];

    // #when
    const record = foldGameRecord(finishedRoom(), log, 'greg');

    // #then
    expect(record?.questions[0]?.answers.greg).toEqual({ optionIndex: 2, elapsedMs: 3_400 });
  });

  test('a player entry keeps the name and the side and nothing else', () => {
    // #given
    const room = finishedRoom({
      players: { greg: { name: 'Greg', joinedAt: 1, playerId: 'claimed-id', squad: 'Hermes' } },
      scores: { greg: 0 },
    });

    // #when
    const record = foldGameRecord(room, WHOLE_LOG, 'greg');

    // #then
    expect(record?.players).toEqual({ greg: { name: 'Greg', squad: 'Hermes' } });
  });

  test('a fifteen-question round of eight is a small document', () => {
    // #given — every player changes their mind and stakes, the largest an answer gets
    const uids = ['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7', 'p8'];
    const players = Object.fromEntries(
      uids.map((uid, i) => [uid, { name: `Player ${i + 1}`, joinedAt: i, squad: 'Bundae' }]),
    );
    const questions = Array.from({ length: 15 }, (_, i) => question(`question-${i}`));
    const log: QuestionRecord[] = questions.map((_, index) => ({
      index,
      correctIndex: index % 4,
      answers: Object.fromEntries(
        uids.map((uid) => [uid, { optionIndex: index % 4, elapsedMs: 4_321, firstMs: 50, wager: 100 }]),
      ),
      deltas: Object.fromEntries(uids.map((uid) => [uid, 1_000])),
    }));
    const room = finishedRoom({
      players,
      questions,
      index: 14,
      scores: Object.fromEntries(uids.map((uid) => [uid, 15_000])),
    });

    // #when
    const record = foldGameRecord(room, log, 'p1');

    // #then — the ceiling is 1 MiB; this leaves two orders of magnitude
    expect(JSON.stringify(record).length).toBeLessThan(64 * 1024);
  });
});

/**
 * The same guard `firstMs` and the answer window have. `firestore.rules` is
 * pasted into the console by hand, so the repo copy and the client drift
 * silently — and here the drift is total rather than cosmetic: `hasOnly`
 * refuses the whole document, so one key the rules have not heard of means no
 * round is ever kept, and nothing on screen says so.
 */
describe('the game record agrees with the security rules', () => {
  const RULES = readFileSync(new URL('../../firestore.rules', import.meta.url), 'utf8');
  const block = /match \/games\/\{gameId\} \{([\s\S]*?)\n {4}\}/.exec(RULES)?.[1] ?? '';

  function quotedNames(list: string | undefined): string[] {
    return [...(list ?? '').matchAll(/'([^']+)'/g)].map((match) => match[1] ?? '').sort();
  }

  test('the rules block exists', () => {
    expect(block).not.toBe('');
  });

  test('the hasOnly list is exactly the document the client writes', () => {
    const hasOnly = /hasOnly\(\[([^\]]*)\]\)/.exec(block)?.[1];
    expect(quotedNames(hasOnly)).toEqual([...GAME_DOCUMENT_KEYS, ...GAME_RECORD_OPTIONAL_KEYS].sort());
  });

  test('the link to round one is a short string when it is there at all', () => {
    expect(block).toMatch(/!\('doubleOf' in request\.resource\.data\)/);
    expect(block).toMatch(/request\.resource\.data\.doubleOf is string/);
    expect(block).toMatch(/request\.resource\.data\.doubleOf\.size\(\) <= 64/);
  });

  test('every key is required, so a half-written record is refused', () => {
    const hasAll = /hasAll\(\[([^\]]*)\]\)/.exec(block)?.[1];
    expect(quotedNames(hasAll)).toEqual([...GAME_DOCUMENT_KEYS].sort());
  });

  test('a record can never be rewritten or read back by a client', () => {
    expect(block).toMatch(/allow read: if false;/);
    expect(block).toMatch(/allow update: if false;/);
  });

  test('the headcount and question ceilings mirror the room’s own', () => {
    // The two functions are scoped to `/rooms` and cannot be called from
    // here, so the literals are repeated — and this is what stops them
    // drifting when the room's bounds move.
    const maxPlayers = /function maxPlayers\(\) \{ return (\d+); \}/.exec(RULES)?.[1];
    const maxQuestions = /function maxQuestions\(\) \{ return (\d+); \}/.exec(RULES)?.[1];
    const players = /players\.size\(\) <= (\d+)/.exec(block)?.[1];
    const questions = /questions\.size\(\) <= (\d+)/.exec(block)?.[1];
    expect([players, questions]).toEqual([maxPlayers, maxQuestions]);
  });
});

describe('kindOf', () => {
  test('a question with voices is a melody', () => {
    expect(
      kindOf({ voices: [{ type: 'triangle', from: 440, start: 0, duration: 0.3, gain: 0.7 }] }),
    ).toBe('melody');
  });

  test('a question with an image is a picture', () => {
    expect(kindOf({ image: 'abc123.jpg' })).toBe('picture');
  });

  test('a question with neither is text', () => {
    expect(kindOf({})).toBe('text');
  });

  test('an empty voices list is not a melody', () => {
    expect(kindOf({ voices: [] })).toBe('text');
  });

  test('a question with an iTunes preview is a melody', () => {
    expect(kindOf({ previewUrl: 'https://audio-ssl.itunes.apple.com/x.m4a' })).toBe('melody');
  });

  test('a question with iTunes artwork is a picture', () => {
    expect(kindOf({ artworkUrl: 'https://is1-ssl.mzstatic.com/image/thumb/x.jpg' })).toBe('picture');
  });

  test('a sleeve with a song is still a picture', () => {
    // #given a cover with a song that arrives halfway as a clue
    // #then the picture is the question, so the round is recorded as it was
    // before songs existed — and Sleeves stays comparable with its own
    // baseline in `read-games`. See docs/decisions/sleeves-song.md.
    expect(
      kindOf({
        artworkUrl: 'https://is1-ssl.mzstatic.com/image/thumb/x.jpg',
        previewUrl: 'https://audio-ssl.itunes.apple.com/x.m4a',
      }),
    ).toBe('picture');
  });
});

/**
 * Added 11 September 2026, after "a couple of very large delays on revealing the
 * answer" and nothing kept that could say which reveal, or which part of one.
 */
describe('what the reveal cost', () => {
  const TIMING: RevealTiming = { gateMs: 90, resolveMs: 260, dispatchMs: 140, attempts: 1 };

  test('rides along with the question it belongs to', () => {
    const record = foldGameRecord(
      finishedRoom(),
      WHOLE_LOG,
      'greg',
      new Map([['q1', TIMING]]),
    );

    expect(record?.questions[0]?.reveal).toEqual(TIMING);
  });

  /**
   * "This device did not reveal it" and "it revealed instantly" must not look
   * the same in the data — and Firestore refuses an `undefined` outright.
   */
  test('is absent rather than zeroed on a question this device did not reveal', () => {
    const record = foldGameRecord(
      finishedRoom(),
      WHOLE_LOG,
      'greg',
      new Map([['q1', TIMING]]),
    );

    expect(record?.questions[1]).not.toHaveProperty('reveal');
  });

  test('is absent throughout when nothing was measured, which is every older round', () => {
    const record = foldGameRecord(finishedRoom(), WHOLE_LOG, 'greg');

    for (const question of record?.questions ?? []) {
      expect(question).not.toHaveProperty('reveal');
    }
  });

  test('never rides on a skipped question, which was never revealed', () => {
    const room = finishedRoom({ skipped: ['q2'] });
    const record = foldGameRecord(room, WHOLE_LOG, 'greg', new Map([['q2', TIMING]]));

    expect(record?.questions[1]?.skipped).toBe(true);
    expect(record?.questions[1]).not.toHaveProperty('reveal');
  });

  test('is whole milliseconds, because a float here is noise the rules must carry', () => {
    const record = foldGameRecord(
      finishedRoom(),
      WHOLE_LOG,
      'greg',
      new Map([['q1', { gateMs: 89.6, resolveMs: 260.4, dispatchMs: -2, attempts: 1 }]]),
    );

    expect(record?.questions[0]?.reveal).toEqual({
      gateMs: 90,
      resolveMs: 260,
      // A clock that went backwards is floored rather than written negative.
      dispatchMs: 0,
      attempts: 1,
    });
  });
});

/*
  Share or Shaft is kept inside the players map rather than as a key of its own,
  for the reason `RevealTiming` rides inside `questions`: the rules bound the
  document only at the top level, where every key is required. A new top-level
  key would refuse every record from a bundle that predates it the moment the
  rules learned about it.
*/
describe('what the final left behind', () => {
  const standoff: Standoff = {
    finalists: ['greg', 'sam'],
    stakes: { greg: 1_900, sam: 500 },
    stage: 'revealed',
    sealed: ['greg'],
    picks: { greg: 'shaft', sam: null },
  };
  const settled = finishedRoom({ standoffEnabled: true, scores: { greg: 2_400, sam: 0 }, standoff });

  test('each finalist carries what they staked and what they picked', () => {
    const record = foldGameRecord(settled, WHOLE_LOG, 'greg');
    expect(record?.players).toEqual({
      greg: { name: 'Greg', squad: 'Hermes', standoff: { stake: 1_900, pick: 'shaft' } },
      sam: { name: 'Sam', standoff: { stake: 500, pick: null } },
    });
  });

  test('adds no key to the document', () => {
    const record = foldGameRecord(settled, WHOLE_LOG, 'greg');
    expect(Object.keys(record ?? {}).sort()).toEqual([...GAME_RECORD_KEYS].sort());
  });

  test('a player who was not in the final carries nothing about it', () => {
    const record = foldGameRecord(
      finishedRoom({
        players: { ...PLAYERS, rach: { name: 'Rach', joinedAt: 3 } },
        scores: { greg: 2_400, sam: 0, rach: 300 },
        standoff,
      }),
      WHOLE_LOG,
      'greg',
    );
    expect(record?.players['rach']).toEqual({ name: 'Rach' });
  });

  test('a final that was never settled is not recorded as one', () => {
    const record = foldGameRecord(
      finishedRoom({ standoff: { ...standoff, stage: 'pick', picks: null } }),
      WHOLE_LOG,
      'greg',
    );
    expect(record?.players['greg']).toEqual({ name: 'Greg', squad: 'Hermes' });
  });
});
