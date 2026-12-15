import type { QuestionRecord } from './awards';
import { answeringSecs } from './leadIn';
import type { SurveyRef } from './survey';
import type { Difficulty, PackId } from '../questions/types';
import type { Answer, Player, QuizQuestion, RoomState } from './state';
import type { Standoff, StandoffPick } from './standoff';

/**
 * How a question was put to the room. Derived from what the question already
 * carries, so a pack needs nothing new written into it for a record to say so.
 */
export type QuestionKind = 'text' | 'melody' | 'picture';

/** One player's response to one question, as the reveal scored it. */
export interface RecordedAnswer {
  optionIndex: number;
  elapsedMs: number;
  firstMs?: number;
  wager?: number;
  /** Server arrival of the answer write, milliseconds since epoch. */
  at?: number;
}

/**
 * What the reveal of one question actually cost, on the device that revealed it.
 *
 * Added 11 September 2026, after round `CUC4` had "a couple of very large delays
 * on revealing the answer" and nothing kept could say which reveals, or which
 * part of one. A developer's suggestion was OpenTelemetry; the honest answer for
 * a static site with no backend is that the payload is four integers on one
 * device, and this document is already being written.
 *
 * **It rides inside `questions` deliberately.** The ruleset bounds the game
 * document at the top level only — it cannot walk a list, so what is inside a
 * question is trusted — which means this needs no rules change and therefore no
 * deploy ordering to get right. A new top-level key would have needed both, and
 * a client that ran ahead of the console would have had every record refused in
 * silence (`keepGameRecord` swallows a refusal on purpose).
 *
 * Every field is milliseconds on the quizmaster's own clock except `attempts`,
 * and all are whole numbers. Absent on a record written by a client that predates
 * this, and on a question that was skipped.
 */
export interface RevealTiming {
  /** Local clock expiring → the gate being provably open. Slow means the server's acknowledgement was late. */
  gateMs: number;
  /** The vault round trip: four candidate writes, three refused. Healthy is under 300ms. */
  resolveMs: number;
  /** The room update that puts the answer on everybody else's screen. */
  dispatchMs: number;
  /** 1 unless the vault refused or the connection stalled. */
  attempts: number;
}

export interface RecordedQuestion {
  id: string;
  index: number;
  category: string;
  difficulty: Difficulty;
  kind: QuestionKind;
  /** Null only when the quizmaster threw the question out before the vault opened. */
  correctIndex: number | null;
  /**
   * Whether the quizmaster threw it out. A question skipped *after* its reveal
   * keeps its answers and the deltas the reveal awarded, because those are what
   * actually happened — but the reducer took the points back, so anything
   * summing `deltas` into a score has to leave a skipped question out.
   */
  skipped: boolean;
  answers: Record<string, RecordedAnswer>;
  deltas: Record<string, number>;
  /** Absent when this device did not reveal the question, or it was skipped. */
  reveal?: RevealTiming;
  survey?: SurveyRef;
  /**
   * Mr Fries's pick and whether the room took the question, on a round against
   * him only (PROJ-237, D13): what `chaserScore` adds up, kept so 1 March is
   * decided on data rather than on rooms not yet pruned.
   */
  chaser?: { pick: number; roomTook: boolean };
}

export interface RecordedPlayer {
  name: string;
  squad?: string;
  /**
   * What a finalist did in Share or Shaft. Absent for everybody else, and in
   * every round that did not end on one.
   *
   * **Inside the player rather than a key of the document's own**, for the
   * reason {@link RevealTiming} rides inside `questions`: the rules bound this
   * document only at the top level, where every key is required, so a new one
   * would refuse every record from a bundle that predates it the moment the
   * rules learned about it.
   */
  standoff?: RecordedStandoff;
}

export interface RecordedStandoff {
  /** What they put in: their score above zero when the final opened. */
  stake: number;
  /** Null for a pick that never arrived, which counted as share. */
  pick: StandoffPick | null;
}

/**
 * A finished round, kept.
 *
 * Nothing else keeps one. `rooms/{code}/answers/{uid}` is one document per
 * player, overwritten every question, so by the final screen the room holds the
 * questions and the right answers and not one response — which is why every
 * "did that feature play well?" since the rank bonus has ended on "hard to say".
 *
 * Written once, by one device, into a global `games/{gameId}` collection that no
 * client reads. Not a room subcollection: every client holds an unfiltered
 * listener on those, so an in-room copy would add a second `Q·N²` term to the
 * read cost of every game for data nobody in the room needs.
 */
export interface GameRecord {
  roomCode: string;
  packId: PackId;
  packTitle: string;
  durationSecs: number;
  wagerEnabled: boolean;
  stealEnabled: boolean;
  jigsawEnabled: boolean;
  players: Record<string, RecordedPlayer>;
  scores: Record<string, number>;
  questions: RecordedQuestion[];
  /** The uid whose device wrote it — the only uid the rules let delete it. */
  writtenBy: string;
  /**
   * Round one's `gameId`, on round two of The Double only, so `read-games` can
   * print the pair (docs/decisions/morning-double.md, rule 11).
   */
  doubleOf?: string;
  /**
   * The Slop Cannon's loaded shots, when any were (docs/decisions/slop-cannon.md,
   * B5), so `read-games` and `read-cannon` can say which rounds carried which.
   */
  cannon?: Readonly<Record<string, true>>;
  /** A round against Mr Fries (PROJ-237, D13). Only ever `true`; absent otherwise. */
  chaserEnabled?: true;
  /**
   * Either round of The Double (PROJ-237, D13). Round two also names round one
   * in `doubleOf`; this is what marks round one, and a Double left after it.
   */
  doubleEnabled?: true;
}

/**
 * Every key the fold produces, so the ruleset's `hasOnly` list can be tested
 * against this rather than kept in step by hand. The write adds one more —
 * `finishedAt`, a server timestamp — which is in {@link GAME_DOCUMENT_KEYS}.
 */
export const GAME_RECORD_KEYS = [
  'roomCode',
  'packId',
  'packTitle',
  'durationSecs',
  'wagerEnabled',
  'stealEnabled',
  'jigsawEnabled',
  'players',
  'scores',
  'questions',
  'writtenBy',
] as const satisfies readonly (keyof GameRecord)[];

/**
 * Keys the fold writes only sometimes. In the rules' `hasOnly` but not their
 * `hasAll`: a bundle from before one of these writes no such key, and the rule
 * must not refuse every round a stale bundle keeps.
 */
export const GAME_RECORD_OPTIONAL_KEYS = [
  'doubleOf',
  'cannon',
  'chaserEnabled',
  'doubleEnabled',
] as const satisfies readonly (keyof GameRecord)[];

/** What the stored document carries, which is the fold plus the server's stamp. */
export const GAME_DOCUMENT_KEYS = [...GAME_RECORD_KEYS, 'finishedAt'] as const;

export function kindOf(
  question: Pick<QuizQuestion, 'voices' | 'image' | 'previewUrl' | 'artworkUrl'>,
): QuestionKind {
  if (question.voices && question.voices.length > 0) return 'melody';
  // A picture before a preview: a sleeve's song is a clue, and the cover is
  // still the question. See docs/decisions/sleeves-song.md.
  if (question.image) return 'picture';
  if (question.artworkUrl) return 'picture';
  if (question.previewUrl) return 'melody';
  return 'text';
}

/**
 * The reveal timing for a question, rebuilt field by field for the same reason
 * `recordedAnswers` is: a stray key would ride into a document the rules only
 * bound at the top level, and a partial timing is worse than none — a reveal
 * that was still in flight when the round ended has no honest `dispatchMs`.
 */
function timingFor(
  timings: ReadonlyMap<string, RevealTiming>,
  questionId: string,
): { reveal: RevealTiming } | Record<string, never> {
  const timing = timings.get(questionId);
  if (!timing) return {};

  const whole = (value: number): number => Math.max(0, Math.round(value));
  return {
    reveal: {
      gateMs: whole(timing.gateMs),
      resolveMs: whole(timing.resolveMs),
      dispatchMs: whole(timing.dispatchMs),
      attempts: whole(timing.attempts),
    },
  };
}

/**
 * Rebuilt field by field, as `liveAnswers` does, so a stray field on an answer
 * cannot ride into a document the rules only bound at the top level — and so an
 * answer without a `firstMs`, `wager` or `at` carries no key for it rather than an
 * `undefined`, which Firestore refuses to write.
 */
function recordedAnswers(answers: Record<string, Answer>): Record<string, RecordedAnswer> {
  const recorded: Record<string, RecordedAnswer> = {};
  for (const [uid, answer] of Object.entries(answers)) {
    recorded[uid] = {
      optionIndex: answer.optionIndex,
      elapsedMs: answer.elapsedMs,
      ...(answer.firstMs === undefined ? {} : { firstMs: answer.firstMs }),
      ...(answer.wager === undefined ? {} : { wager: answer.wager }),
      ...(answer.at === undefined ? {} : { at: answer.at }),
    };
  }
  return recorded;
}

/**
 * Name and side, plus the final for the two who played it. `joinedAt` describes
 * the room, not the round, and `playerId` is an identity claim the season rules
 * verify and this document never could — so neither belongs in a record kept
 * for analysis.
 *
 * A final is recorded only once it was settled. One abandoned mid-pick changed
 * nobody's score, so recording its stakes would describe a payout that never
 * happened.
 */
function recordedPlayers(
  players: Record<string, Player>,
  standoff: Standoff | null,
): Record<string, RecordedPlayer> {
  const picks = standoff?.picks ?? null;
  const recorded: Record<string, RecordedPlayer> = {};
  for (const [uid, player] of Object.entries(players)) {
    const played = standoff !== null && picks !== null && standoff.finalists.includes(uid);
    recorded[uid] = {
      name: player.name,
      ...(player.squad === undefined ? {} : { squad: player.squad }),
      ...(played
        ? { standoff: { stake: standoff.stakes[uid] ?? 0, pick: picks[uid] ?? null } }
        : {}),
    };
  }
  return recorded;
}

/**
 * Folds a finished round into a {@link GameRecord}, or returns null when this
 * device cannot stand behind one.
 *
 * **Complete means every question was either revealed or thrown out**, which is
 * a weaker test than `sawWholeGame` and deliberately so. Honours must not be
 * computed from a partial log, because a fastest finger over some of the
 * questions is simply wrong. A *record* of a round with a skipped question is
 * not partial: the question was asked, nobody was scored on it, and saying so
 * is the truth of the round. Gating on `sawWholeGame` would throw away every
 * round in which the quizmaster used the skip — the tool that exists precisely
 * for a bad question, and the one most likely to be reached for on a tune
 * nobody recognised, which is the round this exists to explain.
 *
 * Null when a question is missing from the log and was not skipped: this device
 * joined late, or missed a reveal, and a record with a hole in it would be read
 * later as a question nobody answered.
 */
export function foldGameRecord(
  room: RoomState,
  log: QuestionRecord[],
  writtenBy: string,
  /** Keyed by question id. Empty on any device that did not do the revealing. */
  timings: ReadonlyMap<string, RevealTiming> = new Map(),
): GameRecord | null {
  if (room.packId === null || room.packTitle === null) return null;
  if (room.questions.length === 0) return null;

  const byIndex = new Map(log.map((record) => [record.index, record]));
  const skipped = new Set(room.skipped);
  const questions: RecordedQuestion[] = [];

  for (let index = 0; index < room.questions.length; index += 1) {
    const question = room.questions[index];
    if (!question) return null;

    const record = byIndex.get(index);
    const wasSkipped = skipped.has(question.id);
    if (!record && !wasSkipped) return null;

    questions.push({
      id: question.id,
      index,
      category: question.category,
      difficulty: question.difficulty,
      kind: kindOf(question),
      correctIndex: record?.correctIndex ?? null,
      skipped: wasSkipped,
      answers: record ? recordedAnswers(record.answers) : {},
      deltas: record ? { ...record.deltas } : {},
      // Omitted rather than written empty, like `firstMs` and `wager` above:
      // Firestore refuses an `undefined`, and "this client did not reveal it"
      // and "it revealed instantly" must not look the same in the data.
      ...(wasSkipped ? {} : timingFor(timings, question.id)),
      // Both halves of a Survey Says prompt, so `read-games` can show how the
      // room split and what it guessed (R2).
      ...(question.survey ? { survey: question.survey } : {}),
      // Mr Fries's pick, on a round against him, once the reveal has set it.
      ...(question.chaser ? { chaser: { pick: question.chaser.pick, roomTook: question.chaser.roomTook } } : {}),
    });
  }

  return {
    roomCode: room.code,
    packId: room.packId,
    packTitle: room.packTitle,
    // The answering time. The log's times have the lead-in off too, so a record
    // reads the same either side of PROJ-179 and needs no new key in the rules.
    durationSecs: answeringSecs(room),
    wagerEnabled: room.wagerEnabled,
    stealEnabled: room.stealEnabled,
    jigsawEnabled: room.jigsawEnabled,
    players: recordedPlayers(room.players, room.standoff),
    scores: { ...room.scores },
    questions,
    writtenBy,
    // Omitted, never written empty, outside round two of a double.
    ...(room.double ? { doubleOf: room.double.gameId } : {}),
    ...(Object.keys(room.cannon).length > 0 ? { cannon: { ...room.cannon } } : {}),
    // Omitted, never written false, on a round that played neither (PROJ-237).
    ...(room.chaserEnabled ? { chaserEnabled: true as const } : {}),
    ...(room.doubleEnabled ? { doubleEnabled: true as const } : {}),
  };
}
