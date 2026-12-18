import type { RightAnswers } from './rightAnswers';
import type { Loaded } from './cannon';
import type { FormFact } from './form';
import type { Steal } from './scoring';
import type { Standoff } from './standoff';
import type { PackVotes, VoteTaps } from './packVote';
import type { SurveyRef } from './survey';
import {
  DIFFICULTIES,
  type Difficulty,
  type PackId,
  type SealedQuestion,
  type Voice,
} from '../questions/types';

/**
 * Every phase a room can be in, in the order a round passes through them.
 *
 * **The security rules hold the same list** (`wellFormed()` in firestore.rules),
 * as an exact allow-list — a phase the engine writes and the rules have not
 * heard of refuses the write that enters it, and the room stops on whatever it
 * was showing. `standoff.test.ts` reads the rules and fails if the two differ.
 */
export const PHASES = ['lobby', 'question', 'reveal', 'scoreboard', 'standoff', 'finished'] as const;

export type Phase = (typeof PHASES)[number];

/** What the lobby starts on, and what a freshly created room carries. */
export const DEFAULT_DURATION_SECS = 10;

/**
 * What a room with **no** `durationSecs` is read as, which is a different
 * question from what the lobby defaults to and must not be changed to follow
 * it.
 *
 * It matches the literal in firestore.rules — `get('durationSecs', 20)` — and
 * the two have to agree exactly. A room created before the window was
 * selectable carries no field, so if this said ten while the rules said twenty,
 * that room's clients would count down to zero, auto-reveal, and be refused by
 * a vault that was not open for another ten seconds — the round stopping dead
 * on "the vault would not confirm an answer".
 */
export const LEGACY_DURATION_SECS = 20;

/** What the lobby offers. Free text would be a worse control for no more use. */
export const DURATION_CHOICES = [10, 15, 20] as const;

/**
 * What the *rules* accept, which is deliberately wider than what the lobby
 * offers. Any member can restart a question — writing the room back to a
 * non-question phase and forward again restamps `openedAt`, which was harmless
 * while the gate was a fixed twenty seconds because it could only ever push the
 * vault further away. A selectable window turns that same move into a way to
 * pull the gate closer, so the floor is what bounds it: the worst anybody can
 * do is a five-second question, with the whole room watching the timer restart.
 *
 * The ceiling is only there to keep a nonsense value out of a document every
 * client re-reads.
 */
export const MIN_DURATION_SECS = 5;
export const MAX_DURATION_SECS = 120;

export const DEFAULT_QUESTION_DURATION_MS = DEFAULT_DURATION_SECS * 1000;

export interface Player {
  name: string;
  joinedAt: number;
  /**
   * Which season record this player is playing under, when it is not simply
   * their uid.
   *
   * Written only when the two differ — which needs a claimed recovery code — so
   * an ordinary player's entry is exactly the two fields it always was. Absent
   * means "the same as the uid", which is what `playerIdFor` returns anyway.
   *
   * It lives here so the round that opens can look up everybody's season row
   * without a `claims` read per player: the room document is already re-read on
   * every transition, and a player stating its own identity is something the
   * rules can check, where reading somebody else's claim is not.
   */
  playerId?: string;
  /**
   * Which side this player's points count for **tonight** — a Lurker's pick
   * where they made one, and their own squad otherwise. See `sideFor`.
   *
   * On the room rather than read from the season record, for the reason
   * `playerId` is: the alternative is a `seasons` document read per player per
   * round, and the room document is already re-read on every transition. It is
   * also the only value that can be *right*, since a Lurker's side for the night
   * exists nowhere else — it lives in session storage on the device that chose
   * it.
   *
   * Absent for anybody who has never named a squad, which is different from an
   * empty one: `squadStandings` leaves them out rather than inventing a side.
   * Written only on the entry that creates a seat, so a rejoin never restamps
   * it — the same rule the name and `joinedAt` follow.
   */
  squad?: string;
}

/**
 * What the season already knows about the people in this room, assembled once by
 * whoever starts the round and written into the document everybody is already
 * listening to — the same shape as the reveal, where one device pays for a read
 * and the rest learn it from an update they were getting anyway.
 */
export interface FormDigest {
  /** When the titles went up, by the writer's clock. */
  at: number;
  facts: FormFact[];
  /**
   * The window the round will open with, parked here until it does.
   *
   * It cannot be written to the room's own `durationSecs` yet: `timingOk()` in
   * the security rules pins that field to its previous value on every write
   * except the one that opens a question, so setting it during the titles would
   * be refused outright. Nested inside the digest it is ordinary data the rules
   * do not inspect.
   *
   * Carried rather than kept on the quizmaster's device so the round can still
   * be started with the window that was chosen if the role changes hands while
   * the titles are up.
   */
  durationSecs: number;
}

export interface Answer {
  optionIndex: number;
  /**
   * Milliseconds between the question appearing and the tap, measured on the
   * answering player's own device. Storing elapsed time rather than an absolute
   * timestamp means mismatched laptop clocks cannot distort speed scores.
   */
  elapsedMs: number;
  /**
   * When this player *first* touched a lectern on this question, in the same
   * units and from the same clock as {@link elapsedMs}.
   *
   * **Present only once an answer has been changed.** While a pick stands
   * unaltered the first touch and the last are the same moment, so writing it
   * would be writing `elapsedMs` twice — and leaving it off keeps the first
   * write of every answer byte-identical to every round before this existed,
   * which is the argument {@link wager} makes for the same reason.
   *
   * Read it through `firstTouchOf`, never directly, so absent reads as "the
   * pick that stands is the only one there ever was".
   *
   * It is deliberately **not** scored. Rank still comes from `elapsedMs` alone
   * — see docs/decisions/answer-spam.md for why exposing a snap guess is the
   * job here and penalising one is not.
   */
  firstMs?: number;
  /**
   * The share of their own points the player put on this question, 0-100.
   *
   * Rides the answer document rather than a write of its own, which is why the
   * whole feature costs no extra reads and no extra writes. Optional because
   * every round before this one has answers without it, and because most
   * questions are not played for stakes — see {@link isWagerQuestion}.
   */
  wager?: number;
  /**
   * Server arrival of this write, milliseconds since epoch.
   *
   * Written as `serverTimestamp()` and converted at the Firestore boundary, so
   * the engine never sees a FieldValue. Optional: every round before 21
   * September 2026 has answers without it, and a client that ran ahead of the
   * rules paste must still score. Rank still reads {@link elapsedMs}; this is
   * the instrument that says whether that number was honest.
   */
  at?: number;
}

/**
 * A question with its answer order already fixed. Options are shuffled once,
 * when the quizmaster loads a pack, and stored in the room — so every device
 * renders the same four tiles in the same order and "option 2" means one thing.
 */
export interface QuizQuestion {
  id: string;
  prompt: string;
  options: string[];
  /**
   * Null until the question is revealed.
   *
   * Nobody's device knows this while the clock is running — not even the
   * quizmaster's. The packs ship without answers, and the answer is fetched
   * from the vault at reveal by a write the security rules refuse until the
   * room's answer window is up. See docs/decisions/answer-window.md.
   */
  correctIndex: number | null;
  category: string;
  difficulty: Difficulty;
  voices?: Voice[];
  image?: string;
  /** The still's pixel size, so its box is reserved before it downloads. */
  imageWidth?: number;
  imageHeight?: number;
  credit?: string;
  jigsaw?: boolean;
  previewUrl?: string;
  storeUrl?: string;
  trackId?: number;
  previewStart?: number;
  /** Seconds to play before stopping, from `previewStart`. See `types.ts`. */
  previewSeconds?: number;
  artworkUrl?: string;
  posterCrop?: boolean;
  /**
   * The pack this question was dealt from, when the round mixes several.
   *
   * Absent on an ordinary round: those take hold, bonus and sound from
   * `RoomState.packId`. A random round writes it, because that room's pack id
   * stays `random` for the whole round. The published rules do not inspect
   * question keys, so this needs no paste. See docs/decisions/random-round.md.
   */
  sourcePack?: PackId;
  /**
   * Which half of a Survey Says prompt this is, and on a revealed guess, every
   * option tied for top. Absent on every other round. See `survey.ts`.
   */
  survey?: SurveyRef;
  /**
   * Beat the Chaser: the office's hit rate for a question like this one, set
   * when the round is dealt, and once revealed, Mr Fries's lectern and whether
   * the room took it. Absent unless the room plays against him. `chaser.ts`.
   */
  chaserRate?: number;
  chaser?: { pick: number; roomTook: boolean };
}

/** Round one of The Double, as it stood at half-time. */
export interface FirstHalf {
  gameId: string;
  /** Everyone who had a score at half-time, including anyone who has since left. */
  scores: Record<string, number>;
  /** Their right answers at half-time, so the final's tie-break reads the morning. */
  rightAnswers?: RightAnswers;
}

export interface RoomState {
  code: string;
  phase: Phase;
  /**
   * Keyed by uid so concurrent joins write disjoint Firestore field paths
   * instead of racing to overwrite one array.
   */
  players: Record<string, Player>;
  packId: PackId | null;
  packTitle: string | null;
  questions: QuizQuestion[];
  index: number;
  /**
   * How long each question in this round stays open, in seconds. Chosen in the
   * lobby and fixed for the round.
   *
   * Read from the room rather than a constant because the security rules read it
   * too — the vault refuses to confirm an answer until the server has seen this
   * many seconds pass since the question opened, so a client that disagreed with
   * the document would either reveal into a closed gate or leave the room
   * waiting after its own timer had run out.
   */
  durationSecs: number;
  /**
   * How much of {@link durationSecs} is the lead-in, before the answers land
   * (`leadIn.ts`). Settled with it when a round starts. Zero for a Catchphrase
   * round, and for a room an old bundle opened, which never writes it. Read it
   * through `leadInMs`. No rules change: `wellFormed()` does not `hasOnly` the
   * room's keys.
   */
  leadInSecs: number;
  /** When the current question opened, for speed scoring. Null outside 'question'. */
  questionOpenedAt: number | null;
  /** Answers to the current question only, keyed by player uid. */
  answers: Record<string, Answer>;
  /** Cumulative score per player uid. */
  scores: Record<string, number>;
  /** Points gained on the most recent question, for the reveal animation. */
  lastDeltas: Record<string, number>;
  /**
   * The transfer the most recent question carried, or null for a question that
   * carried none.
   *
   * A sibling of `lastDeltas` and here for the same reason: the reveal has to be
   * able to *say* what happened, and a net delta cannot be read back into "Rach
   * took 500 off Greg". Without it a leader who never answered sees "You didn't
   * answer · −500" and nothing about why, which is the wager's fifth trap —
   * the biggest swing on the screen being the one it stays quiet about.
   *
   * Recomputing it on the screen is not an option: `stealFor` needs the scores
   * as they stood *going into* the question, and by the reveal they have moved.
   */
  lastSteal: Steal | null;
  /** Ids of questions the quizmaster threw out, so they never score. */
  skipped: string[];
  /**
   * Minted fresh every time a round starts. The season table records which game
   * it last counted for a player, so a reload on the final screen — or a second
   * client for the same uid — cannot bank the same result twice. Null until the
   * first round begins.
   */
  gameId: string | null;
  /** The opening titles, or null when a round is not being introduced. */
  form: FormDigest | null;
  /**
   * Whether the last question of this round is played for stakes.
   *
   * Chosen in the lobby and fixed for the round, exactly as the window is —
   * because the honest objection to a wager is that a good round can be lost on
   * one question, and the answer to that is that the room agreed to it first.
   *
   * On the room document rather than each player's own, and it needs no ruleset
   * paste: `wellFormed()` bounds the fields it names and does not `hasOnly` the
   * document's keys, which is the same reason `expiresAt` needed none.
   */
  wagerEnabled: boolean;
  /**
   * Whether the fastest correct answer takes a share off whoever is leading.
   *
   * Chosen in the lobby and fixed for the round, exactly as the wager and the
   * window are. On the room document and needing no ruleset paste, for the
   * reason above: `wellFormed()` bounds the fields it names and does not
   * `hasOnly` the document's keys.
   *
   * Unlike the wager this runs on **every** question rather than the last, and
   * it can be played alongside one — they are independent. A stake doubles your
   * own points; a steal moves somebody else's.
   */
  stealEnabled: boolean;
  /**
   * Whether the picture pack is shown as a 3×3 that settles on the clock.
   *
   * Same questions, same files — not a second pack. Off by default. Needs no
   * ruleset paste: `wellFormed()` does not `hasOnly` the room's keys.
   */
  jigsawEnabled: boolean;
  /**
   * Whether the round ends on Share or Shaft: the top two playing for both
   * their scores. See `standoff.ts` and docs/decisions/share-or-shaft.md.
   *
   * Chosen in the lobby and fixed for the round, like the wager — the room
   * agreed to it before the first question. The flag needs no ruleset paste,
   * for the reason `wagerEnabled` gives; the `standoff` phase it leads to does.
   */
  standoffEnabled: boolean;
  /**
   * Whether the room plays against Mr Fries (docs/decisions/beat-the-chaser.md).
   * Chosen in the lobby, fixed for the round; a second scoreboard on top, so it
   * changes nobody's points. No rules change, for the reason `wagerEnabled` gives.
   */
  chaserEnabled: boolean;
  /**
   * The Ladder saying it filled a difficulty from another. Empty on every
   * other round, and omitted from the room document when empty so a climb
   * writes the same shape it did before. No rules change: `wellFormed()` does
   * not `hasOnly` the room's keys. See `ladderFallbackNotices`.
   */
  ladderNotices?: readonly string[];
  /**
   * Mr Fries's title card, up in the lobby before question one.
   *
   * The answering window is stamped when a question opens, so the card cannot
   * sit on that clock — the same reason the round title lives on the standings.
   * `at` is when the card went up, on the writer's clock. The host opens the
   * question three seconds later, and a reload continues that wait rather than
   * starting it again. `durationSecs` is parked on it because the rules pin the
   * room's own window until a question actually opens. Null once the question
   * is open. No rules change: `wellFormed()` does not `hasOnly` the room's keys.
   */
  chaserIntro: { at: number; durationSecs: number } | null;
  /**
   * What the opening titles loaded about each player — rounds played, wins, best
   * round — kept for the round so the Commentator can say "first win" on every
   * screen alike (docs/decisions/commentator.md). Empty when the season has
   * nothing on anybody, or the read failed. No rules change: `wellFormed()` does
   * not `hasOnly` the room's keys.
   */
  history: Record<string, { played: number; wins: number; best: number }>;
  /** The final in play, or the one just played. Null in every other round. */
  standoff: Standoff | null;
  /**
   * Whether this round is part of The Double: two rounds in one room adding up
   * to one morning, with one final at the end of the second
   * (docs/decisions/morning-double.md). Chosen in the lobby for round one and
   * locked on for round two. No rules change, for the reason `wagerEnabled`
   * gives.
   */
  doubleEnabled: boolean;
  /**
   * Round one of a double, kept while round two is played: null in round one
   * and in every round that is not a double. On the room rather than in
   * memory, so a reload or a new host keeps the morning. Written by the host
   * alone; members may only write `players`, `scores` and the vote.
   */
  double: FirstHalf | null;
  /**
   * The lobby vote: uid → the pack that player would like. Advisory — the
   * quizmaster still picks. See `packVote.ts` and docs/decisions/lobby-vote.md.
   *
   * Not stored on the room document. `useRoom` overlays it from
   * `lobbyVote/{code}/{voteGen}` on the Realtime Database, so a tap does not
   * wake every listener of the room. The reducer still clears it when a round
   * starts or the room resets; the write that actually clears it is a new
   * `voteGen` on that phase change.
   */
  packVotes: PackVotes;
  /**
   * uid → how many taps that player has spent on the vote in this lobby.
   * From the same Realtime Database node as `packVotes`, so a reload does not
   * hand out more. Counted up in the same write as the vote.
   */
  voteTaps: VoteTaps;
  /**
   * The pack the host has highlighted, from their own `browsing` slot.
   * A member's slot is not this.
   */
  browsing: PackId | null;
  /**
   * Who runs the room (W3). Set to the creator when the room is made; moved by
   * the host's Leave, or by a claim once the host's beat has gone quiet. Null in
   * every room made before W3, which keeps the derived quizmaster — read it
   * through `resolveHost`. docs/decisions/host-authority.md.
   *
   * Never written by a phase transition: `toUpdate` drops it, as it drops
   * `players`, so a dispatch folded over a stale room cannot move the chair.
   */
  hostUid: string | null;
  /**
   * Every counted pick on the question just revealed, published by the host in
   * the reveal write. Since W3 only the host can read the answers subcollection,
   * so this is how everybody else gets the reveal chips, the replay and the
   * game log. A sibling of `lastDeltas`, and cleared when they are.
   */
  lastPicks: Record<string, Answer>;
  /**
   * Right answers so far this round: the tie-break for a place in the final.
   * Written with the reveal and taken back if the question is thrown out. Empty
   * rooms omit it, as `cannon` does. See `rightAnswers.ts`.
   */
  rightAnswers: RightAnswers;
  /**
   * The Slop Cannon: which shots the quizmaster loaded into this round
   * (docs/decisions/slop-cannon.md, B3). Set by the `selectPack` that starts
   * the round and fixed for it, as `wagerEnabled` is. Empty on almost every
   * round, and then omitted from the room document, so an ordinary round
   * writes the shape it always has. The rule bounds it to ≤ 8 keys, all `true`.
   */
  cannon: Loaded;
  /**
   * Seats the quizmaster has booted this round: the room stops waiting for them
   * (docs/decisions/early-reveal.md). They stay seated and keep their points,
   * and can still answer; the early reveal simply counts them as in. Host-written,
   * cleared when a round starts, omitted from the document while empty.
   */
  benched: Record<string, true>;
  /**
   * The quizmaster's lock (PROJ-236, D22 and D39): while true, nobody new can
   * take a seat. Seated players rejoin as ever, and the reaper leaves a locked
   * room alone so nobody seated loses their seat to a dropped connection. Off
   * by default; host-written; kept across Another round; omitted from the
   * document while off. The rule is `notLockedOut` in firestore.rules.
   */
  locked: boolean;
}

/**
 * Whether the question in play is the one being played for stakes.
 *
 * The last question and no other, and only when the room agreed to it. Every
 * device answers this the same way from the room document, which is what lets
 * the reveal stay a pure function of what every client already holds.
 */
export function isWagerQuestion(state: RoomState): boolean {
  return (
    state.wagerEnabled
    && state.questions.length > 0
    && state.index === state.questions.length - 1
  );
}

/**
 * Whether the question in play carries a steal.
 *
 * Every question of a round the room opted into, which is the difference from
 * {@link isWagerQuestion} and is deliberate: the wager is a single moment at the
 * end, and this is a running pressure on whoever is in front.
 *
 * It needs no guard for the opening questions. `stealFor` takes a share of what
 * the leader holds, so on a table still level on zero it moves nothing and
 * returns null of its own accord.
 */
export function isStealQuestion(state: RoomState): boolean {
  return state.stealEnabled && state.questions.length > 0;
}

export function createRoom(code: string): RoomState {
  return {
    code,
    phase: 'lobby',
    players: {},
    packId: null,
    packTitle: null,
    questions: [],
    index: 0,
    durationSecs: DEFAULT_DURATION_SECS,
    leadInSecs: 0,
    questionOpenedAt: null,
    answers: {},
    scores: {},
    lastDeltas: {},
    lastSteal: null,
    skipped: [],
    gameId: null,
    form: null,
    wagerEnabled: false,
    stealEnabled: false,
    jigsawEnabled: false,
    standoffEnabled: false,
    chaserEnabled: false,
    /** Empty unless this round's Ladder had to fill a difficulty from another. */
    ladderNotices: [],
    chaserIntro: null,
    history: {},
    standoff: null,
    doubleEnabled: false,
    double: null,
    cannon: {},
    benched: {},
    locked: false,
    packVotes: {},
    voteTaps: {},
    browsing: null,
    hostUid: null,
    lastPicks: {},
    rightAnswers: {},
  };
}

export function currentQuestion(state: RoomState): QuizQuestion | null {
  return state.questions[state.index] ?? null;
}

/** This room's answer window in milliseconds, which is what everything measures in. */
export function questionDurationMs(state: Pick<RoomState, 'durationSecs'>): number {
  return state.durationSecs * 1000;
}

/**
 * Whether a window is one the rules will accept. Checked before a round starts
 * rather than trusted, so a value that would be refused by the server fails in
 * the lobby instead of at the first reveal, with the room already watching.
 */
export function isDurationAllowed(secs: number): boolean {
  return Number.isInteger(secs) && secs >= MIN_DURATION_SECS && secs <= MAX_DURATION_SECS;
}

/**
 * The quizmaster is derived, never stored: it is whoever has been in the room
 * longest. Deriving it means a disconnect needs no reassignment write, so
 * several clients noticing the same departure cannot race each other.
 * Ties break on uid so every client independently agrees.
 */
export function resolveQuizmaster(players: Record<string, Player>): string | null {
  let best: { uid: string; joinedAt: number } | null = null;

  for (const [uid, player] of Object.entries(players)) {
    if (best === null || player.joinedAt < best.joinedAt) {
      best = { uid, joinedAt: player.joinedAt };
    } else if (player.joinedAt === best.joinedAt && uid < best.uid) {
      best = { uid, joinedAt: player.joinedAt };
    }
  }

  return best?.uid ?? null;
}

export function isQuizmaster(state: RoomState, uid: string): boolean {
  return resolveQuizmaster(state.players) === uid;
}

/**
 * A place in the queue that is behind everyone already in the room.
 *
 * `joinedAt` decides the quizmaster, and it is a wall clock reading from the
 * joining device — so an arrival can only be trusted to be *later* than the
 * people already there if it is made to be. Two ways it is not: a laptop whose
 * clock is an hour slow, and a browser carrying a timestamp it earned somewhere
 * else. The second is not hypothetical. Room 6JA5 on 17 August 2026 has a player
 * stamped 10:40:45.823, which is the millisecond they created a *different*
 * room, abandoned it, and came here with the number still in hand.
 *
 * Neither one took the chair that night, because both readings happened to land
 * after the host's. Nothing made them: a mid-round join that resolves as
 * quizmaster takes the transport away from whoever is running the quiz and hands
 * it to a device that has just arrived, whose answer clock starts from zero — so
 * the round stops until the newcomer's own timer runs out.
 *
 * Used only for a genuinely new entry. Somebody coming back from a reap keeps
 * the place they already had, which is the whole reason that path remembers it.
 */
export function seatBehind(players: Record<string, Player>, now: number): number {
  let latest = 0;
  for (const player of Object.values(players)) {
    if (player.joinedAt > latest) latest = player.joinedAt;
  }
  return Math.max(now, latest + 1);
}

/** A random source in [0, 1). Injectable so tests can pin the shuffle. */
export type Rng = () => number;

/** Fisher–Yates. Returns a new array; the input is untouched. */
export function shuffle<T>(items: readonly T[], rng: Rng = Math.random): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const a = result[i];
    const b = result[j];
    if (a === undefined || b === undefined) continue;
    result[i] = b;
    result[j] = a;
  }
  return result;
}

/**
 * What the quizmaster asked for. `mixed` takes the pack as it comes — which is
 * what every round did before this was selectable — and `ramp` builds from
 * gentle to fiendish across the round.
 */
export type Level = Difficulty | 'mixed' | 'ramp';

/**
 * The levels the lobby offers, which is deliberately not every `Level`.
 *
 * **`easy` and `hard` were withdrawn on 2 September 2026, on a measurement.**
 * Only about 4,000 of the 14,176 published questions carry a real rating — the
 * OpenTriviaQA half is unrated and defaults to `medium` — so those two levels
 * were promising a depth the corpus does not have. `asked-probe` cross-
 * referenced against the packs put numbers on it: Best of British had served
 * **54 of its 54** easy questions and Sport **12 of its 15** hard ones, so
 * picking either was a round of near-total repeats however well the history
 * worked. `ideas-review.md` had already called them "honestly deletable".
 *
 * The `Level` type keeps them, and so does `selectQuestions` — `ramp` buckets by
 * difficulty internally, and this comes back the moment `stats/{questionId}`
 * gives the corpus a rating the office earned. Withdrawing the tiles is the
 * whole change; nothing persists a level, so no round in flight is affected.
 */
export const LEVELS = ['mixed', 'medium', 'ramp'] as const;

/** Share of a ramped round spent at each end before the middle takes the rest. */
const RAMP_EDGE_SHARE = 0.3;

const DIFFICULTY_RANK: Record<Difficulty, number> = { easy: 0, medium: 1, hard: 2 };

/**
 * How many questions of each level a ramped round of `count` aims for. The
 * middle takes whatever the two ends leave, so the three always sum to `count`.
 */
export function rampPlan(count: number): Record<Difficulty, number> {
  const wanted = Math.max(0, count);
  const easy = Math.round(wanted * RAMP_EDGE_SHARE);
  const hard = Math.round(wanted * RAMP_EDGE_SHARE);
  return { easy, hard, medium: Math.max(0, wanted - easy - hard) };
}

function joinDifficulties(levels: readonly Difficulty[]): string {
  if (levels.length <= 1) return levels[0] ?? '';
  if (levels.length === 2) return `${levels[0]} and ${levels[1]}`;
  return `${levels[0]}, ${levels[1]} and ${levels[2]}`;
}

/**
 * What The Ladder should tell the room when it could not fill a difficulty
 * from that difficulty.
 *
 * Compared with the plan for the length that was *asked for*, not the length
 * that came back. A pack smaller than the round is short at every level and
 * says nothing — nothing was swapped in. A level over its plan is the top-up
 * in {@link buildRamp}, and the levels under theirs are what it stood in for.
 * Repeating a question of the wanted difficulty does not trip this: those
 * still meet the plan.
 *
 * Empty for anything that is not a ramp. Callers pass a ramp's questions only.
 */
export function ladderFallbackNotices(
  questions: readonly Pick<QuizQuestion, 'difficulty'>[],
  requested: number,
): string[] {
  const plan = rampPlan(requested);
  const counts: Record<Difficulty, number> = { easy: 0, medium: 0, hard: 0 };
  for (const question of questions) counts[question.difficulty] += 1;

  const extra = DIFFICULTIES.filter((level) => counts[level] > plan[level]);
  const missing = DIFFICULTIES.filter((level) => counts[level] < plan[level]);
  if (extra.length === 0 || missing.length === 0) return [];

  const none = missing.filter((level) => counts[level] === 0);
  const some = missing.filter((level) => counts[level] > 0);
  const using = joinDifficulties(extra);
  const line = (lead: 'Out of' | 'Not enough', levels: readonly Difficulty[]): string =>
    `${lead} ${joinDifficulties(levels)} questions in this pack — using ${using}`;

  return [...(none.length > 0 ? [line('Out of', none)] : []), ...(some.length > 0 ? [line('Not enough', some)] : [])];
}

/**
 * Splits a pool by level. `order` decides what the front of each bucket is:
 * a shuffle for fresh questions, and for repeats the order they arrived in —
 * oldest first, from {@link partitionByAsked} — so taking from the front takes
 * what the season served longest ago.
 */
function bucketByDifficulty(
  pool: readonly SealedQuestion[],
  order: (bucket: SealedQuestion[]) => SealedQuestion[],
): Record<Difficulty, SealedQuestion[]> {
  return {
    easy: order(pool.filter((question) => question.difficulty === 'easy')),
    medium: order(pool.filter((question) => question.difficulty === 'medium')),
    hard: order(pool.filter((question) => question.difficulty === 'hard')),
  };
}

/**
 * A round that climbs. Takes the planned share of each level, then tops up from
 * whatever is left over if a level ran short — a pack with no hard questions
 * still yields a full-length round rather than a truncated one. The final sort
 * is stable, so the shuffle within each level survives it.
 *
 * **Fresh questions and repeats are two passes, not one merged pool.** Merged,
 * `bucketByDifficulty` shuffles a repeat in beside a fresh question of the same
 * level and can serve the repeat while the fresh one is still sitting there.
 * Every fresh question the pack has is used before any repeat is considered.
 *
 * The order inside a pass is the point of the second half. A level whose fresh
 * bucket has run dry is topped up from the level with the most left — it does
 * **not** reach for a repeat of its own kind while other fresh questions exist.
 * On the packs the office plays that distinction is the whole game: the thin
 * `easy` and `hard` buckets are exhausted while `medium` is a thousand deep, so
 * a per-difficulty fallback would repeat a question every single round.
 *
 * Which questions are chosen is unchanged by the notice. {@link ladderFallbackNotices}
 * reads the result afterwards and says which difficulty had to be filled from another.
 */
function buildRamp(
  fresh: readonly SealedQuestion[],
  repeats: readonly SealedQuestion[],
  count: number,
  rng: Rng,
): SealedQuestion[] {
  const plan = rampPlan(count);
  const picked: SealedQuestion[] = [];

  const passes = [
    { pool: fresh, order: (bucket: SealedQuestion[]) => shuffle(bucket, rng) },
    { pool: repeats, order: (bucket: SealedQuestion[]) => bucket },
  ];

  for (const { pool, order } of passes) {
    const buckets = bucketByDifficulty(pool, order);

    for (const level of DIFFICULTIES) {
      const held = picked.filter((question) => question.difficulty === level).length;
      // Capped by the round as well as by the plan. On the second pass the two
      // are not the same: a first pass that overfilled one level from its own
      // top-up leaves the plan asking for more than the round has room for.
      const room = Math.min(Math.max(0, plan[level] - held), count - picked.length);
      picked.push(...buckets[level].splice(0, room));
    }

    // Draw the shortfall from whichever level still has the most to give, so a
    // thin pack degrades towards its own shape instead of towards one level.
    while (picked.length < count) {
      const fullest = DIFFICULTIES.reduce((best, level) =>
        buckets[level].length > buckets[best].length ? level : best,
      );
      const next = buckets[fullest].shift();
      if (!next) break;
      picked.push(next);
    }

    if (picked.length >= count) break;
  }

  return picked.sort((a, b) => DIFFICULTY_RANK[a.difficulty] - DIFFICULTY_RANK[b.difficulty]);
}

/**
 * Splits a pool into questions this season has not seen and questions it has.
 *
 * Random selection with no memory repeats far sooner than pack sizes suggest:
 * drawing 15 from Sport's 125 every week means about two of last week's
 * questions come round again, every week. Big packs hide it — the same sum over
 * Video Games' 999 is a quarter of a question — so the fix has to be selection,
 * not more questions.
 */
function partitionByAsked(
  pool: readonly SealedQuestion[],
  asked: ReadonlySet<string>,
): { fresh: SealedQuestion[]; repeats: SealedQuestion[] } {
  const fresh: SealedQuestion[] = [];
  const repeats: SealedQuestion[] = [];

  for (const question of pool) {
    (asked.has(question.id) ? repeats : fresh).push(question);
  }

  /*
    Repeats come back oldest first. `asked` iterates newest first — `mergeAsked`
    puts each round's ids at the front and `loadAsked` keeps the array's order —
    so the further along a question sits, the longer ago it was served.

    Random repeats were fine while every pack was deep. By 26 September 2026
    Sleeves had 7 fresh of 44 and Fine Art 24 of 49, so the next round on either
    is mostly repeats, and a random one is as likely to be yesterday's question
    as last month's.
  */
  const position = new Map([...asked].map((id, index) => [id, index]));
  repeats.sort((a, b) => (position.get(b.id) ?? 0) - (position.get(a.id) ?? 0));

  return { fresh, repeats };
}

/**
 * A round that walks its categories in a fixed order: Quiz of the Year, where
 * the category is the month (`chronologicalOrder`).
 *
 * **Spread first, then order.** Each question comes from whichever category
 * has given the fewest so far, ties settled by chance, until the round is
 * full. Twenty from twelve months is every month once and eight of them twice,
 * never three times; which eight changes round to round. The round is then
 * sorted by the category's place in `order`, stably, so the shuffle within a
 * month survives.
 *
 * Fresh questions are spent before any repeat, as in every other draw: the
 * repeats are a second pass, oldest first within each category.
 *
 * `ramp` is played as `mixed`. The Ladder is not offered on these packs
 * (`availableFor`), and a climb by level would undo the calendar anyway.
 * Categories missing from `order` go after the last one, so a stray question
 * is still asked rather than dropped.
 */
export function selectChronological(
  pool: readonly SealedQuestion[],
  count: number,
  level: Level,
  rng: Rng,
  asked: ReadonlySet<string>,
  order: readonly string[],
): SealedQuestion[] {
  const wanted = Math.max(0, count);
  const eligible = level === 'mixed' || level === 'ramp' ? pool : pool.filter((q) => q.difficulty === level);
  const { fresh, repeats } = partitionByAsked(eligible, asked);
  const rank = (category: string): number => {
    const index = order.indexOf(category);
    return index === -1 ? order.length : index;
  };

  const picked: SealedQuestion[] = [];
  const taken = new Map<string, number>();
  const passes: [SealedQuestion[], (bucket: SealedQuestion[]) => SealedQuestion[]][] = [
    [fresh, (bucket) => shuffle(bucket, rng)],
    [repeats, (bucket) => bucket],
  ];
  for (const [questions, arrange] of passes) {
    const buckets = new Map<string, SealedQuestion[]>();
    for (const question of questions) {
      const bucket = buckets.get(question.category) ?? [];
      bucket.push(question);
      buckets.set(question.category, bucket);
    }
    for (const [category, bucket] of buckets) buckets.set(category, arrange(bucket));

    while (picked.length < wanted) {
      const open = [...buckets.keys()].filter((category) => (buckets.get(category)?.length ?? 0) > 0);
      if (open.length === 0) break;
      // The category with the fewest so far, across both passes; ties by chance.
      const least = Math.min(...open.map((category) => taken.get(category) ?? 0));
      const tied = open.filter((category) => (taken.get(category) ?? 0) === least);
      const category = tied[Math.min(tied.length - 1, Math.floor(rng() * tied.length))];
      const next = category === undefined ? undefined : buckets.get(category)?.shift();
      if (category === undefined || !next) break;
      picked.push(next);
      taken.set(category, (taken.get(category) ?? 0) + 1);
    }
    if (picked.length >= wanted) break;
  }

  return picked
    .map((question, index) => ({ question, index }))
    .sort((a, b) => rank(a.question.category) - rank(b.question.category) || a.index - b.index)
    .map(({ question }) => question);
}

/**
 * Chooses which questions a round is made of, in the order they will be asked.
 * Returns fewer than `count` only when the pool genuinely cannot supply them.
 *
 * `asked` is what the season has already served. Those questions go to the back
 * of the queue, oldest first, rather than being removed: a thin pack that cannot fill a round
 * from fresh questions alone still gets a full-length round, with repeats only
 * where there was no alternative. Removing them outright would mean Sport
 * quietly serving eight-question rounds by mid-season.
 */
export function selectQuestions(
  pool: readonly SealedQuestion[],
  count: number,
  level: Level = 'mixed',
  rng: Rng = Math.random,
  asked: ReadonlySet<string> = new Set(),
  order: readonly string[] | null = null,
): SealedQuestion[] {
  const wanted = Math.max(0, count);
  if (wanted === 0) return [];
  if (order !== null) return selectChronological(pool, wanted, level, rng, asked, order);

  const eligible = level === 'mixed' || level === 'ramp'
    ? pool
    : pool.filter((q) => q.difficulty === level);

  const { fresh, repeats } = partitionByAsked(eligible, asked);

  // A ramp has to be built from the whole set it will draw on, or topping up
  // afterwards would append hard questions to the end of an already-sorted
  // round and break the climb. It takes both halves and decides for itself when
  // a repeat is unavoidable — the gate used to be `fresh.length >= wanted` over
  // the *pool*, which says nothing about whether any one difficulty still has a
  // fresh question in it.
  if (level === 'ramp') return buildRamp(fresh, repeats, wanted, rng);

  const picked = shuffle(fresh, rng).slice(0, wanted);
  if (picked.length >= wanted) return picked;

  // The oldest repeats, shuffled among themselves so the order they are asked
  // in does not give away which were served longest ago.
  return [...picked, ...shuffle(repeats.slice(0, wanted - picked.length), rng)];
}

/**
 * Picks the questions for a round and freezes their answer order.
 * Returns fewer than `count` if the pool cannot fill it.
 *
 * The options are shuffled out of the pack's fixed order so that two rounds
 * drawing the same question do not put the same text on the same lectern. It
 * makes no difference to secrecy — the pack's order says nothing either — but
 * it stops the display order becoming a fingerprint anyone could learn.
 */
export function buildQuizQuestions(
  pool: readonly SealedQuestion[],
  count: number,
  level: Level = 'mixed',
  rng: Rng = Math.random,
  asked: ReadonlySet<string> = new Set(),
  order: readonly string[] | null = null,
): QuizQuestion[] {
  return selectQuestions(pool, count, level, rng, asked, order).map((question) => {
    const built: QuizQuestion = {
      id: question.id,
      prompt: question.question,
      options: question.ordered ? [...question.options] : shuffle(question.options, rng),
      correctIndex: null,
      category: question.category,
      difficulty: question.difficulty,
    };
    if (question.voices && question.voices.length > 0) built.voices = question.voices;
    if (question.image) built.image = question.image;
    if (question.imageWidth !== undefined) built.imageWidth = question.imageWidth;
    if (question.imageHeight !== undefined) built.imageHeight = question.imageHeight;
    if (question.credit) built.credit = question.credit;
    if (question.jigsaw) built.jigsaw = true;
    if (question.previewUrl) built.previewUrl = question.previewUrl;
    if (question.storeUrl) built.storeUrl = question.storeUrl;
    if (question.trackId !== undefined) built.trackId = question.trackId;
    if (question.previewStart !== undefined && question.previewStart > 0) {
      built.previewStart = question.previewStart;
    }
    if (question.previewSeconds !== undefined && question.previewSeconds > 0) {
      built.previewSeconds = question.previewSeconds;
    }
    if (question.artworkUrl) built.artworkUrl = question.artworkUrl;
    if (question.posterCrop) built.posterCrop = true;
    return built;
  });
}
