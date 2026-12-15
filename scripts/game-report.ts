import { TOO_FAST_TO_READ_MS, firstTouchOf } from '../src/engine/answers';
import type {
  GameRecord,
  QuestionKind,
  RecordedAnswer,
  RecordedPlayer,
  RecordedQuestion,
  RecordedStandoff,
  RevealTiming,
} from '../src/engine/gameRecord';
import { isStandoffPick } from '../src/engine/standoff';
import { DIFFICULTIES, PACK_IDS, type Difficulty, type PackId } from '../src/questions/types';

/**
 * The arithmetic behind `npm run read-games`, kept pure so `npm test` covers
 * it offline. `read-games.ts` only fetches documents and prints what this says.
 *
 * Two denominators, and the difference matters when reading a melody round:
 *
 * - **Seats** — everybody in the record. A hit rate over seats treats a player
 *   who did not answer as a miss, which is what the room experienced: on
 *   `DTK8` two of eight never scored, and a rate over answers alone would have
 *   hidden them. This is the number `melody-round.md` reasoned with.
 * - **Answers** — only the people who pressed something. Shown beside it, so a
 *   question nobody attempted reads as nobody attempted it rather than as
 *   everybody getting it wrong.
 */

export const KINDS = ['text', 'melody', 'picture'] as const satisfies readonly QuestionKind[];

export interface QuestionSummary {
  index: number;
  id: string;
  kind: QuestionKind;
  difficulty: Difficulty;
  skipped: boolean;
  seats: number;
  answered: number;
  correct: number;
  /** Correct over seats, 0–1. Null for a skipped question. */
  hitRate: number | null;
  /** Over every answer given, right or wrong. Null when nobody answered. */
  medianElapsedMs: number | null;
  /** Answers whose first touch was under `TOO_FAST_TO_READ_MS`. */
  snaps: number;
  /**
   * What the reveal cost on the quizmaster's device, when the record carries it.
   * Null on every round played before 11 September 2026, and on a skipped
   * question. See `RevealTiming` in `src/engine/gameRecord.ts`.
   */
  reveal: RevealTiming | null;
}

export interface GameSummary {
  gameId: string;
  roomCode: string;
  packId: PackId;
  packTitle: string;
  finishedAt: Date | null;
  durationSecs: number;
  flags: string[];
  seats: number;
  questionCount: number;
  skipped: number;
  questions: QuestionSummary[];
  /** Over the questions that were not skipped, correct over seats. */
  hitRate: number | null;
  medianElapsedMs: number | null;
  snaps: number;
  /**
   * The Share or Shaft final in one line — who, what they picked, what they put
   * in — or null for a round that did not end on one.
   */
  final: string | null;
}

export interface KindTally {
  /** Rounds that asked at least one question of this kind. */
  games: number;
  questions: number;
  seats: number;
  answered: number;
  correct: number;
  hitRate: number | null;
  medianElapsedMs: number | null;
  snaps: number;
}

export function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  const upper = sorted[mid];
  const lower = sorted[mid - 1];
  if (upper === undefined) return null;
  return sorted.length % 2 === 1 || lower === undefined ? upper : (lower + upper) / 2;
}

function rate(correct: number, over: number): number | null {
  return over === 0 ? null : correct / over;
}

function elapsedOf(question: RecordedQuestion): number[] {
  return Object.values(question.answers).map((answer) => answer.elapsedMs);
}

export function summariseQuestion(question: RecordedQuestion, seats: number): QuestionSummary {
  const answers = Object.values(question.answers);
  const correct = question.correctIndex === null
    ? 0
    : answers.filter((answer) => answer.optionIndex === question.correctIndex).length;

  return {
    index: question.index,
    id: question.id,
    kind: question.kind,
    difficulty: question.difficulty,
    skipped: question.skipped,
    seats,
    answered: answers.length,
    correct,
    hitRate: question.skipped ? null : rate(correct, seats),
    medianElapsedMs: median(elapsedOf(question)),
    snaps: answers.filter((answer) => firstTouchOf(answer) < TOO_FAST_TO_READ_MS).length,
    reveal: question.reveal ?? null,
  };
}

export function summariseGame(
  gameId: string,
  record: GameRecord,
  finishedAt: Date | null,
): GameSummary {
  const seats = Object.keys(record.players).length;
  const questions = record.questions.map((question) => summariseQuestion(question, seats));
  const played = record.questions.filter((question) => !question.skipped);

  const flags: string[] = [];
  if (record.wagerEnabled) flags.push('wager');
  if (record.stealEnabled) flags.push('steal');
  if (record.jigsawEnabled) flags.push('jigsaw');
  if (record.doubleEnabled) flags.push(record.doubleOf ? 'double, round two' : 'double');
  if (record.chaserEnabled) flags.push(chaserFlag(record.questions));

  const final = finalLine(record);
  if (final !== null) flags.push('final');

  return {
    gameId,
    roomCode: record.roomCode,
    packId: record.packId,
    packTitle: record.packTitle,
    finishedAt,
    durationSecs: record.durationSecs,
    flags,
    seats,
    questionCount: record.questions.length,
    skipped: record.questions.length - played.length,
    questions,
    hitRate: rate(
      questions.filter((question) => !question.skipped).reduce((sum, question) => sum + question.correct, 0),
      played.length * seats,
    ),
    medianElapsedMs: median(played.flatMap(elapsedOf)),
    snaps: questions.reduce((sum, question) => sum + question.snaps, 0),
    final,
  };
}

/**
 * `The office 7 – 5 Mr Fries`: the second scoreboard of a round against him, from
 * the picks the record kept (PROJ-237). Counted as `chaserScore` counts it,
 * over questions with an answer.
 */
export function chaserFlag(questions: readonly RecordedQuestion[]): string {
  let room = 0;
  let fries = 0;
  for (const question of questions) {
    if (!question.chaser || question.correctIndex === null) continue;
    if (question.chaser.roomTook) room += 1;
    if (question.chaser.pick === question.correctIndex) fries += 1;
  }
  return `The office ${String(room)} – ${String(fries)} Mr Fries`;
}

/** `Alex shaft (26,700) v Bea share (22,600)`, highest stake first. */
function finalLine(record: GameRecord): string | null {
  const finalists = Object.values(record.players)
    .flatMap((player) => (player.standoff ? [{ name: player.name, ...player.standoff }] : []))
    .sort((a, b) => b.stake - a.stake);
  if (finalists.length === 0) return null;
  return finalists
    .map(({ name, pick, stake }) => `${name} ${pick ?? 'no pick'} (${stake.toLocaleString('en-GB')})`)
    .join(' v ');
}

/**
 * How many finals each player reached across the rounds read, most first.
 *
 * The one number "switch if it goes stale" needs. Greg's call on 24 September
 * 2026 was the top two for now and the leader picking their opponent if the
 * same faces keep turning up — and the round before it, one player would have
 * been in twelve of seventeen. This is where that shows, rather than being
 * remembered.
 */
export function tallyFinalists(records: GameRecord[]): Array<{ name: string; finals: number }> {
  const counts = new Map<string, number>();
  for (const record of records) {
    for (const player of Object.values(record.players)) {
      if (player.standoff) counts.set(player.name, (counts.get(player.name) ?? 0) + 1);
    }
  }
  return [...counts]
    .map(([name, finals]) => ({ name, finals }))
    .sort((a, b) => b.finals - a.finals || a.name.localeCompare(b.name));
}

/**
 * The melody diagnosis at a glance: how each kind of question plays, across
 * every round read. Skipped questions are left out, since nobody was scored
 * on them.
 */
export function tallyByKind(records: GameRecord[]): Record<QuestionKind, KindTally> {
  const tallies = {} as Record<QuestionKind, KindTally>;

  for (const kind of KINDS) {
    const asked = records.flatMap((record) =>
      record.questions
        .filter((question) => question.kind === kind && !question.skipped)
        .map((question) => ({ question, seats: Object.keys(record.players).length })),
    );
    const summaries = asked.map(({ question, seats }) => summariseQuestion(question, seats));
    const seats = summaries.reduce((sum, summary) => sum + summary.seats, 0);
    const correct = summaries.reduce((sum, summary) => sum + summary.correct, 0);

    tallies[kind] = {
      games: records.filter((record) =>
        record.questions.some((question) => question.kind === kind && !question.skipped),
      ).length,
      questions: summaries.length,
      seats,
      answered: summaries.reduce((sum, summary) => sum + summary.answered, 0),
      correct,
      hitRate: rate(correct, seats),
      medianElapsedMs: median(asked.flatMap(({ question }) => elapsedOf(question))),
      snaps: summaries.reduce((sum, summary) => sum + summary.snaps, 0),
    };
  }

  return tallies;
}

// ── Reading a document back ──────────────────────────────────────────────────
//
// What is in the collection is whatever a client wrote, bounded by the rules
// only at the top level. Parsed field by field on the way out, as `useGameLog`
// parses session storage, so one malformed document is reported and skipped
// rather than taking the whole report down.

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isKind(value: unknown): value is QuestionKind {
  return typeof value === 'string' && (KINDS as readonly string[]).includes(value);
}

function isDifficulty(value: unknown): value is Difficulty {
  return typeof value === 'string' && (DIFFICULTIES as readonly string[]).includes(value);
}

function isPackId(value: unknown): value is PackId {
  return typeof value === 'string' && (PACK_IDS as readonly string[]).includes(value);
}

function parseAnswer(value: unknown): RecordedAnswer | null {
  if (!isObject(value)) return null;
  const { optionIndex, elapsedMs, firstMs, wager, at } = value;
  if (typeof optionIndex !== 'number' || typeof elapsedMs !== 'number') return null;
  return {
    optionIndex,
    elapsedMs,
    ...(typeof firstMs === 'number' ? { firstMs } : {}),
    ...(typeof wager === 'number' ? { wager } : {}),
    ...(typeof at === 'number' ? { at } : {}),
  };
}

function parseNumbers(value: unknown): Record<string, number> | null {
  if (!isObject(value)) return null;
  const numbers: Record<string, number> = {};
  for (const [key, entry] of Object.entries(value)) {
    if (typeof entry !== 'number') return null;
    numbers[key] = entry;
  }
  return numbers;
}

/**
 * The reveal timing, when the record carries one.
 *
 * Absent on every round played before 11 September 2026, which is why a missing
 * one is `null` rather than a parse failure — refusing to read three good rounds
 * because they predate a field would be a worse bug than the one this measures.
 * Present-but-wrong is still refused: a partial timing would be printed as if it
 * were measured.
 */
function parseReveal(value: unknown): RevealTiming | null {
  if (!isObject(value)) return null;
  const { gateMs, resolveMs, dispatchMs, attempts } = value;
  if (
    typeof gateMs !== 'number'
    || typeof resolveMs !== 'number'
    || typeof dispatchMs !== 'number'
    || typeof attempts !== 'number'
  ) {
    return null;
  }
  return { gateMs, resolveMs, dispatchMs, attempts };
}

function parseQuestion(value: unknown): RecordedQuestion | null {
  if (!isObject(value)) return null;
  const { id, index, category, difficulty, kind, correctIndex, skipped, answers, deltas, reveal } =
    value;
  if (typeof id !== 'string' || typeof index !== 'number' || typeof category !== 'string') return null;
  if (!isDifficulty(difficulty) || !isKind(kind) || typeof skipped !== 'boolean') return null;
  if (correctIndex !== null && typeof correctIndex !== 'number') return null;
  if (!isObject(answers)) return null;

  const parsedAnswers: Record<string, RecordedAnswer> = {};
  for (const [uid, entry] of Object.entries(answers)) {
    const answer = parseAnswer(entry);
    if (!answer) return null;
    parsedAnswers[uid] = answer;
  }
  const parsedDeltas = parseNumbers(deltas);
  if (!parsedDeltas) return null;
  const parsedReveal = parseReveal(reveal);
  const parsedChaser = parseChaser(value.chaser);

  return {
    id,
    index,
    category,
    difficulty,
    kind,
    correctIndex,
    skipped,
    answers: parsedAnswers,
    deltas: parsedDeltas,
    ...(parsedReveal === null ? {} : { reveal: parsedReveal }),
    ...(parsedChaser === null ? {} : { chaser: parsedChaser }),
  };
}

/** Mr Fries's pick on one question, or null — a half-written one is dropped, not printed. */
function parseChaser(value: unknown): NonNullable<RecordedQuestion['chaser']> | null {
  if (!isObject(value)) return null;
  const { pick, roomTook } = value;
  if (typeof pick !== 'number' || typeof roomTook !== 'boolean') return null;
  return { pick, roomTook };
}

function parsePlayers(value: unknown): Record<string, RecordedPlayer> | null {
  if (!isObject(value)) return null;
  const players: Record<string, RecordedPlayer> = {};
  for (const [uid, entry] of Object.entries(value)) {
    if (!isObject(entry) || typeof entry.name !== 'string') return null;
    const standoff = parseStandoff(entry.standoff);
    players[uid] = {
      name: entry.name,
      ...(typeof entry.squad === 'string' ? { squad: entry.squad } : {}),
      ...(standoff === null ? {} : { standoff }),
    };
  }
  return players;
}

/** A finalist's entry, or null — a half-written one is dropped rather than printed. */
function parseStandoff(value: unknown): RecordedStandoff | null {
  if (!isObject(value) || typeof value.stake !== 'number') return null;
  const { pick } = value;
  if (pick !== null && !isStandoffPick(pick)) return null;
  return { stake: value.stake, pick };
}

/** A stored document as a `GameRecord`, or null with no guessing. */
export function parseGameRecord(value: unknown): GameRecord | null {
  if (!isObject(value)) return null;
  const {
    roomCode, packId, packTitle, durationSecs, wagerEnabled, stealEnabled, jigsawEnabled,
    players, scores, questions, writtenBy,
  } = value;

  if (typeof roomCode !== 'string' || !isPackId(packId) || typeof packTitle !== 'string') return null;
  if (typeof durationSecs !== 'number' || typeof writtenBy !== 'string') return null;
  if (typeof wagerEnabled !== 'boolean' || typeof stealEnabled !== 'boolean' || typeof jigsawEnabled !== 'boolean') {
    return null;
  }
  if (!Array.isArray(questions)) return null;

  const parsedPlayers = parsePlayers(players);
  const parsedScores = parseNumbers(scores);
  if (!parsedPlayers || !parsedScores) return null;

  const parsedQuestions: RecordedQuestion[] = [];
  for (const entry of questions) {
    const question = parseQuestion(entry);
    if (!question) return null;
    parsedQuestions.push(question);
  }

  // Optional. A round two of The Double names round one here. Anything else
  // is ignored, so one bad field does not hide the rest of the round.
  const doubleOf = typeof value.doubleOf === 'string' ? value.doubleOf : undefined;
  // Beat the Chaser and The Double (PROJ-237): only `true` counts.
  const chaserEnabled = value.chaserEnabled === true;
  const doubleEnabled = value.doubleEnabled === true;

  return {
    roomCode,
    packId,
    packTitle,
    durationSecs,
    wagerEnabled,
    stealEnabled,
    jigsawEnabled,
    players: parsedPlayers,
    scores: parsedScores,
    questions: parsedQuestions,
    writtenBy,
    ...(doubleOf === undefined ? {} : { doubleOf }),
    ...(chaserEnabled ? { chaserEnabled: true as const } : {}),
    ...(doubleEnabled ? { doubleEnabled: true as const } : {}),
  };
}

/**
 * One reveal's cost, compactly: the total, then where it went.
 *
 * Printed as a total first because that is the number somebody is scanning for
 * when they say a reveal was slow; the breakdown is what says whose fault it
 * was. `x2` and up means the vault refused or the connection stalled and it had
 * to ask again — the shape that held round `CUC4` on "Revealing…".
 */
export function revealCost(reveal: RevealTiming | null): string {
  // One padding, both paths. Written separately first, and the dash came out a
  // character wider than the numbers — which is exactly the kind of thing a
  // column is for and nobody would have noticed reading it.
  const TOTAL_WIDTH = 6;
  if (!reveal) return '—'.padStart(TOTAL_WIDTH);

  const total = reveal.gateMs + reveal.resolveMs + reveal.dispatchMs;
  const tries = reveal.attempts > 1 ? ` x${String(reveal.attempts)}` : '';
  return `${`${(total / 1000).toFixed(1)}s`.padStart(TOTAL_WIDTH)} `
    + `(${String(reveal.gateMs)}+${String(reveal.resolveMs)}+${String(reveal.dispatchMs)})${tries}`;
}
