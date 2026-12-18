import { TEST_SHOT, askedOnFinal } from '../engine/cannon';
import type { ReactNode } from 'react';
import { ColdOpen } from '../components/ColdOpen';
import { LeagueBoard } from '../components/LeagueBoard';
import { RecoveryPanel } from '../components/RecoveryPanel';
import { SquadPanel } from '../components/SquadPanel';
import { WeekTable } from '../components/WeekBoard';
import type { QuestionRecord } from '../engine/awards';
import type { Standoff } from '../engine/standoff';
import { createRoom, type QuizQuestion, type RoomState } from '../engine/state';
import type { SeasonRow } from '../lib/season';
import type { PackSummary } from '../lib/usePacks';
import { UPDATES } from '../lib/updates';
import { PACK_META } from '../questions/types';
import type { StandoffView } from '../lib/useStandoff';
import { Final } from './Final';
import { Landing } from './Landing';
import { Lobby } from './Lobby';
import { RoomLock } from '../components/RoomLock';
import { QuestionScreen } from './QuestionScreen';
import { Scoreboard } from './Scoreboard';
import { ShareOrShaft } from './ShareOrShaft';
import { Updates } from './Updates';

/**
 * A design gallery of every screen with fixed data.
 *
 * `#/preview` shows them all; `#/preview/4` shows one on its own. Isolating by
 * re-render rather than by hiding siblings matters: a `display:none` ancestor
 * stops motion's entry animations, leaving anything that fades in stuck at zero
 * opacity and looking like a rendering bug.
 *
 * Exists so the studio look can be reviewed without a Firebase project, a room,
 * or four other people.
 */

const QUESTIONS: QuizQuestion[] = [
  {
    id: 'q1',
    prompt: 'Which London Underground line was the first to be built?',
    options: ['Metropolitan Line', 'Circle Line', 'Bakerloo Line', 'Northern Line'],
    correctIndex: 0,
    category: 'Geography',
    difficulty: 'medium',
  },
  {
    id: 'q2',
    prompt: 'In which British seaside town was the BBC sitcom Fawlty Towers set?',
    options: ['Torquay', 'Brighton', 'Margate', 'Weston-super-Mare'],
    correctIndex: 0,
    category: 'Entertainment: Television',
    difficulty: 'easy',
  },
];

/**
 * A melody question, so the gallery shows the one control no other kind of
 * question has. The tune is four notes written here rather than imported from
 * `melody-voices.ts`, which carries every answer in the pack and must never
 * reach a bundle — `known-limits.md` greps the build for exactly that.
 */
const MELODY_QUESTION: QuizQuestion = {
  id: 'tune-1',
  prompt: 'Name this tune.',
  options: ['Eine kleine Nachtmusik', 'Für Elise', 'Ode to Joy', 'The Blue Danube'],
  correctIndex: null,
  category: 'Melody',
  difficulty: 'easy',
  voices: [329.63, 329.63, 349.23, 392.0].map((from, index) => ({
    type: 'triangle' as const,
    from,
    start: index * 0.3,
    duration: 0.28,
    gain: 0.7,
    cutoff: 2400,
  })),
};

const TUNES_QUESTION: QuizQuestion = {
  id: 'itunes-1',
  prompt: 'Name this tune.',
  options: ['Mr. Brightside', 'Take Me Out', 'Last Nite', 'Somebody Told Me'],
  correctIndex: null,
  category: 'Name that Tune',
  difficulty: 'easy',
  previewUrl: 'https://audio-ssl.itunes.apple.com/itunes-assets/AudioPreview221/v4/b2/1a/e8/b21ae8eb-9d11-2aaf-cc48-0e8ca210c485/mzaf_18420207698003017244.plus.aac.p.m4a',
  storeUrl: 'https://music.apple.com/gb/album/1440717563?i=1440717826',
  trackId: 1440717826,
};

const FLAGS_QUESTION: QuizQuestion = {
  id: 'flag-1',
  prompt: 'Which country is this?',
  options: ['United Kingdom', 'Australia', 'New Zealand', 'France'],
  correctIndex: null,
  category: 'Flags',
  difficulty: 'easy',
  image: '40f489612f69fbc813eeed23ac802f7d0c2fea379b8fc04d311237ed41a1756a.png',
  imageWidth: 640,
  imageHeight: 320,
};

const SLEEVES_QUESTION: QuizQuestion = {
  id: 'sleeve-1',
  prompt: 'Which album is this?',
  options: ['Abbey Road', 'Let It Be', 'Sgt. Pepper’s Lonely Hearts Club Band', 'Revolver'],
  correctIndex: null,
  category: 'Sleeves',
  difficulty: 'easy',
  artworkUrl:
    'https://is1-ssl.mzstatic.com/image/thumb/Music211/v4/48/53/43/485343e3-dd6a-0034-faec-f4b6403f8108/13UMGIM63890.rgb.jpg/600x600bb.jpg',
  storeUrl: 'https://music.apple.com/gb/album/1474815798',
  trackId: 1474815798,
};

/*
  A Catchphrase puzzle's layout, not a real one. The still is borrowed from the
  screens fixture and the options are sayings the pack does not use: Greg plays
  the round and reviews this gallery. See docs/decisions/catchphrase.md.
*/
/**
 * The Price Was Right, on an invented item at invented prices — Greg plays the
 * real pack blind. The longest name in the pack's shape, so the prompt's wrap
 * is the one that matters, and the options low to high as the pack sends them.
 */
const PRICE_QUESTION: QuizQuestion = {
  id: 'price-fixture',
  prompt: 'In August 2026, an evening seat at a puppet show in the front row cost about £24.50. What did it cost in August 2016?',
  options: ['£9.50', '£12.50', '£16.00', '£21.00'],
  correctIndex: null,
  category: '10 years ago',
  difficulty: 'medium',
};

/**
 * Higher or Lower, on two invented items at an invented price — Greg plays the
 * real pack blind. The two options are each other's mirror about the shown
 * price, as the pack sends them. docs/decisions/higher-or-lower.md.
 */
const HIGHER_QUESTION: QuizQuestion = {
  id: 'higher-fixture',
  prompt: 'In August 2026, an evening seat at a puppet show cost about £24.50. Does a puppet-making kit for an adult cost more or less?',
  options: ['Higher, £40.00', 'Lower, £15.00'],
  correctIndex: null,
  category: 'Higher or Lower',
  difficulty: 'medium',
};

const CATCHPHRASE_QUESTION: QuizQuestion = {
  id: 'catchphrase-1',
  prompt: 'Say what you see',
  options: [
    'A watched pot never boils',
    'Every dog has its day',
    'Many hands make light work',
    'The early bird catches the worm',
  ],
  correctIndex: null,
  category: 'Catchphrase',
  difficulty: 'medium',
  image: '78f0a0c5bb1877d83147d18ab197d1c569775babc4f38814873f1dd1de95cbfc.jpg',
  imageWidth: 780,
  imageHeight: 439,
};

const SCREENS_QUESTION: QuizQuestion = {
  id: 'screen-1',
  prompt: 'Which film is this?',
  options: ['Jaws', 'Jurassic Park', 'Alien', 'The Meg'],
  correctIndex: null,
  category: 'Film',
  difficulty: 'easy',
  image: '78f0a0c5bb1877d83147d18ab197d1c569775babc4f38814873f1dd1de95cbfc.jpg',
  imageWidth: 780,
  imageHeight: 439,
};

/*
  Two squads and one unaligned player, which is the shape that exercises the
  squad bar properly: Priya has never named a side, so her points are her own
  and she appears in the standings but in neither squad total.
*/
const PLAYERS = {
  greg: { name: 'Greg', joinedAt: 100, squad: 'Hermes' },
  sam: { name: 'Sam', joinedAt: 200, squad: 'Bundae' },
  priya: { name: 'Priya', joinedAt: 300 },
  alex: { name: 'Alex', joinedAt: 400, squad: 'Hermes' },
};

/**
 * Seven, which is what it takes to see the chair hold more than one person:
 * three on risers, one clear of the tie, and three level at the bottom.
 *
 * The four above can only show a tie for last as one on the riser and one in
 * the chair: whoever the podium stands up stays there (`seatedLast`).
 */
const SEATED_ROOM = {
  ...PLAYERS,
  jo: { name: 'Jo', joinedAt: 500, squad: 'Bundae' },
  rach: { name: 'Rach', joinedAt: 600 },
  dev: { name: 'Dev', joinedAt: 700, squad: 'Hermes' },
};

/**
 * A full round in a full office, which is the shape the screens are actually
 * used at and the one the four-player fixtures above quietly flatter. Fifteen
 * rungs and a long prompt is what pushed the desk below the fold on the
 * quizmaster's laptop.
 */
const LONG_ROUND: QuizQuestion[] = Array.from({ length: 15 }, (_, index) => ({
  id: `long-${index}`,
  prompt:
    index === 0
      ? 'Which of these four British sitcoms, all first broadcast between 1975 and 1982, ran for the greatest number of episodes across its original run?'
      : `Placeholder question ${index + 1}`,
  options: [
    'Fawlty Towers, written by John Cleese and Connie Booth',
    'The Good Life, set in suburban Surbiton',
    'Yes Minister, and its later sequel Yes, Prime Minister',
    'To the Manor Born, starring Penelope Keith',
  ],
  correctIndex: 2,
  category: 'Entertainment: Television',
  difficulty: index > 9 ? 'hard' : index > 4 ? 'medium' : 'easy',
}));

/**
 * A made-up question shaped like the wordiest the harvested packs hold:
 * a prompt past 200 characters and options up to 80. Invented, so no vault
 * answer reaches the bundle.
 */
const WORDY: QuizQuestion[] = [
  {
    id: 'wordy',
    prompt:
      'Railway historians have long argued over which of the early lines deserves the title. Counting only routes that carried fare-paying passengers behind a steam locomotive, which of these opened first in Britain?',
    options: [
      'The Stockton and Darlington Railway.',
      'The Canterbury and Whitstable Railway, in Kent.',
      'The Liverpool and Manchester Railway, the first to run entirely on a timetable.',
      'The Swansea and Mumbles Railway, which began life as a horse-drawn tramway.',
    ],
    correctIndex: 0,
    category: 'History',
    difficulty: 'medium',
  },
];

const EIGHT = Object.fromEntries(
  ['Greg', 'Sam', 'Priya', 'Alex', 'Jo', 'Nadia', 'Tom', 'Rhian'].map((name, i) => [
    name.toLowerCase(),
    { name, joinedAt: 100 + i },
  ]),
);

const WORDY_ANSWERS: RoomState['answers'] = {
  greg: { optionIndex: 0, elapsedMs: 9_800 },
  sam: { optionIndex: 1, elapsedMs: 6_300 },
  priya: { optionIndex: 3, elapsedMs: 7_100 },
  alex: { optionIndex: 2, elapsedMs: 11_200 },
  jo: { optionIndex: 0, elapsedMs: 12_400 },
  nadia: { optionIndex: 2, elapsedMs: 8_900 },
  tom: { optionIndex: 3, elapsedMs: 13_600 },
  rhian: { optionIndex: 2, elapsedMs: 10_400 },
};

const WORDY_DELTAS: Record<string, number> = {
  greg: 1_000, sam: 0, priya: 0, alex: 0, jo: 900, nadia: 0, tom: 0, rhian: 0,
};

const CROWD = Object.fromEntries(
  ['Greg', 'Sam', 'Priya', 'Alex', 'Jo', 'Nadia', 'Tom', 'Rhian', 'Marcus', 'Bea'].map((name) => [
    name.toLowerCase(),
    { name, joinedAt: 100 },
  ]),
);

/**
 * Thirty, the most this room has been asked to hold: a one-off office game,
 * nearly three times the eleven of the biggest round ever played (`RX4P`,
 * 9 September 2026). Long names, three squads and the unaligned, so the lamps,
 * the standings and the podium are seen at the width they will actually be.
 */
const THIRTY_NAMES = [
  'Greg', 'Sam', 'Priya', 'Alex', 'Jo', 'Nadia', 'Tom', 'Rhian', 'Marcus', 'Bea',
  'Christopher', 'Anne-Marie', 'Siobhán', 'Maximilian', 'Oluwaseun', 'Kat', 'Dev',
  'Rach', 'Inès', 'Bartholomew', 'Lou', 'Yusuf', 'Gwenllian', 'Ed', 'Mei',
  'Fitzgerald', 'Zara', 'Callum', 'Hannah-Rose', 'Pip',
];
const THIRTY_SQUADS = ['Hermes', 'Bundae', 'Engineering', ''];
const thirtyUid = (index: number): string => (index === 0 ? 'greg' : `p${index}`);

const THIRTY = Object.fromEntries(
  THIRTY_NAMES.map((name, index) => {
    const squad = THIRTY_SQUADS[index % THIRTY_SQUADS.length];
    return [thirtyUid(index), { name, joinedAt: 100 + index, ...(squad ? { squad } : {}) }];
  }),
);

/** Half the room in, spread across the lecterns and the clock. */
const THIRTY_HALF_IN = Object.fromEntries(
  THIRTY_NAMES.slice(0, 15).map((_, index) => [
    thirtyUid(index * 2),
    { optionIndex: index % 4, elapsedMs: 1_200 + index * 420 },
  ]),
);

/** Twenty-eight in at the reveal, two who never answered. */
const THIRTY_ALL_IN = Object.fromEntries(
  THIRTY_NAMES.slice(0, 28).map((_, index) => [
    thirtyUid(index),
    { optionIndex: index % 3 === 0 ? 0 : (index % 4), elapsedMs: 900 + index * 310 },
  ]),
);

/**
 * What a picture round actually does at the reveal: On the box lands 83–90%,
 * so twenty-six on the right lectern, three scattered, one who never answered.
 */
const THIRTY_PILE_ON = Object.fromEntries(
  THIRTY_NAMES.slice(0, 29).map((_, index) => [
    thirtyUid(index),
    { optionIndex: index < 26 ? 0 : index - 25, elapsedMs: 1_100 + index * 230 },
  ]),
);

/**
 * Names at both caps on the chips: 24 is what the name box takes
 * (`MAX_NAME_LENGTH`), 40 is what the rules let a room hold. Wide letters on
 * purpose, and the 40 is a snap, the chip with two times in it. Bartholomew is
 * the control: eleven letters, and it must not be cut.
 */
const LONG_NAMES = {
  ...PLAYERS,
  bart: { name: 'Bartholomew', joinedAt: 500 },
  chris: { name: 'Christopher Featherstone', joinedAt: 600 },
  wolf: { name: 'Wolfgang Amadeus Montgomery-Featherstone', joinedAt: 700 },
};

const THIRTY_DELTAS = Object.fromEntries(
  Object.entries(THIRTY_ALL_IN).map(([uid, answer], index) => [
    uid,
    answer.optionIndex === 0 ? 1_000 - Math.min(index, 5) * 100 : 0,
  ]),
);

/** Descending: Greg and Sam level at the top, fourteenth and fifteenth level mid-table. */
function thirtyScore(index: number): number {
  const rung = index === 15 ? 14 : index;
  return 6_100 - Math.max(0, rung - 1) * 180;
}

const THIRTY_SCORES = Object.fromEntries(
  THIRTY_NAMES.map((_, index) => [thirtyUid(index), thirtyScore(index)]),
);

const PACKS: PackSummary[] = [
  {
    id: 'uk-leaning',
    title: 'Best of British',
    blurb: 'Questions that land better here.',
    count: 133,
    // Deliberately thin at the top: this is the fixture that shows the level
    // picker disabling a level the pack cannot fill.
    counts: { easy: 31, medium: 86, hard: 16 },
  },
  {
    id: 'general-knowledge',
    title: 'General Knowledge',
    blurb: 'A bit of everything.',
    count: 1393,
    counts: { easy: 147, medium: 99, hard: 49 },
  },
  {
    id: 'music',
    title: 'Music',
    blurb: 'Chart history and one-hit wonders.',
    count: 350,
    counts: { easy: 100, medium: 200, hard: 50 },
  },
  {
    id: 'sport',
    title: 'Sport',
    blurb: 'Pitches, tracks and podiums.',
    count: 81,
    counts: { easy: 40, medium: 41, hard: 0 },
  },
  {
    id: 'tunes',
    title: 'Name that Tune',
    blurb: 'A clip from Apple Music.',
    count: 79,
    counts: { easy: 36, medium: 28, hard: 15 },
  },
  {
    id: 'melody',
    title: 'Classical',
    blurb: 'Public-domain melodies, played by the house synth.',
    count: 70,
    counts: { easy: 38, medium: 32, hard: 0 },
  },
  {
    id: 'flags',
    title: 'Flags',
    blurb: 'Countries and the home nations.',
    count: 76,
    counts: { easy: 24, medium: 26, hard: 26 },
  },
  {
    id: 'picture',
    title: 'Fine Art',
    blurb: 'Paintings, a landmark and a photograph.',
    count: 49,
    counts: { easy: 27, medium: 22, hard: 0 },
    jigsawCount: 48,
  },
  {
    id: 'screens',
    title: 'On the box',
    blurb: 'Film and TV from a still. Untitled backdrops, no jigsaw.',
    count: 54,
    counts: { easy: 37, medium: 16, hard: 1 },
  },
  {
    id: 'random',
    title: PACK_META.random.title,
    blurb: PACK_META.random.blurb,
    // The live lobby derives this from the six source packs. The gallery only
    // needs a row the quizmaster can press.
    count: 540,
    counts: { easy: 48, medium: 156, hard: 186 },
  },
];

/**
 * Every pack the live index lists, at its published size (20 October 2026; The
 * Price is Right added 21 October), so the lobby's shelves can be judged at the
 * length the office actually sees — {@link PACKS} is ten and hides the wall. Level counts are a
 * rough third each; nothing here reads them. Survey Says joined the index on
 * 22 October.
 */
const EVERY_PACK: PackSummary[] = (
  [
    ['general-knowledge', 1500], ['geography', 1500], ['history', 1500], ['mixed-bag', 1500],
    ['music', 1500], ['science', 1500], ['sport', 776], ['tv-and-film', 1500],
    ['uk-leaning', 1500], ['video-games', 1400], ['melody', 70], ['picture', 49],
    ['flags', 76], ['tunes', 424], ['sleeves', 212], ['screens', 445],
    ['catchphrase', 233], ['blanks', 148], ['prices', 154], ['artists', 259], ['themes', 65], ['random', 294],
    ['tags', 81], ['survey', 40], ['higher', 90], ['year-2026', 180],
  ] as const
).map(([id, count]) => ({
  id,
  title: PACK_META[id].title,
  blurb: PACK_META[id].blurb,
  count,
  counts: { easy: Math.round(count / 3), medium: Math.round(count / 3), hard: Math.round(count / 3) },
}));

function mockRoom(overrides: Partial<RoomState> = {}): RoomState {
  return {
    ...createRoom('HKQ7M4'),
    players: PLAYERS,
    packId: 'uk-leaning',
    packTitle: 'Best of British',
    questions: QUESTIONS,
    scores: { greg: 2450, sam: 3100, priya: 1800, alex: 3100 },
    ...overrides,
  };
}

/**
 * Round one of The Double, for the round-two screens: Greg won it, so he tops
 * the morning on 6,450 though Sam and Alex lead the round on 3,100.
 */
const DOUBLE_FIRST: NonNullable<RoomState['double']> = {
  gameId: 'gallery-round-one',
  scores: { greg: 4_000, sam: 1_200, priya: 2_600, alex: 900 },
};

/** Two for one pack, one for another — Priya's is the one the link-joiner sees pressed. */
const LOBBY_VOTES: RoomState['packVotes'] = { sam: 'screens', alex: 'screens', priya: 'tunes' };

const CLOCK = { elapsedMs: 6_000, remainingMs: 14_000, secondsLeft: 14, expired: false };

/**
 * Share or Shaft between Sam (3,100) and Greg (2,450), for the five moments the
 * final has. A gallery fixture for the reason the stake band got one: a screen
 * that appears once a round, at the end, is never reviewed otherwise.
 */
const FINAL_SCORES = { sam: 3_100, greg: 2_450, priya: 1_800, alex: 1_200 };

function finalRoom(standoff: Partial<Standoff>, overrides: Partial<RoomState> = {}): RoomState {
  return mockRoom({
    phase: 'standoff',
    index: 1,
    gameId: 'preview-game',
    standoffEnabled: true,
    scores: FINAL_SCORES,
    standoff: {
      finalists: ['sam', 'greg'],
      stakes: { sam: 3_100, greg: 2_450 },
      stage: 'talk',
      sealed: null,
      picks: null,
      ...standoff,
    },
    ...overrides,
  });
}

function finalView(overrides: Partial<StandoffView> = {}): StandoffView {
  const secondsLeft = overrides.secondsLeft ?? 42;
  return {
    lockedIn: { sam: false, greg: false },
    myPick: null,
    secondsLeft,
    remainingMs: secondsLeft * 1000,
    pick: () => undefined,
    ...overrides,
  };
}

/**
 * A two-question game built to earn all four rosettes: Greg in on the buzzer and
 * the only one who knew it, Sam overhauling him on the last question, and Alex
 * out on his own on a wrong answer.
 */
const AWARDED_GAME: QuestionRecord[] = [
  {
    index: 0,
    correctIndex: 0,
    answers: {
      greg: { optionIndex: 0, elapsedMs: 900 },
      sam: { optionIndex: 1, elapsedMs: 2_000 },
      priya: { optionIndex: 1, elapsedMs: 2_400 },
      alex: { optionIndex: 3, elapsedMs: 3_000 },
    },
    deltas: { greg: 1_000, sam: 0, priya: 0, alex: 0 },
  },
  {
    index: 1,
    correctIndex: 0,
    answers: {
      sam: { optionIndex: 0, elapsedMs: 1_500 },
      priya: { optionIndex: 0, elapsedMs: 4_000 },
      greg: { optionIndex: 2, elapsedMs: 2_000 },
      alex: { optionIndex: 2, elapsedMs: 5_000 },
    },
    deltas: { sam: 1_000, priya: 800, greg: 0, alex: 0 },
  },
];

/**
 * A two-question game built for the review panel rather than the rosettes: the
 * first question beat all four of them, and all four had the second. Both
 * highlights need a whole room to be true of, so nothing here works with fewer.
 */
const REVIEWED_GAME: QuestionRecord[] = [
  {
    index: 0,
    correctIndex: 0,
    answers: {
      greg: { optionIndex: 1, elapsedMs: 2_000 },
      sam: { optionIndex: 2, elapsedMs: 2_400 },
      priya: { optionIndex: 3, elapsedMs: 3_000 },
      alex: { optionIndex: 1, elapsedMs: 4_000 },
    },
    deltas: { greg: 0, sam: 0, priya: 0, alex: 0 },
  },
  {
    index: 1,
    correctIndex: 0,
    answers: {
      greg: { optionIndex: 0, elapsedMs: 900 },
      sam: { optionIndex: 0, elapsedMs: 1_500 },
      priya: { optionIndex: 0, elapsedMs: 2_000 },
      alex: { optionIndex: 0, elapsedMs: 2_600 },
    },
    deltas: { greg: 1_000, sam: 900, priya: 800, alex: 700 },
  },
];

/**
 * A season board with two leagues, somebody in neither, and a row from before
 * leagues existed — which is what most of the live board still looks like.
 */
const SEASON_ROWS: SeasonRow[] = [
  // Rach leads on form (dropped two bad nights of the last six). On average
  // Joe would, which is the complaint this board exists to stop repeating.
  { playerId: 'rach', name: 'Rach', squad: 'Hermes', played: 15, wins: 4, points: 100_996,
    best: 8_400, form: 34_000, fastest: 2, comeback: 1, loneWolf: 1, contrarian: 0 },
  { playerId: 'joe', name: 'Joe', squad: 'Bundae', played: 5, wins: 2, points: 45_010,
    best: 9_200, form: 32_000, fastest: 1, comeback: 0, loneWolf: 0, contrarian: 0 },
  { playerId: 'greg', name: 'Greg', squad: 'Hermes', played: 14, wins: 4, points: 80_000,
    best: 7_400, form: 30_000, fastest: 2, comeback: 2, loneWolf: 0, contrarian: 1,
    rivals: {
      sam: { name: 'Sam', beaten: 4, lost: 1 },
      priya: { name: 'Priya', beaten: 1, lost: 3 },
    } },
  { playerId: 'sam', name: 'Sam', squad: 'Hermes', played: 12, wins: 5, points: 41_200,
    best: 8_150, form: 28_000, fastest: 3, comeback: 1, loneWolf: 2, contrarian: 0 },
  { playerId: 'priya', name: 'Priya', squad: 'Bundae', played: 11, wins: 3, points: 33_100,
    best: 6_900, form: 24_000, fastest: 1, comeback: 0, loneWolf: 1, contrarian: 0 },
  { playerId: 'alex', name: 'Alex', squad: '', played: 9, wins: 1, points: 24_050,
    best: 5_200, form: 20_000, fastest: 0, comeback: 1, loneWolf: 0, contrarian: 3 },
  { playerId: 'nadia', name: 'Nadia', squad: 'Lurkers', played: 4, wins: 0, points: 9_800,
    best: 3_100, form: 9_800, fastest: 0, comeback: 0, loneWolf: 0, contrarian: 0 },
  // Two rounds and a very good one. Ranked on form she is nowhere near the
  // line until the third night — so the fixture has to contain her, same
  // reason it did when the board ranked on average.
  { playerId: 'tom', name: 'Tom', squad: 'Engineering', played: 2, wins: 2, points: 17_600,
    best: 9_100, form: 17_600, fastest: 1, comeback: 0, loneWolf: 1, contrarian: 0 },
  { playerId: 'ines', name: 'Inès', squad: '', played: 1, wins: 0, points: 2_300,
    best: 2_300, form: 2_300, fastest: 0, comeback: 0, loneWolf: 0, contrarian: 0 },
];

const noop = (): void => undefined;

function selectedIndex(): number | null {
  const match = /^#\/preview\/(\d+)$/.exec(window.location.hash);
  const raw = match?.[1];
  return raw === undefined ? null : Number(raw);
}

export function Preview() {
  const only = selectedIndex();

  const screens: { title: string; node: ReactNode }[] = [
    {
      title: 'Landing',
      node: <Landing busy={false} error={null} onCreate={noop} onJoin={noop} onSeason={noop} onUpdates={noop} />,
    },
    {
      title: 'Lobby · quizmaster',
      node: (
        <Lobby
          room={mockRoom({ phase: 'lobby', packVotes: LOBBY_VOTES, browsing: 'flags' })}
          youUid="greg"
          isQuizmaster
          packs={PACKS}
          busy={false}
          onStart={noop}
          onLeave={noop}
        />
      ),
    },
    {
      title: 'Lobby · Slop Cannon, one shot to load',
      node: (
        <Lobby
          room={mockRoom({ phase: 'lobby' })}
          youUid="greg"
          isQuizmaster
          packs={PACKS}
          busy={false}
          shots={[TEST_SHOT]}
          onStart={noop}
          onLeave={noop}
        />
      ),
    },
    {
      title: 'Lobby · second half of The Double',
      node: (
        <Lobby
          room={mockRoom({ phase: 'lobby', doubleEnabled: true, double: DOUBLE_FIRST })}
          youUid="greg"
          isQuizmaster
          packs={PACKS}
          busy={false}
          onStart={noop}
          onLeave={noop}
        />
      ),
    },
    {
      title: 'Lobby · link-joiner',
      node: (
        <Lobby
          room={mockRoom({ phase: 'lobby', packVotes: LOBBY_VOTES, browsing: 'flags' })}
          youUid="priya"
          isQuizmaster={false}
          packs={PACKS}
          busy={false}
          autoJoined
          onPickSquad={noop}
          onVote={noop}
          onStart={noop}
          onLeave={noop}
          onUpdates={noop}
          notice={{ unseen: true, teaser: UPDATES[0]?.lines[0] ?? '' }}
        />
      ),
    },
    {
      title: 'Question · unanswered',
      node: (
        <QuestionScreen
          room={mockRoom({ phase: 'question', questionOpenedAt: 1_000 })}
          youUid="greg"
          isQuizmaster
          clock={CLOCK}
          revealed={false}
          onAnswer={noop}
          onReveal={noop}
          onNext={noop}
          onVote={noop}
        />
      ),
    },
    {
      /*
        The lead-in (PROJ-179): the question is up, the ring is full and still,
        and the lecterns keep their places unseen. Beside the moment the answers
        land, because the two have to occupy exactly the same space.
      */
      title: 'Question · the lead-in, before the answers',
      node: (
        <QuestionScreen
          room={mockRoom({ phase: 'question', questionOpenedAt: 1_000, gameId: 'lead', durationSecs: 22, leadInSecs: 2 })}
          youUid="greg"
          isQuizmaster
          clock={{ elapsedMs: 1_200, remainingMs: 20_800, secondsLeft: 21, expired: false }}
          revealed={false}
          onAnswer={noop}
          onReveal={noop}
          onNext={noop}
          onVote={noop}
        />
      ),
    },
    {
      title: 'Question · the answers have landed',
      node: (
        <QuestionScreen
          room={mockRoom({ phase: 'question', questionOpenedAt: 1_000, gameId: 'landed', durationSecs: 22, leadInSecs: 2 })}
          youUid="greg"
          isQuizmaster
          clock={{ elapsedMs: 3_000, remainingMs: 19_000, secondsLeft: 19, expired: false }}
          revealed={false}
          onAnswer={noop}
          onReveal={noop}
          onNext={noop}
          onVote={noop}
        />
      ),
    },
    {
      /*
        The stake band, on the last question of a round played for stakes.

        Here because the gallery is what a design review actually looks at, and
        the last one found the empty quizmaster's desk only on the screens that
        had a fixture — the reveal had none, which is how it survived. A control
        that appears on one question in fifteen would never be seen otherwise.
      */
      title: 'Question · played for stakes',
      node: (
        <QuestionScreen
          room={mockRoom({
            phase: 'question',
            questionOpenedAt: 1_000,
            index: QUESTIONS.length - 1,
            wagerEnabled: true,
          })}
          youUid="greg"
          isQuizmaster={false}
          clock={CLOCK}
          revealed={false}
          onAnswer={noop}
          onReveal={noop}
          onNext={noop}
          onVote={noop}
        />
      ),
    },
    {
      /*
        The melody round's one extra control. It was missing on 8 September and
        eight people sat through eleven seconds of silence a question — see
        docs/decisions/melody-round.md — so it earns a fixture of its own.
      */
      title: 'Question · melody, hear it again',
      node: (
        <QuestionScreen
          room={mockRoom({
            phase: 'question',
            questionOpenedAt: 1_000,
            packId: 'melody',
            packTitle: 'Classical',
            questions: [MELODY_QUESTION],
            index: 0,
          })}
          youUid="priya"
          isQuizmaster={false}
          clock={CLOCK}
          revealed={false}
          onAnswer={noop}
          onReveal={noop}
          onNext={noop}
          onVote={noop}
        />
      ),
    },
    {
      title: 'Question · iTunes preview',
      node: (
        <QuestionScreen
          room={mockRoom({
            phase: 'question',
            questionOpenedAt: 1_000,
            packId: 'tunes',
            packTitle: 'Name that Tune',
            questions: [TUNES_QUESTION],
            index: 0,
          })}
          youUid="priya"
          isQuizmaster={false}
          clock={CLOCK}
          revealed={false}
          onAnswer={noop}
          onReveal={noop}
          onNext={noop}
          onVote={noop}
        />
      ),
    },
    {
      title: 'Question · flags',
      node: (
        <QuestionScreen
          room={mockRoom({
            phase: 'question',
            questionOpenedAt: 1_000,
            packId: 'flags',
            packTitle: 'Flags',
            questions: [FLAGS_QUESTION],
            index: 0,
          })}
          youUid="priya"
          isQuizmaster={false}
          clock={CLOCK}
          revealed={false}
          onAnswer={noop}
          onReveal={noop}
          onNext={noop}
          onVote={noop}
        />
      ),
    },
    {
      title: 'Question · sleeves',
      node: (
        <QuestionScreen
          room={mockRoom({
            phase: 'question',
            questionOpenedAt: 1_000,
            packId: 'sleeves',
            packTitle: 'Sleeves',
            questions: [SLEEVES_QUESTION],
            index: 0,
          })}
          youUid="priya"
          isQuizmaster={false}
          clock={CLOCK}
          revealed={false}
          onAnswer={noop}
          onReveal={noop}
          onNext={noop}
          onVote={noop}
        />
      ),
    },
    {
      title: 'Question · screens',
      node: (
        <QuestionScreen
          room={mockRoom({
            phase: 'question',
            questionOpenedAt: 1_000,
            packId: 'screens',
            packTitle: 'On the box',
            questions: [SCREENS_QUESTION],
            index: 0,
          })}
          youUid="priya"
          isQuizmaster={false}
          clock={CLOCK}
          revealed={false}
          onAnswer={noop}
          onReveal={noop}
          onNext={noop}
          onVote={noop}
        />
      ),
    },
    // The two halves of a Catchphrase question: the picture alone, then the
    // options landing at halfway. A 20s window, so `CLOCK`'s 6s is the first half.
    {
      title: 'Question · catchphrase, before halfway',
      node: (
        <QuestionScreen
          room={mockRoom({
            phase: 'question',
            questionOpenedAt: 1_000,
            durationSecs: 20,
            packId: 'catchphrase',
            packTitle: 'Catchphrase',
            questions: [CATCHPHRASE_QUESTION],
            index: 0,
          })}
          youUid="priya"
          isQuizmaster={false}
          clock={CLOCK}
          revealed={false}
          onAnswer={noop}
          onReveal={noop}
          onNext={noop}
          onVote={noop}
        />
      ),
    },
    {
      title: 'Question · catchphrase, from halfway',
      node: (
        <QuestionScreen
          room={mockRoom({
            phase: 'question',
            questionOpenedAt: 1_000,
            durationSecs: 20,
            packId: 'catchphrase',
            packTitle: 'Catchphrase',
            questions: [CATCHPHRASE_QUESTION],
            index: 0,
          })}
          youUid="priya"
          isQuizmaster={false}
          clock={{ elapsedMs: 12_000, remainingMs: 8_000, secondsLeft: 8, expired: false }}
          revealed={false}
          onAnswer={noop}
          onReveal={noop}
          onNext={noop}
          onVote={noop}
        />
      ),
    },
    {
      title: 'Question · The Price Was Right',
      node: (
        <QuestionScreen
          room={mockRoom({
            phase: 'question',
            questionOpenedAt: 1_000,
            durationSecs: 20,
            packId: 'prices',
            packTitle: 'The Price Was Right',
            questions: [PRICE_QUESTION],
            index: 0,
          })}
          youUid="priya"
          isQuizmaster={false}
          clock={{ elapsedMs: 6_000, remainingMs: 14_000, secondsLeft: 14, expired: false }}
          revealed={false}
          onAnswer={noop}
          onReveal={noop}
          onNext={noop}
          onVote={noop}
        />
      ),
    },
    // A Bonus Catchphrase, the fifth question, at `CLOCK`'s 6 s of 20: three
    // squares up, the options still to come.
    {
      title: 'Question · Bonus Catchphrase, three squares up',
      node: (
        <QuestionScreen
          room={mockRoom({
            phase: 'question',
            questionOpenedAt: 1_000,
            durationSecs: 20,
            packId: 'catchphrase',
            packTitle: 'Catchphrase',
            questions: [1, 2, 3, 4, 5].map((n) => ({ ...CATCHPHRASE_QUESTION, id: `catchphrase-${n}` })),
            index: 4,
          })}
          youUid="priya"
          isQuizmaster={false}
          clock={CLOCK}
          revealed={false}
          onAnswer={noop}
          onReveal={noop}
          onNext={noop}
          onVote={noop}
        />
      ),
    },
    {
      title: 'Question · walked in on it',
      node: (
        <QuestionScreen
          room={mockRoom({ phase: 'question', questionOpenedAt: 1_000 })}
          youUid="greg"
          isQuizmaster={false}
          clock={CLOCK}
          joinedMidQuestion
          revealed={false}
          onAnswer={noop}
          onReveal={noop}
          onNext={noop}
          onVote={noop}
        />
      ),
    },
    {
      title: 'Question · answered',
      node: (
        <QuestionScreen
          room={mockRoom({
            phase: 'question',
            questionOpenedAt: 1_000,
            answers: {
              greg: { optionIndex: 2, elapsedMs: 4_100 },
              sam: { optionIndex: 0, elapsedMs: 2_300 },
            },
          })}
          youUid="greg"
          isQuizmaster
          clock={CLOCK}
          revealed={false}
          onAnswer={noop}
          onReveal={noop}
          onNext={noop}
          onVote={noop}
        />
      ),
    },
    {
      title: 'Question · a full round, a full office',
      node: (
        <QuestionScreen
          room={mockRoom({
            phase: 'question',
            questionOpenedAt: 1_000,
            questions: LONG_ROUND,
            index: 6,
            players: CROWD,
            answers: {
              sam: { optionIndex: 0, elapsedMs: 2_300 },
              priya: { optionIndex: 2, elapsedMs: 3_100 },
              jo: { optionIndex: 2, elapsedMs: 4_800 },
              marcus: { optionIndex: 1, elapsedMs: 5_500 },
            },
          })}
          youUid="greg"
          isQuizmaster
          clock={CLOCK}
          revealed={false}
          onAnswer={noop}
          onReveal={noop}
          onNext={noop}
          onVote={noop}
        />
      ),
    },
    {
      /*
        The same question from the floor rather than the desk, which is the
        view the person running the quiz never sees. It is the screen above
        minus two things: the on-air lamp and the transport.
      */
      title: 'Question · what a player sees',
      node: (
        <QuestionScreen
          room={mockRoom({
            phase: 'question',
            questionOpenedAt: 1_000,
            questions: LONG_ROUND,
            index: 6,
            players: CROWD,
            answers: {
              sam: { optionIndex: 0, elapsedMs: 2_300 },
              priya: { optionIndex: 2, elapsedMs: 3_100 },
              jo: { optionIndex: 2, elapsedMs: 4_800 },
              marcus: { optionIndex: 1, elapsedMs: 5_500 },
            },
          })}
          youUid="nadia"
          isQuizmaster={false}
          clock={CLOCK}
          revealed={false}
          onAnswer={noop}
          onReveal={noop}
          onNext={noop}
          onVote={noop}
        />
      ),
    },
    {
      title: 'Reveal · wrong answer',
      node: (
        <QuestionScreen
          room={mockRoom({
            phase: 'reveal',
            // Spread on purpose, so the gallery shows the replay doing its job:
            // a pile-on to one lectern early, and Priya arriving alone on the
            // right answer six seconds later.
            answers: {
              sam: { optionIndex: 2, elapsedMs: 2_300 },
              greg: { optionIndex: 2, elapsedMs: 4_100 },
              alex: { optionIndex: 3, elapsedMs: 5_200 },
              priya: { optionIndex: 0, elapsedMs: 8_900 },
            },
            // Every answerer, including a zero for each of the three who got it
            // wrong. That is what `tallyQuestion` produces, and the verdict now
            // reads absence from here as "your answer never reached the room" —
            // so a fixture that names only the scorer would show the other three
            // a fault that did not happen.
            lastDeltas: { sam: 0, greg: 0, alex: 0, priya: 1_000 },
          })}
          youUid="greg"
          isQuizmaster
          clock={CLOCK}
          revealed
          onAnswer={noop}
          onReveal={noop}
          onNext={noop}
          onVote={noop}
        />
      ),
    },
    {
      /*
        Both halves of a snap guess in one screen, because they look completely
        different on the document and identical in the room.

        Sam committed at 60ms and it happened to be right — nothing on the
        answer says so except `elapsedMs` itself, which was already on the chip.
        Alex committed at 80ms, read the question, and moved at 5.2s: without
        `firstMs` that answer is indistinguishable from an honest one, and it is
        the three-quarters case the whole field exists for.

        Greg and Priya are the control. Nothing about their chips changes.
      */
      title: 'Reveal · somebody guessed at the gun',
      node: (
        <QuestionScreen
          room={mockRoom({
            phase: 'reveal',
            answers: {
              sam: { optionIndex: 0, elapsedMs: 60 },
              greg: { optionIndex: 2, elapsedMs: 4_100 },
              alex: { optionIndex: 3, elapsedMs: 5_200, firstMs: 80 },
              priya: { optionIndex: 0, elapsedMs: 8_900 },
            },
            lastDeltas: { sam: 1_000, greg: 0, alex: 0, priya: 900 },
          })}
          youUid="greg"
          isQuizmaster
          clock={CLOCK}
          revealed
          onAnswer={noop}
          onReveal={noop}
          onNext={noop}
          onVote={noop}
        />
      ),
    },
    {
      /*
        The same moment as the reveal above, from the other side of the room.
        The gallery had every other quizmaster/player pair and not this one,
        which is how the desk came to be empty here for everybody but the
        quizmaster without anyone noticing.
      */
      title: 'Reveal · what a player sees',
      node: (
        <QuestionScreen
          room={mockRoom({
            phase: 'reveal',
            answers: {
              sam: { optionIndex: 2, elapsedMs: 2_300 },
              greg: { optionIndex: 2, elapsedMs: 4_100 },
              alex: { optionIndex: 3, elapsedMs: 5_200 },
              priya: { optionIndex: 0, elapsedMs: 8_900 },
            },
            lastDeltas: { sam: 0, greg: 0, alex: 0, priya: 1_000 },
          })}
          youUid="alex"
          isQuizmaster={false}
          clock={CLOCK}
          revealed
          onAnswer={noop}
          onReveal={noop}
          onNext={noop}
          onVote={noop}
        />
      ),
    },
    {
      // Priya's fourth right in a row: the points over her lectern, and the run
      // stamped beside the verdict. Only ever seen by the one who earned it.
      title: 'Reveal · right, and on a run',
      node: (
        <QuestionScreen
          room={mockRoom({
            phase: 'reveal',
            answers: {
              sam: { optionIndex: 2, elapsedMs: 2_300 },
              greg: { optionIndex: 2, elapsedMs: 4_100 },
              alex: { optionIndex: 3, elapsedMs: 5_200 },
              priya: { optionIndex: 0, elapsedMs: 3_900 },
            },
            lastDeltas: { sam: 0, greg: 0, alex: 0, priya: 1_000 },
          })}
          youUid="priya"
          isQuizmaster={false}
          clock={CLOCK}
          revealed
          streak={4}
          onAnswer={noop}
          onReveal={noop}
          onNext={noop}
          onVote={noop}
        />
      ),
    },
    {
      /*
        Robbed. Greg was leading, never answered, and Priya got there first — so
        he is 500 down on a question he did not play, and the only thing that can
        say why is `lastSteal`.

        Here for the reason `wager.md` gives for its own stake-band fixture: a
        steal shows for exactly two people in the room, so without a fixture it
        is the one screen nobody ever reviews. It is also the case that repeats
        the wager's fifth trap — the biggest swing on screen being the one the
        screen stays quiet about.
      */
      title: 'Reveal · the leader gets robbed',
      node: (
        <QuestionScreen
          room={mockRoom({
            phase: 'reveal',
            stealEnabled: true,
            scores: { greg: 9_500, sam: 3_100, priya: 2_300, alex: 1_800 },
            answers: {
              priya: { optionIndex: 2, elapsedMs: 2_300 },
              sam: { optionIndex: 3, elapsedMs: 4_100 },
            },
            lastDeltas: { priya: 1_500, sam: 0, greg: -500 },
            lastSteal: { from: 'greg', to: 'priya', points: 500 },
          })}
          youUid="greg"
          isQuizmaster={false}
          clock={CLOCK}
          revealed
          onAnswer={noop}
          onReveal={noop}
          onNext={noop}
          onVote={noop}
        />
      ),
    },
    {
      /*
        The answer that was written inside the window and was not in the room
        when the question was scored. Greg picked the right lectern and has no
        delta, which used to render as "Correct · +0".
      */
      title: 'Reveal · answer didn’t land',
      node: (
        <QuestionScreen
          room={mockRoom({
            phase: 'reveal',
            answers: {
              sam: { optionIndex: 2, elapsedMs: 2_300 },
              priya: { optionIndex: 0, elapsedMs: 4_100 },
              greg: { optionIndex: 0, elapsedMs: 9_850 },
            },
            // The counted set. Greg's answer is only in `answers`, which is how
            // a late write sits beside the fold.
            lastPicks: {
              sam: { optionIndex: 2, elapsedMs: 2_300 },
              priya: { optionIndex: 0, elapsedMs: 4_100 },
            },
            lastDeltas: { sam: 0, priya: 1_000 },
          })}
          youUid="greg"
          isQuizmaster={false}
          clock={CLOCK}
          revealed
          onAnswer={noop}
          onReveal={noop}
          onNext={noop}
          onVote={noop}
        />
      ),
    },
    {
      title: 'Standings',
      node: (
        <Scoreboard
          room={mockRoom({ phase: 'scoreboard', lastDeltas: { sam: 1_000, greg: 0, priya: 900 } })}
          youUid="greg"
          isQuizmaster
          onNext={noop}
        />
      ),
    },
    {
      title: 'Standings · a Slop Cannon shot loaded',
      node: (
        <Scoreboard
          room={mockRoom({ phase: 'scoreboard', lastDeltas: { sam: 1_000, greg: 0, priya: 900 } })}
          shots={[TEST_SHOT]}
          youUid="greg"
          isQuizmaster
          onNext={noop}
        />
      ),
    },
    {
      title: 'Standings · second half of The Double',
      node: (
        <Scoreboard
          room={mockRoom({
            phase: 'scoreboard',
            doubleEnabled: true,
            double: DOUBLE_FIRST,
            lastDeltas: { sam: 1_000, greg: 0, priya: 900 },
          })}
          youUid="greg"
          isQuizmaster
          onNext={noop}
        />
      ),
    },
    {
      title: 'Share or Shaft · talking it over, watching',
      node: (
        <ShareOrShaft
          room={finalRoom({})}
          youUid="priya"
          isQuizmaster
          view={finalView()}
          onOpenPicks={noop}
          onNext={noop}
        />
      ),
    },
    {
      title: 'Share or Shaft · a tie for the second seat, as the one who missed out',
      node: (
        <ShareOrShaft
          room={finalRoom(
            {},
            {
              scores: { ...FINAL_SCORES, priya: FINAL_SCORES.greg },
              rightAnswers: { greg: { right: 8, ms: 39_800 }, priya: { right: 7, ms: 25_300 } },
            },
          )}
          youUid="priya"
          isQuizmaster={false}
          view={finalView()}
          onOpenPicks={noop}
          onNext={noop}
        />
      ),
    },
    {
      title: 'Share or Shaft · picking, as a finalist',
      node: (
        <ShareOrShaft
          room={finalRoom({ stage: 'pick' })}
          youUid="greg"
          isQuizmaster={false}
          view={finalView({ lockedIn: { sam: true, greg: false }, secondsLeft: 11 })}
          onOpenPicks={noop}
          onNext={noop}
        />
      ),
    },
    {
      title: 'Share or Shaft · locked in',
      node: (
        <ShareOrShaft
          room={finalRoom({ stage: 'pick' })}
          youUid="greg"
          isQuizmaster={false}
          view={finalView({ lockedIn: { sam: true, greg: true }, myPick: 'shaft', secondsLeft: 6 })}
          onOpenPicks={noop}
          onNext={noop}
        />
      ),
    },
    {
      // The wait between the whistle and the reveal: the drum roll and both
      // seats bracing. It had no fixture, so it was never looked at.
      title: 'Share or Shaft · turning them over',
      node: (
        <ShareOrShaft
          room={finalRoom({ stage: 'closed', sealed: ['sam', 'greg'] })}
          youUid="priya"
          isQuizmaster={false}
          view={finalView({ lockedIn: { sam: true, greg: true }, secondsLeft: 0 })}
          onOpenPicks={noop}
          onNext={noop}
        />
      ),
    },
    {
      title: 'Share or Shaft · shafted, told to the one who lost it',
      node: (
        <ShareOrShaft
          room={finalRoom(
            { stage: 'revealed', sealed: ['sam', 'greg'], picks: { sam: 'shaft', greg: 'share' } },
            { scores: { ...FINAL_SCORES, sam: 5_550, greg: 0 }, lastDeltas: { sam: 2_450, greg: -2_450 } },
          )}
          youUid="greg"
          isQuizmaster
          view={finalView()}
          onOpenPicks={noop}
          onNext={noop}
        />
      ),
    },
    {
      title: 'Share or Shaft · both shared, and the seats come together',
      node: (
        <ShareOrShaft
          room={finalRoom(
            { stage: 'revealed', sealed: ['sam', 'greg'], picks: { sam: 'share', greg: 'share' } },
            { scores: { ...FINAL_SCORES, sam: 2_775, greg: 2_775 }, lastDeltas: { sam: -325, greg: 325 } },
          )}
          youUid="sam"
          isQuizmaster
          view={finalView()}
          onOpenPicks={noop}
          onNext={noop}
        />
      ),
    },
    {
      title: 'Share or Shaft · both shafted, and third place wins',
      node: (
        <ShareOrShaft
          room={finalRoom(
            { stage: 'revealed', sealed: ['sam', 'greg'], picks: { sam: 'shaft', greg: 'shaft' } },
            { scores: { ...FINAL_SCORES, sam: 0, greg: 0 }, lastDeltas: { sam: -3_100, greg: -2_450 } },
          )}
          youUid="priya"
          isQuizmaster={false}
          view={finalView()}
          onOpenPicks={noop}
          onNext={noop}
        />
      ),
    },
    {
      title: 'Final · Keep or Bin: a shot and Mr Fries',
      node: (
        <Final
          banked={null}
          youPlayerId="greg"
          snapshot={null}
          room={mockRoom({ phase: 'finished', index: 1, gameId: 'gallery-cannon', chaserEnabled: true })}
          youUid="greg"
          isQuizmaster
          log={[]}
          asked={askedOnFinal({ 'test-shot': true, 'mode-chaser': true }, [TEST_SHOT])}
          onCannonVerdict={noop}
          onPlayAgain={noop}
          onLeave={noop}
          onSeason={noop}
        />
      ),
    },
    {
      title: 'Final · half-time of The Double',
      node: (
        <Final
          banked={null}
          youPlayerId="greg"
          snapshot={null}
          room={mockRoom({ phase: 'finished', index: 1, gameId: 'gallery-half', doubleEnabled: true })}
          youUid="greg"
          isQuizmaster
          log={[]}
          onPlayAgain={noop}
          onLeave={noop}
          onSeason={noop}
        />
      ),
    },
    {
      title: 'Final · The Double',
      node: (
        <Final
          banked={null}
          youPlayerId="greg"
          snapshot={null}
          room={mockRoom({
            phase: 'finished',
            index: 1,
            gameId: 'gallery-double',
            doubleEnabled: true,
            double: DOUBLE_FIRST,
          })}
          youUid="greg"
          isQuizmaster
          log={[]}
          onPlayAgain={noop}
          onLeave={noop}
          onSeason={noop}
        />
      ),
    },
    {
      title: 'Final · tie for first',
      node: (
        <Final
          banked={null}
          youPlayerId="greg"
          snapshot={null}
          room={mockRoom({ phase: 'finished', index: 1 })}
          youUid="greg"
          isQuizmaster
          log={[]}
          onPlayAgain={noop}
          onLeave={noop}
          onSeason={noop}
        />
      ),
    },
    {
      /*
        The one that proves the freeze. Alex and Sam are joint top on 3,100 and
        both have gone home, so the live room holds two players — and the podium
        still shows all four, because it reads the snapshot taken at the whistle
        rather than the room. Before this, the screen renumbered itself and put
        Greg on the middle plinth.
      */
      title: 'Final · after the winners left',
      node: (
        <Final
          banked={null}
          youPlayerId="greg"
          snapshot={{
            gameId: 'preview-game',
            players: PLAYERS,
            scores: { greg: 2450, sam: 3100, priya: 1800, alex: 3100 },
          }}
          room={mockRoom({
            phase: 'finished',
            index: 1,
            players: { greg: PLAYERS.greg, priya: PLAYERS.priya },
          })}
          youUid="greg"
          isQuizmaster
          log={[]}
          onPlayAgain={noop}
          onLeave={noop}
          onSeason={noop}
        />
      ),
    },
    {
      /*
        A three-way tie for last, and it is not a hypothetical: these are the
        finishing scores of live room XS4A — a 25-question round played for
        stakes on 4 September 2026, whose scores map holds three zeros. All
        three are members here, which is the shape the drawing has to hold;
        live, one of them had left by the time this was read back.

        Here for the reason `wager.md` gives for its own stake-band fixture: a
        shape that turns up in a minority of rounds is never reviewed unless the
        gallery has one. Until this existed the chair drew a single figure
        whatever the size of the tie, and nothing on any screen showed it.
      */
      title: 'Final · a three-way tie for last',
      node: (
        <Final
          banked={null}
          youPlayerId="greg"
          snapshot={null}
          room={mockRoom({
            phase: 'finished',
            index: 1,
            players: SEATED_ROOM,
            scores: {
              greg: 22_800,
              sam: 14_100,
              priya: 8_025,
              alex: 5_400,
              jo: 0,
              rach: 0,
              dev: 0,
            },
          })}
          youUid="greg"
          isQuizmaster
          log={[]}
          onPlayAgain={noop}
          onLeave={noop}
          onSeason={noop}
        />
      ),
    },
    {
      /*
        Room RRGM, 6 October 2026: four of six staked everything on the last
        question and lost it, so third place is one of four on nothing. That
        round ended with no chair at all; now the riser keeps its one and the
        other three sit down.
      */
      title: 'Final · a tie for last that reaches the podium',
      node: (
        <Final
          banked={null}
          youPlayerId="greg"
          snapshot={null}
          room={mockRoom({
            phase: 'finished',
            index: 1,
            players: { ...PLAYERS, jo: SEATED_ROOM.jo, rach: SEATED_ROOM.rach },
            scores: { greg: 22_000, sam: 9_200, priya: 0, alex: 0, jo: 0, rach: 0 },
          })}
          youUid="greg"
          isQuizmaster
          log={[]}
          onPlayAgain={noop}
          onLeave={noop}
          onSeason={noop}
        />
      ),
    },
    {
      /*
        XRUE, 7 October 2026, Greg: the podium should say what the header says.
        Joint places stand equally high, and everybody placed third stands —
        here three level on third, above the bottom, so five risers and a chair.
      */
      title: 'Final · a three-way tie for third',
      node: (
        <Final
          banked={null}
          youPlayerId="greg"
          snapshot={null}
          room={mockRoom({
            phase: 'finished',
            index: 1,
            players: SEATED_ROOM,
            scores: { greg: 14_000, sam: 11_200, priya: 7_400, alex: 7_400, jo: 7_400, rach: 2_100, dev: 900 },
          })}
          youUid="greg"
          isQuizmaster
          log={[]}
          onPlayAgain={noop}
          onLeave={noop}
          onSeason={noop}
        />
      ),
    },
    {
      /* Six level at the top of seven: five stand, the fifth carries "+1". */
      title: 'Final · six joint winners',
      node: (
        <Final
          banked={null}
          youPlayerId="greg"
          snapshot={null}
          room={mockRoom({
            phase: 'finished',
            index: 1,
            players: SEATED_ROOM,
            scores: { greg: 6_000, sam: 6_000, priya: 6_000, alex: 6_000, jo: 6_000, rach: 6_000, dev: 1_500 },
          })}
          youUid="greg"
          isQuizmaster
          log={[]}
          onPlayAgain={noop}
          onLeave={noop}
          onSeason={noop}
        />
      ),
    },
    {
      title: 'Final · with the awards',
      node: (
        <Final
          banked={null}
          youPlayerId="greg"
          snapshot={null}
          room={mockRoom({
            phase: 'finished',
            index: 1,
            // Matched to the log below, so the podium and the rosettes are
            // telling the same story rather than two unrelated ones.
            scores: { sam: 1_000, greg: 955, priya: 800, alex: 0 },
          })}
          youUid="greg"
          isQuizmaster
          log={AWARDED_GAME}
          onPlayAgain={noop}
          onLeave={noop}
          onSeason={noop}
        />
      ),
    },
    {
      title: 'Season · the league board',
      node: <LeagueBoard rows={SEASON_ROWS} youPlayerId="greg" />,
    },
    {
      title: 'Cold open · the opening titles',
      node: (
        <ColdOpen
          facts={[
            { id: 'champion', uids: ['greg'], wins: 4 },
            { id: 'best', uids: ['sam'], points: 8_150 },
            { id: 'rosettes', uids: ['priya', 'sam'], count: 6 },
            { id: 'newcomers', uids: ['alex'] },
          ]}
          players={PLAYERS}
          isQuizmaster
          onStart={noop}
          onBack={noop}
        />
      ),
    },
    {
      title: 'Cold open · a room with no history',
      node: (
        <ColdOpen
          facts={[{ id: 'newcomers', uids: ['greg', 'sam', 'priya'] }]}
          players={PLAYERS}
          isQuizmaster={false}
          onStart={noop}
          onBack={noop}
        />
      ),
    },
    {
      title: 'Week · the squad you played for',
      node: (
        <WeekTable
          rows={SEASON_ROWS.filter((row) => row.squad === 'Hermes')}
          squad="Hermes"
          youPlayerId="greg"
          onRefresh={noop}
        />
      ),
    },
    {
      title: 'Week · everybody who played',
      node: <WeekTable rows={SEASON_ROWS} squad="" youPlayerId="greg" onRefresh={noop} />,
    },
    {
      title: 'Squad · changing the one on your record',
      node: <SquadPanel playerId="preview" current="Hermes" onChanged={noop} />,
    },
    {
      /*
        The case the picker has to handle rather than paper over: a record from
        the free-text era, carrying a name the list no longer offers. It keeps
        its own option, so opening this panel cannot silently reassign somebody
        by rendering a value none of the options match.
      */
      title: 'Squad · a record from before the list',
      node: <SquadPanel playerId="preview" current="Engineering" onChanged={noop} />,
    },
    {
      title: 'Recovery · a code already saved',
      node: <RecoveryPanel uid="greg" onClaimed={noop} initialCode="ABCD3F7H" />,
    },
    {
      title: 'Recovery · nothing saved yet',
      node: <RecoveryPanel uid="greg" onClaimed={noop} initialCode={null} />,
    },
    {
      title: 'Final · the round in review',
      node: (
        <Final
          banked={null}
          youPlayerId="greg"
          snapshot={null}
          room={mockRoom({
            phase: 'finished',
            index: 1,
            scores: { greg: 1_000, sam: 900, priya: 800, alex: 700 },
          })}
          youUid="greg"
          isQuizmaster
          log={REVIEWED_GAME}
          onPlayAgain={noop}
          onLeave={noop}
          onSeason={noop}
        />
      ),
    },
    // ── Thirty in the room ─────────────────────────────────────────────────
    // Appended rather than placed beside their four-player twins, so every
    // `#/preview/N` index above keeps pointing where it did.
    {
      title: 'Lobby · thirty',
      node: (
        <Lobby
          room={mockRoom({ phase: 'lobby', players: THIRTY })}
          youUid="greg"
          isQuizmaster
          packs={PACKS}
          busy={false}
          onStart={noop}
          onLeave={noop}
        />
      ),
    },
    {
      title: 'Question · thirty, half in',
      node: (
        <QuestionScreen
          room={mockRoom({
            phase: 'question',
            questionOpenedAt: 1_000,
            questions: LONG_ROUND,
            index: 6,
            players: THIRTY,
            scores: THIRTY_SCORES,
            answers: THIRTY_HALF_IN,
          })}
          youUid="greg"
          isQuizmaster
          clock={CLOCK}
          revealed={false}
          onAnswer={noop}
          onReveal={noop}
          onNext={noop}
          onVote={noop}
        />
      ),
    },
    {
      title: 'Question · thirty, what a player sees',
      node: (
        <QuestionScreen
          room={mockRoom({
            phase: 'question',
            questionOpenedAt: 1_000,
            questions: LONG_ROUND,
            index: 6,
            players: THIRTY,
            scores: THIRTY_SCORES,
            answers: THIRTY_HALF_IN,
          })}
          youUid="p13"
          isQuizmaster={false}
          clock={CLOCK}
          revealed={false}
          onAnswer={noop}
          onReveal={noop}
          onNext={noop}
          onVote={noop}
        />
      ),
    },
    {
      title: 'Reveal · thirty',
      node: (
        <QuestionScreen
          room={mockRoom({
            phase: 'reveal',
            players: THIRTY,
            scores: THIRTY_SCORES,
            answers: THIRTY_ALL_IN,
            lastDeltas: THIRTY_DELTAS,
          })}
          youUid="greg"
          isQuizmaster
          clock={CLOCK}
          revealed
          onAnswer={noop}
          onReveal={noop}
          onNext={noop}
          onVote={noop}
        />
      ),
    },
    {
      title: 'Reveal · thirty, a pile-on',
      node: (
        <QuestionScreen
          room={mockRoom({
            phase: 'reveal',
            players: THIRTY,
            scores: THIRTY_SCORES,
            answers: THIRTY_PILE_ON,
            lastDeltas: Object.fromEntries(
              Object.entries(THIRTY_PILE_ON).map(([uid, answer]) => [uid, answer.optionIndex === 0 ? 600 : 0]),
            ),
          })}
          youUid="p13"
          isQuizmaster={false}
          clock={CLOCK}
          revealed
          onAnswer={noop}
          onReveal={noop}
          onNext={noop}
          onVote={noop}
        />
      ),
    },
    {
      title: 'Standings · thirty',
      node: (
        <Scoreboard
          room={mockRoom({
            phase: 'scoreboard',
            players: THIRTY,
            scores: THIRTY_SCORES,
            lastDeltas: THIRTY_DELTAS,
          })}
          youUid="p13"
          isQuizmaster
          onNext={noop}
        />
      ),
    },
    {
      title: 'Final · thirty',
      node: (
        <Final
          banked={null}
          youPlayerId="p13"
          snapshot={null}
          room={mockRoom({ phase: 'finished', index: 1, players: THIRTY, scores: THIRTY_SCORES })}
          youUid="p13"
          isQuizmaster={false}
          log={[]}
          onPlayAgain={noop}
          onLeave={noop}
          onSeason={noop}
        />
      ),
    },
    {
      // Last, so no scene the decision docs name by number moves.
      title: 'Reveal · long names',
      node: (
        <QuestionScreen
          room={mockRoom({
            phase: 'reveal',
            players: LONG_NAMES,
            answers: {
              chris: { optionIndex: 0, elapsedMs: 2_300 },
              bart: { optionIndex: 0, elapsedMs: 3_400 },
              greg: { optionIndex: 2, elapsedMs: 4_100 },
              wolf: { optionIndex: 3, elapsedMs: 5_200, firstMs: 80 },
            },
            lastDeltas: { chris: 1_000, bart: 900, greg: 0, wolf: 0 },
          })}
          youUid="chris"
          isQuizmaster={false}
          clock={CLOCK}
          revealed
          onAnswer={noop}
          onReveal={noop}
          onNext={noop}
          onVote={noop}
        />
      ),
    },
    {
      // Two picks nobody locked, stamped at the buzzer (docs/decisions/lock-in.md),
      // one on the longest name: "not locked" is twice the width of a time.
      title: 'Reveal · not locked',
      node: (
        <QuestionScreen
          room={mockRoom({
            phase: 'reveal',
            durationSecs: 10,
            players: LONG_NAMES,
            answers: {
              chris: { optionIndex: 0, elapsedMs: 2_300 },
              bart: { optionIndex: 0, elapsedMs: 10_000 },
              wolf: { optionIndex: 0, elapsedMs: 10_000 },
            },
            lastDeltas: { chris: 1_000, bart: 900, wolf: 800 },
          })}
          youUid="chris"
          isQuizmaster={false}
          clock={CLOCK}
          revealed
          onAnswer={noop}
          onReveal={noop}
          onNext={noop}
          onVote={noop}
        />
      ),
    },
    {
      title: 'Lobby · every pack, quizmaster',
      node: (
        <Lobby
          room={mockRoom({ phase: 'lobby', packVotes: LOBBY_VOTES })}
          youUid="greg"
          isQuizmaster
          packs={EVERY_PACK}
          busy={false}
          onStart={noop}
          onLeave={noop}
        />
      ),
    },
    {
      title: 'Lobby · every pack, voting',
      node: (
        <Lobby
          room={mockRoom({ phase: 'lobby', packVotes: LOBBY_VOTES, browsing: 'screens' })}
          youUid="priya"
          isQuizmaster={false}
          packs={EVERY_PACK}
          busy={false}
          onPickSquad={noop}
          onVote={noop}
          onStart={noop}
          onLeave={noop}
        />
      ),
    },
    // ── Finals on the seats ────────────────────────────────────────────────
    // Appended so every `#/preview/N` index above keeps pointing where it did.
    // 59 talk with two records, 60 a first final, 61 settled with tonight
    // added, 62 a no-pick. The records passed in are the ones coming into
    // tonight; the settled fixtures add tonight themselves.
    {
      title: 'Share or Shaft · the record on the seats',
      node: (
        <ShareOrShaft
          room={finalRoom({})}
          youUid="priya"
          isQuizmaster
          view={finalView()}
          records={{
            sam: { finals: 7, shared: 5, shafted: 2, gotShafted: 2 },
            greg: { finals: 4, shared: 2, shafted: 2, gotShafted: 1 },
          }}
          onOpenPicks={noop}
          onNext={noop}
        />
      ),
    },
    {
      title: 'Share or Shaft · a first final',
      node: (
        <ShareOrShaft
          room={finalRoom({})}
          youUid="greg"
          isQuizmaster={false}
          view={finalView()}
          records={{
            sam: { finals: 7, shared: 5, shafted: 2, gotShafted: 2 },
            greg: { finals: 0, shared: 0, shafted: 0, gotShafted: 0 },
          }}
          onOpenPicks={noop}
          onNext={noop}
        />
      ),
    },
    {
      title: 'Share or Shaft · settled, with tonight added',
      node: (
        <ShareOrShaft
          room={finalRoom(
            { stage: 'revealed', sealed: ['sam', 'greg'], picks: { sam: 'shaft', greg: 'share' } },
            { scores: { ...FINAL_SCORES, sam: 5_550, greg: 0 }, lastDeltas: { sam: 2_450, greg: -2_450 } },
          )}
          youUid="greg"
          isQuizmaster
          view={finalView()}
          settledReveal
          records={{
            sam: { finals: 7, shared: 5, shafted: 2, gotShafted: 2 },
            greg: { finals: 4, shared: 2, shafted: 2, gotShafted: 1 },
          }}
          onOpenPicks={noop}
          onNext={noop}
        />
      ),
    },
    {
      title: 'Share or Shaft · a no-pick',
      node: (
        <ShareOrShaft
          room={finalRoom(
            { stage: 'revealed', sealed: ['sam'], picks: { sam: 'shaft', greg: null } },
            { scores: { ...FINAL_SCORES, sam: 5_550, greg: 0 }, lastDeltas: { sam: 2_450, greg: -2_450 } },
          )}
          youUid="greg"
          isQuizmaster={false}
          view={finalView()}
          settledReveal
          records={{
            sam: { finals: 7, shared: 5, shafted: 2, gotShafted: 2 },
            greg: { finals: 3, shared: 2, shafted: 1, gotShafted: 0 },
          }}
          onOpenPicks={noop}
          onNext={noop}
        />
      ),
    },
    {
      title: 'Updates · what’s new',
      node: <Updates onBack={noop} />,
    },
    {
      // Appended so every `#/preview/N` index above keeps pointing where it did.
      // `today` is pinned so the sticker stays visible after Survey Says's
      // fortnight is over — the live lobby uses the real date.
      title: 'Standings · a new round',
      node: (
        <Scoreboard
          room={mockRoom({
            phase: 'scoreboard',
            packId: 'survey',
            packTitle: 'Survey Says',
            lastDeltas: { sam: 1_000, greg: 0, priya: 900 },
          })}
          youUid="greg"
          isQuizmaster
          onNext={noop}
          today="2026-10-23"
        />
      ),
    },
    // Appended so every `#/preview/N` index above keeps pointing where it did.
    // Higher or Lower, open and then revealed: two lecterns, not four.
    ...([false, true] as const).map((revealed) => ({
      title: revealed ? 'Question · Higher or Lower, revealed' : 'Question · Higher or Lower',
      node: (
        <QuestionScreen
          room={mockRoom({
            phase: 'question',
            questionOpenedAt: 1_000,
            durationSecs: 10,
            packId: 'higher',
            packTitle: 'Higher or Lower',
            questions: [revealed ? { ...HIGHER_QUESTION, correctIndex: 0 } : HIGHER_QUESTION],
            index: 0,
          })}
          youUid="priya"
          isQuizmaster={false}
          clock={
            revealed
              ? { elapsedMs: 10_000, remainingMs: 0, secondsLeft: 0, expired: true }
              : { elapsedMs: 3_000, remainingMs: 7_000, secondsLeft: 7, expired: false }
          }
          revealed={revealed}
          onAnswer={noop}
          onReveal={noop}
          onNext={noop}
          onVote={noop}
        />
      ),
    })),
    {
      // Appended so every `#/preview/N` index above keeps pointing where it did.
      title: 'Standings · answer didn’t land',
      node: (
        <Scoreboard
          room={mockRoom({
            phase: 'scoreboard',
            answers: {
              sam: { optionIndex: 2, elapsedMs: 2_300 },
              priya: { optionIndex: 0, elapsedMs: 4_100 },
              greg: { optionIndex: 0, elapsedMs: 9_850 },
            },
            lastPicks: {
              sam: { optionIndex: 2, elapsedMs: 2_300 },
              priya: { optionIndex: 0, elapsedMs: 4_100 },
            },
            lastDeltas: { sam: 0, priya: 1_000 },
          })}
          youUid="greg"
          isQuizmaster={false}
          onNext={noop}
        />
      ),
    },
    // ── The house round ────────────────────────────────────────────────────
    // Appended so every `#/preview/N` index above keeps pointing where it did.
    {
      title: 'Lobby · how this device ran its last round',
      node: (
        <Lobby
          room={mockRoom({ phase: 'lobby', packVotes: LOBBY_VOTES })}
          youUid="greg"
          isQuizmaster
          packs={EVERY_PACK}
          busy={false}
          remembered={{ count: 15, level: 'ramp', durationSecs: 15, ending: 'standoff', steal: false, chaser: false }}
          onStart={noop}
          onLeave={noop}
        />
      ),
    },
    {
      title: 'Lobby · second half of The Double, everything on',
      node: (
        <Lobby
          room={mockRoom({
            phase: 'lobby',
            durationSecs: 20,
            wagerEnabled: true,
            stealEnabled: true,
            chaserEnabled: true,
            doubleEnabled: true,
            double: DOUBLE_FIRST,
          })}
          youUid="greg"
          isQuizmaster
          packs={EVERY_PACK}
          busy={false}
          played
          remembered={{ count: 25, level: 'mixed', durationSecs: 10, ending: 'top', steal: false, chaser: false }}
          shots={[TEST_SHOT]}
          onStart={noop}
          onLeave={noop}
        />
      ),
    },
    {
      // Appended, so no scene the decision docs name by number moves. The shape
      // of Science C4H5 question 4 (15 Dec 2026): a 207-character prompt and
      // options up to 80, where the lecterns ran below the fold.
      title: 'Question · a long question, long answers',
      node: (
        <QuestionScreen
          room={mockRoom({
            phase: 'question',
            questionOpenedAt: 1_000,
            durationSecs: 15,
            questions: WORDY,
            players: EIGHT,
            answers: {
              sam: { optionIndex: 1, elapsedMs: 6_300 },
              priya: { optionIndex: 3, elapsedMs: 7_100 },
            },
          })}
          youUid="nadia"
          isQuizmaster={false}
          clock={CLOCK}
          revealed={false}
          onAnswer={noop}
          onReveal={noop}
          onNext={noop}
          onVote={noop}
        />
      ),
    },
    {
      // The same question revealed: the long answers must not push the room's
      // picks off the screen.
      title: 'Reveal · long answers',
      node: (
        <QuestionScreen
          room={mockRoom({
            phase: 'reveal',
            durationSecs: 15,
            questions: WORDY,
            players: EIGHT,
            answers: WORDY_ANSWERS,
            lastDeltas: WORDY_DELTAS,
          })}
          youUid="nadia"
          isQuizmaster={false}
          clock={CLOCK}
          revealed
          onAnswer={noop}
          onReveal={noop}
          onNext={noop}
          onVote={noop}
        />
      ),
    },
    {
      // A picture puts the four lecterns in one narrow column on its right,
      // which is where the room's picks squeezed the options hardest (Greg,
      // 15 Dec 2026). The fixture's invented sayings, a full office.
      title: 'Reveal · a picture, eight picks',
      node: (
        <QuestionScreen
          room={mockRoom({
            phase: 'reveal',
            durationSecs: 15,
            packId: 'catchphrase',
            packTitle: 'Catchphrase',
            questions: [{ ...CATCHPHRASE_QUESTION, correctIndex: 3 }],
            players: EIGHT,
            answers: WORDY_ANSWERS,
            lastDeltas: { greg: 0, sam: 0, priya: 1_000, alex: 0, jo: 0, nadia: 0, tom: 800, rhian: 0 },
          })}
          youUid="nadia"
          isQuizmaster={false}
          clock={CLOCK}
          revealed
          onAnswer={noop}
          onReveal={noop}
          onNext={noop}
          onVote={noop}
        />
      ),
    },
    {
      // The quizmaster's boot (15 Dec 2026): Bea and Rhian are still out, Tom
      // has been booted, and the first tap on Rhian is asking.
      title: 'Question · the quizmaster boots a silent seat',
      node: (
        <QuestionScreen
          room={mockRoom({
            phase: 'question',
            questionOpenedAt: 1_000,
            durationSecs: 15,
            players: EIGHT,
            answers: {
              greg: { optionIndex: 0, elapsedMs: 2_100 },
              sam: { optionIndex: 1, elapsedMs: 3_300 },
              priya: { optionIndex: 3, elapsedMs: 4_000 },
              alex: { optionIndex: 2, elapsedMs: 4_400 },
              jo: { optionIndex: 0, elapsedMs: 5_200 },
            },
            benched: { tom: true },
          })}
          youUid="greg"
          isQuizmaster
          clock={CLOCK}
          revealed={false}
          onAnswer={noop}
          onReveal={noop}
          onNext={noop}
          onVote={noop}
          onBoot={noop}
        />
      ),
    },
    // Appended so every `#/preview/N` index above keeps pointing where it did.
    // The quizmaster's lock above a locked lobby, and the six-character code in
    // two groups (PROJ-236, PROJ-235).
    {
      title: 'Lobby · quizmaster, room locked',
      node: (
        <>
          <RoomLock locked onChange={noop} />
          <Lobby
            room={mockRoom({ phase: 'lobby', locked: true })}
            youUid="greg"
            isQuizmaster
            packs={PACKS}
            busy={false}
            onStart={noop}
            onLeave={noop}
          />
        </>
      ),
    },
  ];

  const shown = only === null ? screens : screens.filter((_, index) => index === only);

  return (
    <>
      {shown.map(({ title, node }) => (
        <section
          key={title}
          style={{
            borderTop: '1px solid var(--edge)',
            paddingTop: '2rem',
            marginTop: '2rem',
            display: 'flex',
            flexDirection: 'column',
            gap: 'clamp(1rem, 3vh, 2rem)',
          }}
        >
          <p className="eyebrow" style={{ color: 'var(--ink-dim)' }}>
            {title}
          </p>
          {node}
        </section>
      ))}
    </>
  );
}
