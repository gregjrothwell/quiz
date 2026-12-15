import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signInAnonymously } from 'firebase/auth';
import {
  increment as rtdbIncrement,
  onDisconnect,
  onValue,
  ref as rtdbRef,
  remove as rtdbRemove,
  set as rtdbSet,
  update as rtdbUpdate,
} from 'firebase/database';
import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  onSnapshot,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  type DocumentData,
} from 'firebase/firestore';
// The claim goes over Lite, as the vault's candidates do: a write the
// rules refuse is a 403 on its own request there, and does not close the main
// SDK's write stream under the answers. See `resolveAnswer` in vault.ts.
import {
  doc as liteDoc,
  serverTimestamp as liteServerTimestamp,
  writeBatch as liteWriteBatch,
} from 'firebase/firestore/lite';
import { firebaseAuth, firestore, realtimeDb, vaultFirestore } from '../firebase';
import {
  CLAIM_RETRY_MS,
  planClaim,
  resolveHost,
  successorOnLeave,
} from '../engine/host';
import { reduce, type Action } from '../engine/reducer';
import { foldActions } from '../host/moves';
import { everyoneLockedIn } from '../host/due';
import { lockDocPath, lockStampsFrom, writeLock } from './locks';
import { carryFirstMs, firstTouchOf, type AnswerDoc } from '../engine/answers';
import {
  answerDocFrom,
  lampKey,
  liveAnswersFromRoom,
  openedAtMillis,
  toPersisted,
  toRoomState,
  toUpdate,
  type PersistedRoom,
} from './roomDoc';
import { forgetRoom, rememberRoom, rememberedRoom } from './rememberedRoom';
import { rememberedPlayingWith, rememberedSquad } from './rememberedSquad';
import { sideFor } from '../engine/squadScore';
import {
  estimateSkew,
  questionOriginMs,
  rememberDelta,
  type ClockDeltas,
} from '../engine/roomClock';
import { warmDelayMs, WARM_EVERY_MS } from '../engine/keepWarm';
import { createQ1Tracer, deviceFrom, type Q1Tracer, type RoundStartTiming } from '../engine/q1Trace';
import { networkType, recordQ1Trace, refusalCode, windowSize } from './q1Trace';
import { planJoin, planSeatSquad } from '../engine/join';
import { answeringMs, leadInMs } from '../engine/leadIn';
import { isCall, optionsAtMs } from '../engine/optionsHold';
import { questionPack } from '../engine/randomRound';
import {
  createRoom,
  currentQuestion,
  isWagerQuestion,
  questionDurationMs,
  type RoomState,
} from '../engine/state';
import {
  EMPTY_LOBBY_VOTE,
  highlightFor,
  lobbyVotePath,
  readLobbyVote,
  voteGenOf,
  type LobbyVoteView,
} from '../engine/packVote';
import { randomRoomCode } from '../engine/roomCode';
import type { PackId } from '../questions/types';
import { playerIdFor } from './identity';
import { rememberName, rememberedName } from './rememberedName';

/**
 * What this device knows about the question in play: when it first heard about
 * it, and when the server says it opened.
 *
 * `openedAtMs` is null on any snapshot that has not carried the server's stamp
 * yet, which is every pending write and the first delivery on the device that
 * opened the question.
 */
interface QuestionConfirmation {
  key: string;
  at: number;
  openedAtMs: number | null;
}

export type ConnectionState = 'connecting' | 'ready' | 'error';

export interface UseRoom {
  uid: string | null;
  room: RoomState | null;
  /**
   * The room this tab is in, which is set a beat before {@link room} is — it is
   * restored from storage on the first render, where `room` waits for a
   * snapshot.
   *
   * Exposed for exactly one caller: the auto-join in `App` must not fire a stale
   * join link at a tab that is already restoring a different room, and `room`
   * alone leaves a window in which it would.
   */
  code: string | null;
  connection: ConnectionState;
  error: string | null;
  /**
   * Why the answers listener stopped, or null while it runs. A refused listener
   * is closed by the SDK and never fires again, so before this the answers
   * simply stopped arriving — on the host, the reveal then waits on
   * `answersReady` with nothing on screen to say why.
   */
  answersError: string | null;
  isQuizmaster: boolean;
  /**
   * Whether a question has ever opened in this room, so its last round is what
   * the next lobby starts from (docs/decisions/house-round.md). Off `openedAt`,
   * which `reset` leaves alone: the modes it leaves cannot say, because a last
   * round with everything off reads like a room nobody has played in.
   */
  played: boolean;
  /**
   * Who has answered the question in play, as uids: the RTDB lamps (W3), plus
   * every answer this device can read. Since W3 a player reads only their own
   * answer before the reveal, so the lamps are how they see the room commit.
   */
  lamps: ReadonlySet<string>;
  /**
   * Whether this device holds every answer to the question in play, read from
   * the server. Always true where it never reads them all; false for a host
   * whose listener has not delivered yet — a player who has just claimed the
   * chair mid-question, above all — so the reveal cannot score an empty room.
   */
  answersReady: boolean;
  /**
   * The early reveal (docs/decisions/early-reveal.md): every seat has locked in on
   * this opening of the question in play, as the server's locks document says and
   * as the vault's rule will read it, and every answer is in this device's hands.
   * Heard only on the device that reveals; false everywhere else.
   */
  everyoneLocked: boolean;
  /**
   * False when this device cannot write its presence entry, which means players
   * who close a tab will linger in the lobby. The game itself is unaffected.
   */
  presenceWorking: boolean;
  /**
   * When this device received the first **server-confirmed** snapshot of the
   * question now in play, on its own clock. Null until one arrives.
   *
   * This is not the same as when the question appeared on screen, and the
   * difference is the whole reason it exists. Firestore's latency compensation
   * delivers a write back as a local snapshot before the server has seen it, so
   * the device that *opened* the question — always the quizmaster, always the
   * one that reveals — sees it a round trip before `openedAt` is stamped. Its
   * countdown therefore expires marginally *before* the vault's gate opens, and
   * the reveal is refused. See `src/engine/revealGate.ts` for the ordering
   * argument and the live measurements behind it.
   */
  questionConfirmedAt: number | null;
  /**
   * When the question in play opened, translated onto **this device's clock** —
   * so every screen in the room counts the same window from the same moment
   * however late its own snapshot arrived.
   *
   * Null whenever that cannot be worked out, and the caller then counts from its
   * own arrival exactly as it always did. See `src/engine/roomClock.ts`.
   */
  questionOriginAt: number | null;
  createAndJoin: (name: string) => Promise<string>;
  join: (code: string, name: string) => Promise<void>;
  leave: () => Promise<void>;
  dispatch: (action: Action | Action[]) => Promise<void>;
  submitAnswer: (optionIndex: number, elapsedMs: number, wager?: number) => Promise<void>;
  /** The quizmaster's timings for the round being started, for the question-one trace. */
  noteRoundStart: (timing: RoundStartTiming) => void;
  writeOwnSquad: (squad: string) => Promise<void>;
  /** This player's lobby vote, or null to take it back. */
  writeOwnVote: (packId: PackId | null) => Promise<void>;
  /** The quizmaster's highlighted pack, shown to the room. */
  writeBrowsing: (packId: PackId | null) => Promise<void>;
  /**
   * The quizmaster boots a seat the room is waiting on, or brings it back. One
   * field path, so it cannot clobber anything else on the room; the rules let
   * only the host write it. docs/decisions/early-reveal.md.
   */
  benchSeat: (seat: string, booted: boolean) => Promise<void>;
  /** The quizmaster locks the room (true) or opens it (false). */
  lockRoom: (locked: boolean) => Promise<void>;
}

function roomDoc(code: string) {
  return doc(firestore(), 'rooms', code);
}

function answersCollection(code: string) {
  return collection(firestore(), 'rooms', code, 'answers');
}

function presenceRef(code: string, uid: string) {
  return rtdbRef(realtimeDb(), `presence/${code}/${uid}`);
}

function lampsRef(code: string, key: string) {
  return rtdbRef(realtimeDb(), `lamps/${code}/${key}`);
}

/**
 * Takes the chair: `hostUid` and a fresh beat, in one batch, so a second
 * claimant finds the beat fresh and is refused. The rules allow it only once
 * the old beat is 75 s old (`claim()` in firestore.rules).
 */
async function claimChair(code: string, uid: string): Promise<void> {
  const db = vaultFirestore();
  const batch = liteWriteBatch(db);
  batch.update(liteDoc(db, 'rooms', code), { hostUid: uid });
  batch.set(liteDoc(db, 'rooms', code, 'host', 'beat'), { at: liteServerTimestamp() });
  await batch.commit();
}

/** What the answers listener last delivered, and for which feed. */
interface AnswersFeed {
  key: string;
  docs: Record<string, AnswerDoc>;
  /** Delivered from the server rather than the local cache. */
  fromServer: boolean;
}

interface LampsFeed {
  key: string;
  lit: ReadonlySet<string>;
}

const NO_LAMPS: ReadonlySet<string> = new Set();
const NO_ANSWERS: Record<string, AnswerDoc> = {};

/**
 * How long a finished room is kept before a TTL policy may remove it.
 *
 * The room is disposable the moment its game ends — the season row is what
 * outlives it, and that lives somewhere else entirely. What the retention buys
 * is being able to look back at what a room actually did after somebody
 * complains about it, which is a question that has come up more than once.
 *
 * A month is long enough for that and short enough that colleagues' names are
 * not sitting on a public project indefinitely. Change it here; the policy in
 * the Google Cloud console names the field, never a duration.
 */
const ROOM_RETENTION_MS = 30 * 24 * 60 * 60 * 1_000;

/** What a player sees when the quizmaster has locked the room (PROJ-236; wording approved by Greg, 15 Dec 2026). */
export const ROOM_LOCKED_MESSAGE = 'This room is locked. Ask the quizmaster to unlock it.';


export function useRoom(): UseRoom {
  const [uid, setUid] = useState<string | null>(null);
  const [persisted, setPersisted] = useState<PersistedRoom | null>(null);
  /**
   * Keyed by question so the moment belongs to the question it was measured for,
   * the same shape the reveal retry counter uses. A bare timestamp would survive
   * into the next question and open its gate early.
   */
  const [questionConfirmed, setQuestionConfirmed] = useState<QuestionConfirmation>({
    key: '',
    at: 0,
    openedAtMs: null,
  });
  /**
   * One reading per question of how far after `openedAt` this device saw it, for
   * working out its own clock offset from the server. See `roomClock.ts`.
   */
  const [clockDeltas, setClockDeltas] = useState<ClockDeltas>({});
  const [answersFeed, setAnswersFeed] = useState<AnswersFeed>({ key: '', docs: {}, fromServer: false });
  const [answersFailure, setAnswersFailure] = useState<{ key: string; message: string } | null>(null);
  const [lampsFeed, setLampsFeed] = useState<LampsFeed>({ key: '', lit: NO_LAMPS });
  /*
    Restored on the first render rather than in an effect, and that ordering is
    load-bearing: the auto-join in `App` refuses while this tab is already in a
    room, and an effect would leave a window where the room was null and a stale
    join link could fire for a different room entirely.

    Session storage, so this is *this tab tonight* and not this browser — see
    `rememberedRoom`.
  */
  const [code, setCode] = useState<string | null>(() => rememberedRoom() || null);
  const [connection, setConnection] = useState<ConnectionState>('connecting');
  const [error, setError] = useState<string | null>(null);

  const [presenceWorking, setPresenceWorking] = useState(true);
  /**
   * The lobby vote generation this tab has heard, and what was under it.
   * Keyed by room and generation so a snapshot from the previous one — or from
   * the previous room — cannot paint its votes onto the lobby now showing.
   */
  const [heardVote, setHeardVote] = useState<{ key: string; view: LobbyVoteView }>({
    key: '',
    view: EMPTY_LOBBY_VOTE,
  });

  /*
    Seeded from storage, not left empty.

    A reload restores the room but not this ref, and the rejoin effect below
    writes `nameRef.current` back into the players map when the reaper has
    removed somebody who is still playing. Empty, that puts a nameless plate on
    everybody's board — a bug the reload fix would have introduced rather than
    found.
  */
  const nameRef = useRef<string>(rememberedName());

  /**
   * The newest room this client has seen, for `dispatch` to fold over.
   *
   * A callback holds the room from the render that made it, which is fine for
   * an action dispatched straight away and wrong for one dispatched after an
   * await. The reveal is the case that matters: `handleReveal` asks the vault
   * first, which is up to four writes one after another, and every answer that
   * lands during it belongs to a room object that closure will never see. See
   * `dispatch`.
   */
  const roomRef = useRef<RoomState | null>(null);
  /** The `voteGen` the room document currently names. Writes go under it. */
  const voteGenRef = useRef('0');

  /**
   * This client's place in the queue, remembered so that coming back from a
   * reap does not cost the quizmaster their role — `resolveQuizmaster` picks
   * the longest-present player, and a fresh `joinedAt` would send them to the
   * back.
   *
   * **Stamped with the room it was earned in, and only ever restored into that
   * same room.** This ref outlives a room: it is never cleared, so a tab that
   * has been in one room carries that room's timestamp into the next one it
   * joins. Room 6JA5 on 17 August 2026 has a player whose `joinedAt` is the
   * millisecond they created an entirely different room — they made one by
   * accident, left it, and joined the real one with the number still in hand.
   * That reading is what decides the quizmaster, so a browser that had been
   * sitting in an earlier room could walk into a round already under way and
   * take the transport off the person running it.
   */
  const joinedAtRef = useRef<{ code: string; joinedAt: number } | null>(null);

  /** Guards against stacking rejoin writes while one is already in flight. */
  const rejoiningRef = useRef(false);

  /*
    The question-one trace (docs/decisions/cass-q1.md). Made once, stable, and
    fed from the room listener and `submitAnswer`. The refs beside it are what
    those two need and cannot take as dependencies: the listener is scoped to
    the room code alone.
  */
  const [tracer] = useState<Q1Tracer>(() =>
    createQ1Tracer({
      now: Date.now,
      write: (trace) => void recordQ1Trace(vaultFirestore(), trace),
    }),
  );
  const uidRef = useRef<string | null>(null);
  const clockDeltasRef = useRef<ClockDeltas>({});
  /** The RTDB's `.info/serverTimeOffset`: local + this = server. */
  const serverOffsetRef = useRef<number | null>(null);
  /** When the page last became visible; null while it is hidden. */
  const visibleSinceRef = useRef<number | null>(null);
  /** When a keep-warm last went out, and when one was last acknowledged. */
  const warmSentAtRef = useRef<number | null>(null);
  const warmAckedAtRef = useRef<number | null>(null);

  // Anonymous auth gives every browser a durable uid with no sign-up, which is
  // also what makes an accountless cross-session leaderboard possible later.
  useEffect(() => {
    return onAuthStateChanged(firebaseAuth(), (user) => {
      if (user) {
        setUid(user.uid);
        setConnection('ready');
        return;
      }
      signInAnonymously(firebaseAuth()).catch((cause: unknown) => {
        setConnection('error');
        setError(cause instanceof Error ? cause.message : 'Could not sign in');
      });
    });
  }, []);

  // What the trace reads from the room listener, kept current.
  useEffect(() => {
    uidRef.current = uid;
  }, [uid]);
  useEffect(() => {
    clockDeltasRef.current = clockDeltas;
  }, [clockDeltas]);

  // Visibility, for the trace: a phone woken as the question opens is one of
  // the stories the trace has to tell apart.
  useEffect(() => {
    const note = (): void => {
      visibleSinceRef.current = document.visibilityState === 'visible' ? Date.now() : null;
    };
    note();
    document.addEventListener('visibilitychange', note);
    return () => document.removeEventListener('visibilitychange', note);
  }, []);

  // The server's clock, independently of `openedAt`, so the trace can take
  // the skew out of "how late did this device see question one". A local
  // `.info` path: no reads, no rules. Only while in a room, so the landing page
  // still opens no Realtime Database connection.
  useEffect(() => {
    if (!code) return;
    return onValue(rtdbRef(realtimeDb(), '.info/serverTimeOffset'), (snapshot) => {
      const offset: unknown = snapshot.val();
      serverOffsetRef.current = typeof offset === 'number' ? offset : null;
    });
  }, [code]);

  // Room document: one listener per client, updated only on phase transitions.
  useEffect(() => {
    if (!code) return;

    return onSnapshot(
      roomDoc(code),
      // `includeMetadataChanges` is what makes `hasPendingWrites` mean anything.
      // Without it the server's acknowledgement of a write this device made is
      // never delivered, because the document did not change — and that
      // acknowledgement is precisely the moment the reveal has to wait for.
      // Metadata changes are local events, so this costs no extra reads.
      { includeMetadataChanges: true },
      (snapshot) => {
        /*
          A room that is not there any more is one to stop claiming to be in.

          It matters now that the code is restored from storage: without this a
          tab that had been in a room since pruned would hold a dead code for
          ever, which is only untidy on its own — but `code` is what tells the
          auto-join this tab is busy, so a dead one would quietly stop a
          perfectly good join link from working.
        */
        if (!snapshot.exists()) {
          forgetRoom();
          setCode(null);
          setPersisted(null);
          return;
        }

        const data = snapshot.data() as PersistedRoom;
        setPersisted(data);

        // The trace notes where the room has got to on every snapshot, pending
        // or not: the quizmaster's own reveal reaches its screen as a local
        // snapshot first, and that is when its device saw it.
        if (data) {
          tracer.sawRoom({
            gameId: data.gameId ?? null,
            phase: data.phase,
            index: data.index,
            scoredUids: Object.keys(data.lastDeltas ?? {}),
          });
        }

        // Recorded per question, and only from a snapshot the server has
        // acknowledged. `??=` inside the guard keeps the *first* such moment
        // rather than the latest, since a later update to the same question
        // would push the reveal further out for no reason.
        if (!data || data.phase !== 'question' || snapshot.metadata.hasPendingWrites) return;
        const key = `${data.gameId ?? ''}:${data.index}`;
        // Read once: two calls a line apart would put a millisecond of nothing
        // into a measurement whose whole job is to be a millisecond reading.
        const at = Date.now();
        const openedAtMs = openedAtMillis(snapshot.data());

        // Before this question's own reading is folded in: the trace works out
        // the clock's correction itself, from the readings held until now.
        const traceUid = uidRef.current;
        if (traceUid) {
          tracer.sawQuestion({
            gameId: data.gameId ?? null,
            roomCode: code,
            uid: traceUid,
            index: data.index,
            durationMs: questionDurationMs(data),
            openedAtMs,
            arrivedAt: at,
            serverOffsetMs: serverOffsetRef.current,
            priorDeltas: clockDeltasRef.current,
            visibleSince: visibleSinceRef.current,
            device: deviceFrom(navigator.userAgent),
            network: networkType(),
            lastWarmAt: warmAckedAtRef.current,
            window: windowSize(),
          });
        }

        setQuestionConfirmed((current) =>
          current.key === key ? current : { key, at, openedAtMs },
        );

        // `arrival − openedAt` is this device's skew plus that question's
        // latency. The minimum across a round is the skew on its own, because
        // latency is never negative.
        if (openedAtMs !== null) {
          setClockDeltas((held) => rememberDelta(held, key, at - openedAtMs));
        }
      },
      (cause) => {
        setConnection('error');
        setError(cause.message);
      },
    );
  }, [code, tracer]);

  /*
    Who this device is in the room, read straight off the document so the
    answers listener below can depend on it without depending on the answers.

    W3: the host reads every answer, everybody else reads their own, and the
    rules refuse anything more. A room made before W3 has no `hostUid`, and
    there every client reads every answer as it always did, so a round in
    flight when the deploy lands plays on unchanged (AC11).
  */
  const roomHostUid = persisted ? (persisted as { hostUid?: unknown }).hostUid : undefined;
  const hostUid = typeof roomHostUid === 'string' ? roomHostUid : null;
  // Not before the room has been read. Until then `hostUid` is unknown, not
  // absent, and a joiner took it for a pre-W3 room: it listed every answer and
  // the rules refused it. When the chair later passed to that joiner, the same
  // query listened again never came back from the server (fromCache stayed
  // true, no error), so the reveal waited forever. Seen in CI on 15 Oct; the
  // SDK's reason is not established, only that gating here cures it (AC8).
  const roomKnown = persisted !== null;
  const readsAll = roomKnown && (hostUid === null || hostUid === uid);
  const feedKey = code && uid ? `${code}:${readsAll ? '*' : uid}` : '';

  // Answers subcollection: the whole of it for whoever may read it, otherwise
  // this player's own document.
  useEffect(() => {
    if (!code || !uid || !roomKnown) return;
    const key = `${code}:${readsAll ? '*' : uid}`;

    if (readsAll) {
      return onSnapshot(answersCollection(code), { includeMetadataChanges: true }, (snapshot) => {
        const next: Record<string, AnswerDoc> = {};
        for (const document of snapshot.docs) {
          const parsed = answerDocFrom(document.data());
          if (parsed) next[document.id] = parsed;
        }
        setAnswersFeed({ key, docs: next, fromServer: !snapshot.metadata.fromCache });
      }, (cause) => setAnswersFailure({ key, message: cause.message }));
    }

    return onSnapshot(
      doc(answersCollection(code), uid),
      (snapshot) => {
        const parsed = snapshot.exists() ? answerDocFrom(snapshot.data()) : null;
        setAnswersFeed({ key, docs: parsed ? { [uid]: parsed } : {}, fromServer: true });
      },
      (cause) => setAnswersFailure({ key, message: cause.message }),
    );
  }, [code, uid, readsAll, roomKnown]);

  const answers = answersFeed.key === feedKey ? answersFeed.docs : NO_ANSWERS;
  // Keyed like the feed, so a listener that resubscribes — the chair moving,
  // another room — is not blamed for the one before it.
  const answersError = answersFailure?.key === feedKey ? answersFailure.message : null;
  const answersReady = !readsAll || (answersFeed.key === feedKey && answersFeed.fromServer);

  // Lamps (W3): who has answered the question in play, from the Realtime
  // Database rather than from the answers nobody else may now read.
  const phaseNow = persisted?.phase ?? null;

  /*
    Keeps this device's write stream open while the room is in the lobby, so
    question one's answer does not pay to reopen it, which is the suspected reason
    those answers take seconds after a long lobby. docs/decisions/cass-q1-cold-write.md.

    The write deletes this player's own answer, which keeps the stream warm. It is
    not what stops a previous round scoring. Question numbers repeat every round,
    so index alone would score the old pick on the same number. `liveAnswers` drops a document
    whose server `at` is before this question's server `openedAt`. A hidden tab
    skips this delete, and a document with no `at` — a pending stamp, or a client
    from before the field — is still scored. When the document is already gone,
    which is nearly always, the delete changes nothing, so no listener hears it
    and it costs one write and no reads. It needs no new rule and leaves nothing
    for `prune-rooms` to sweep.

    The SDK sends writes in order, so a delete sent just before the round starts
    still lands before this device's first answer. Failure is swallowed, as the
    lamp's is: this must never put a notice over the lobby.

    Visible tabs only, so an abandoned one is not writing all day. A tab coming
    back to the front warms at once if it is due, ahead of any tap.
  */
  useEffect(() => {
    if (!code || !uid || phaseNow !== 'lobby') return;
    const answer = doc(answersCollection(code), uid);
    let timer: ReturnType<typeof setTimeout> | undefined;

    const tick = (): void => {
      clearTimeout(timer);
      if (document.visibilityState !== 'visible') return;
      const wait = warmDelayMs({ lastSentAt: warmSentAtRef.current, now: Date.now() });
      if (wait > 0) {
        timer = setTimeout(tick, wait);
        return;
      }
      warmSentAtRef.current = Date.now();
      deleteDoc(answer).then(
        () => {
          warmAckedAtRef.current = Date.now();
        },
        () => undefined,
      );
      timer = setTimeout(tick, WARM_EVERY_MS);
    };

    tick();
    document.addEventListener('visibilitychange', tick);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [code, uid, phaseNow]);

  const questionLampKey =
    persisted && phaseNow === 'question' ? lampKey(persisted.gameId ?? null, persisted.index) : null;

  useEffect(() => {
    if (!code || questionLampKey === null) return;
    const key = `${code}/${questionLampKey}`;
    return onValue(lampsRef(code, questionLampKey), (snapshot) => {
      setLampsFeed({ key, lit: new Set(Object.keys((snapshot.val() as Record<string, unknown>) ?? {})) });
    });
  }, [code, questionLampKey]);

  // Presence. Own entry is written with an onDisconnect cleanup so a closed tab
  // removes itself without needing a graceful sign-out.
  useEffect(() => {
    if (!code || !uid) return;

    const own = presenceRef(code, uid);
    const connected = rtdbRef(realtimeDb(), '.info/connected');

    const unsubscribe = onValue(connected, (snapshot) => {
      if (snapshot.val() !== true) return;
      void onDisconnect(own).remove();
      // Reported rather than swallowed. When the Realtime Database rules are
      // missing or unpublished this write fails for everyone, and as a bare
      // `void` it surfaced only as a console warning — presence silently stopped
      // working and the room filled with ghosts with nothing on screen to say so.
      // `name` used to ride along and was never read — the reaper takes
      // Object.keys only. Dropping it is what stops a signed-in client
      // sweeping room codes from harvesting a roster. See
      // docs/decisions/security-round-sept-2026.md.
      rtdbSet(own, { at: Date.now() }).then(
        () => setPresenceWorking(true),
        () => setPresenceWorking(false),
      );
    });

    return () => {
      unsubscribe();
      void onDisconnect(own).cancel();
      void rtdbRemove(own);
    };
  }, [code, uid]);

  // Which generation of the lobby vote this room is reading. Absent on a room
  // that has not started or reset since the vote left the document.
  const voteGen = voteGenOf(persisted ? (persisted as { voteGen?: unknown }).voteGen : undefined);
  const voteKey = code ? `${code}/${voteGen}` : '';

  // The vote, from the Realtime Database. A separate listener from the room
  // document: a tap must not be a read for every player. The generation is the
  // clear — `start` and `reset` mint a new one on the document, and this
  // follows it. The previous tree is left where it is. The ref is what a tap
  // writes under, read from the effect rather than during render.
  useEffect(() => {
    voteGenRef.current = voteGen;
    if (!code || !uid) return;
    const key = `${code}/${voteGen}`;
    return onValue(rtdbRef(realtimeDb(), lobbyVotePath(code, voteGen)), (snapshot) => {
      setHeardVote({ key, view: readLobbyVote(snapshot.val()) });
    });
  }, [code, uid, voteGen]);

  const lobbyVote = heardVote.key === voteKey ? heardVote.view : EMPTY_LOBBY_VOTE;

  const room = useMemo<RoomState | null>(() => {
    if (!code || !persisted) return null;
    // Two filters, for two different stale readings:
    //
    // Only answers for the question in play count, so a document left over from
    // the previous question is ignored rather than scored again.
    //
    // And only answers from people the room lists. Nothing checks membership on
    // the way in, so a client can write an answer to a room it is not a member
    // of — which used to leave the "how many have answered" pips reading more
    // than the number of players.
    const live = liveAnswersFromRoom(persisted, answers);
    const state = toRoomState(code, persisted, live);
    // A player since W3 holds only their own answer until the reveal, which
    // publishes the room's. Their own stays alongside, so an answer that missed
    // the host's fold still reads as "didn't reach the room in time".
    const withAnswers =
      readsAll || state.phase === 'question' ? state : { ...state, answers: { ...live, ...state.lastPicks } };
    return {
      ...withAnswers,
      packVotes: lobbyVote.packVotes,
      voteTaps: lobbyVote.voteTaps,
      browsing: highlightFor(lobbyVote.browsingBy, resolveHost(withAnswers)),
    };
  }, [code, persisted, answers, readsAll, lobbyVote]);

  const isQuizmaster = Boolean(uid && room && resolveHost(room) === uid);

  /*
    The early reveal's locks, on the one device that reveals. One document per
    question, so the listener moves with the question. Server snapshots only: a
    cached or pending copy could say "everyone" before the vault's rule would.
    A refused listener leaves the room on the clock, which is how it played
    before this existed, so the error only clears what was heard.
  */
  const persistedPhase = persisted?.phase ?? null;
  const persistedIndex = persisted?.index ?? 0;
  const lockQuestionId =
    persistedPhase === 'question' ? (persisted?.questions?.[persistedIndex]?.id ?? null) : null;
  const lockFeedKey = code && lockQuestionId && isQuizmaster ? `${code}:${lockQuestionId}` : '';
  const [heardLocks, setHeardLocks] = useState<{ key: string; stamps: Record<string, number> }>({
    key: '',
    stamps: {},
  });
  useEffect(() => {
    if (!code || !lockQuestionId || !isQuizmaster) return;
    const key = `${code}:${lockQuestionId}`;
    return onSnapshot(
      doc(firestore(), ...lockDocPath(code, lockQuestionId)),
      { includeMetadataChanges: true },
      (snapshot) => {
        if (snapshot.metadata.fromCache || snapshot.metadata.hasPendingWrites) return;
        setHeardLocks({ key, stamps: lockStampsFrom(snapshot.data()) });
      },
      () => setHeardLocks({ key, stamps: {} }),
    );
  }, [code, lockQuestionId, isQuizmaster]);

  const everyoneLocked = Boolean(
    room
      && room.phase === 'question'
      && answersReady
      && lockFeedKey !== ''
      && heardLocks.key === lockFeedKey
      && everyoneLockedIn(
        room.players,
        room.answers,
        heardLocks.stamps,
        openedAtMillis(persisted ?? undefined),
        room.benched,
      ),
  );

  const lamps = useMemo<ReadonlySet<string>>(() => {
    if (!room || room.phase !== 'question') return NO_LAMPS;
    const key = `${room.code}/${lampKey(room.gameId, room.index)}`;
    const fromRtdb = lampsFeed.key === key ? lampsFeed.lit : NO_LAMPS;
    return new Set([...fromRtdb, ...Object.keys(room.answers)]);
  }, [room, lampsFeed]);

  // Read by `dispatch`, which must fold over the room as it is *now* rather than
  // as it was when the callback was made, and by the claim's timer.
  useEffect(() => {
    roomRef.current = room;

    // Remember our place in the queue every time we see ourselves in the room,
    // rather than only when we write ourselves in. Creating a room never goes
    // through `writeSelfIntoRoom`, so a creator who was reaped used to come
    // back stamped with the current time — losing the quizmaster role to
    // whoever had been there second longest.
    const mine = uid ? room?.players[uid] : undefined;
    if (mine && code) joinedAtRef.current = { code, joinedAt: mine.joinedAt };
  }, [room, uid, code]);


  /**
   * Applies an engine action and persists the result. The quizmaster drives
   * every phase transition, so the reducer runs on exactly one device and the
   * others simply render what it wrote.
   *
   * **Folded over the newest room this client has seen, not the one this
   * callback was created with.** The difference is the length of an await, and
   * the reveal spends one: `handleReveal` asks the vault before it dispatches,
   * which is up to four writes one after another. An answer arriving in that gap is in
   * a newer room object, and folding over the closure's copy dropped it — the
   * player answered inside the window, watched their lectern light up, and
   * scored nothing, while the round moved on without them. It costs whoever
   * answers latest, on whichever question they cut it finest.
   *
   * It also makes the gap work in the room's favour rather than against it. The
   * quizmaster's clock starts before anybody else's, because they wrote the
   * update they are reacting to, so they call time while everyone else still
   * has a fraction of a second showing. Counting the answers that land during
   * the vault round trip gives that fraction back.
   *
   * The ref is ignored if it belongs to a different room, which can only happen
   * mid-switch.
   */
  const dispatch = useCallback(
    async (action: Action | Action[]): Promise<void> => {
      if (!code) return;

      const latest = roomRef.current;
      const current = latest && latest.code === code ? latest : room;
      if (!current) return;

      // Actions are folded together and written once. Dispatching twice in a row
      // instead would run the second against a stale room, so e.g. `start` would
      // not see the questions `selectPack` just added and would silently do
      // nothing.
      const next = foldActions(current, action);
      if (!next) return;

      await updateDoc(roomDoc(code), toUpdate(next, current) as Partial<DocumentData>);
    },
    [room, code],
  );

  const writeSelfIntoRoom = useCallback(
    async (targetCode: string, targetUid: string, name: string): Promise<void> => {
      const snapshot = await getDoc(roomDoc(targetCode));
      if (!snapshot.exists()) throw new Error(`Room ${targetCode} does not exist`);

      const data = snapshot.data() as PersistedRoom;

      // The quizmaster's lock (PROJ-236): nobody new takes a seat. Said here,
      // before the write the rules would refuse, so the player reads why rather
      // than a permission error. A seat already held is a rejoin, and goes on.
      if (data.locked === true && !data.players[targetUid]) {
        throw new Error(ROOM_LOCKED_MESSAGE);
      }

      // The place this device already held **in this room**. `joinedAtRef`
      // outlives a room — it is what brings a quizmaster back from a reap with
      // their seat intact — so a value earned somewhere else is discarded here
      // rather than carried in. See the ref's own note.
      const remembered = joinedAtRef.current;
      const restored = remembered?.code === targetCode ? remembered.joinedAt : null;

      // What to write, and why, lives in the engine where a test can reach it.
      const { entry, score } = planJoin({
        players: data.players,
        scores: data.scores,
        phase: data.phase,
        uid: targetUid,
        name,
        playerId: playerIdFor(targetUid),
        /*
          Read here rather than passed in, so the rejoin path gets it too — that
          runs from an effect with nothing to hand it. Storage is the source of
          truth for both halves anyway, and it is the only place a Lurker's side
          for the night exists at all.
        */
        squad: sideFor(rememberedSquad(), rememberedPlayingWith()),
        restored,
        now: Date.now(),
      });

      await updateDoc(roomDoc(targetCode), {
        [`players.${targetUid}`]: entry,
        // Omitted rather than zeroed for somebody arriving after the round is
        // over — absent from `scores` is absent from the standings, which is
        // where they belong until the next round opens one for them.
        ...(score === null ? {} : { [`scores.${targetUid}`]: score }),
      });

      joinedAtRef.current = { code: targetCode, joinedAt: entry.joinedAt };
    },
    [],
  );

  /**
   * Put ourselves back if we are missing from a room we are still in.
   *
   * Membership can be taken away from a client that is alive and playing: the
   * quizmaster's reaper removes anybody whose Realtime Database presence has
   * been gone for a few seconds, and presence runs over a different connection
   * from Firestore. A backgrounded tab, a closed lid or a brief drop is enough.
   *
   * Nothing used to bring them back, and the failure was near-silent. Answers
   * are not checked for membership, so they carried on playing and carried on
   * scoring — but `standings` filters on `players`, so they vanished from every
   * device's leaderboard, and `recordGame` skipped them, so the game never
   * reached their season row. Observed in room 6SVG: 4,300 points, answered the
   * final question, no season row.
   *
   * Leaving is unaffected: `leave` clears the code first, so this cannot fire
   * afterwards and re-add somebody who meant to go.
   */
  useEffect(() => {
    if (!code || !uid || !room) return;
    if (room.players[uid] || rejoiningRef.current) return;

    rejoiningRef.current = true;
    void writeSelfIntoRoom(code, uid, nameRef.current)
      .catch(() => undefined)
      .finally(() => {
        rejoiningRef.current = false;
      });
  }, [code, uid, room, writeSelfIntoRoom]);

  /**
   * Takes on the name this device is playing under: kept in a ref for the
   * presence writer and the rejoin path, and kept in storage so a returning
   * player finds the box already filled in.
   *
   * Both happen on the attempt rather than once the write has landed. A join
   * that fails is a failure about the room — a code typed wrong, a room already
   * gone — not about who they are, and the name they gave is the one they are
   * about to give again.
   */
  const adoptName = useCallback((name: string) => {
    nameRef.current = name;
    rememberName(name);
  }, []);

  const createAndJoin = useCallback(
    async (name: string): Promise<string> => {
      if (!uid) throw new Error('Not signed in yet');
      adoptName(name);

      // Retry on collision. Six characters make it rare; the loop costs nothing.
      for (let attempt = 0; attempt < 5; attempt += 1) {
        const candidate = randomRoomCode();
        const existing = await getDoc(roomDoc(candidate));
        if (existing.exists()) continue;

        const joined = reduce(createRoom(candidate), {
          type: 'join',
          uid,
          name,
          at: Date.now(),
          // Creating a room does not go through `writeSelfIntoRoom`, so the
          // creator's identity has to be carried here too — otherwise the one
          // person guaranteed to be in every room is the one whose season record
          // the opening titles could not find.
          playerId: playerIdFor(uid),
          // See the note in `join`: this is the *only* path the room creator
          // takes, and they are in every room.
          squad: sideFor(rememberedSquad(), rememberedPlayingWith()),
        });
        // W3: the creator is the host, named on the room rather than derived.
        // The beat starts from `useHost` once this lands.
        const fresh = { ...joined, hostUid: uid };
        // `expiresAt` is storage only — it is not on RoomState and nothing in
        // the app reads it. It exists so a Firestore TTL policy on `rooms` has
        // a field to expire against, because otherwise every room ever created
        // lives forever with its players' names in it and the only way to
        // remove one is the console.
        //
        // **It is an expiry, not a creation stamp.** A TTL policy deletes a
        // document once its timestamp field is in the *past*, so a bare
        // `createdAt` would mark every room eligible the instant it was
        // written. The policy form does offer an optional expiration offset,
        // which would make a `createdAt` work — but then the retention lives in
        // a console field nobody reviews, on a project whose rules have twice
        // been broken by a hand-paste. Kept here instead, where it is versioned
        // and `take-stock` can print it back.
        //
        // Written from the client clock rather than `serverTimestamp()`, which
        // cannot do arithmetic. Skew does not matter: nothing is gated on this,
        // the rules never read it, and being a few minutes out on a thirty-day
        // retention changes nothing.
        //
        // No rules change: `wellFormed()` bounds the fields it names and does
        // not `hasOnly` the document's keys, which is the same reason
        // `openedAt` can be written without being declared. Updates never write
        // it and `updateDoc` merges, so it survives every transition.
        //
        // A TTL sweep deletes the room document, not its `answers` and `reveal`
        // subcollections — those are orphaned rather than removed. That is the
        // right way round: the names are on the document, and what is left
        // behind holds an option index and an answer string.
        await setDoc(roomDoc(candidate), {
          ...toPersisted(fresh),
          expiresAt: Timestamp.fromMillis(Date.now() + ROOM_RETENTION_MS),
        });
        setCode(candidate);
        rememberRoom(candidate);
        return candidate;
      }

      throw new Error('Could not find a free room code, please try again');
    },
    [uid, adoptName],
  );

  const join = useCallback(
    async (targetCode: string, name: string): Promise<void> => {
      if (!uid) throw new Error('Not signed in yet');
      adoptName(name);
      await writeSelfIntoRoom(targetCode, uid, name);
      setCode(targetCode);
      rememberRoom(targetCode);
    },
    [uid, adoptName, writeSelfIntoRoom],
  );

  /**
   * Writes this device's squad onto its existing seat, and nowhere else.
   *
   * Auto-join seats a link-joiner before they can pick a side, so the lobby
   * picker has to stamp `players.{uid}.squad` after the fact. That is a field
   * write, not a rejoin: `planJoin` leaves an existing entry untouched so a
   * reconnect cannot restamp `joinedAt` and move the quizmaster.
   *
   * Only the lobby. Once the show starts the side is frozen.
   */
  const writeOwnSquad = useCallback(
    async (squad: string): Promise<void> => {
      if (!code || !uid || !room) return;
      const plan = planSeatSquad({
        existing: room.players[uid],
        phase: room.phase,
        squad: sideFor(squad, rememberedPlayingWith()),
      });
      if (plan.kind === 'skip') return;

      await updateDoc(roomDoc(code), {
        [`players.${uid}.squad`]: plan.kind === 'clear' ? deleteField() : plan.squad,
      });
    },
    [code, uid, room],
  );

  /**
   * This device's lobby vote, under its own uid on the Realtime Database.
   * Only the lobby: once the show starts the generation moves on and a tap
   * here would land on a tree nobody is reading.
   *
   * The tap is counted in the same update, so the limit costs no write of its
   * own. `increment` rather than a value, so two taps in flight both count.
   * Neither field is on the room document.
   */
  const writeOwnVote = useCallback(
    async (packId: PackId | null): Promise<void> => {
      if (!code || !uid || !room || room.phase !== 'lobby') return;
      const gen = voteGenRef.current;
      await rtdbUpdate(rtdbRef(realtimeDb()), {
        [`${lobbyVotePath(code, gen)}/packVotes/${uid}`]: packId,
        [`${lobbyVotePath(code, gen)}/voteTaps/${uid}`]: rtdbIncrement(1),
      });
    },
    [code, uid, room],
  );

  /**
   * The host's highlighted pack, written under their own uid. The room shows
   * that slot and no other, which is what keeps a member from setting it.
   */
  const writeBrowsing = useCallback(
    async (packId: PackId | null): Promise<void> => {
      if (!code || !uid || !room || room.phase !== 'lobby' || !isQuizmaster) return;
      if (room.browsing === packId) return;
      const path = `${lobbyVotePath(code, voteGenRef.current)}/browsing/${uid}`;
      if (packId === null) {
        await rtdbRemove(rtdbRef(realtimeDb(), path));
        return;
      }
      await rtdbSet(rtdbRef(realtimeDb(), path), packId);
    },
    [code, uid, room, isQuizmaster],
  );

  const leave = useCallback(async (): Promise<void> => {
    if (!code || !uid) return;
    const leavingCode = code;
    const leavingUid = uid;
    // Read before the local state is dropped below. A host who leaves hands the
    // chair to the longest-seated of the people left, in the same write (AC7).
    const leavingRoom = roomRef.current;
    const handover =
      leavingRoom && leavingRoom.code === leavingCode && leavingRoom.hostUid === leavingUid
        ? successorOnLeave(leavingRoom.players, leavingUid)
        : null;

    // A question-one trace still open goes now, with what is known.
    tracer.leave();

    // Drop out locally first, so leaving always works.
    //
    // `forgetRoom` before anything else, and it is the whole risk in restoring a
    // room at all: leave it stored and Leave becomes a button that drops you out
    // and puts you straight back on the next reload.
    forgetRoom();
    setCode(null);
    setPersisted(null);

    // The two cleanup writes are best-effort. Once the local listeners are gone
    // the rules can stop recognising this client as a member and refuse them,
    // which used to surface as a permission error on an action that had already
    // succeeded. Nothing is leaked by a failure here: the RTDB onDisconnect
    // handler drops presence anyway, and the quizmaster reaps stale players.
    await rtdbRemove(presenceRef(leavingCode, leavingUid)).catch(() => undefined);
    await updateDoc(roomDoc(leavingCode), {
      [`players.${leavingUid}`]: deleteField(),
      ...(handover ? { hostUid: handover } : {}),
    }).catch(() => undefined);
  }, [code, uid, tracer]);

  /**
   * Writes this device's pick, overwriting any earlier one for the same
   * question — a player may change their mind until the clock runs out.
   *
   * The security rules already allowed this: `answers/{uid}` grants `create,
   * update` with no immutability check, so nothing needed republishing. The only
   * thing that ever stopped a second write was the client refusing to make one.
   *
   * The window is enforced on the way in rather than at scoring time. The live
   * `room.answers` is built straight from the subcollection and filtered only on
   * question and membership — the reducer's own `elapsedMs` guard never runs on
   * this path — so a write that lands after the clock would otherwise be scored.
   * That gap existed before, hidden by the one-answer-only rule that happened to
   * stop anyone writing late.
   */
  /**
   * The earliest lectern this device has touched on the question in play,
   * keyed so a new question starts clean without anything having to clear it.
   *
   * Exists only because Firestore cannot be read back synchronously — see the
   * note in `submitAnswer`. Deliberately a ref and not state: nothing renders
   * from it, and a re-render per keypress during a burst is the last thing the
   * answering path needs.
   */
  const firstTouchRef = useRef<{ key: string; ms: number } | null>(null);

  const submitAnswer = useCallback(
    async (optionIndex: number, elapsedMs: number, wager?: number): Promise<void> => {
      if (!code || !uid || !room) return;
      // The two silent returns a tap can meet. Each is told to the trace,
      // because "I pressed it and nothing happened" ends here.
      if (room.phase !== 'question') {
        tracer.dropped({ gameId: room.gameId, index: room.index, reason: 'phase' });
        return;
      }
      if (elapsedMs > questionDurationMs(room)) {
        tracer.dropped({ gameId: room.gameId, index: room.index, reason: 'window' });
        return;
      }

      // Only the question the room agreed to play for stakes carries one, so a
      // stake left over in the screen's state cannot ride along on any other.
      //
      // **A stake of nothing is left off the document entirely**, rather than
      // written as `wager: 0`. It scores identically either way — `stakeFor`
      // treats absent and zero alike — but it keeps the answer byte-identical to
      // every round before the wager for anybody not betting, and it narrows the
      // blast radius if this is ever deployed before the ruleset is pasted: the
      // refusal then costs the last question only for the players who actually
      // staked, instead of for everybody in the room.
      const staked = isWagerQuestion(room) && wager !== undefined && wager > 0 ? { wager } : {};

      // Pressing the lectern you already chose is not a change, and writing it
      // again would restamp `elapsedMs` to the later moment — quietly costing
      // speed points for a tap that altered nothing. Easy to do by accident: a
      // double-tap on a phone, or pressing again to confirm. It also keeps a
      // fidgety player from fanning a write out to every other client for free.
      //
      // **The stake has to be part of that comparison.** Changing only the
      // stake, on the lectern you had already picked, is a real change and used
      // to be swallowed here in silence — the player would watch their bet do
      // nothing and find out at the reveal.
      const held = room.answers[uid];

      // A call landed before the options. It is final: a later tap, or a stake
      // moved afterwards, must not overwrite it. "Before the options" is
      // `elapsedMs < optionsAtMs`, which is already on the document — no new
      // field. The rules still allow an update; this client is what refuses.
      const atMs = optionsAtMs(
        questionPack(room.packId, currentQuestion(room)),
        room.index,
        answeringMs(room),
        leadInMs(room),
      );
      if (held && isCall(held.elapsedMs, atMs)) return;

      if (held?.optionIndex === optionIndex && held.wager === staked.wager) return;

      // The earliest touch this device knows about, from **both** sources.
      //
      // The document alone is wrong: a player mashing four keys inside 200ms
      // gets no round-trip between them, so presses two, three and four would
      // each see `held` as it was before press one and write nothing — losing
      // the early touch on exactly the input this field exists to record. The
      // ref alone is wrong too: it does not survive a reload or a rejoin, and
      // it is empty on a device that has just picked the room back up.
      //
      // So: whichever is earlier, and the ref is written synchronously below
      // so the next press in a burst can see it.
      const questionKey = `${room.gameId ?? ''}:${room.index}`;
      const remembered =
        firstTouchRef.current?.key === questionKey ? firstTouchRef.current.ms : undefined;
      const knownFirst = [remembered, held && firstTouchOf(held)].filter(
        (ms): ms is number => ms !== undefined,
      );
      const earliest = knownFirst.length > 0 ? Math.min(...knownFirst) : undefined;

      // Absent until a pick is actually changed, which keeps a first answer
      // byte-for-byte what it was before this field existed — the same argument
      // the stake makes above, and the same narrow blast radius if this ever
      // ships ahead of the ruleset paste.
      const first = carryFirstMs(earliest, elapsedMs);

      firstTouchRef.current = { key: questionKey, ms: Math.min(earliest ?? elapsedMs, elapsedMs) };

      const answer: AnswerDoc = {
        optionIndex,
        elapsedMs,
        questionIndex: room.index,
        ...first,
        ...staked,
      };
      const written = setDoc(doc(answersCollection(code), uid), {
        ...answer,
        at: serverTimestamp(),
      });
      // Timed from here to the server's answer, on a branch of its own so the
      // await below still hands a refusal to the caller.
      const token = tracer.tapped({ gameId: room.gameId, index: room.index, elapsedMs });
      if (token !== null) {
        written.then(
          () => tracer.settled(token),
          (cause: unknown) => tracer.settled(token, refusalCode(cause)),
        );
      }
      // The lamp, beside it (W3). Best-effort: a lamp that fails to light costs
      // the room a dot, never the answer.
      void rtdbSet(
        rtdbRef(realtimeDb(), `lamps/${code}/${lampKey(room.gameId, room.index)}/${uid}`),
        true,
      ).catch(() => undefined);
      await written;

      // The early reveal's lock, once the answer it vouches for has landed: the
      // rule on `locks` reads that answer. Best-effort, as the lamp is: a lock
      // that fails leaves the room on the clock, the way every round played
      // before this, and never costs the answer. docs/decisions/early-reveal.md.
      const openedAt = (persisted as { openedAt?: unknown } | null)?.openedAt;
      const answered = currentQuestion(room);
      if (answered && openedAt instanceof Timestamp) {
        void writeLock(firestore(), code, answered.id, uid, openedAt).catch(() => undefined);
      }
    },
    [code, uid, room, persisted, tracer],
  );

  /*
    The claim (W3, AC8): every other device in a room with a host watches
    presence, and the longest-seated present player asks for the chair once the
    host has been gone from it for a while — see `planClaim`. The rules refuse
    until the beat is 75 s old, so this retries every few seconds until then.
  */
  const watchingHost = Boolean(code && uid && hostUid !== null && hostUid !== uid);
  useEffect(() => {
    if (!code || !uid || !watchingHost) return;

    let present: ReadonlySet<string> = new Set();
    let absentSince: number | null = null;
    let asking = false;

    const off = onValue(rtdbRef(realtimeDb(), `presence/${code}`), (snapshot) => {
      present = new Set(Object.keys((snapshot.val() as Record<string, unknown>) ?? {}));
    });

    const timer = window.setInterval(() => {
      const current = roomRef.current;
      if (!current || current.code !== code || asking) return;
      const plan = planClaim({
        hostUid: current.hostUid,
        players: current.players,
        present,
        absentSince,
        now: Date.now(),
        uid,
      });
      absentSince = plan.absentSince;
      if (!plan.claim) return;
      asking = true;
      void claimChair(code, uid)
        .catch(() => undefined)
        .finally(() => {
          asking = false;
        });
    }, CLAIM_RETRY_MS);

    return () => {
      off();
      window.clearInterval(timer);
    };
  }, [code, uid, watchingHost]);

  const benchSeat = useCallback(
    async (seat: string, booted: boolean): Promise<void> => {
      if (!code) return;
      await updateDoc(roomDoc(code), { [`benched.${seat}`]: booted ? true : deleteField() });
    },
    [code],
  );

  /** The quizmaster's lock, one field, the way a boot is written. Host-only by the rules. */
  const lockRoom = useCallback(
    async (locked: boolean): Promise<void> => {
      if (!code) return;
      await updateDoc(roomDoc(code), { locked: locked ? true : deleteField() });
    },
    [code],
  );

  const questionKey = room && room.phase === 'question' ? `${room.gameId ?? ''}:${room.index}` : null;

  return {
    uid,
    room,
    code,
    connection,
    error,
    answersError,
    isQuizmaster,
    played: openedAtMillis(persisted ?? undefined) !== null,
    lamps,
    answersReady,
    everyoneLocked,
    presenceWorking,
    questionConfirmedAt:
      questionKey !== null && questionConfirmed.key === questionKey ? questionConfirmed.at : null,
    questionOriginAt:
      questionKey !== null && questionConfirmed.key === questionKey
        ? questionOriginMs({
            openedAtMs: questionConfirmed.openedAtMs,
            skewMs: estimateSkew(clockDeltas),
            arrivedAt: questionConfirmed.at,
          })
        : null,
    createAndJoin,
    join,
    leave,
    dispatch,
    submitAnswer,
    noteRoundStart: tracer.timedStart,
    writeOwnSquad,
    writeOwnVote,
    writeBrowsing,
    benchSeat,
    lockRoom,
  };
}
