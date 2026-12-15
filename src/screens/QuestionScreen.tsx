import { afterReveal } from '../engine/afterReveal';
import { chaserScore, chaserTally } from '../engine/chaser';
import { Commentary } from '../components/Commentary';
import { useEffect, useRef, useState } from 'react';
import { PicturePrompt } from '../components/PicturePrompt';
import { StoreBadge } from '../components/StoreBadge';
import { AnswerLamps } from '../components/AnswerLamps';
import { ArcTimer } from '../components/ArcTimer';
import { Ladder } from '../components/Ladder';
import { PodiumTile, type TileArrival, type TileState } from '../components/PodiumTile';
import { NewSticker } from '../components/NewSticker';
import { QuestionVote } from '../components/QuestionVote';
import { ScoreTicker } from '../components/ScoreTicker';
import { answersForReplay, replayDurationMs, replayTimeline, type Arrival } from '../engine/replay';
import { BONUS_PROMPT, isBonusCatchphrase } from '../engine/catchphraseBonus';
import { answeringMs, answeringTimes, leadInMs, leadInOver, sinceAnswersLanded } from '../engine/leadIn';
import { isCall, optionsAtMs, optionsDue } from '../engine/optionsHold';
import { isUnmatched, matchTypedAnswer } from '../engine/typedAnswer';
import { endsAtHalfTime } from '../engine/double';
import { ownLine, ownLineWords } from '../engine/ownLine';
import { questionPack } from '../engine/randomRound';
import type { Verdict } from '../engine/questionVote';
import { LOST_LINE, stakeFor, verdictFor, WAGER_SHARES } from '../engine/scoring';
import { isPickCorrect } from '../engine/survey';
import { STREAK_SHOWN_FROM } from '../engine/streak';
import { songClueAtMs, songClueDue } from '../engine/songClue';
import {
  currentQuestion,
  isWagerQuestion,
  type RoomState,
} from '../engine/state';
import {
  CLOCK_LEAD_SECONDS,
  playPreview,
  playSequence,
  primePreview,
  startClock,
  stopClock,
  stopPreview,
  stopSequence,
  useCue,
  useSound,
} from '../lib/sound';
import { optionsAreWordy, promptClassName } from '../lib/textFit';
import type { QuestionClock } from '../lib/useQuestionClock';
import { useReducedMotion } from '../lib/useReducedMotion';
import { BUZZ_CORRECT, BUZZ_WRONG, useBuzz } from '../lib/haptics';
import { isNewRound, todayIso } from '../questions/newRounds';

/**
 * The beat between the clock stopping and the verdict landing, when there is no
 * replay to fill it. Long enough to be a drum roll, short enough that fifteen of
 * them don't add two minutes to a round.
 */
const HUSH_MS = 700;

/** How long before the buzzer an unlocked pick locks itself (docs/decisions/lock-in.md). */
export const AUTO_LOCK_MS = 2_000;

const CLOCK_LEAD_MS = CLOCK_LEAD_SECONDS * 1000;

/**
 * Shared so that "no replay" is the same array every render. A fresh `[]` would
 * change the scheduling effect's dependencies on every clock tick, tearing its
 * timers down and rebuilding them once a second for the whole question.
 */
const NO_ARRIVALS: Arrival[] = [];

interface QuestionScreenProps {
  room: RoomState;
  youUid: string | null;
  isQuizmaster: boolean;
  clock: QuestionClock;
  /**
   * Whether this device arrived after this question was already open, in which
   * case its clock is counting from the wrong zero — see App.tsx. The answer
   * still counts; it is ranked as though it landed on the buzzer.
   */
  joinedMidQuestion?: boolean;
  revealed: boolean;
  /**
   * Who has answered, for the lamps. Since W3 a player reads only their own
   * answer before the reveal, so this comes from useRoom's RTDB lamps. Absent,
   * it is everybody in `room.answers`, which is what a device that reads every
   * answer — and every test here — already holds.
   */
  lamps?: ReadonlySet<string>;
  /**
   * Whether the reveal is already on its way, so the button says so instead of
   * offering itself again.
   *
   * The clock hitting zero used to leave a live-looking **Reveal** next to a
   * dead timer, which is an invitation to press it — and pressing it while the
   * automatic one is in flight does nothing except make the wait feel like a
   * fault. It is only ever true while an attempt is actually outstanding, so a
   * reveal that has genuinely failed still puts the button back.
   */
  revealing?: boolean;
  /**
   * How many in a row this player has now got right, from the game log
   * (`streakOf`). Said beside the verdict from three up. Optional because a
   * device with no log — a gallery fixture, a test — simply has no run to tell.
   */
  streak?: number;
  /**
   * Locks an answer in: the one write per question. `late` is the auto-lock of
   * a pick nobody locked, timed from the full window (docs/decisions/lock-in.md).
   */
  onAnswer: (optionIndex: number, wager?: number, late?: boolean) => void;
  onReveal: () => void;
  onNext: () => void;
  /**
   * The table, between two questions, for a room that asks to see it. Offered
   * where one press would otherwise go straight on (PROJ-182).
   */
  onTable?: () => void;
  /**
   * What this player thought of the question, asked once the answer is out.
   *
   * Required rather than optional, which is worth a line. It could only ever be
   * absent without a uid, and there is no uid without a room, and no room
   * without this screen having nothing to render — so the optional version
   * described a state that cannot happen while costing every caller a
   * conditional. It also keeps the design gallery honest: four fixtures render
   * this screen, and an optional prop is one they would all have quietly
   * omitted.
   */
  onVote: (verdict: Verdict) => void;
  /**
   * The quizmaster's boot from the lamps: stop waiting for a seat, or bring it
   * back (docs/decisions/early-reveal.md). Ignored on every other device.
   */
  onBoot?: (uid: string, booted: boolean) => void;
  /** Office date, `YYYY-MM-DD`. Defaults to today in London. */
  today?: string;
}

/**
 * Serves both the answering and reveal phases. They share a layout on purpose:
 * the tiles stay put and only their lighting changes, so the verdict reads as
 * the same podiums lighting up rather than a new screen.
 */
/**
 * What the one tune button says, in each of the three states it has.
 *
 * "Hear it again" is a lie to somebody who never heard it once — which is
 * exactly the player this exists for, and exactly the player least likely to
 * work out that the button is for them.
 */
function playLabel(muted: boolean, blocked: boolean): string {
  if (muted) return 'Unmute and hear it again';
  if (blocked) return 'Play the tune';
  return 'Hear it again';
}

/**
 * Where the host's button goes from a reveal, in words: on the button, beside
 * the Space key, and in the line everyone else reads. What the reducer will do,
 * asked of the same function, so none of them can say otherwise.
 */
function afterTheReveal(room: RoomState): { button: string; key: string; waiting: string } {
  switch (afterReveal(room)) {
    case 'question':
      return { button: 'Next question', key: 'next question', waiting: 'open the next question' };
    case 'table':
      return { button: 'Standings', key: 'standings', waiting: 'show the standings' };
    case 'results':
      return endsAtHalfTime(room)
        ? { button: 'Half-time', key: 'half-time', waiting: 'show the half-time table' }
        : { button: 'Final results', key: 'results', waiting: 'show the results' };
  }
}

export function QuestionScreen({
  room,
  youUid,
  isQuizmaster,
  clock,
  joinedMidQuestion = false,
  revealed,
  lamps,
  revealing = false,
  onAnswer,
  onReveal,
  onNext,
  onTable,
  onVote,
  onBoot,
  streak = 0,
  today = todayIso(),
}: QuestionScreenProps) {
  const question = currentQuestion(room);
  const optionCount = question?.options.length ?? 0;
  const onwards = afterTheReveal(room);
  const offerTable = onTable !== undefined && afterReveal(room) === 'question';
  const placed = revealed ? ownLine(room, youUid) : null;

  const myAnswer = youUid ? room.answers[youUid] : undefined;
  const myDelta = youUid ? (room.lastDeltas[youUid] ?? 0) : 0;

  /*
    The stake, on the last question of a round the room agreed to play for it.

    Held here rather than written on selection, so choosing a stake costs no
    Firestore write at all — it rides the answer, which is a write that was
    happening anyway. Seeded from an answer already in the room so a reload
    mid-question does not silently reset a bet the player has already placed.
  */
  const wagering = isWagerQuestion(room);
  const held = youUid ? (room.scores[youUid] ?? 0) : 0;
  const [wager, setWager] = useState(0);
  const stake = myAnswer?.wager ?? wager;
  // The box is local. What was typed is never written — only the lectern it
  // matched, once they submit. Keyed so a new question starts with an empty box.
  const callKey = `${room.gameId ?? ''}:${room.index}`;
  const [draftState, setDraftState] = useState<{ key: string; text: string }>({ key: '', text: '' });
  const [lockedCall, setLockedCall] = useState<string | null>(null);
  const draft = draftState.key === callKey ? draftState.text : '';

  /*
    The pick, before it is locked in (PROJ-78, docs/decisions/lock-in.md).

    Local, like the call box: moving it writes nothing. The lock is the answer
    write, so once there is an answer for this question the pick is final and
    the lecterns shut. Keyed by question so a new one starts empty.
  */
  const [pickState, setPickState] = useState<{ key: string; index: number } | null>(null);
  const locked = myAnswer !== undefined;
  const pending = !locked && pickState?.key === callKey ? pickState.index : null;
  const autoLockedRef = useRef<string | null>(null);

  /*
    Read off the reveal rather than worked out here, because "your answer was not
    in the room when it was scored" is not something a screen can infer from the
    answer alone — see `verdictFor`. It used to render as "Correct · +0".
  */
  const verdict = verdictFor({
    answer: myAnswer,
    correctIndex: question?.correctIndex ?? null,
    deltas: room.lastDeltas,
    uid: youUid,
    ...(question?.survey?.top ? { top: question.survey.top } : {}),
  });
  // Survey Says part one: there is no right answer, so no verdict, no sound and
  // nothing to light. Part two reads the room's top answer like any other.
  const telling = question?.survey?.part === 'tell';
  const gotItRight = verdict === 'correct';

  /*
    What the steal did, in a sentence, and only to the two people it touched.

    Read off `room.lastSteal` rather than worked out here: `stealFor` needs the
    scores as they stood going into the question and by now they have moved. The
    victim is the case that needs it — without this a leader who never answered
    reads "You didn't answer · −500" and is told nothing about where the points
    went, which is the wager's fifth trap repeating itself.
  */
  const steal = room.lastSteal;
  const stealLine =
    revealed && steal && youUid
      ? steal.from === youUid
        ? `${room.players[steal.to]?.name ?? 'Somebody'} got there first and took ${steal.points.toLocaleString('en-GB')} off you.`
        : steal.to === youUid
          ? `You took ${steal.points.toLocaleString('en-GB')} off ${room.players[steal.from]?.name ?? 'the leader'}.`
          : null
      : null;
  const verdictLabel = telling
    ? 'Noted — we’ll come back to that'
    : verdict === 'correct'
      ? 'Correct'
      : verdict === 'wrong'
        ? myAnswer && isUnmatched(myAnswer.optionIndex)
          ? 'Not this time — that didn’t match'
          : 'Not this time'
        : verdict === 'lost'
          ? LOST_LINE
          : 'You didn’t answer';
  /*
    The same verdict, cut to what fits where the clock was (PROJ-178). The desk
    line above keeps the whole sentence, and is the one a screen reader gets.
  */
  const stampWord = telling
    ? 'Noted'
    : verdict === 'correct'
      ? 'Correct'
      : verdict === 'wrong'
        ? 'Not this time'
        : verdict === 'lost'
          ? 'Didn’t arrive'
          : 'You didn’t answer';

  /**
   * The verdict is worth nothing if it arrives at the same instant the clock
   * stops — the pause is the whole moment.
   *
   * The pause used to be blank. It is now the replay: every device already holds
   * who picked what and how long each of them took, so the reveal spends that
   * beat retelling the question instead of waiting out a drum roll. The verdict
   * lands when the last player has arrived.
   *
   * Both are held as *which question* rather than as booleans, so the state is
   * derived on the way out and nothing has to reset it when the next question
   * opens.
   */
  const reducedMotion = useReducedMotion();

  /**
   * The timeline is fixed the moment there is one, and not recomputed after.
   *
   * `useRoom` rebuilds `room.answers` from scratch on every snapshot of the
   * subcollection, so anything memoised on its identity is recomputed whenever
   * that listener fires — which reschedules the timers below from zero, sending
   * every chip back off the screen to land again and pushing the verdict late. A
   * player tapping right on the buzzer is enough to fire it.
   *
   * Frozen on the first render that has answers rather than on the first render
   * of the reveal, because a client that joined mid-question may still be
   * waiting on that listener when the question closes — freezing an empty
   * timeline would cost them the replay entirely.
   */
  const replayKey = `${room.gameId ?? ''}:${room.index}`;
  const [frozen, setFrozen] = useState<{ key: string; arrivals: Arrival[] }>({
    key: '',
    arrivals: [],
  });

  // Adjusted during render rather than in an effect: React re-renders before
  // committing, so no frame is ever painted from the stale timeline.
  // Counted picks only. `room.answers` also holds a late answer, so the player
  // can be told it missed the cut-off, and that answer must not land a chip.
  // In answering time: the chips say how long somebody took, and the two seconds
  // before there was anything to answer are nobody's.
  const leadMs = leadInMs(room);
  const windowMs = answeringMs(room);
  const forReplay = answeringTimes(
    answersForReplay(room.answers, room.lastPicks, room.lastDeltas),
    leadMs,
  );
  if (revealed && !telling && frozen.key !== replayKey && Object.keys(forReplay).length > 0) {
    setFrozen({ key: replayKey, arrivals: replayTimeline(forReplay) });
  }

  const arrivals = revealed && frozen.key === replayKey ? frozen.arrivals : NO_ARRIVALS;
  const heldMs = replayDurationMs(arrivals, HUSH_MS);

  const [settledIndex, setSettledIndex] = useState<number | null>(null);
  const [landed, setLanded] = useState<{ index: number; count: number }>({ index: -1, count: 0 });

  const settled = revealed && (reducedMotion || settledIndex === room.index);
  const shown = !revealed
    ? []
    : reducedMotion
      ? arrivals
      : landed.index === room.index
        ? arrivals.slice(0, landed.count)
        : [];

  useEffect(() => {
    // Nothing to schedule: the whole sequence is already at its end state.
    if (!revealed || reducedMotion) return;

    const timers = arrivals.map((arrival, position) =>
      window.setTimeout(
        () => setLanded({ index: room.index, count: position + 1 }),
        arrival.atMs,
      ),
    );
    const settle = window.setTimeout(() => setSettledIndex(room.index), heldMs);

    return () => {
      for (const timer of timers) window.clearTimeout(timer);
      window.clearTimeout(settle);
    };
  }, [revealed, reducedMotion, room.index, arrivals, heldMs]);

  /*
    Next is held until the verdict has landed (PROJ-182). It goes straight to the
    next question now, and Enter is also how an answer is locked in: pressed on
    the buzzer as the reveal arrived, it would open question six over an answer
    nobody had seen. A table used to be in the way of that.

    A timer of its own rather than `settled`, because reduced motion settles on
    the first frame and needs the beat as much as anybody.
  */
  const [readyKey, setReadyKey] = useState<string | null>(null);
  const nextReady = revealed && readyKey === replayKey;
  useEffect(() => {
    if (!revealed) return;
    const timer = window.setTimeout(() => setReadyKey(replayKey), reducedMotion ? HUSH_MS : heldMs);
    return () => window.clearTimeout(timer);
  }, [revealed, reducedMotion, replayKey, heldMs]);

  // A question opens at the top of the page. This screen stays up from one to the
  // next, so a phone scrolled to the lecterns would keep its place and open the
  // new one with the prompt out of sight.
  useEffect(() => {
    if (!revealed && window.scrollY > 0) window.scrollTo(0, 0);
  }, [replayKey, revealed]);

  useCue('gong', room.index, revealed);
  // A question with no lead-in has nowhere to put it: a tune's clip starts on the
  // same frame. Keyed with the round, so a second round's question one is a new one.
  useCue('arrive', replayKey, leadMs > 0 && !revealed && !joinedMidQuestion);
  useCue(gotItRight ? 'correct' : 'wrong', room.index, revealed && settled && !telling);
  // Only for an answer that was given and scored: nothing buzzes for sitting
  // one out, and "your answer didn't reach the room" is not yours to feel.
  useBuzz(
    gotItRight ? BUZZ_CORRECT : BUZZ_WRONG,
    room.index,
    revealed && settled && !telling && (verdict === 'correct' || verdict === 'wrong'),
  );

  /**
   * The clock leans on you audibly as well as visually for the closing seconds.
   *
   * Started once per question and then left alone: the bed schedules itself all
   * the way to the buzzer, so re-firing it on a later render would stack a
   * second copy a fraction of a beat behind the first. The ref is what makes
   * that safe, since the effect re-runs every time the clock reading changes.
   */
  const { remainingMs, elapsedMs } = clock;
  const clockKey = `${room.gameId ?? ''}:${room.index}`;
  const startedClockRef = useRef<string | null>(null);
  const startedSongRef = useRef<string | null>(null);
  const voices = question?.voices;
  const previewUrl = question?.previewUrl;
  const hasMelody = Boolean(voices && voices.length > 0);
  const hasPreview = Boolean(previewUrl);
  const hasTune = hasMelody || hasPreview;

  /*
    A tune's song is due at once, and so is a sleeve's since 30 September 2026 —
    `SONG_CLUE_SHARE` is the dial that would hold it back.

    On the room's shared clock, so it lands together on every screen — the rank
    bonus is decided in these seconds. See `src/engine/songClue.ts` and
    docs/decisions/sleeves-song.md.
  */
  // The lead-in: the question is up and its answers are not (PROJ-179). On the
  // shared clock, so they land together. Somebody who walked in mid-question sees
  // none, as they see no Catchphrase hold, and for the same reason.
  const leadOver = revealed || joinedMidQuestion || leadInOver(elapsedMs, leadMs);
  const answeringElapsedMs = sinceAnswersLanded(elapsedMs, leadMs);
  const songDue =
    leadOver && songClueDue(answeringElapsedMs, question ? songClueAtMs(question, windowMs) : null);
  // Whether there is anything to hear yet. It starts when the answers land, so
  // the lead-in is not a head start for whoever knows the intro.
  const tuneOut = leadOver && (hasMelody || songDue);

  /*
    A Catchphrase picture plays alone for half the clock, on the room's shared
    clock so the options land together on every screen —
    `src/engine/optionsHold.ts`. A Bonus Catchphrase does not: its squares do
    that job, and its options are there from the first frame. Somebody who
    walked in mid-question counts from their own arrival, so a hold on their
    clock could outlast the room's; they are ranked as though they answered on
    the buzzer, so early options buy them nothing.
  */
  // The room's pack on an ordinary round. On a random round, the question's
  // own source — `random` is not Catchphrase.
  const behavingAs = questionPack(room.packId, question);
  const holdAt = optionsAtMs(behavingAs, room.index, windowMs, leadMs);
  const optionsOut = leadOver && (revealed || joinedMidQuestion || optionsDue(elapsedMs, holdAt));
  // Not there yet, rather than dark: a lectern that arrives is the last beat of
  // the question's entrance. A Catchphrase's stand dark and empty all through
  // its hold, so they are up already.
  const veiled = !leadOver && holdAt === 0;
  // The text box lives in the hold only. A Bonus Catchphrase has no hold.
  const calling = holdAt > 0 && !optionsOut;
  // Final once it has landed, including before the write comes back: a tap in
  // that gap must not replace it. A wrong call loses the question.
  const called =
    lockedCall === callKey || (myAnswer !== undefined && isCall(myAnswer.elapsedMs, holdAt));

  // Every fifth Catchphrase question, by position — `src/engine/catchphraseBonus.ts`.
  const bonus = isBonusCatchphrase(behavingAs, room.index);

  // Fetched while the cover plays alone, so the clue starts on time.
  useEffect(() => {
    if (!revealed && hasPreview && previewUrl && !songDue) primePreview(previewUrl);
  }, [revealed, hasPreview, previewUrl, songDue]);

  useEffect(() => {
    if (revealed || !leadOver) return;
    // Its own guard rather than the bed's: on a sleeve the bed may already be
    // running when the song lands, and the song has to be able to cut in.
    // `playPreview` stops the bed, and marking the bed started here stops it
    // coming back for the rest of the question.
    if (hasPreview && previewUrl && songDue) {
      if (startedSongRef.current === clockKey) return;
      startedSongRef.current = clockKey;
      startedClockRef.current = clockKey;
      playPreview(previewUrl, question?.previewStart ?? 0, question?.previewSeconds);
      return;
    }
    if (startedClockRef.current === clockKey) return;
    if (hasMelody) {
      startedClockRef.current = clockKey;
      playSequence(voices ?? []);
      return;
    }
    if (remainingMs <= 0 || remainingMs > CLOCK_LEAD_MS) return;
    startedClockRef.current = clockKey;
    startClock(remainingMs);
  }, [
    revealed,
    leadOver,
    clockKey,
    remainingMs,
    hasMelody,
    hasPreview,
    previewUrl,
    songDue,
    voices,
    question?.previewStart,
    question?.previewSeconds,
  ]);

  /**
   * Hearing the tune again, on request.
   *
   * The effect above plays a melody exactly once, and guards itself against
   * playing twice — which was right, and also meant that on 8 September a room
   * of eight got a median 3.45 seconds of tune and then eleven seconds of
   * silence, with no way to ask for it back. Miss the opening bar, or arrive
   * with your audio still locked, and the question was over for you. See
   * docs/decisions/melody-round.md.
   *
   * Deliberately not gated on the ref: this is the one path that is *meant* to
   * play the sequence again. `playSequence` stops any copy already running, so
   * pressing twice restarts the tune rather than stacking it. A muted player is
   * unmuted first, because a button that does nothing is worse than no button —
   * and the tap is a user gesture, which is exactly what a suspended audio
   * context has been waiting for.
   */
  const { muted, toggle: toggleMuted, previewBlocked } = useSound();
  // Not before the song is out: a replay that could start a sleeve's song early
  // would hand the clue to whoever pressed it.
  const canReplay = hasTune && tuneOut && !revealed && !clock.expired;
  const replayTune = (): void => {
    if (!canReplay) return;
    if (muted) toggleMuted();
    if (hasPreview && previewUrl) playPreview(previewUrl, question?.previewStart ?? 0, question?.previewSeconds);
    else playSequence(voices ?? []);
  };

  // Nothing else stops it. A reveal that arrives early, a question that ends
  // while this screen is being torn down, and StrictMode's remount in
  // development all land here — and clearing the ref on the way out is what
  // lets the effect above start a fresh bed rather than count itself done.
  useEffect(() => {
    if (revealed) {
      stopClock();
      stopSequence();
      stopPreview();
    }
    return () => {
      startedClockRef.current = null;
      startedSongRef.current = null;
      stopClock();
      stopSequence();
      stopPreview();
    };
  }, [revealed]);

  // Desktop is the primary surface, so the whole round is playable from the
  // keyboard: A–D or 1–4 to answer (as many as there are lecterns), space to advance, S to skip.
  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      // The call box is an input. Space and Enter belong to it, and a letter
      // there is part of the phrase rather than a lectern.
      const target = event.target;
      if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) return;
      const key = event.key.toLowerCase();

      const letter = ['a', 'b', 'c', 'd'].indexOf(key);
      const digit = ['1', '2', '3', '4'].indexOf(key);
      const pick = letter >= 0 ? letter : digit;
      // Gated on the clock rather than on having answered, so a key can change a
      // pick as well as make one — and so a late press cannot write past expiry.
      // Not before the options are out: a key would pick a lectern nobody can see.
      if (pick >= 0 && optionsOut && !called && !locked && !revealed && !clock.expired && pick < optionCount) {
        event.preventDefault();
        // A key picks; it never locks. A held key repeats, and a repeat that
        // locked would be the snap this exists to stop.
        setPickState({ key: callKey, index: pick });
        return;
      }

      // Enter locks the pick in. Not on a focused button: there Enter is that
      // button's click, and a lectern's click is already its own lock.
      if (
        key === 'enter'
        && pending !== null
        && !(target instanceof HTMLButtonElement)
        && optionsOut && !called && !locked && !revealed && !clock.expired
      ) {
        event.preventDefault();
        // The stake goes with a keyed lock as well as a tapped one.
        onAnswer(pending, wagering ? stake : undefined);
        return;
      }

      // The same two lines as the button's `replayMelody`, inlined rather than
      // shared: a function in this effect's dependencies would re-subscribe the
      // listener on every render. A held key would restart the tune on every
      // repeat, which is a stutter rather than a replay.
      if (key === 'r' && canReplay && !event.repeat) {
        event.preventDefault();
        if (muted) toggleMuted();
        if (hasPreview && previewUrl) playPreview(previewUrl, question?.previewStart ?? 0, question?.previewSeconds);
        else playSequence(voices ?? []);
        return;
      }

      if (!isQuizmaster) return;
      if (key === ' ' || key === 'enter') {
        event.preventDefault();
        if (revealed) {
          if (nextReady) onNext();
        }
        // Matches the button: the vault will not open before the clock does.
        else if (clock.expired) onReveal();
      }
    };

    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [
    revealed,
    nextReady,
    optionCount,
    optionsOut,
    isQuizmaster,
    clock.expired,
    called,
    locked,
    pending,
    callKey,
    onAnswer,
    onReveal,
    onNext,
    wagering,
    stake,
    canReplay,
    muted,
    toggleMuted,
    voices,
    hasPreview,
    previewUrl,
    question?.previewStart,
    question?.previewSeconds,
  ]);

  /*
    A pick nobody locked in locks itself with AUTO_LOCK_MS left, timed from the
    full window. Not at zero: a write that lands after the reveal is not
    counted, and office writes have taken four or five seconds.
  */
  useEffect(() => {
    if (pending === null || locked || revealed || !optionsOut || clock.expired) return;
    if (remainingMs > AUTO_LOCK_MS || autoLockedRef.current === callKey) return;
    autoLockedRef.current = callKey;
    onAnswer(pending, wagering ? stake : undefined, true);
  }, [pending, locked, revealed, optionsOut, clock.expired, remainingMs, callKey, onAnswer, wagering, stake]);

  // Placed after the hooks above: an early return before them would change the
  // hook order between renders.
  if (!question) return <p className="notice">This round has no question at that position.</p>;

  const hasStill = Boolean(question.image ?? question.artworkUrl);

  const stateFor = (index: number): TileState => {
    if (revealed) {
      if (!settled) {
        // Every lectern stays readable while the replay runs — watching the room
        // arrive on all four is the point, and a blacked-out tile is one nobody
        // can be seen landing on. Your own pick still carries its light, so you
        // can follow your own fortunes without hunting for your name.
        if (arrivals.length > 0) return myAnswer?.optionIndex === index ? 'picked' : 'idle';
        // Nothing to replay, so the beat is the drum roll it always was: the set
        // goes dark and your own pick is the only thing still lit.
        return myAnswer?.optionIndex === index ? 'picked' : 'hushed';
      }
      if (telling) return myAnswer?.optionIndex === index ? 'picked' : 'gone';
      if (isPickCorrect(question, index)) return 'correct';
      // A missed cut-off is not a wrong answer. Red here is what made the
      // lectern look scored.
      if (verdict !== 'lost' && myAnswer?.optionIndex === index) return 'wrong';
      return 'gone';
    }
    if (!myAnswer) return pending === index ? 'held' : 'idle';
    // Only the pick itself is marked. The others stay `idle` because they are
    // still live — you can change your mind until the clock stops, and dimming
    // a tile you can still press reads as "unavailable". There was a `dim`
    // state for exactly that and this is the reason nothing ever set it, so it
    // has been removed rather than left as an option someone might reach for.
    return myAnswer.optionIndex === index ? 'picked' : 'idle';
  };

  const crowdFor = (optionIndex: number): TileArrival[] =>
    shown
      .filter((arrival) => arrival.optionIndex === optionIndex)
      .map((arrival) => ({
        uid: arrival.uid,
        name: room.players[arrival.uid]?.name ?? 'Someone',
        elapsedMs: arrival.elapsedMs,
        isYou: arrival.uid === youUid,
        firstMs: arrival.firstMs,
        snap: arrival.snap,
        unlocked: arrival.elapsedMs >= windowMs,
      }));

  // Held options are dark, empty lecterns rather than no lecterns, so nothing
  // moves under a player's pointer when they light up — and empty rather than
  // merely hidden, so the words are not in the page to be read early.
  //
  // A veiled one keeps its words, hidden. Two seconds is too short to dig them
  // out of the page, and a long answer that only arrived on landing would grow
  // its lectern and push the ones below it down.
  const tiles = question.options.map((option, index) => (
    <PodiumTile
      key={`${question.id}-${index}`}
      index={index}
      text={optionsOut || veiled ? option : ''}
      state={optionsOut || veiled ? stateFor(index) : 'hushed'}
      arrivals={crowdFor(index)}
      // The clock closes the lecterns, not the first press. Expiry matters on
      // its own now: it used to be covered incidentally, because having answered
      // disabled the tiles and everyone had answered or run out of time.
      disabled={!optionsOut || revealed || clock.expired || called || locked}
      // A tap picks; a tap on the lectern you already picked locks it in.
      onPick={(picked: number) => {
        if (pending === picked) onAnswer(picked, wagering ? stake : undefined);
        else setPickState({ key: callKey, index: picked });
      }}
      order={index}
      veiled={veiled}
      led={leadMs > 0 && holdAt === 0}
      // Survey Says part two: what the room said in part one, on each lectern (G5).
      note={settled && question.survey?.counts ? `${question.survey.counts[index] ?? 0} said this` : null}
    />
  ));

  return (
    <>
      <header className={leadMs > 0 ? 'qhead qhead--led' : 'qhead'}>
        <div className="qhead__meta">
          {/* Keyed so its entrance replays, as the prompt's does. */}
          <p key={question.id} className="display display--inline">
            Question {room.index + 1}
            <span className="muted"> / {room.questions.length}</span>
          </p>
        </div>
        <div className="qhead__tags">
          {room.index === 0 && isNewRound(room.packId, today) ? <NewSticker /> : null}
          {/*
            The pack, which the card between questions used to say ("Question
            two · On the box"). Not where the category is the pack already.
          */}
          {room.packTitle && room.packTitle !== question.category ? (
            <span className="chip chip--pack">{room.packTitle}</span>
          ) : null}
          <span className="chip">{question.category}</span>
          <span className={question.difficulty === 'hard' ? 'chip chip--hard' : 'chip'}>
            {question.difficulty}
          </span>
        </div>
        {/*
          One cell, there for the whole question, so nothing under the header
          moves when the clock stops. The clock used to leave at the reveal and
          take its cell with it: 58px of header gone in one frame, and the
          prompt, the picture and all four answers jumping up to fill it
          (docs/decisions/question-screen.md).

          What the reveal puts there is your verdict: your points, and the word
          under them. It lands with the desk line, once the replay has run, and
          is hidden from a screen reader because the desk line says it already.
        */}
        <div className="qhead__clock">
          {revealed ? (
            <p
              className={
                settled || verdict === 'lost' ? 'qhead__verdict qhead__verdict--in' : 'qhead__verdict'
              }
              data-tone={telling ? 'silent' : verdict}
              aria-hidden="true"
            >
              {/* Same rule as the desk: a number only where the score moved. */}
              {!telling && (gotItRight || myDelta < 0) ? (
                <span className="qhead__points">
                  {myDelta < 0 ? '−' : '+'}
                  {Math.abs(myDelta).toLocaleString('en-GB')}
                </span>
              ) : null}
              <span className="qhead__word">{stampWord}</span>
            </p>
          ) : joinedMidQuestion ? (
            /*
              No arc for somebody who walked in on the question. Their clock
              started when they arrived, so it would count down a window the
              room does not have left and then be cut off by a reveal several
              seconds early — which reads as the round jumping rather than as
              arriving late.
            */
            <p className="muted hint">
              You joined mid-question, so this one is scored as if you answered on the buzzer.
            </p>
          ) : (
            <ArcTimer
              // The answering time, full and still until the answers land.
              secondsLeft={Math.ceil(Math.min(windowMs, clock.remainingMs) / 1000)}
              remainingMs={Math.min(windowMs, clock.remainingMs)}
              totalMs={windowMs}
            />
          )}
        </div>
      </header>

      {/*
        Full width, under the header. The ladder column is 8.5rem on a laptop,
        which cannot hold a sentence, and on a phone the rung labels are hidden,
        so this is the line that says the climb stopped.
      */}
      {room.ladderNotices?.map((line) => (
        <p className="ladder-notice" role="status" key={line}>
          {line}
        </p>
      ))}

      {/*
        Sealed only while the question is open.

        What this buys is narrow and worth stating exactly: it kills
        select → copy → paste into a search box or an LLM, which takes about
        four seconds and is the only cheat anybody in an office would actually
        try mid-question. It stops nothing else — view-source, DevTools, the
        network tab, a screenshot through OCR, or simply typing the question out
        all still work. Anyone willing to do those was already willing to
        harvest OpenTDB, which is the real ceiling and is documented as such in
        the handover.

        It lifts at the reveal rather than staying on, because by then the
        answer is on screen anyway and copying a good question to send to
        somebody afterwards is a thing people legitimately do. The cheat window
        is exactly the answering window, so that is exactly how long the lock
        lasts.

        `onCopy` as well as the CSS: `user-select: none` stops a mouse
        selection, and a keyboard select-all plus ⌘C would otherwise still put
        the prompt on the clipboard.
      */}
      <div
        className={['qgrid', revealed ? '' : 'qgrid--sealed', leadMs > 0 ? 'qgrid--led' : ''].filter(Boolean).join(' ')}
        onCopy={revealed ? undefined : (event) => event.preventDefault()}
        onCut={revealed ? undefined : (event) => event.preventDefault()}
      >
        <div className="stack">
          {/* Keyed on the question so the CSS entrance replays for each new one. */}
          {question.survey ? (
            <p className="eyebrow">
              {telling ? 'Tell us — there’s no right answer' : 'We asked the office…'}
            </p>
          ) : null}
          <h1 key={question.id} className={promptClassName(bonus ? BONUS_PROMPT : question.prompt)}>
            {bonus ? BONUS_PROMPT : question.prompt}
          </h1>

          {/*
            Above the picture, not under it. On a 375px phone the keyboard
            covers the bottom two-fifths, and a box under the still sits in
            that band. Up here the picture and the lecterns move together when
            the box goes, so the two stay aligned.
          */}
          {calling ? (
            <form
              className="call"
              onSubmit={(event) => {
                event.preventDefault();
                if (!leadOver || called || clock.expired || draft.trim() === '') return;
                const index = matchTypedAnswer(draft, question.options);
                setLockedCall(callKey);
                onAnswer(index, wagering ? stake : undefined);
              }}
              onCopy={(event) => event.stopPropagation()}
              onCut={(event) => event.stopPropagation()}
            >
              <label className="field__label" htmlFor={`call-${question.id}`}>
                Call it
              </label>
              <div className="call__row">
                <input
                  id={`call-${question.id}`}
                  className="input"
                  value={draft}
                  autoComplete="off"
                  autoCapitalize="off"
                  autoCorrect="off"
                  spellCheck={false}
                  enterKeyHint="done"
                  maxLength={80}
                  placeholder="Type what you see"
                  disabled={!leadOver || called || clock.expired}
                  onChange={(event) => setDraftState({ key: callKey, text: event.target.value })}
                  onFocus={(event) => event.currentTarget.scrollIntoView({ block: 'nearest' })}
                />
                <button
                  type="submit"
                  className="btn btn--primary"
                  disabled={!leadOver || called || clock.expired || draft.trim() === ''}
                >
                  Call it
                </button>
              </div>
              <p className="muted hint">Final. A wrong call loses it. The options arrive at halfway.</p>
            </form>
          ) : null}

          {/*
            Where a picture question shows its picture, a melody question offers
            its tune again. Above the lecterns because it belongs to the
            question, not to the answer; disabled with them at the buzzer rather
            than removed, so nothing jumps when the clock runs out. Hidden at the
            reveal: by then the tune is the answer's business, not the player's.
          */}
          {hasTune && !revealed ? (
            <div className="stack">
              {/*
                The browser refused to start the clip, which it does silently —
                so without this line the question is fifteen seconds of nothing
                with no explanation. The button below is the way back in and it
                was always there; what was missing was any reason to press it.
                See the note on `previewBlocked` in src/lib/sound.ts.
              */}
              {previewBlocked && !muted ? (
                <p className="nudge hint" role="status">
                  Your browser held the sound back until you press something.
                </p>
              ) : null}
              <div className="btn-row">
                {/*
                  There before a sleeve's song is, disabled and saying what is
                  coming, so nothing moves under a player's pointer when it
                  arrives.
                */}
                <button
                  type="button"
                  className={previewBlocked && !muted ? 'btn' : 'btn btn--ghost'}
                  disabled={clock.expired || !tuneOut}
                  onClick={replayTune}
                >
                  {tuneOut
                    ? playLabel(muted, previewBlocked)
                    : leadOver
                      ? 'Song from the album at halfway'
                      : 'Coming up'}
                </button>
              </div>
            </div>
          ) : null}

          {/*
            Apple's condition (iii): a song preview carries "provided courtesy
            of iTunes".

            Shown whenever the question has a preview, playing or not, because
            the alternative is deciding per-frame whether the clip is currently
            audible. It names nothing and gives nothing away — the string is
            fixed. This was simply never implemented: the round shipped on 9
            September 2026 meeting five of the six conditions, and nobody had
            read the sixth. See docs/decisions/known-limits.md.
          */}
          {hasPreview ? (
            <p className="tune-credit">Provided courtesy of iTunes</p>
          ) : null}

          {/*
            The store link is one tap from the answer, so it waits for the
            reveal — on a sleeve and on a tune alike.

            "View in Apple Music" under *Which album is this?* opens the
            album's own page. It sat on screen for the whole answering window,
            on all 44 sleeves and all 177 tunes. Greg, 22 September 2026: "it
            literally tells you the answer." At the reveal it costs nothing and
            still carries the link.

            **This is a decision against one clause of Apple's terms, taken
            knowingly.** The iTunes Search API allows previews and album art on
            six conditions; one is that they sit proximate to a store badge
            linking to the purchase page. Apple defines neither "proximate" nor
            anything about timing, so a badge at the reveal is unaddressed
            rather than plainly refused — but it is not the reading Apple would
            argue for. Greg's call, 22 September 2026, on being shown that the
            two conditions the round *cannot* meet are the ones about promoting
            the item and not using it for independent entertainment — which a
            quiz fails whatever the badge does. Weighed and recorded in
            docs/decisions/tunes-round.md; the whole exposure is in
            docs/decisions/known-limits.md.
          */}
          {question.storeUrl && revealed ? (
            <StoreBadge href={question.storeUrl} kind={hasPreview ? 'listen' : 'view'} />
          ) : null}

          {/*
            The picture and the lecterns sit side by side on a wide screen.

            Stacked, the still is capped at 28rem and the lecterns fill the row
            beneath it. Measured on a 1512px laptop that is a 448px picture in a
            965px card, with **517px of the row beside it empty** and 12px
            between the picture and the top lectern. Greg, 21 September 2026:
            the pictures are "a bit small". They were, and the room to fix it
            was already there and going unused.

            Only where there *is* a picture. A text or tune question has nothing
            to put in the left column, and splitting the row for one would leave
            its lecterns at half width for no reason at all.
          */}
          <div className={hasStill ? 'qsplit qsplit--split' : 'qsplit'}>
            {question.image || question.artworkUrl ? (
              <PicturePrompt
                jigsaw={Boolean(room.jigsawEnabled && question.jigsaw)}
                bonus={bonus}
                questionId={question.id}
                gameId={room.gameId ?? ''}
                elapsedMs={answeringElapsedMs}
                durationMs={windowMs}
                revealed={revealed}
                {...(question.image ? { image: question.image } : {})}
                {...(question.imageWidth !== undefined ? { imageWidth: question.imageWidth } : {})}
                {...(question.imageHeight !== undefined ? { imageHeight: question.imageHeight } : {})}
                {...(question.artworkUrl ? { artworkUrl: question.artworkUrl } : {})}
                {...(question.posterCrop ? { posterCrop: true } : {})}
                {...(question.credit ? { credit: question.credit } : {})}
                tmdb={behavingAs === 'screens'}
              />
            ) : null}

            <div className="qsplit__answers">

            {/*
              There was a gloss-floor reflection here — a flipped second copy of
              the podium. Removed rather than tuned: the only part of a tile worth
              reflecting is the letter chip and its label, which sit mid-tile, so
              any setting that showed them rendered legible upside-down text and
              read as a rendering fault. Clipping tighter to avoid that reflected
              nothing but flat panel edges, which read as a stray empty box. There
              is no value between the two that looks like a floor.
            */}
            {/*
              The stake sits above the lecterns rather than beside them, because
              it has to be settled *before* the answer — picking a lectern is what
              commits it, and a control below the thing it modifies reads as
              something you do afterwards. Hidden once the answer is out: at the
              reveal it is a fact, not a choice, and the ticker already tells it.
            */}
            {wagering && !revealed ? (
              <div className="stack wager">
                <p className="eyebrow">
                  The last question &mdash; how much of your {held.toLocaleString('en-GB')} are you
                  staking?
                </p>
                <div className="btn-row">
                  {WAGER_SHARES.map((share) => (
                    <button
                      type="button"
                      key={share}
                      className={share === stake ? 'btn' : 'btn btn--ghost'}
                      // Locked with the lecterns, so a stake cannot be moved after
                      // the clock has run out on the answer it belongs to.
                      // Shut with the lecterns once the answer is locked in: the
                      // stake rides the lock and is as final as it is.
                      disabled={clock.expired || called || locked}
                      aria-pressed={share === stake}
                      onClick={() => setWager(share)}
                    >
                      {share === 0 ? 'Nothing' : `${share}%`}
                    </button>
                  ))}
                </div>
                <p className="muted hint">
                  {stake === 0
                    ? bonus
                      ? 'Playing it safe — a bonus is still worth double.'
                      : 'Playing it safe — this one is worth the usual 1,000.'
                    : `${stakeFor(held, stake).toLocaleString('en-GB')} points on the line.`}
                </p>
              </div>
            ) : null}

            {bonus && !revealed ? (
              <p className="nudge hint" role="status">
                Double points. Guess as the squares come off.
              </p>
            ) : null}

            <div className={optionsAreWordy(question.options) ? 'podium podium--wordy' : 'podium'}>{tiles}</div>

            </div>
          </div>
        </div>

        <Ladder questions={room.questions} current={room.index} />
      </div>

      <p className="legend" aria-hidden="true">
        {optionsOut ? (
          <span>
            {/* As many letters as lecterns: Higher or Lower has two. */}
            <kbd>A</kbd>–<kbd>{String.fromCharCode(64 + optionCount)}</kbd> answer
          </span>
        ) : null}
        {hasTune && !revealed ? (
          <span>
            <kbd>R</kbd> hear it again
          </span>
        ) : null}
        {isQuizmaster ? (
          <span>
            <kbd>Space</kbd>
            {revealed ? onwards.key : 'reveal'}
          </span>
        ) : null}
      </p>

      {/*
        The desk. One strip carrying your own state, how much of the room has
        committed, and — for whoever is running it — the transport. Lit along
        its top edge like the rig bar above the stage, so the controls read as
        part of the set rather than as a form at the bottom of a page.
      */}
      <div className="transport">
        {/*
          Above the controls rather than beside them, because this row wraps: a
          full office is ten names, and they need the width of the strip on a
          phone rather than whatever the button leaves over.
        */}
        {revealed ? (
          /*
            Keyed on the question, so a new one asks again rather than showing
            the last one's answer. Cheaper and clearer than lifting the choice
            into state the parent would then have to reset.
          */
          <QuestionVote key={room.index} onVote={onVote} />
        ) : (
          <AnswerLamps
            players={room.players}
            lit={lamps ?? new Set(Object.keys(room.answers))}
            youUid={youUid}
            benched={room.benched}
            onBoot={isQuizmaster ? onBoot : undefined}
          />
        )}

        {revealed && settled && question?.chaser && question.correctIndex !== null ? (
          <p className="chaser-line" aria-live="polite">
            Mr Fries 🍟 said “{question.options[question.chaser.pick] ?? '?'}”
            {question.chaser.pick === question.correctIndex ? ' — right' : ' — wrong'}
            {question.chaser.roomTook ? ', and the room took it' : ', and the room didn’t'}
            {' · '}
            {chaserTally(chaserScore(room.questions))}
          </p>
        ) : null}
        <Commentary room={room} moment="reveal" speakHere={isQuizmaster} show={revealed && settled} />
        <div className="row row--between">
          {/*
          Mounted for the whole reveal rather than swapped in when the verdict
          lands, so the delta has somewhere to count up from: ScoreTicker only
          animates on a change, and a ticker that mounts already holding its
          final number just prints it.
        */}
          <div className="said">
            <p className="tally">
              {revealed ? (
                <span
                  className={settled || verdict === 'lost' ? 'verdict verdict--in' : 'verdict'}
                  data-tone={telling ? 'silent' : verdict}
                >
                  {verdictLabel}
                  {/*
                    A lost stake has to show its number too. The `+` used to be
                    hardcoded next to `gotItRight`, so a player who staked half
                    their score and got it wrong was told "Wrong" and nothing else
                    — the largest points swing in the game, and the only one the
                    screen stayed silent about. The ticker counts the magnitude and
                    the sign is fixed text, so it never animates through zero.
                  */}
                  {gotItRight || myDelta < 0 ? (
                    <>
                      {myDelta < 0 ? ' · −' : ' · +'}
                      <ScoreTicker value={settled ? Math.abs(myDelta) : 0} />
                    </>
                  ) : null}
                  {settled && gotItRight && streak >= STREAK_SHOWN_FROM ? (
                    <span className="streak">{streak} in a row</span>
                  ) : null}
                </span>
              ) : clock.expired ? (
                // Before `myAnswer`, not after it. The lecterns disable on expiry
                // (see the grid below), so a player who had answered was being told
                // "You can still change it" next to four dead tiles — the app
                // contradicting itself at exactly the moment the room is waiting and
                // wondering whether something has broken.
                'Time’s up'
              ) : called ? (
                // A call is final, including a wrong one. The lecterns stay shut
                // for this player when the options arrive.
                'Called — you can’t change it'
              ) : myAnswer ? (
                'Locked in'
              ) : pending !== null ? (
                // Said, because a pick that looks chosen but is not will otherwise
                // be left there, and ranked last when it locks itself.
                'Tap it again, or press Enter, to lock it in'
              ) : !leadOver ? (
                'Answers coming up'
              ) : calling ? (
                'Call it, or wait'
              ) : (
                'Pick an answer'
              )}
            </p>

            {/*
              Where you are and how that moved you, beside the points it paid. Up
              for the whole reveal and seen when the verdict lands, as the verdict
              is, so nothing on the desk moves when it does.
            */}
            {placed ? (
              <p
                className={settled ? 'ownline ownline--in' : 'ownline'}
                data-dir={!placed.moved ? 'level' : placed.moved > 0 ? 'up' : 'down'}
              >
                {ownLineWords(placed)}
              </p>
            ) : null}
          </div>

          {stealLine ? (
            <p className={settled ? 'steal steal--in' : 'steal'}>{stealLine}</p>
          ) : null}

          {isQuizmaster ? (
            <div className="btn-row">
              {/*
                Nobody in the room needs telling who is driving, but the person
                driving does — it is the difference between waiting for the
                quizmaster and being the quizmaster.
              */}
              <span className="onair" aria-hidden="true">
                <span className="onair__lamp" />
                On air
              </span>

              {/*
                Skip is deliberately not exposed. The rules cannot restrict
                writes to the quizmaster without storing their uid, so a button
                here is a button anyone in DevTools can press — and one player
                who dislikes a question should not be able to void it for the
                room. The engine action stays (and stays tested) in case it is
                wanted behind a proper permission model later.
              */}
              {revealed && offerTable ? (
                <button type="button" className="btn btn--ghost btn--small" disabled={!nextReady} onClick={onTable}>
                  Show the table
                </button>
              ) : null}
              {/*
                Keyed apart, so the one that was pressed leaves with its focus.
                One element for both would hold the focus and be disabled under
                it, and a disabled button swallows the keys a question is
                answered with.
              */}
              {revealed ? (
                <button key="next" type="button" className="btn btn--primary" disabled={!nextReady} onClick={onNext}>
                  {onwards.button}
                </button>
              ) : (
                /*
                  Revealing early is no longer possible, and that is the price
                  of the vault: the rules refuse to confirm an answer until the
                  server agrees the room's answer window is up, and no
                  device — this one included — holds it before then. The button
                  stays visible as a retry for a reveal that errored, since the
                  clock running out fires one automatically.
                */
                <button
                  key="reveal"
                  type="button"
                  className="btn btn--primary"
                  disabled={!clock.expired || revealing}
                  onClick={onReveal}
                >
                  {!clock.expired
                    ? `Reveal in ${clock.secondsLeft}s`
                    : revealing
                      ? 'Revealing…'
                      : 'Reveal'}
                </button>
              )}
            </div>
          ) : revealed ? (
            /*
              The quizmaster's desk carries the button onwards here; without
              this the slot is simply empty, so the one screen where the whole
              room is waiting on one person is the only one that does not say
              so. The lobby, the scoreboard and the final screen all do.
            */
            <p className="muted">Waiting for the quizmaster to {onwards.waiting}…</p>
          ) : null}
        </div>
      </div>
    </>
  );
}
