/**
 * Checks that the published security rules match what the app needs — and, since
 * the security review, that they still refuse what they are supposed to refuse.
 * Run with:
 *
 *   npm run check-rules
 *
 * Both rulesets are published by hand in the Firebase console, and an
 * unpublished one has now broken the game twice — first Firestore, then the
 * Realtime Database, where every presence write was rejected and the room
 * quietly filled with ghosts.
 *
 * The deny checks matter for a different reason. A hand-paste can fail in two
 * directions, and the permissive direction is silent: everything works, and
 * nobody finds out that `list` is still allowed until a room full of colleagues
 * has been enumerated. Every tightening in firestore.rules therefore has a check
 * here that fails loudly if the console is still serving the old ruleset.
 *
 * Nothing here writes to a real room or the live season. The season checks use a
 * throwaway season id and tidy up after themselves; the Realtime Database checks
 * do the same.
 */

import { initializeApp } from 'firebase/app';
import { getAuth, signInAnonymously } from 'firebase/auth';
import { attachDebugAppCheck } from './appCheck';
import { lobbyVotePath } from '../src/engine/packVote';
import { weekId } from '../src/engine/week';
import {
  get,
  getDatabase,
  increment as rtdbIncrement,
  ref,
  remove,
  set,
  update as rtdbUpdate,
  type Database,
  type DatabaseReference,
} from 'firebase/database';
import {
  Timestamp,
  addDoc,
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  getFirestore,
  increment,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
  type Firestore,
  type DocumentReference,
} from 'firebase/firestore';
import { planJoin } from '../src/engine/join';
import type { Q1TraceDoc } from '../src/engine/q1Trace';
import { reduce, type Action } from '../src/engine/reducer';
import { createRoom, type QuizQuestion, type RoomState } from '../src/engine/state';
import { writeLock } from '../src/lib/locks';
import { toPersisted, toRoomState, toUpdate } from '../src/lib/roomDoc';

/**
 * The rule is `match /seasons/{season}/players/{uid}`, so any season id
 * exercises the same path. Using a literal keeps this script out of the app's
 * module graph — importing the real constant drags in src/firebase.ts, which
 * reads `import.meta.env` and only exists under Vite. It also means the write
 * checks below cannot touch the season anybody is actually playing.
 */
const ANY_SEASON = 'rules-check';

/**
 * A week bucket, which is a season id and nothing more — the rule matches
 * `{season}` as an unconstrained wildcard, so a weekly board needs no rules of
 * its own. That is load-bearing rather than incidental: it is the whole reason
 * the weekly leaderboard shipped without a hand-paste in the console, and if a
 * future ruleset ever constrains the season segment, banking would start
 * failing on the week half of every game while the season half kept working.
 * This check is what would name that.
 *
 * Dated in 1999 so it is genuinely week-shaped and can never be a bucket
 * anybody is playing in.
 */
const PROBE_WEEK = weekId(new Date(1999, 0, 15));

/**
 * Outside the room-code alphabet, so a stray document can never be joined from
 * the UI. Not wrapped in double underscores — Firestore reserves those and
 * rejects the write before the rules are ever consulted, which reads as an
 * inconclusive check rather than a passing one.
 */
const PROBE_ROOM = 'rules-check-room';

/**
 * A second probe room, this one owned by the checker, because the vault's time
 * gate can only be exercised against a room with a genuinely open question.
 *
 * **Fresh per run, and hosted by this run's uid** (15 Dec 2026, PROJ-201). It
 * used to be one fixed room, `rules-check-live`, reused on every run to avoid
 * litter. That room was made the way rooms were before W3, with no `hostUid`,
 * and each run took it over under the any-member rule. W3's contract half
 * deletes that rule, so a fixed room cannot carry on: every run signs in as a
 * new anonymous uid, and a host that stops existing when the process exits
 * cannot be reused. So each run makes its own, expiring in an hour, and
 * `prune-rooms` clears it with its subcollections. Outside the room-code
 * alphabet, so nobody can reach it from the app.
 */
const LIVE_ROOM = `rules-check-live-${Math.random().toString(36).slice(2, 8)}`;

/**
 * The room every run used before PROJ-201, made before W3 with no `hostUid`.
 * Kept (`prune-rooms` reserves it) as the contract's live deny case: a member's
 * write to it must be refused.
 */
const HOSTLESS_ROOM = 'rules-check-live';

/** Seeded by `npm run seed-vault`. Its answer is 'The right one'. */
const PROBE_QUESTION = 'rules-check-q';

/** A question id that is never the one in play, used to prove the list is pinned. */
const SUBSTITUTE_QUESTION = 'rules-check-other-q';

/**
 * Two commitments of the right shape. The rules bound the shape and pin the
 * value; whether one opens is the engine's business, so these need not be real
 * hashes of anything.
 */
const FINAL_COMMIT_A = 'a'.repeat(64);
const FINAL_COMMIT_B = 'b'.repeat(64);
const FINAL_NONCE = '0123456789abcdef0123456789abcdef';

/**
 * The gate is no longer a fixed twenty seconds — it is `durationSecs` on the
 * room — so the probe picks its own, and the two windows exist for opposite
 * reasons.
 *
 * The deny checks need a window long enough to still be open when they run:
 * roughly a dozen network round-trips separate them from the write that opened
 * the question, and a reveal refused because the gate had already *closed*
 * would look exactly like one refused because the gate works.
 *
 * The allow check is the one that has to sit and wait, and this is where the
 * minute goes. It re-opens the question with the shortest window the rules
 * accept, which is also what proves the gate is being read from the document
 * rather than assumed — against the old ruleset this check waits five seconds
 * and is then refused for the remaining fifteen, which is exactly the failure
 * that should be loud.
 */
const LONG_WINDOW_SECS = 120;
const SHORT_WINDOW_SECS = 5;

/** The server measures the gate on its own clock, so leave it a moment. */
const GATE_SLACK_MS = 1_500;

/**
 * How long after `openedAt` the "claimed 3ms" deny must wait so the write is
 * impossible against an 8-second grace. Shorter than this and a still-unpublished
 * floor is indistinguishable from a grace that has not been eaten yet.
 */
const ARRIVAL_PROOF_WAIT_MS = 9_000;

/** A claimed tap that cannot have beaten the write at {@link ARRIVAL_PROOF_WAIT_MS}. */
const IMPOSSIBLY_FAST_MS = 3;

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

function sealedProbeQuestion(id: string): Record<string, unknown> {
  return {
    id,
    prompt: 'Does the vault open on time?',
    options: ['The right one', 'A wrong one', 'Another wrong one', 'A third wrong one'],
    correctIndex: null,
    category: 'General Knowledge',
    difficulty: 'easy',
  };
}

/**
 * Puts a real question in front of a room owned by this client, so the reveal
 * checks have something legitimate to ask about. Returns when the server has
 * stamped `openedAt`, which is the moment the gate starts.
 */
async function openProbeQuestion(
  db: Firestore,
  uid: string,
  durationSecs: number,
  joinedAt: number,
): Promise<void> {
  const room = doc(db, 'rooms', LIVE_ROOM);
  const player = { name: 'Rules check', joinedAt };

  const base = {
    code: LIVE_ROOM,
    players: { [uid]: player },
    packId: null,
    packTitle: null,
    questions: [sealedProbeQuestion(PROBE_QUESTION)],
    index: 0,
    questionOpenedAt: null,
    scores: { [uid]: 0 },
    lastDeltas: {},
    skipped: [],
    gameId: 'rules-check',
  };

  // The creator names themselves host, as `createRoom` in the app does. Every
  // later write here is an `updateDoc`, which keeps `hostUid` as it stands.
  const existing = await getDoc(room);
  if (!existing.exists()) {
    await setDoc(room, {
      ...base,
      phase: 'lobby',
      questions: [],
      hostUid: uid,
      expiresAt: Timestamp.fromMillis(Date.now() + 60 * 60 * 1000),
    });
  }

  // Back to the lobby first, so `openedAt` is genuinely being written by a
  // transition *into* a question — the only shape the rules will stamp.
  //
  // `durationSecs` is deliberately absent from this write and present on the
  // next one. The rules refuse to let it move except on a write that opens a
  // question, and this reset is not one — setting it here fails the very
  // invariant these checks exist to prove, which is exactly what happened the
  // first time the new ruleset went live. Left out of `base` rather than
  // deleted afterwards, so it cannot drift back in.
  await updateDoc(room, { ...base, phase: 'lobby', questions: [] });
  await updateDoc(room, {
    ...base,
    phase: 'question',
    durationSecs,
    openedAt: serverTimestamp(),
  });
}

/**
 * A question-one trace with every field the tracer can write, the way a
 * counted answer files it (`Q1TraceDoc`, src/engine/q1Trace.ts), less the
 * server's `at`. A literal for `probeGame`'s reason below.
 */
function probeTrace(uid: string, gameId = 'rules-check-trace'): Q1TraceDoc {
  return {
    gameId,
    roomCode: 'RCHK',
    uid,
    durationMs: 10_000,
    correctionMs: 0,
    priorSamples: 0,
    writes: 1,
    device: 'mac',
    network: '4g',
    innerWidth: 1_366,
    innerHeight: 657,
    pixelRatioPct: 125,
    seenAfterOpenMs: 400,
    serverOffsetMs: -150,
    visibleForMs: 60_000,
    tapMs: 4_000,
    tapElapsedMs: 4_000,
    ackMs: 250,
    refused: 'permission-denied',
    dropped: 'window',
    revealMs: 10_300,
    counted: true,
    warmAgoMs: 30_000,
    dealMs: 1_200,
    packMs: 800,
    askedMs: 300,
    formMs: 400,
    dealWriteMs: 90,
  };
}

/**
 * A finished round as the client files it — one question, one answer each —
 * with the writer and the seats as a check needs them. The shape is
 * `GameRecord` in `src/engine/gameRecord.ts` plus `finishedAt`, which is the
 * server's stamp because the rules pin it to `request.time`. Not imported from
 * the engine: a literal here is what lets this script prove the *published*
 * ruleset accepts what the client writes, rather than what the repo says it
 * should.
 */
function probeGame(
  writtenBy: string,
  players: Record<string, { name: string }>,
): Record<string, unknown> {
  const uids = Object.keys(players);
  return {
    roomCode: PROBE_ROOM,
    packId: 'science',
    packTitle: 'Rules check',
    durationSecs: 15,
    wagerEnabled: false,
    stealEnabled: false,
    jigsawEnabled: false,
    players,
    scores: Object.fromEntries(uids.map((uid) => [uid, 1000])),
    questions: [
      {
        id: PROBE_QUESTION,
        index: 0,
        category: 'General Knowledge',
        difficulty: 'easy',
        kind: 'text',
        correctIndex: 0,
        skipped: false,
        answers: Object.fromEntries(uids.map((uid) => [uid, { optionIndex: 0, elapsedMs: 4000 }])),
        deltas: Object.fromEntries(uids.map((uid) => [uid, 1000])),
      },
    ],
    writtenBy,
    finishedAt: serverTimestamp(),
  };
}

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set — run with --env-file=.env.local`);
  return value;
}

const config = {
  apiKey: required('VITE_FIREBASE_API_KEY'),
  authDomain: required('VITE_FIREBASE_AUTH_DOMAIN'),
  projectId: required('VITE_FIREBASE_PROJECT_ID'),
  appId: required('VITE_FIREBASE_APP_ID'),
  databaseURL: required('VITE_FIREBASE_DATABASE_URL'),
};

/**
 * A denial has to be recognised as a denial. Treating *any* rejection as proof
 * that the rules are working would turn a flaky network into a clean bill of
 * health, which is the one result this script must never invent.
 */
function isPermissionDenied(error: unknown): boolean {
  const code = typeof error === 'object' && error !== null && 'code' in error
    ? String((error as { code: unknown }).code)
    : '';
  const message = error instanceof Error ? error.message : String(error);
  // Firestore says `permission-denied`, the Realtime Database says
  // `PERMISSION_DENIED` on the code and a bare "Permission denied" in the
  // message. Flattening the separators matches all three.
  const haystack = `${code} ${message}`.toLowerCase().replace(/[-_]/g, ' ');
  return haystack.includes('permission denied');
}

interface Check {
  label: string;
  /** Whether the rules are supposed to let this through. */
  expect: 'allow' | 'deny';
  hint: string;
  run: () => Promise<unknown>;
}

/**
 * What the checks need to reach the live project. Passed as one object and
 * destructured below, so the array itself is moved untouched — 346 lines of
 * assertions about a live security ruleset are not worth re-typing to save a
 * parameter list.
 */
interface Probes {
  uid: string;
  db: Firestore;
  rtdb: Database;
  uidB: string;
  dbB: Firestore;
  probeCode: string;
  probeGameId: string;
  /** Client clock at the moment `openProbeQuestion` returned, for the arrival-floor wait. */
  openedAtMs: number;
  /** The host's `joinedAt` on LIVE_ROOM, reused so later writes do not restamp it. */
  hostJoinedAt: number;
  presence: DatabaseReference;
  ownSeasonRow: DocumentReference;
  ownWeekRow: DocumentReference;
  validSeasonRow: Record<string, unknown>;
}

/**
 * Every check, in the order they run.
 *
 * Lifted out of `main` so that adding one does not mean scrolling past two
 * hundred lines of probe setup to find where the list starts — which is exactly
 * what the next change to this file has to do.
 */
function buildChecks(probes: Probes): Check[] {
  const {
    uid, db, rtdb, uidB, dbB, probeCode, probeGameId, openedAtMs, hostJoinedAt, presence, ownSeasonRow,
    ownWeekRow, validSeasonRow,
  } = probes;

  const ownAnswer = doc(db, 'rooms', LIVE_ROOM, 'answers', uid);
  const ownPick = doc(db, 'rooms', LIVE_ROOM, 'standoff', uid);
  // Fresh every run: a pick's commitment is pinned within its game, so reusing
  // one id would refuse this run's commitment against the last run's.
  const finalGame = `${probeGameId}-final`;

  /** LIVE_ROOM in the shape the room checks write it, in the phase and game given. */
  const liveRoom = (phase: string, gameId: string): Record<string, unknown> => ({
    code: LIVE_ROOM,
    phase,
    players: { [uid]: { name: 'Rules check', joinedAt: hostJoinedAt } },
    packId: null,
    packTitle: null,
    questions: [],
    index: 0,
    questionOpenedAt: null,
    scores: { [uid]: 0 },
    lastDeltas: {},
    skipped: [],
    gameId,
  });

  return [
    {
      label: 'Firestore   · read a room',
      expect: 'allow',
      hint: 'publish firestore.rules',
      run: () => getDoc(doc(db, 'rooms', 'ZZZZ')),
    },
    {
      label: 'Firestore   · list every room',
      expect: 'deny',
      hint: 'firestore.rules still grants `list` on /rooms — anyone signed in can '
        + 'enumerate every live room, its players and its questions. Republish.',
      run: () => getDocs(query(collection(db, 'rooms'), limit(1))),
    },
    {
      label: 'Firestore   · create a room owned by someone else',
      expect: 'deny',
      hint: 'firestore.rules lets a room be created without its creator in it',
      run: () =>
        setDoc(doc(db, 'rooms', PROBE_ROOM), {
          code: PROBE_ROOM,
          phase: 'lobby',
          players: { 'not-my-uid': { name: 'Probe', joinedAt: Date.now() } },
          packId: null,
          packTitle: null,
          questions: [],
          index: 0,
          questionOpenedAt: null,
          scores: {},
          lastDeltas: {},
          skipped: [],
          gameId: null,
        }),
    },
    {
      /*
        The check that says whether the wager needs a *second* paste, and the
        reason it is worth spending a live write on: `wagerEnabled` is a new
        field on the room document, and the room document is what took the game
        down when squads shipped. `wellFormed()` bounds the fields it names and
        does not `hasOnly` the document's keys — this proves that against the
        published ruleset rather than against a reading of the repo copy.
      */
      label: 'Firestore   · open a room that is played for stakes',
      expect: 'allow',
      hint: 'the published firestore.rules refuses a room document carrying '
        + '`wagerEnabled` — the wager needs a second paste after all, and until '
        + 'it happens no round can be started at all',
      run: () =>
        updateDoc(doc(db, 'rooms', LIVE_ROOM), {
          code: LIVE_ROOM,
          phase: 'lobby',
          players: { [uid]: { name: 'Rules check', joinedAt: hostJoinedAt } },
          packId: null,
          packTitle: null,
          questions: [],
          index: 0,
          questionOpenedAt: null,
          scores: { [uid]: 0 },
          lastDeltas: {},
          skipped: [],
          gameId: 'rules-check',
          wagerEnabled: true,
        }),
    },
    {
      /*
        The same check for the steal, and it earns its live write for the same
        reason: `stealEnabled` and `lastSteal` are two more new fields on the
        room document, which is the document that took the game down when squads
        shipped. `lastSteal` is the one worth naming — it is a nested *object*
        rather than a scalar, and nothing in `wellFormed()` inspects it, so this
        is the check that says so against the published ruleset rather than
        against a reading of the repo copy.

        Both directions matter here. If this PASSes, the steal deploys with no
        paste at all. If it FAILs, the branch takes the game down on deploy —
        `playerOk` uses `hasOnly`, so a refused room write is a room nobody can
        start and nobody can join.
      */
      label: 'Firestore   · open a room that plays for steals',
      expect: 'allow',
      hint: 'the published firestore.rules refuses a room document carrying '
        + '`stealEnabled` or `lastSteal` — the steal needs a paste after all, '
        + 'and until it happens no round can be started at all',
      run: () =>
        updateDoc(doc(db, 'rooms', LIVE_ROOM), {
          code: LIVE_ROOM,
          phase: 'lobby',
          players: { [uid]: { name: 'Rules check', joinedAt: hostJoinedAt } },
          packId: null,
          packTitle: null,
          questions: [],
          index: 0,
          questionOpenedAt: null,
          scores: { [uid]: 0 },
          lastDeltas: {},
          skipped: [],
          gameId: 'rules-check',
          wagerEnabled: false,
          stealEnabled: true,
          lastSteal: { from: uid, to: uid, points: 50 },
        }),
    },
    /*
      Share or Shaft. The whole sequence runs against LIVE_ROOM as a finalist
      would: the room opens the final, a pick is committed, and then everything
      that must not move — the commitment, another player's pick, a pick for a
      game the room is not playing, a deletion mid-final, a third word — is
      tried and refused, before the reveal and the sweep are allowed.

      Before the paste every deny below passes for the wrong reason: nothing
      under `standoff/` is allowed at all. The four allow cases are what say
      the paste landed. docs/decisions/share-or-shaft.md.
    */
    {
      label: 'Firestore   · open the Share or Shaft final',
      expect: 'allow',
      hint: 'the published firestore.rules does not list `standoff` among the '
        + 'phases — the round stops dead on its last scoreboard. Paste the repo copy.',
      run: () =>
        updateDoc(doc(db, 'rooms', LIVE_ROOM), {
          ...liveRoom('standoff', finalGame),
          standoffEnabled: true,
          standoff: {
            finalists: [uid, uidB],
            stakes: { [uid]: 1000, [uidB]: 900 },
            stage: 'pick',
            sealed: null,
            picks: null,
          },
        }),
    },
    {
      label: 'Firestore   · commit to a pick in the final',
      expect: 'allow',
      hint: 'firestore.rules has no `standoff/{uid}` block, or refuses a commitment '
        + 'to the game the room is playing — every pick is lost and both finalists '
        + 'count as sharing',
      run: () => setDoc(ownPick, { gameId: finalGame, commit: FINAL_COMMIT_A }),
    },
    {
      label: 'Firestore   · change a pick once committed',
      expect: 'deny',
      hint: 'firestore.rules lets a finalist rewrite their commitment — they can '
        + 'read the other reveal and then commit to the pick that beats it',
      run: () => setDoc(ownPick, { gameId: finalGame, commit: FINAL_COMMIT_B }),
    },
    {
      label: 'Firestore   · commit for a game the room is not playing',
      expect: 'deny',
      hint: 'firestore.rules takes any gameId on a pick — a finalist can hop to a '
        + 'made-up game and back to re-commit after reading a reveal',
      run: () =>
        setDoc(doc(dbB, 'rooms', LIVE_ROOM, 'standoff', uidB), {
          gameId: `${finalGame}-elsewhere`,
          commit: FINAL_COMMIT_B,
        }),
    },
    {
      label: "Firestore   · write someone else's pick",
      expect: 'deny',
      hint: 'firestore.rules lets one player commit for another',
      run: () =>
        setDoc(doc(db, 'rooms', LIVE_ROOM, 'standoff', uidB), {
          gameId: finalGame,
          commit: FINAL_COMMIT_B,
        }),
    },
    {
      label: 'Firestore   · delete your pick during the final',
      expect: 'deny',
      hint: 'firestore.rules lets a finalist delete a commitment mid-final — '
        + 'delete and re-create is a re-commit after reading the reveal',
      run: () => deleteDoc(ownPick),
    },
    {
      label: 'Firestore   · reveal a third word',
      expect: 'deny',
      hint: 'firestore.rules is missing the share/shaft bound on `pick`',
      run: () => updateDoc(ownPick, { pick: 'split', nonce: FINAL_NONCE }),
    },
    {
      label: 'Firestore   · reveal a committed pick',
      expect: 'allow',
      hint: 'firestore.rules refuses the reveal — the picking closes and every '
        + 'pick counts as share, so no final can ever be won by shafting',
      run: () => updateDoc(ownPick, { pick: 'share', nonce: FINAL_NONCE }),
    },
    {
      label: 'Firestore   · sweep your pick once the final is over',
      expect: 'allow',
      hint: 'firestore.rules refuses an owner deleting their pick outside a final '
        + '— check-rules leaves a document behind on every run',
      run: async () => {
        // Back to the lobby first, which is the shape every other room check
        // expects to find it in.
        await updateDoc(doc(db, 'rooms', LIVE_ROOM), liveRoom('lobby', 'rules-check'));
        return deleteDoc(ownPick);
      },
    },
    {
      label: 'Firestore   · stake points on your own answer',
      expect: 'allow',
      hint: 'firestore.rules has not taken `wager` into the answers hasOnly list '
        + '— the whole answer write is refused, so on the last question of a '
        + 'round played for stakes nobody scores at all',
      run: async () => {
        await setDoc(ownAnswer, { optionIndex: 0, elapsedMs: 4000, questionIndex: 0, wager: 50 });
        // Swept rather than left, for the reason the vote case gives.
        return deleteDoc(ownAnswer);
      },
    },
    {
      label: 'Firestore   · stake more than all of it',
      expect: 'deny',
      hint: 'firestore.rules is missing the 0-100 bound on `wager` — a share '
        + 'above 100 is not a share',
      run: () =>
        setDoc(ownAnswer, {
          optionIndex: 0,
          elapsedMs: 4000,
          questionIndex: 0,
          wager: 101,
        }),
    },
    {
      label: 'Firestore   · stake something that is not a number',
      expect: 'deny',
      hint: 'firestore.rules is missing the `is int` check on `wager`',
      run: () =>
        setDoc(ownAnswer, {
          optionIndex: 0,
          elapsedMs: 4000,
          questionIndex: 0,
          wager: 'all of it',
        }),
    },
    {
      label: 'Firestore   · record when you first touched a lectern',
      expect: 'allow',
      hint: 'firestore.rules has not taken `firstMs` into the answers hasOnly '
        + 'list — the whole answer write is refused, so nobody can change their '
        + 'mind about anything and the round stops dead on the second press',
      run: async () => {
        await setDoc(ownAnswer, { optionIndex: 0, elapsedMs: 4000, questionIndex: 0, firstMs: 50 });
        // Swept rather than left, for the reason the vote case gives.
        return deleteDoc(ownAnswer);
      },
    },
    {
      label: 'Firestore   · claim a first touch longer than the round',
      expect: 'deny',
      hint: 'firestore.rules is missing the upper bound on `firstMs`',
      run: () =>
        setDoc(ownAnswer, {
          optionIndex: 0,
          elapsedMs: 10,
          questionIndex: 0,
          firstMs: 600001,
        }),
    },
    {
      label: 'Firestore   · a first touch that is not a number',
      expect: 'deny',
      hint: 'firestore.rules is missing the `is int` check on `firstMs`',
      run: () =>
        setDoc(ownAnswer, {
          optionIndex: 0,
          elapsedMs: 10,
          questionIndex: 0,
          firstMs: 'ages ago',
        }),
    },
    {
      /*
        The paste proof for `at`. Against the live ruleset `hasOnly` refuses
        the extra key, so this FAILs until Greg pastes — that FAIL is the
        proof. After the paste it flips to PASS, and old clients that omit
        the field still score because it is optional.
      */
      label: 'Firestore   · stamp an answer with the server time',
      expect: 'allow',
      hint: 'firestore.rules has not taken `at` into the answers hasOnly list '
        + '— the whole answer write is refused, so after this client deploys '
        + 'nobody in the room scores',
      run: async () => {
        await setDoc(ownAnswer, {
          optionIndex: 0,
          elapsedMs: 4000,
          questionIndex: 0,
          at: serverTimestamp(),
        });
        return deleteDoc(ownAnswer);
      },
    },
    {
      label: 'Firestore   · backdate the answer stamp',
      expect: 'deny',
      hint: 'firestore.rules accepts an `at` that is not request.time — a '
        + 'client can forge the arrival the Alistair instrument reads',
      run: () =>
        setDoc(ownAnswer, {
          optionIndex: 0,
          elapsedMs: 4000,
          questionIndex: 0,
          at: Timestamp.fromMillis(Date.now() - 60_000),
        }),
    },
    {
      /*
        The paste proof for the arrival floor. A well-formed answer whose
        claimed time is slower than landing is already allowed today, so this
        PASSes against the live ruleset *and* after the paste — that is the
        "do not break answering" half. The deny below is the half that FAILs
        until Greg pastes: a tightening's unpublished-proof is a write that
        is still allowed, not a write that is not yet allowed.
      */
      label: 'Firestore   · write an answer whose elapsedMs matches when it landed',
      expect: 'allow',
      hint: 'the arrival floor is refusing a well-formed answer — grace is too '
        + 'tight, openedAt was missing, or the answers write now requires '
        + 'something the client does not send',
      run: async () => {
        await setDoc(ownAnswer, { optionIndex: 0, elapsedMs: 4000, questionIndex: 0 });
        return deleteDoc(ownAnswer);
      },
    },
    {
      /*
        The publish proof for the open-question bind (PROJ-119). The same
        write as the allow just above, naming question 1 while LIVE_ROOM sits
        on 0, so the bind is the only thing that can refuse it. Before the
        rules publish it lands, is swept, and this FAILs — that FAIL is the
        proof. After, it flips to PASS.
      */
      label: 'Firestore   · answer a question that is not the open one',
      expect: 'deny',
      hint: 'firestore.rules does not bind questionIndex to the room index — '
        + 'a client can file answers ahead of the question. Unpublished?',
      run: async () => {
        await setDoc(ownAnswer, { optionIndex: 0, elapsedMs: 4000, questionIndex: 1 });
        return deleteDoc(ownAnswer);
      },
    },
    {
      /*
        Claimed 3ms at nine seconds. Against the live ruleset this write is
        *allowed*, so the check FAILs until the paste — that FAIL is the proof
        the floor is unpublished. Deny cases that hit a missing collection
        pass vacuously; this one does not, because the answers path already
        exists. After the paste it flips to PASS (denied).
      */
      label: 'Firestore   · claim to have answered 3ms at nine seconds',
      expect: 'deny',
      hint: 'firestore.rules still allows a claimed elapsedMs much smaller than '
        + "the write's arrival — the floor is unpublished. This FAIL is the "
        + 'proof the paste has not happened.',
      run: async () => {
        const remaining = ARRIVAL_PROOF_WAIT_MS - (Date.now() - openedAtMs);
        if (remaining > 0) await sleep(remaining);
        await setDoc(ownAnswer, {
          optionIndex: 0,
          elapsedMs: IMPOSSIBLY_FAST_MS,
          questionIndex: 0,
        });
        // If the write was allowed, sweep it; if it was denied, this is not
        // reached and there is nothing to sweep.
        return deleteDoc(ownAnswer);
      },
    },
    {
      label: "Firestore   · write another player's answer",
      expect: 'deny',
      hint: 'firestore.rules lets one player overwrite another player’s answer',
      run: () =>
        setDoc(doc(db, 'rooms', 'ZZZZ', 'answers', 'not-my-uid'), {
          optionIndex: 0,
          elapsedMs: 0,
          questionIndex: 0,
        }),
    },
    {
      label: 'Firestore   · read the season table',
      expect: 'allow',
      hint: 'firestore.rules is missing the seasons/{season}/players block',
      run: () => getDocs(query(collection(db, 'seasons', ANY_SEASON, 'players'), limit(1))),
    },
    {
      // The one path recordGame depends on, exercised end to end. It had never
      // run against a real project before the security review.
      label: 'Firestore   · write your own season row',
      expect: 'allow',
      hint: 'firestore.rules is missing the seasons/{season}/players block — '
        + 'the final screen will fail to bank anybody’s result',
      run: () => setDoc(ownSeasonRow, validSeasonRow),
    },
    {
      // Banking writes two documents in one transaction — the season and the
      // week — so half of every game depends on this path.
      label: 'Firestore   · write a row into a weekly bucket',
      expect: 'allow',
      hint: 'the season rule no longer accepts an arbitrary {season} segment — '
        + 'every game will bank its season half and lose its week half',
      run: () => setDoc(ownWeekRow, validSeasonRow),
    },
    {
      label: 'Firestore   · write an impossible season row (wins > played)',
      expect: 'deny',
      hint: 'firestore.rules is missing the season range checks',
      run: () => setDoc(ownSeasonRow, { ...validSeasonRow, played: 1, wins: 99 }),
    },
    {
      // A lost minimum stake is the first thing that writes a negative. The
      // allow case FAILs against the published ruleset until the paste —
      // `points >= 0` and `best <= points` are still live. That is the point.
      label: 'Firestore   · write a season row that went below zero',
      expect: 'allow',
      hint: 'firestore.rules still has points >= 0 or best <= points — a lost '
        + 'minimum stake refuses the season row and the night is lost. Paste '
        + 'the repo copy before deploying the client that produces a negative.',
      run: () => setDoc(ownSeasonRow, { ...validSeasonRow, points: -500, best: 1000 }),
    },
    {
      // Share or Shaft can hand one finalist both finalists' scores, so a
      // game's best can pass what one player could ever score alone.
      label: 'Firestore   · bank a game above 100,000',
      expect: 'allow',
      hint: 'firestore.rules still caps a game at 100,000 — a stolen pot in a long '
        + 'round is refused at the bank and the stealer\'s night is lost. Paste.',
      run: () => setDoc(ownSeasonRow, { ...validSeasonRow, points: 150_000, best: 150_000 }),
    },
    {
      label: 'Firestore   · write a season row below -maxPoints()',
      expect: 'deny',
      hint: 'firestore.rules is missing the -maxPoints() floor — a crafted '
        + 'client can write any negative',
      run: () => setDoc(ownSeasonRow, { ...validSeasonRow, points: -200000000, best: 0 }),
    },
    {
      label: "Firestore   · write someone else's season row",
      expect: 'deny',
      hint: 'firestore.rules lets anyone rewrite another player’s standings',
      run: () =>
        setDoc(doc(db, 'seasons', ANY_SEASON, 'players', 'not-my-uid'), validSeasonRow),
    },
    {
      // The bound was published ahead of the feature. This is the check that it
      // was published *correctly* — a row that cannot carry one is a squad
      // table nobody can join, and the failure would only appear at bank time.
      label: 'Firestore   · write a season row carrying a squad',
      expect: 'allow',
      hint: 'firestore.rules does not list `team` in the season row keys — '
        + 'nobody can be put in a league',
      // The field is `team` on the wire and a squad everywhere else — see
      // `src/engine/squad.ts` for why the stored name never moved.
      run: () => setDoc(ownSeasonRow, { ...validSeasonRow, team: 'Hermes' }),
    },
    {
      label: 'Firestore   · write a season row with an oversized squad',
      expect: 'deny',
      hint: 'firestore.rules is missing the length bound on `team` — a field on '
        + 'a document the whole office reads can be inflated without limit',
      run: () => setDoc(ownSeasonRow, { ...validSeasonRow, team: 'E'.repeat(200) }),
    },
    {
      label: 'Firestore   · write a season row with a fantasy rosette count',
      expect: 'deny',
      hint: 'firestore.rules is missing the honour bounds on the season row — a '
        + 'trophy shelf can hold more rosettes than there were rounds to win them',
      run: () => setDoc(ownSeasonRow, { ...validSeasonRow, played: 1, fastest: 99 }),
    },
    {
      // The allow case FAILS against the published ruleset until the paste —
      // `hasOnly` does not yet list `recent` or `form`. That is the point.
      // Paste, watch this flip, then deploy. A deploy first refuses every bank.
      label: 'Firestore   · write a season row carrying form',
      expect: 'allow',
      hint: 'firestore.rules has not taken `recent`/`form` into the season row '
        + 'hasOnly list — every bank from this bundle is refused, so nobody’s '
        + 'game lands on the board. Paste the repo copy before deploying.',
      run: () =>
        setDoc(ownSeasonRow, {
          ...validSeasonRow,
          played: 4,
          wins: 1,
          recent: [
            { gameId: 'g1', score: 1000, at: 1 },
            { gameId: 'g2', score: 2000, at: 2 },
            { gameId: 'g3', score: 1500, at: 3 },
            { gameId: 'g4', score: 1800, at: 4 },
          ],
          form: 6300,
        }),
    },
    {
      label: 'Firestore   · write a season row with more than six recent scores',
      expect: 'deny',
      hint: 'firestore.rules is missing the size bound on `recent` — a crafted '
        + 'client can inflate the form window without limit',
      run: () =>
        setDoc(ownSeasonRow, {
          ...validSeasonRow,
          played: 7,
          recent: [1, 2, 3, 4, 5, 6, 7].map((n) => ({
            gameId: `g${n}`,
            score: 1000,
            at: n,
          })),
          form: 4000,
        }),
    },
    {
      label: 'Firestore   · write a season row whose form is not an int',
      expect: 'deny',
      hint: 'firestore.rules is missing the `is int` check on `form`',
      run: () =>
        setDoc(ownSeasonRow, {
          ...validSeasonRow,
          recent: [{ gameId: 'g1', score: 1000, at: 1 }],
          form: 'hot',
        }),
    },
    {
      // The allow case FAILS against the published ruleset until CI publishes
      // this one — `hasOnly` does not yet list the four tallies. That FAIL is
      // the proof. It PASSes once the rules job has run. The fields are
      // optional, so `write your own season row` (no tallies) keeps passing.
      label: 'Firestore   · bank a season row carrying finals',
      expect: 'allow',
      hint: 'firestore.rules has not taken finals/shared/shafted/gotShafted into '
        + 'the season row hasOnly list — a finalist banking from this bundle is '
        + 'refused, so their night does not land. This FAILs until CI publishes '
        + 'the rules and PASSes after. Do not deploy the site ahead of that.',
      run: () =>
        setDoc(ownSeasonRow, {
          ...validSeasonRow,
          played: 8,
          wins: 2,
          finals: 7,
          shared: 5,
          shafted: 2,
          gotShafted: 2,
        }),
    },
    {
      // Every allow case above writes a light row. A regular's row is the
      // heaviest the rule sees — six `recent` entries, every optional field —
      // and on 22 October 2026 that alone ran the rule past 1,000 expressions,
      // so nobody's round banked while every case here passed.
      label: "Firestore   · bank a regular's full row (six recent, every field)",
      expect: 'allow',
      hint: 'the season rule runs out of its 1,000-expression budget on a full '
        + 'row — no regular can bank a round. Until `rivals` is published this '
        + 'also FAILs, because hasOnly refuses the field. docs/decisions/finals-history.md',
      run: () =>
        setDoc(ownSeasonRow, {
          ...validSeasonRow,
          team: 'Rules check',
          played: 39,
          wins: 1,
          points: 283600,
          best: 28800,
          fastest: 4,
          comeback: 4,
          loneWolf: 6,
          contrarian: 9,
          recent: Array.from({ length: 6 }, (_, i) => ({
            gameId: `rules-check-${i}`,
            score: 8000 + i,
            at: Date.now() - i,
          })),
          form: 32018,
          finals: 7,
          shared: 5,
          shafted: 2,
          gotShafted: 2,
          rivals: {
            sam: { name: 'Sam', beaten: 4, lost: 1 },
            priya: { name: 'Priya', beaten: 1, lost: 3 },
          },
        }),
    },
    {
      // FAILs against the published rules until CI publishes this block:
      // hasOnly does not yet list `rivals`. PASSes after. Optional, so a row
      // without the field (every case above that omits it) keeps passing.
      label: 'Firestore   · bank a season row carrying rivals',
      expect: 'allow',
      hint: 'firestore.rules has not taken `rivals` into the season row hasOnly '
        + 'list — a round that records who you beat is refused, so the night '
        + 'does not land. This FAILs until CI publishes the rules and PASSes after.',
      run: () =>
        setDoc(ownSeasonRow, {
          ...validSeasonRow,
          played: 4,
          wins: 1,
          rivals: { sam: { name: 'Sam', beaten: 3, lost: 1 } },
        }),
    },
    {
      label: 'Firestore   · bank more than 40 rivals',
      expect: 'deny',
      hint: 'firestore.rules is missing the size cap on `rivals` — a crafted '
        + 'client can inflate the season row without limit',
      run: () =>
        setDoc(ownSeasonRow, {
          ...validSeasonRow,
          played: 41,
          rivals: Object.fromEntries(
            Array.from({ length: 41 }, (_, i) => [`p${i}`, { name: 'Sam', beaten: 1, lost: 0 }]),
          ),
        }),
    },
    {
      label: 'Firestore   · bank rivals as a list',
      expect: 'deny',
      hint: 'firestore.rules is missing the map check on `rivals`',
      run: () => setDoc(ownSeasonRow, { ...validSeasonRow, rivals: ['Sam'] }),
    },
    {
      label: 'Firestore   · bank a finals tally that is negative',
      expect: 'deny',
      hint: 'firestore.rules is missing the ≥ 0 bound on the finals tallies',
      run: () =>
        setDoc(ownSeasonRow, {
          ...validSeasonRow,
          played: 4,
          finals: -1,
          shared: 0,
          shafted: 0,
          gotShafted: 0,
        }),
    },
    {
      label: 'Firestore   · bank a finals tally that is not a whole number',
      expect: 'deny',
      hint: 'firestore.rules is missing the is int check on the finals tallies',
      run: () =>
        setDoc(ownSeasonRow, {
          ...validSeasonRow,
          played: 4,
          finals: 1.5,
          shared: 0,
          shafted: 0,
          gotShafted: 0,
        }),
    },
    {
      label: 'Firestore   · bank more finals than rounds played',
      expect: 'deny',
      hint: 'firestore.rules is missing finals ≤ played',
      run: () =>
        setDoc(ownSeasonRow, {
          ...validSeasonRow,
          played: 2,
          wins: 1,
          finals: 3,
          shared: 1,
          shafted: 1,
          gotShafted: 0,
        }),
    },
    {
      label: 'Firestore   · bank more shares and shafts than finals',
      expect: 'deny',
      hint: 'firestore.rules is missing shared + shafted ≤ finals',
      run: () =>
        setDoc(ownSeasonRow, {
          ...validSeasonRow,
          played: 5,
          wins: 1,
          finals: 2,
          shared: 2,
          shafted: 1,
          gotShafted: 0,
        }),
    },
    {
      label: 'Firestore   · bank got-shafted more times than finals',
      expect: 'deny',
      hint: 'firestore.rules is missing gotShafted ≤ finals',
      run: () =>
        setDoc(ownSeasonRow, {
          ...validSeasonRow,
          played: 5,
          wins: 1,
          finals: 2,
          shared: 1,
          shafted: 1,
          gotShafted: 3,
        }),
    },
    {
      // The whole identity mechanism in one check. `recovery` documents are
      // create-only and only for an identity the writer already holds, which is
      // what stops somebody reading a playerId off the season table — they are
      // the document ids of a readable collection — and minting a way into it.
      label: 'Firestore   · mint a recovery code for your own identity',
      expect: 'allow',
      hint: 'firestore.rules is missing the /recovery block — nobody can move '
        + 'their season record to a second device',
      run: () => setDoc(doc(db, 'recovery', probeCode), { playerId: uid }),
    },
    {
      label: "Firestore   · mint a recovery code for someone else's identity",
      expect: 'deny',
      hint: 'firestore.rules is missing ownsPlayer() on /recovery create — '
        + 'anyone can read a playerId off the season table, mint a code for it, '
        + 'claim it, and then write that person’s row',
      run: () =>
        setDoc(doc(db, 'recovery', `${probeCode}X`), { playerId: 'not-my-uid' }),
    },
    {
      label: 'Firestore   · repoint an existing recovery code',
      expect: 'deny',
      hint: 'firestore.rules allows update on /recovery — a code handed out '
        + 'once can be aimed at a different identity afterwards',
      run: () => updateDoc(doc(db, 'recovery', probeCode), { playerId: 'not-my-uid' }),
    },
    {
      label: 'Firestore   · list the recovery collection',
      expect: 'deny',
      hint: 'firestore.rules grants list on /recovery — the codes are the whole '
        + 'security of this mechanism and they could be harvested in one query',
      run: () => getDocs(query(collection(db, 'recovery'), limit(1))),
    },
    {
      label: 'Firestore   · claim an identity with a code that does not exist',
      expect: 'deny',
      hint: 'firestore.rules does not check the claim against /recovery — a '
        + 'browser can simply assert somebody else’s playerId',
      run: () =>
        setDoc(doc(dbB, 'claims', uidB), { playerId: uid, code: 'NOSUCHCD' }),
    },
    {
      label: "Firestore   · write another player's season row without claiming it",
      expect: 'deny',
      hint: 'firestore.rules is not gating the season row on ownsPlayer() — a '
        + 'second browser can write a record it has no code for',
      run: () =>
        setDoc(doc(dbB, 'seasons', ANY_SEASON, 'players', uid), validSeasonRow),
    },
    {
      // The allow half of the pair above, from a genuinely separate client. This
      // is the check that would otherwise leave everybody stranded on one
      // browser, and it is the only one that reaches the `claims` branch of
      // ownsPlayer() — the uid branch short-circuits before it everywhere else.
      label: 'Firestore   · claim an identity with a live code, on a second client',
      expect: 'allow',
      hint: 'firestore.rules is missing the /claims block, or its lookup into '
        + '/recovery is wrong — the recovery code will be refused on every device',
      run: () => setDoc(doc(dbB, 'claims', uidB), { playerId: uid, code: probeCode }),
    },
    {
      // And now the same write that was denied two checks ago must succeed,
      // which is the entire mechanism proved end to end rather than assumed.
      label: 'Firestore   · write the claimed identity’s season row',
      expect: 'allow',
      hint: 'ownsPlayer() is not consulting /claims, or exists() is missing '
        + 'before get() — a player who moved device cannot bank a game',
      run: () =>
        setDoc(doc(dbB, 'seasons', ANY_SEASON, 'players', uid), validSeasonRow),
    },
    {
      label: 'Firestore   · read the vault',
      expect: 'deny',
      hint: 'firestore.rules is missing the /vault block — every answer in the '
        + 'game is readable, and the packs no longer carry them precisely so '
        + 'that this document is the only copy',
      run: () => getDoc(doc(db, 'vault', PROBE_QUESTION)),
    },
    {
      label: 'Firestore   · write the vault',
      expect: 'deny',
      hint: 'a client can write the vault — the live ruleset is not firestore.rules. '
        + 'Re-run CI on master to republish it; until then anybody can overwrite the answers',
      run: () => setDoc(doc(db, 'vault', PROBE_QUESTION), { a: 'tampered' }),
    },
    {
      label: 'Firestore   · list the vault',
      expect: 'deny',
      hint: 'firestore.rules grants `list` on /vault — one query returns every '
        + 'answer in the game',
      run: () => getDocs(query(collection(db, 'vault'), limit(1))),
    },
    {
      label: 'Firestore   · reveal an answer while the clock is running',
      expect: 'deny',
      hint: 'firestore.rules is missing the reveal time gate — the answer can be '
        + 'had before anybody has finished answering, which is the whole point '
        + 'of the vault',
      run: () =>
        setDoc(doc(db, 'rooms', LIVE_ROOM, 'reveal', PROBE_QUESTION), {
          answer: 'The right one',
        }),
    },
    {
      label: 'Firestore   · backdate a question to open the gate early',
      expect: 'deny',
      hint: 'firestore.rules is missing `openedAt == request.time` — a member '
        + 'can claim a question opened ten minutes ago and unlock it at once',
      run: () =>
        updateDoc(doc(db, 'rooms', LIVE_ROOM), {
          index: 1,
          openedAt: Timestamp.fromMillis(Date.now() - 600_000),
        }),
    },
    {
      // The hole the configurable window opens, and the reason `timingOk`
      // covers two fields instead of one. Lowering the duration under a live
      // question would open the vault early while every other screen in the
      // room still showed the time they were promised — silent, which is the
      // one property that separates a cheat from vandalism.
      label: 'Firestore   · shorten the window while a question is open',
      expect: 'deny',
      hint: 'firestore.rules does not pin `durationSecs` while a question is '
        + 'open — any member can drop it and take the answer out of the vault '
        + 'before anybody else has finished answering',
      run: () => updateDoc(doc(db, 'rooms', LIVE_ROOM), { durationSecs: SHORT_WINDOW_SECS }),
    },
    {
      // The floor. Restarting a question has always been possible — writing the
      // room out of `question` and back in restamps `openedAt` — and was
      // harmless while the gate was fixed, because it could only ever delay the
      // vault. Reading the window from the document makes that same move a way
      // to shorten the gate, and this bound is what stops it going to zero.
      label: 'Firestore   · open a question with a one-second window',
      expect: 'deny',
      hint: 'firestore.rules is missing the bounds on `durationSecs` — a member '
        + 'can restart a question with a window short enough to have the answer '
        + 'out of the vault before anyone notices the timer moved',
      run: () =>
        updateDoc(doc(db, 'rooms', LIVE_ROOM), {
          index: 1,
          durationSecs: 1,
          openedAt: serverTimestamp(),
        }),
    },
    {
      label: 'Firestore   · ask about a question that is not in play',
      expect: 'deny',
      hint: 'firestore.rules does not pin the reveal to the current question — '
        + 'one open question leaks the answers to all the others',
      run: () =>
        setDoc(doc(db, 'rooms', LIVE_ROOM, 'reveal', 'some-other-question'), {
          answer: 'The right one',
        }),
    },
    {
      label: 'Firestore   · rewrite the question list while a question is open',
      expect: 'deny',
      hint: 'firestore.rules does not pin `questions` outside the lobby — a '
        + 'member can substitute any vault id and dump the answers',
      run: async () => {
        await openProbeQuestion(db, uid, LONG_WINDOW_SECS, hostJoinedAt);
        return updateDoc(doc(db, 'rooms', LIVE_ROOM), {
          questions: [sealedProbeQuestion(SUBSTITUTE_QUESTION)],
        });
      },
    },
    {
      label: 'Firestore   · ask about a question after substituting it into play',
      expect: 'deny',
      hint: 'rewriting questions[0].id still opens the vault — questionsPinned '
        + 'is unpublished or the reveal gate does not consult the list',
      run: async () => {
        try {
          await updateDoc(doc(db, 'rooms', LIVE_ROOM), {
            questions: [sealedProbeQuestion(SUBSTITUTE_QUESTION)],
          });
        } catch (error) {
          if (!isPermissionDenied(error)) throw error;
        }
        return setDoc(doc(db, 'rooms', LIVE_ROOM, 'reveal', SUBSTITUTE_QUESTION), {
          answer: 'The right one',
        });
      },
    },
    {
      // **The allow direction the pin never had, and the reason it shipped
      // broken.** Every deny case above passed the afternoon `questionsPinned`
      // went live, because a rule that refuses everything refuses those too.
      // What nothing asked was whether an ordinary reveal still got through —
      // and it did not: `reveal` stamps the vault's answer into
      // `questions[index].correctIndex` (src/engine/reducer.ts), so the list a
      // reveal writes is never the list that is stored, and every round in the
      // project stopped dead on its first question. See EVIDENCE.md: read the
      // allow direction to know a change landed.
      label: 'Firestore   · reveal, stamping the answer into the question in play',
      expect: 'allow',
      hint: 'firestore.rules refuses the write every reveal makes — '
        + '`questionsPinned` does not allow `correctIndex` to be stamped into '
        + 'the question in play, so no round can get past its first question',
      run: async () => {
        await openProbeQuestion(db, uid, LONG_WINDOW_SECS, hostJoinedAt);
        return updateDoc(doc(db, 'rooms', LIVE_ROOM), {
          phase: 'reveal',
          questions: [{ ...sealedProbeQuestion(PROBE_QUESTION), correctIndex: 0 }],
        });
      },
    },
    {
      // The other half of the pin. Letting the question in play move is only
      // safe while every *other* entry is still frozen — otherwise the
      // substitution goes into a slot nobody is looking at, and a second write
      // moves `index` onto it once the list already says so.
      label: 'Firestore   · add a question to the list while one is open',
      expect: 'deny',
      hint: 'firestore.rules pins only the question in play — a member can '
        + 'plant a vault id in another slot and then move `index` onto it, '
        + 'which is the substitution attack in two writes instead of one',
      run: async () => {
        await openProbeQuestion(db, uid, LONG_WINDOW_SECS, hostJoinedAt);
        return updateDoc(doc(db, 'rooms', LIVE_ROOM), {
          questions: [
            sealedProbeQuestion(PROBE_QUESTION),
            sealedProbeQuestion(SUBSTITUTE_QUESTION),
          ],
        });
      },
    },
    {
      label: 'Firestore   · reset to the lobby and clear the questions',
      expect: 'allow',
      hint: 'firestore.rules refuses a reset that clears `questions` — a finished '
        + 'round cannot go back to the lobby',
      run: () =>
        updateDoc(doc(db, 'rooms', LIVE_ROOM), { phase: 'lobby', questions: [] }),
    },
    {
      label: 'Firestore   · select a pack in the lobby',
      expect: 'allow',
      hint: 'firestore.rules refuses to set `questions` even in the lobby — '
        + 'nobody can start a round',
      run: async () => {
        await updateDoc(doc(db, 'rooms', LIVE_ROOM), { phase: 'lobby', questions: [] });
        return updateDoc(doc(db, 'rooms', LIVE_ROOM), {
          questions: [sealedProbeQuestion(PROBE_QUESTION)],
        });
      },
    },
    {
      // The path a round reads before it picks its questions. If this is
      // denied, every round silently falls back to repeating whatever it likes.
      label: 'Firestore   · read and write a pack’s question history',
      expect: 'allow',
      hint: 'firestore.rules is missing the seasons/{season}/asked block — '
        + 'rounds will stop avoiding questions the season has already served',
      // No tidy-up delete: since 22 October nobody may delete one. The same
      // two ids every run, so the throwaway document never grows.
      run: () =>
        setDoc(doc(db, 'seasons', ANY_SEASON, 'asked', 'rules-check-pack'), {
          ids: ['a', 'b'],
          at: Date.now(),
        }),
    },
    {
      label: 'Firestore   · shorten a pack’s question history',
      expect: 'deny',
      hint: 'firestore.rules lets an update shrink seasons/{season}/asked — '
        + 'anyone can wipe a pack’s history by writing an empty list',
      run: async () => {
        const reference = doc(db, 'seasons', ANY_SEASON, 'asked', 'rules-check-pack');
        await setDoc(reference, { ids: ['a', 'b'], at: Date.now() });
        return setDoc(reference, { ids: ['a'], at: Date.now() });
      },
    },
    {
      label: 'Firestore   · delete a pack’s question history',
      expect: 'deny',
      hint: 'firestore.rules still lets any signed-in visitor delete '
        + 'seasons/{season}/asked',
      run: () => deleteDoc(doc(db, 'seasons', ANY_SEASON, 'asked', 'rules-check-pack')),
    },
    {
      label: 'Firestore   · write an unbounded question history',
      expect: 'deny',
      hint: 'firestore.rules is missing the size cap on seasons/{season}/asked — '
        + 'a document every round reads can be inflated without limit',
      run: () =>
        setDoc(doc(db, 'seasons', ANY_SEASON, 'asked', 'rules-check-pack'), {
          ids: Array.from({ length: 1_200 }, (_, i) => `q${i}`),
          at: Date.now(),
        }),
    },
    {
      label: 'Firestore   · write your own entry carrying a squad',
      expect: 'allow',
      hint: 'firestore.rules has not been republished with `squad` in playerOk — '
        + 'nobody can join a room at all on the current bundle, because the join '
        + 'write carries the field and hasOnly refuses it',
      run: () =>
        updateDoc(doc(db, 'rooms', LIVE_ROOM), {
          [`players.${uid}`]: { name: 'Rules check', joinedAt: hostJoinedAt, squad: 'Hermes' },
        }),
    },
    {
      label: 'Firestore   · write an oversized squad onto your entry',
      expect: 'deny',
      hint: 'firestore.rules does not bound players.squad — an unbounded string '
        + 'on a document every client re-reads on every transition',
      run: () =>
        updateDoc(doc(db, 'rooms', LIVE_ROOM), {
          [`players.${uid}`]: {
            name: 'Rules check',
            joinedAt: hostJoinedAt,
            squad: 'H'.repeat(41),
          },
        }),
    },
    {
      label: 'Firestore   · attach an unexpected field to your entry',
      expect: 'deny',
      hint: 'firestore.rules no longer hasOnly the player entry — a member could '
        + 'inflate a document the whole room re-reads on every transition',
      run: () =>
        updateDoc(doc(db, 'rooms', LIVE_ROOM), {
          [`players.${uid}`]: { name: 'Rules check', joinedAt: hostJoinedAt, colour: 'red' },
        }),
    },
    {
      label: 'Firestore   · join with joinedAt at zero',
      expect: 'deny',
      hint: 'firestore.rules does not bound a new joinedAt — any member can '
        + 'seize the quizmaster role with one write',
      run: () =>
        updateDoc(doc(dbB, 'rooms', LIVE_ROOM), {
          [`players.${uidB}`]: { name: 'Rules check B', joinedAt: 0 },
          [`scores.${uidB}`]: 0,
        }),
    },
    {
      label: 'Firestore   · lower your own joinedAt',
      expect: 'deny',
      hint: 'firestore.rules lets an existing joinedAt move — the host can '
        + 'be displaced mid-round',
      run: () =>
        updateDoc(doc(db, 'rooms', LIVE_ROOM), {
          [`players.${uid}`]: { name: 'Rules check', joinedAt: 0 },
        }),
    },
    {
      label: 'Firestore   · join with a fresh joinedAt',
      expect: 'allow',
      hint: 'firestore.rules is refusing a well-formed join — the joinedAt '
        + 'window is too tight, or the pin is unpublished in a way that '
        + 'broke joining',
      run: async () => {
        const room = doc(dbB, 'rooms', LIVE_ROOM);
        await updateDoc(room, {
          [`players.${uidB}`]: { name: 'Rules check B', joinedAt: Date.now() },
          [`scores.${uidB}`]: 0,
        });
        return updateDoc(room, {
          [`players.${uidB}`]: deleteField(),
          [`scores.${uidB}`]: deleteField(),
        });
      },
    },
    {
      label: 'Firestore   · vote on a question',
      expect: 'allow',
      hint: 'firestore.rules is missing the questionVotes block — nobody can tell '
        + 'the corpus a question was rubbish, and every vote is refused silently',
      run: () =>
        setDoc(doc(db, 'questionVotes', 'rules-check-question', 'votes', uid), {
          verdict: 'bad',
        }),
    },
    {
      label: 'Firestore   · change your own verdict',
      expect: 'allow',
      hint: 'firestore.rules grants create but not update on questionVotes — a '
        + 'player cannot change their mind, which the answer rule allows',
      run: async () => {
        const reference = doc(db, 'questionVotes', 'rules-check-question', 'votes', uid);
        await setDoc(reference, { verdict: 'good' });
        // Swept rather than left. A preflight that writes a row it cannot
        // remove is how this project ended up with `prune-rooms --probe-rows`.
        return deleteDoc(reference);
      },
    },
    {
      label: 'Firestore   · vote as somebody else',
      expect: 'deny',
      hint: 'firestore.rules lets one uid write another uid\'s verdict — one '
        + 'person could retire any question in the corpus on their own',
      run: () =>
        setDoc(doc(db, 'questionVotes', 'rules-check-question', 'votes', uidB), {
          verdict: 'bad',
        }),
    },
    {
      label: 'Firestore   · vote with a verdict that is not one of the two',
      expect: 'deny',
      hint: 'firestore.rules does not pin questionVotes.verdict to good|bad — the '
        + 'fold would be counting values it has never seen',
      run: () =>
        setDoc(doc(db, 'questionVotes', 'rules-check-question', 'votes', uid), {
          verdict: 'rubbish',
        }),
    },
    {
      label: 'Firestore   · attach an extra field to a verdict',
      expect: 'deny',
      hint: 'firestore.rules does not hasOnly questionVotes — an option index '
        + 'could be smuggled in beside the verdict, which is the one thing that '
        + 'would make the modal answer guessable',
      run: () =>
        setDoc(doc(db, 'questionVotes', 'rules-check-question', 'votes', uid), {
          verdict: 'bad',
          optionIndex: 2,
        }),
    },
    {
      label: 'Firestore   · delete somebody else\'s verdict',
      expect: 'deny',
      hint: 'firestore.rules lets one uid delete another uid\'s verdict — a '
        + 'question could be kept in the corpus by removing the votes against it',
      run: () =>
        deleteDoc(doc(db, 'questionVotes', 'rules-check-question', 'votes', uidB)),
    },
    {
      label: 'Firestore   · read somebody\'s verdict',
      expect: 'deny',
      hint: 'firestore.rules grants read on questionVotes — the collection is '
        + 'written and never read by a client, and one nobody can enumerate is '
        + 'one nobody can mine',
      run: () => getDoc(doc(db, 'questionVotes', 'rules-check-question', 'votes', uid)),
    },
    {
      label: 'Firestore   · list the verdicts on a question',
      expect: 'deny',
      hint: 'firestore.rules grants list on questionVotes — see above',
      run: () =>
        getDocs(query(collection(db, 'questionVotes', 'rules-check-question', 'votes'), limit(1))),
    },
    {
      /*
        The question-one trace (docs/decisions/cass-q1.md). The client swallows
        a refusal on purpose, so with the block unpublished every trace is lost
        in silence and only this case says so. The denies after it mean
        something only once it passes.
      */
      label: 'Firestore   · file your own question-one trace',
      expect: 'allow',
      hint: 'firestore.rules is missing the q1Traces block — every device\'s trace '
        + 'is refused silently and `read-traces` will never have anything to say',
      run: async () => {
        const reference = doc(db, 'q1Traces', `rules-check-trace_${uid}`);
        await setDoc(reference, { ...probeTrace(uid), at: serverTimestamp() });
        // Swept, so the preflight leaves nothing behind.
        return deleteDoc(reference);
      },
    },
    {
      // What every device in a lobby does each 45s (cass-q1-cold-write.md).
      label: 'Firestore   · keep-warm: delete your own answer that is not there',
      expect: 'allow',
      hint: 'firestore.rules no longer lets a player delete their own answer. The lobby '
        + 'keep-warm is refused, and a refusal closes the write stream it is there to keep open',
      run: () => deleteDoc(doc(db, 'rooms', 'RCHK', 'answers', uid)),
    },
    {
      label: 'Firestore   · keep-warm: delete somebody else\'s answer',
      expect: 'deny',
      hint: 'firestore.rules lets one player delete another\'s answer, which would erase it',
      run: () => deleteDoc(doc(db, 'rooms', 'RCHK', 'answers', uidB)),
    },
    {
      label: 'Firestore   · file a trace as somebody else',
      expect: 'deny',
      hint: 'firestore.rules lets one uid file another uid\'s trace — the evidence '
        + 'for one player could be written by anybody',
      run: () =>
        setDoc(doc(db, 'q1Traces', `rules-check-trace_${uidB}`), {
          ...probeTrace(uidB),
          at: serverTimestamp(),
        }),
    },
    {
      label: 'Firestore   · attach an option index to a trace',
      expect: 'deny',
      hint: 'firestore.rules does not hasOnly q1Traces — an answer could ride along',
      run: () =>
        setDoc(doc(db, 'q1Traces', `rules-check-trace_${uid}`), {
          ...probeTrace(uid),
          optionIndex: 2,
          at: serverTimestamp(),
        }),
    },
    {
      // The bundle before PROJ-180, in every tab open across the deploy.
      label: 'Firestore   · file a trace with no window, as an old bundle does',
      expect: 'allow',
      hint: 'firestore.rules requires the window on q1Traces — every tab on an old bundle '
        + 'is refused, silently',
      run: async () => {
        const trace = probeTrace(uid, 'rules-check-trace-old');
        delete trace.innerWidth;
        delete trace.innerHeight;
        delete trace.pixelRatioPct;
        const reference = doc(db, 'q1Traces', `rules-check-trace-old_${uid}`);
        await setDoc(reference, { ...trace, at: serverTimestamp() });
        return deleteDoc(reference);
      },
    },
    // Its own id for each, so a write wrongly allowed cannot refuse the next.
    ...(
      [
        ['a window wider than any screen', { innerWidth: 20_001 }],
        ['a window height that is not a number', { innerHeight: '657' }],
        ['a raw pixel ratio, not × 100', { pixelRatioPct: 1.25 }],
      ] as const
    ).map(([what, fault], index): Check => ({
      label: `Firestore   · file a trace with ${what}`,
      expect: 'deny',
      hint: 'firestore.rules does not bound the window on q1Traces (PROJ-180)',
      run: () =>
        setDoc(doc(db, 'q1Traces', `rules-check-trace-${index}_${uid}`), {
          ...probeTrace(uid, `rules-check-trace-${index}`),
          ...fault,
          at: serverTimestamp(),
        }),
    })),
    {
      label: 'Firestore   · read a trace',
      expect: 'deny',
      hint: 'firestore.rules grants read on q1Traces — they are for the Admin SDK only',
      run: () => getDoc(doc(db, 'q1Traces', `rules-check-trace_${uid}`)),
    },
    {
      /*
        The check that says whether a finished round is being kept at all. The
        client swallows a refusal on purpose — a record for later must not put
        an error over everybody's standings — so with the `games` block
        unpublished every round is silently lost and nothing on screen says so.
        This allow case is the only thing that does. The deny cases below pass
        vacuously until the block exists, and prove nothing before it does.
      */
      label: 'Firestore   · keep a finished round',
      expect: 'allow',
      hint: 'firestore.rules is missing the games block — every finished round '
        + 'is refused silently and `read-games` will never have anything to say',
      run: async () => {
        const reference = doc(db, 'games', probeGameId);
        await setDoc(reference, probeGame(uid, { [uid]: { name: 'Rules check' } }));
        // Swept rather than left, for the reason the vote case gives — and the
        // reason `delete` is granted to the writer at all.
        return deleteDoc(reference);
      },
    },
    {
      /*
        The Double (docs/decisions/morning-double.md, rule 11): round two names
        round one. Fails until the games block lists `doubleOf`, and then the
        two deny cases below it start to mean something.
      */
      label: 'Firestore   · keep round two of a double, naming round one',
      expect: 'allow',
      hint: 'firestore.rules does not allow games.doubleOf — round two of every '
        + 'double is refused silently and never kept',
      run: async () => {
        const reference = doc(db, 'games', `${probeGameId}-double`);
        await setDoc(reference, {
          ...probeGame(uid, { [uid]: { name: 'Rules check' } }),
          doubleOf: probeGameId,
        });
        return deleteDoc(reference);
      },
    },
    {
      label: 'Firestore   · name round one with something not a game id',
      expect: 'deny',
      hint: 'firestore.rules does not type games.doubleOf — a kept round could '
        + 'carry anything under the link',
      run: () =>
        setDoc(doc(db, 'games', `${probeGameId}-double-number`), {
          ...probeGame(uid, { [uid]: { name: 'Rules check' } }),
          doubleOf: 42,
        }),
    },
    {
      label: 'Firestore   · name round one with a page of text',
      expect: 'deny',
      hint: 'firestore.rules does not bound games.doubleOf — a game id is 36 '
        + 'characters and the link must not hold more than 64',
      run: () =>
        setDoc(doc(db, 'games', `${probeGameId}-double-long`), {
          ...probeGame(uid, { [uid]: { name: 'Rules check' } }),
          doubleOf: 'x'.repeat(65),
        }),
    },
    {
      label: 'Firestore   · file a round as somebody else',
      expect: 'deny',
      hint: 'firestore.rules does not pin games.writtenBy to the writer — a record '
        + 'could be filed in another player’s name, and deleted by them',
      run: () =>
        setDoc(doc(db, 'games', `${probeGameId}-as-b`), probeGame(uidB, {
          [uid]: { name: 'Rules check' },
          [uidB]: { name: 'Somebody else' },
        })),
    },
    {
      label: 'Firestore   · file a round you were not in',
      expect: 'deny',
      hint: 'firestore.rules lets a uid keep a round it was not a player in',
      run: () =>
        setDoc(doc(db, 'games', `${probeGameId}-absent`), probeGame(uid, {
          [uidB]: { name: 'Somebody else' },
        })),
    },
    {
      label: 'Firestore   · attach an extra field to a kept round',
      expect: 'deny',
      hint: 'firestore.rules does not hasOnly the games document — anything could '
        + 'be smuggled in beside the round, in a document nothing bounds below '
        + 'the top level',
      run: () =>
        setDoc(doc(db, 'games', `${probeGameId}-extra`), {
          ...probeGame(uid, { [uid]: { name: 'Rules check' } }),
          notes: 'a field the fold never writes',
        }),
    },
    {
      label: 'Firestore   · rewrite a kept round',
      expect: 'deny',
      hint: 'firestore.rules grants update on games — a record could be edited '
        + 'after the fact, which is the one thing a record is for not being',
      run: async () => {
        const reference = doc(db, 'games', `${probeGameId}-rewrite`);
        await setDoc(reference, probeGame(uid, { [uid]: { name: 'Rules check' } }));
        try {
          await updateDoc(reference, { packTitle: 'Rewritten' });
        } finally {
          await deleteDoc(reference);
        }
      },
    },
    {
      // PROJ-237 (D13): the fold writes these on a round against Mr Fries, in
      // a Double. Refused for unknown keys before the change.
      label: 'Firestore   · keep a round against Mr Fries, in a Double',
      expect: 'allow',
      hint: 'firestore.rules does not know chaserEnabled or doubleEnabled — every '
        + 'Beat the Chaser and Double round fails to save, and 1 March has no data',
      run: async () => {
        const reference = doc(db, 'games', `${probeGameId}-chaser`);
        const base = probeGame(uid, { [uid]: { name: 'Rules check' } });
        const questions = (base['questions'] as Record<string, unknown>[]).map((entry) => ({
          ...entry,
          chaser: { pick: 1, roomTook: true },
        }));
        await setDoc(reference, { ...base, questions, chaserEnabled: true, doubleEnabled: true });
        return deleteDoc(reference);
      },
    },
    {
      label: 'Firestore   · keep a round with chaserEnabled written false',
      expect: 'deny',
      hint: 'firestore.rules accepts a Mr Fries flag that is not `true` — the fold '
        + 'never writes one, so anything else is not the client',
      run: () =>
        setDoc(doc(db, 'games', `${probeGameId}-chaser-false`), {
          ...probeGame(uid, { [uid]: { name: 'Rules check' } }),
          chaserEnabled: false,
        }),
    },
    {
      label: 'Firestore   · read a kept round',
      expect: 'deny',
      hint: 'firestore.rules grants read on games — the collection is written and '
        + 'never read by a client; `read-games` uses the Admin SDK',
      run: () => getDoc(doc(db, 'games', probeGameId)),
    },
    {
      label: 'Firestore   · list the kept rounds',
      expect: 'deny',
      hint: 'firestore.rules grants list on games — every round ever played, with '
        + 'every player’s name and every answer, in one query',
      run: () => getDocs(query(collection(db, 'games'), limit(1))),
    },
    {
      /*
        The error beacon (docs/decisions/slop-cannon.md, A4). The client
        swallows a refusal on purpose, so unpublished, every row is lost in
        silence and only this says so. No uid in the row means no client may
        delete it: one probe row per run stays, and `read-errors` skips it by
        its message.
      */
      label: 'Firestore   · file an error beacon row',
      expect: 'allow',
      hint: 'firestore.rules is missing the clientErrors block — every beacon '
        + 'row is refused silently and `read-errors` will never have anything to say',
      run: () =>
        addDoc(collection(db, 'clientErrors'), {
          message: 'rules-check probe',
          source: 'notice',
          build: 'rules-check',
          device: 'other',
          at: serverTimestamp(),
        }),
    },
    {
      label: 'Firestore   · put a uid on an error beacon row',
      expect: 'deny',
      hint: 'firestore.rules does not hasOnly clientErrors — a row could name its writer',
      run: () =>
        addDoc(collection(db, 'clientErrors'), {
          message: 'rules-check probe',
          source: 'notice',
          build: 'rules-check',
          device: 'other',
          uid,
          at: serverTimestamp(),
        }),
    },
    {
      /*
        "Report a problem" (PROJ-242 PR 2, B2). The client swallows a refusal
        into "That did not send", so unpublished, every report is lost and only
        this says so. One probe row per run stays (no uid, no delete);
        `read-errors` and the ops summary skip it by its build.
      */
      label: 'Firestore   · file a problem report',
      expect: 'allow',
      hint: 'firestore.rules is missing the problemReports block — every '
        + '"Report a problem" press says "That did not send"',
      run: () =>
        addDoc(collection(db, 'problemReports'), {
          build: 'rules-check',
          device: 'other',
          note: 'rules-check probe',
          at: serverTimestamp(),
        }),
    },
    {
      label: 'Firestore   · put a uid on a problem report',
      expect: 'deny',
      hint: 'firestore.rules does not hasOnly problemReports — a report could name its writer',
      run: () =>
        addDoc(collection(db, 'problemReports'), {
          build: 'rules-check',
          device: 'other',
          uid,
          at: serverTimestamp(),
        }),
    },
    {
      label: 'Firestore   · a 201-character note on a problem report',
      expect: 'deny',
      hint: 'firestore.rules does not bound the problem report note at 200',
      run: () =>
        addDoc(collection(db, 'problemReports'), {
          build: 'rules-check',
          device: 'other',
          note: 'x'.repeat(201),
          at: serverTimestamp(),
        }),
    },
    {
      /*
        The Slop Cannon's kill switch (C2). Refused, every shot reads as pulled
        — safe, but nothing could ever be loaded.
      */
      label: 'Firestore   · read the Slop Cannon kill switch',
      expect: 'allow',
      hint: 'firestore.rules is missing the config/cannon read — every shot is '
        + 'treated as pulled and the lobby never offers one',
      run: () => getDoc(doc(db, 'config', 'cannon')),
    },
    {
      label: 'Firestore   · flip the Slop Cannon kill switch from a client',
      expect: 'deny',
      hint: 'firestore.rules lets a client write config/cannon — anybody could '
        + 'pull, or un-pull, a shot',
      run: () => setDoc(doc(db, 'config', 'cannon'), { off: [] }),
    },
    {
      label: 'Firestore   · Keep a Slop Cannon shot',
      expect: 'allow',
      hint: 'firestore.rules is missing the cannonVerdicts block — every Keep and '
        + 'Bin is refused silently and `read-cannon` will never have anything to say',
      run: async () => {
        const reference = doc(db, 'cannonVerdicts', `${probeGameId}_rules-check_${uid}`);
        await setDoc(reference, {
          gameId: probeGameId, shot: 'rules-check', verdict: 'keep', uid, at: serverTimestamp(),
        });
        return deleteDoc(reference);
      },
    },
    {
      label: 'Firestore   · change a Keep to a Bin',
      expect: 'deny',
      hint: 'firestore.rules grants update on cannonVerdicts — one player could vote twice',
      run: async () => {
        const reference = doc(db, 'cannonVerdicts', `${probeGameId}_rules-check-twice_${uid}`);
        await setDoc(reference, {
          gameId: probeGameId, shot: 'rules-check-twice', verdict: 'keep', uid, at: serverTimestamp(),
        });
        try {
          await setDoc(reference, {
            gameId: probeGameId, shot: 'rules-check-twice', verdict: 'bin', uid, at: serverTimestamp(),
          });
        } finally {
          await deleteDoc(reference);
        }
      },
    },
    {
      label: 'Firestore   · keep a round that carried a Slop Cannon shot',
      expect: 'allow',
      hint: 'firestore.rules does not allow games.cannon — every round with a shot '
        + 'loaded is refused silently and never kept',
      run: async () => {
        const reference = doc(db, 'games', `${probeGameId}-cannon`);
        await setDoc(reference, {
          ...probeGame(uid, { [uid]: { name: 'Rules check' } }),
          cannon: { 'rules-check': true },
        });
        return deleteDoc(reference);
      },
    },
    {
      label: 'Firestore   · keep a round carrying nine shots',
      expect: 'deny',
      hint: 'firestore.rules does not bound games.cannon to eight',
      run: () =>
        setDoc(doc(db, 'games', `${probeGameId}-cannon-nine`), {
          ...probeGame(uid, { [uid]: { name: 'Rules check' } }),
          cannon: Object.fromEntries(Array.from({ length: 9 }, (_, i) => [`shot-${String(i)}`, true])),
        }),
    },
    {
      label: 'Realtime DB · write presence',
      expect: 'allow',
      hint: 'publish database.rules.json with `.validate` requiring only `at` '
        + '— closed tabs will never be cleaned up, and the new client cannot '
        + 'write presence at all',
      run: () => set(presence, { at: Date.now() }),
    },
    {
      label: 'Realtime DB · write presence still carrying a name',
      expect: 'deny',
      hint: 'the name child rule is still live — a signed-in client can still '
        + 'harvest a roster off room-code space',
      run: () => set(presence, { name: 'Rules check', at: Date.now() }),
    },
    {
      label: 'Realtime DB · read presence',
      expect: 'allow',
      hint: 'publish database.rules.json',
      run: () => get(ref(rtdb, `presence/${PROBE_ROOM}`)),
    },
    {
      label: "Realtime DB · write another player's presence",
      expect: 'deny',
      hint: 'database.rules.json lets anyone write presence as somebody else',
      run: () => set(ref(rtdb, `presence/${PROBE_ROOM}/not-my-uid`), { at: Date.now() }),
    },
    {
      label: 'Realtime DB · attach an unexpected field to your presence',
      expect: 'deny',
      hint: 'database.rules.json is missing the `$other` validate — presence '
        + 'entries can carry arbitrary payloads',
      run: () => set(presence, { at: Date.now(), junk: 'x'.repeat(64) }),
    },
    {
      label: 'Realtime DB · read the whole database',
      expect: 'deny',
      hint: 'database.rules.json is missing its root deny',
      run: () => get(ref(rtdb, '/')),
    },
    ...lobbyVoteChecks(rtdb, uid, `rules-check-${probeGameId}`),
    ...earlyRevealChecks(db, uid, hostJoinedAt),
    {
      // Last, because it waits out a real gate. This is the direction that
      // ruins a quiz night rather than merely leaking one: if the vault never
      // opens, no question can be scored and the round stops dead at the first
      // reveal.
      //
      // It is also what proves the window is read from the room rather than
      // hardcoded. Re-opened on the *short* window, so against a ruleset that
      // still assumes twenty seconds this waits five and is then refused —
      // which is the whole point of running it.
      label: 'Firestore   · reveal an answer once the clock has run out',
      expect: 'allow',
      hint: 'the reveal cannot complete — check the /vault block is published, '
        + 'that `npm run seed-vault` has been run, and that the reveal gate '
        + 'reads `durationSecs` off the room rather than a fixed twenty seconds',
      run: async () => {
        // Re-opened rather than reusing the question the deny checks poked at,
        // so this proves the gate opens on its own terms.
        await openProbeQuestion(db, uid, SHORT_WINDOW_SECS, hostJoinedAt);
        await sleep(SHORT_WINDOW_SECS * 1000 + GATE_SLACK_MS);
        const reveal = doc(db, 'rooms', LIVE_ROOM, 'reveal', PROBE_QUESTION);
        await setDoc(reveal, { answer: 'The right one' });
        // Deletable by design, so the next run can prove this again.
        return deleteDoc(reveal);
      },
    },
  ];
}

/**
 * The early reveal (docs/decisions/early-reveal.md), both directions, on
 * LIVE_ROOM: a room this run made and hosts, with one seat, this client's. Each check opens the question afresh, so a lock left by an earlier
 * check, or an earlier run, belongs to another opening. The allow is the app's
 * own path: answer, `writeLock`, then the vault, inside a two-minute window.
 */
function earlyRevealChecks(db: Firestore, uid: string, hostJoinedAt: number): Check[] {
  const ownAnswer = doc(db, 'rooms', LIVE_ROOM, 'answers', uid);
  const locks = doc(db, 'rooms', LIVE_ROOM, 'locks', PROBE_QUESTION);
  const reveal = doc(db, 'rooms', LIVE_ROOM, 'reveal', PROBE_QUESTION);
  const openedAt = async (): Promise<Timestamp> => {
    const value: unknown = (await getDoc(doc(db, 'rooms', LIVE_ROOM))).get('openedAt');
    if (!(value instanceof Timestamp)) throw new Error('LIVE_ROOM has no openedAt');
    return value;
  };
  const answer = (): Promise<void> =>
    setDoc(ownAnswer, { optionIndex: 0, elapsedMs: 4000, questionIndex: 0, at: serverTimestamp() });

  return [
    {
      label: 'Firestore   · lock in for somebody else',
      expect: 'deny',
      hint: 'firestore.rules lets a player lock another seat in — one player could open the vault for the room',
      run: async () => {
        await openProbeQuestion(db, uid, LONG_WINDOW_SECS, hostJoinedAt);
        await answer();
        return writeLock(db, LIVE_ROOM, PROBE_QUESTION, 'not-my-uid', await openedAt());
      },
    },
    {
      label: 'Firestore   · lock in with no answer to this opening',
      expect: 'deny',
      hint: 'firestore.rules lets a lock stand without an answer to this question — a player could open '
        + 'the vault for the room without committing to anything',
      run: async () => {
        // Re-opened: the answer above belongs to the opening before.
        await openProbeQuestion(db, uid, LONG_WINDOW_SECS, hostJoinedAt);
        return writeLock(db, LIVE_ROOM, PROBE_QUESTION, uid, await openedAt());
      },
    },
    {
      label: 'Firestore   · reveal before the clock with a seat not locked in',
      expect: 'deny',
      hint: 'firestore.rules opens the vault early without every seat locked in — the answer can be had '
        + 'while somebody is still deciding',
      run: async () => {
        await openProbeQuestion(db, uid, LONG_WINDOW_SECS, hostJoinedAt);
        await deleteDoc(locks);
        await answer();
        return setDoc(reveal, { answer: 'The right one' });
      },
    },
    {
      label: 'Firestore   · reveal before the clock once every seat has locked in',
      expect: 'allow',
      hint: 'the early reveal cannot complete — publish firestore.rules with `everyoneLocked` and the '
        + '/locks block; the room then waits out the clock as it did before',
      run: async () => {
        await openProbeQuestion(db, uid, LONG_WINDOW_SECS, hostJoinedAt);
        await deleteDoc(locks);
        await answer();
        await writeLock(db, LIVE_ROOM, PROBE_QUESTION, uid, await openedAt());
        await setDoc(reveal, { answer: 'The right one' });
        // Both deletable, so the next run can prove this again.
        await deleteDoc(reveal);
        return deleteDoc(locks);
      },
    },
  ];
}

/**
 * PROJ-34: the lobby vote on the Realtime Database. The same writes
 * `writeOwnVote` and `writeBrowsing` make, and the ones they must not.
 * The tree is left behind — the rules do not allow deleting a generation,
 * which is what stops any member who can read the room from wiping it.
 */
function lobbyVoteChecks(rtdb: Database, uid: string, code: string): Check[] {
  const gen = lobbyVotePath(code, '0');
  const hint = 'publish database.rules.json — the `lobbyVote` block (CI rules job on master; do not paste)';
  const own = (leaf: string) => `${gen}/${leaf}/${uid}`;
  return [
    {
      label: 'Realtime DB · cast a lobby vote and count the tap',
      expect: 'allow',
      hint,
      run: async () => {
        await rtdbUpdate(ref(rtdb), {
          [`${gen}/packVotes/${uid}`]: 'sleeves',
          [`${gen}/voteTaps/${uid}`]: rtdbIncrement(1),
        });
        const snap = await get(ref(rtdb, gen));
        const value = snap.val() as { packVotes?: Record<string, string>; voteTaps?: Record<string, number> } | null;
        if (value?.packVotes?.[uid] !== 'sleeves' || value?.voteTaps?.[uid] !== 1) {
          throw new Error(`vote landed as ${JSON.stringify(value)}`);
        }
      },
    },
    {
      label: "Realtime DB · write another player's lobby vote",
      expect: 'deny',
      hint: 'database.rules.json lets a player write lobbyVote packVotes as somebody else',
      run: () => set(ref(rtdb, `${gen}/packVotes/not-my-uid`), 'flags'),
    },
    {
      label: 'Realtime DB · park a long string on a lobby vote',
      expect: 'deny',
      hint: 'database.rules.json does not bound lobbyVote pack ids — a player can bloat the node every client reads',
      run: () => set(ref(rtdb, own('packVotes')), 'x'.repeat(65)),
    },
    {
      label: 'Realtime DB · set the tap count to a word',
      expect: 'deny',
      hint: 'database.rules.json does not hold lobbyVote voteTaps to a number',
      run: () => set(ref(rtdb, own('voteTaps')), 'two'),
    },
    {
      label: 'Realtime DB · jump the tap count',
      expect: 'deny',
      hint: 'database.rules.json lets a player set voteTaps to anything — the lock is a refresh away',
      run: () => set(ref(rtdb, own('voteTaps')), 5),
    },
    {
      label: 'Realtime DB · take the vote back, and count that tap',
      expect: 'allow',
      hint,
      run: () =>
        rtdbUpdate(ref(rtdb), {
          [`${gen}/packVotes/${uid}`]: null,
          [`${gen}/voteTaps/${uid}`]: rtdbIncrement(1),
        }),
    },
    {
      label: 'Realtime DB · delete the tap count',
      expect: 'deny',
      hint: 'database.rules.json lets a player delete voteTaps and unlock their cards',
      run: () => remove(ref(rtdb, own('voteTaps'))),
    },
    {
      label: 'Realtime DB · highlight a pack as yourself',
      expect: 'allow',
      hint,
      run: () => set(ref(rtdb, own('browsing')), 'flags'),
    },
    {
      label: "Realtime DB · highlight a pack as the host",
      expect: 'deny',
      hint: 'database.rules.json lets a player write browsing as somebody else — they can set the highlight',
      run: () => set(ref(rtdb, `${gen}/browsing/not-my-uid`), 'flags'),
    },
    {
      label: 'Realtime DB · vote under a generation id the rules do not allow',
      expect: 'deny',
      hint: 'database.rules.json does not bound the lobbyVote generation id',
      run: () => set(ref(rtdb, `${lobbyVotePath(code, 'x'.repeat(41))}/packVotes/${uid}`), 'sleeves'),
    },
    {
      label: 'Realtime DB · delete a lobby-vote generation',
      expect: 'deny',
      hint: 'database.rules.json lets anyone signed in delete lobbyVote/{code}/{gen} — a member can wipe the vote',
      run: () => remove(ref(rtdb, gen)),
    },
  ];
}

/** How long the host's beat must be silent before a claim is allowed (`beatSilent()`), plus slack. */
const CLAIM_WAIT_MS = 75_000 + GATE_SLACK_MS;

/** The question a hosted room plays: the seeded probe, so the reveal doc can be written for real. */
const HOSTED_QUESTION: QuizQuestion = {
  id: PROBE_QUESTION,
  prompt: 'Does the vault open on time?',
  options: ['The right one', 'A wrong one', 'Another wrong one', 'A third wrong one'],
  correctIndex: null,
  category: 'General Knowledge',
  difficulty: 'easy',
};

interface HostProbes {
  /** Fresh per run: rooms cannot be deleted, and `hostUid` names a uid that dies with this process. */
  code: string;
  uid: string;
  db: Firestore;
  rtdb: Database;
  uidB: string;
  dbB: Firestore;
  /** The round the room plays; its lamps live under `lamps/{code}/{gameId}:0`. */
  gameId: string;
  /** When the room was made and its first beat written, for the claim's wait. */
  beatAt: { ms: number };
}

/**
 * W3, host authority, against the live rules: a room made the way
 * `createAndJoin` makes one, driven through the client's own `reduce` and
 * `toUpdate`, with uid as the host and uidB as a member. Every rule function W3
 * touches has an allow case here, beside its denies (the postmortem's rule);
 * the emulator twin is `e2e/host-authority-rules.spec.ts`.
 *
 * The claim's allow case waits out the real 75 s of beat silence, because only
 * the Admin SDK could age the beat and this script never holds a key.
 */
/**
 * W3's contract half (PROJ-201) and the quizmaster's lock (PROJ-236), both
 * directions, through the client's own writes: `writeSelfIntoRoom` for a seat,
 * `lockRoom` for the lock. In a room of its own, made this run, hosted by uid.
 *
 * The two contract denies passed the other way until the contract was
 * published: a room with no host took any member's write, and a room could be
 * made with none. Run before the publish, they fail, and that is the proof the
 * published rules are being read.
 */
function buildClosingChecks(probes: {
  code: string;
  uid: string;
  db: Firestore;
  uidB: string;
  dbB: Firestore;
}): Check[] {
  const { code, uid, db, uidB, dbB } = probes;
  const room = (as: Firestore) => doc(as, 'rooms', code);
  const seatB = (joinedAt: number) =>
    updateDoc(room(dbB), { [`players.${uidB}`]: { name: 'Rules check B', joinedAt }, [`scores.${uidB}`]: 0 });
  const hint = 'firestore.rules: the contract (PROJ-201) or the lock (PROJ-236) is not what is published';
  const bJoinedAt = Date.now();

  return [
    {
      label: 'PROJ-201: a member writes their seat into a room with no host',
      expect: 'deny',
      hint: 'firestore.rules still lets any member write a room made before W3 — the contract is not published',
      run: () =>
        updateDoc(doc(dbB, 'rooms', HOSTLESS_ROOM), {
          [`players.${uidB}`]: { name: 'Rules check B', joinedAt: Date.now() },
        }),
    },
    {
      label: 'PROJ-201: create a room that names no host',
      expect: 'deny',
      hint: 'firestore.rules still accepts a room with no hostUid — the contract is not published',
      run: () => {
        const bare = `rules-check-n-${Math.random().toString(36).slice(2, 8)}`;
        const fresh = reduce(createRoom(bare), { type: 'join', uid, name: 'Rules check', at: Date.now() });
        // Already expired, so a run before the publish leaves nothing prune-rooms keeps.
        return setDoc(doc(db, 'rooms', bare), { ...toPersisted(fresh), expiresAt: Timestamp.now() });
      },
    },
    {
      label: 'PROJ-236: the host makes a room, and a stranger joins it while it is open',
      expect: 'allow',
      hint,
      run: async () => {
        const fresh = reduce(createRoom(code), { type: 'join', uid, name: 'Rules check', at: Date.now() });
        await setDoc(room(db), {
          ...toPersisted(fresh),
          hostUid: uid,
          expiresAt: Timestamp.fromMillis(Date.now() + 60 * 60 * 1000),
        });
        await seatB(bJoinedAt);
        // Out again, the way `leave` writes it, so the next check meets a stranger.
        return updateDoc(room(dbB), { [`players.${uidB}`]: deleteField(), [`scores.${uidB}`]: deleteField() });
      },
    },
    {
      label: 'PROJ-236: the host locks the room (`lockRoom`)',
      expect: 'allow',
      hint,
      run: () => updateDoc(room(db), { locked: true }),
    },
    {
      label: 'PROJ-236: a stranger joins a locked room',
      expect: 'deny',
      hint: 'firestore.rules lets a new player into a locked room — the lock is not published',
      run: () => seatB(Date.now()),
    },
    {
      label: 'PROJ-236: a seated player rejoins a locked room, and a member cannot unlock it',
      expect: 'allow',
      hint,
      run: async () => {
        await updateDoc(room(db), { locked: deleteField() });
        // Clear a seat the deny above left if it was wrongly allowed, so this
        // allow is judged on its own and not on that leak.
        const seated = (await getDoc(room(dbB))).get(`players.${uidB}`) as unknown;
        if (seated) {
          await updateDoc(room(dbB), { [`players.${uidB}`]: deleteField(), [`scores.${uidB}`]: deleteField() });
        }
        await seatB(bJoinedAt);
        await updateDoc(room(db), { locked: true });
        // The rejoin writes the seat it already holds (`planJoin` keeps it).
        await seatB(bJoinedAt);
        let refused = false;
        try {
          await updateDoc(room(dbB), { locked: deleteField() });
        } catch {
          refused = true;
        }
        if (!refused) throw new Error('a member unlocked the room');
      },
    },
  ];
}

function buildHostChecks(probes: HostProbes): Check[] {
  const { code, uid, db, rtdb, uidB, dbB, gameId, beatAt } = probes;
  const room = (as: Firestore) => doc(as, 'rooms', code);
  const beat = (as: Firestore) => doc(as, 'rooms', code, 'host', 'beat');
  const answerOf = (as: Firestore, owner: string) => doc(as, 'rooms', code, 'answers', owner);
  const lamps = `lamps/${code}/${gameId}:0`;

  const read = async (as: Firestore): Promise<RoomState> => {
    const data = (await getDoc(room(as))).data();
    if (!data) throw new Error(`room ${code} is not readable`);
    return toRoomState(code, data, {});
  };

  /** `useRoom.dispatch`: fold the actions over the room as read, write the difference. */
  const dispatch = async (as: Firestore, actions: Action[], answers: RoomState['answers'] = {}): Promise<void> => {
    const current = await read(as);
    const next = actions.reduce(reduce, { ...current, answers });
    await updateDoc(room(as), toUpdate(next, current));
  };

  const ownAnswer = (as: Firestore, owner: string, optionIndex: number) =>
    setDoc(answerOf(as, owner), { optionIndex, elapsedMs: 1200, questionIndex: 0, at: serverTimestamp() });

  const hint = 'firestore.rules W3 (host authority) is not what is published';

  return [
    {
      label: 'W3: the creator makes a room that names them host, and beats',
      expect: 'allow',
      hint,
      run: async () => {
        const fresh = reduce(createRoom(code), { type: 'join', uid, name: 'Rules check', at: Date.now() });
        await setDoc(room(db), {
          ...toPersisted(fresh),
          hostUid: uid,
          expiresAt: Timestamp.fromMillis(Date.now() + 60 * 60 * 1000),
        });
        await setDoc(beat(db), { at: serverTimestamp() });
        beatAt.ms = Date.now();
      },
    },
    {
      label: 'W3: a member seats themselves in a hosted room (`writeSelfIntoRoom`)',
      expect: 'allow',
      hint,
      run: async () => {
        const current = await read(dbB);
        const { entry, score } = planJoin({
          players: current.players,
          scores: current.scores,
          phase: current.phase,
          uid: uidB,
          name: 'Rules check B',
          playerId: uidB,
          squad: '',
          restored: null,
          now: Date.now(),
        });
        await updateDoc(room(dbB), {
          [`players.${uidB}`]: entry,
          ...(score === null ? {} : { [`scores.${uidB}`]: score }),
        });
      },
    },
    // S2, 22 October 2026: what goes under a member's own key in the lobby
    // vote. The allow cases are `writeOwnVote`'s write, by a member and by the
    // host, who reach the rule by different branches. The denies use 65
    // characters, not the 900 kB the emulator twin writes: run before the
    // rule is published, this script would leave that on a live room.
    {
      label: 'S2: a member votes, then takes it back (`writeOwnVote`)',
      expect: 'allow',
      hint: 'firestore.rules `ownVoteOk` refuses the lobby vote the client writes',
      run: async () => {
        await updateDoc(room(dbB), { [`packVotes.${uidB}`]: 'general-knowledge', [`voteTaps.${uidB}`]: increment(1) });
        await updateDoc(room(dbB), { [`packVotes.${uidB}`]: deleteField(), [`voteTaps.${uidB}`]: increment(1) });
      },
    },
    {
      label: 'S2: the host votes (`writeOwnVote`)',
      expect: 'allow',
      hint: "firestore.rules `ownVoteOk` refuses the host's own vote",
      run: () => updateDoc(room(db), { [`packVotes.${uid}`]: 'sleeves', [`voteTaps.${uid}`]: increment(1) }),
    },
    {
      label: 'S2: a member cannot vote with a 65-character string',
      expect: 'deny',
      hint: 'firestore.rules does not bound `packVotes` values (`ownVoteOk`) — a member can bloat the room',
      run: () => updateDoc(room(dbB), { [`packVotes.${uidB}`]: 'x'.repeat(65) }),
    },
    {
      label: 'S2: a member cannot write a tap count that is not a whole number',
      expect: 'deny',
      hint: 'firestore.rules does not hold `voteTaps` values to `is int` (`ownVoteOk`)',
      run: () => updateDoc(room(dbB), { [`voteTaps.${uidB}`]: 'two' }),
    },
    {
      label: 'W3: the host opens a question (selectPack, start)',
      expect: 'allow',
      hint,
      run: () =>
        dispatch(db, [
          {
            type: 'selectPack',
            packId: 'general-knowledge',
            packTitle: 'Rules check',
            questions: [HOSTED_QUESTION],
            wagerEnabled: false,
            stealEnabled: false,
          },
          { type: 'start', at: Date.now(), gameId, durationSecs: SHORT_WINDOW_SECS },
        ]),
    },
    { label: 'W3: a member answers', expect: 'allow', hint, run: () => ownAnswer(dbB, uidB, 1) },
    { label: 'W3: the host answers', expect: 'allow', hint, run: () => ownAnswer(db, uid, 0) },
    {
      label: 'W3: a member reads their own answer',
      expect: 'allow',
      hint,
      run: async () => {
        if (!(await getDoc(answerOf(dbB, uidB))).exists()) throw new Error('own answer missing');
      },
    },
    {
      label: 'W3: a member cannot list the answers before the reveal',
      expect: 'deny',
      hint,
      run: () => getDocs(collection(dbB, 'rooms', code, 'answers')),
    },
    {
      label: "W3: a member cannot read the host's answer",
      expect: 'deny',
      hint,
      run: () => getDoc(answerOf(dbB, uid)),
    },
    {
      label: 'W3: the host lists every answer',
      expect: 'allow',
      hint,
      run: async () => {
        const all = await getDocs(collection(db, 'rooms', code, 'answers'));
        if (all.size !== 2) throw new Error(`host read ${all.size} answers, expected 2`);
      },
    },
    {
      // The boot (docs/decisions/early-reveal.md): a member booting the seats
      // they are waiting on would open the vault early for themselves.
      label: 'W3: a member cannot boot a seat',
      expect: 'deny',
      hint,
      run: () => updateDoc(room(dbB), { [`benched.${uid}`]: true }),
    },
    {
      label: 'W3: the host boots a seat, and brings it back',
      expect: 'allow',
      hint: 'firestore.rules refuses `benched` from the host — the quizmaster cannot boot a silent seat',
      run: async () => {
        await updateDoc(room(db), { [`benched.${uidB}`]: true });
        return updateDoc(room(db), { [`benched.${uidB}`]: deleteField() });
      },
    },
    { label: 'W3: a member cannot move the phase', expect: 'deny', hint, run: () => updateDoc(room(dbB), { phase: 'reveal' }) },
    { label: 'W3: a member cannot move the index', expect: 'deny', hint, run: () => updateDoc(room(dbB), { index: 1 }) },
    {
      label: "W3: a member cannot write the host's score",
      expect: 'deny',
      hint,
      run: () => updateDoc(room(dbB), { [`scores.${uid}`]: 5000 }),
    },
    {
      label: 'W3: a member cannot raise their own score',
      expect: 'deny',
      hint,
      run: () => updateDoc(room(dbB), { [`scores.${uidB}`]: 5000 }),
    },
    { label: 'W3: a member cannot change settings', expect: 'deny', hint, run: () => updateDoc(room(dbB), { wagerEnabled: true }) },
    { label: 'W3: a member cannot write `browsing`', expect: 'deny', hint, run: () => updateDoc(room(dbB), { browsing: 'flags' }) },
    {
      label: 'W3: a member cannot mint `voteGen`',
      expect: 'deny',
      hint: 'firestore.rules lets a member write `voteGen` — they can point the lobby at an empty generation',
      run: () => updateDoc(room(dbB), { voteGen: 'member-cleared-the-vote' }),
    },
    {
      label: 'W3: the host cannot park a long `voteGen`',
      expect: 'deny',
      hint: 'firestore.rules `voteGenOk` does not bound the id — it rides on the room document every client reads',
      run: () => updateDoc(room(db), { voteGen: 'x'.repeat(41) }),
    },
    {
      label: 'W3: the host mints `voteGen` (the lobby-vote clear)',
      expect: 'allow',
      hint: 'firestore.rules `voteGenOk` refuses the id `start` and `reset` write',
      run: () => updateDoc(room(db), { voteGen: 'gen-rules-check' }),
    },
    {
      label: "W3: a member cannot remove the host's seat",
      expect: 'deny',
      hint,
      run: () => updateDoc(room(dbB), { [`players.${uid}`]: deleteField() }),
    },
    {
      label: 'W3: a member cannot write the beat',
      expect: 'deny',
      hint,
      run: () => setDoc(beat(dbB), { at: serverTimestamp() }),
    },
    {
      label: 'W3: a member cannot claim the chair while the beat is fresh',
      expect: 'deny',
      hint,
      run: () => {
        const batch = writeBatch(dbB);
        batch.update(room(dbB), { hostUid: uidB });
        batch.set(beat(dbB), { at: serverTimestamp() });
        return batch.commit();
      },
    },
    {
      label: 'W3: the host may not drop `hostUid`',
      expect: 'deny',
      hint,
      run: () => updateDoc(room(db), { hostUid: deleteField() }),
    },
    {
      label: 'W3: a member lights their own lamp (RTDB)',
      expect: 'allow',
      hint: 'database.rules.json has no `lamps` block, or it is not published',
      run: () => set(ref(rtdb, `${lamps}/${uid}`), true),
    },
    {
      label: "W3: nobody lights another player's lamp (RTDB)",
      expect: 'deny',
      hint: 'database.rules.json `lamps` is open to anyone signed in',
      run: () => set(ref(rtdb, `${lamps}/${uidB}`), true),
    },
    {
      label: 'W3: a member cannot write the vault reveal doc, even once the window has closed',
      expect: 'deny',
      hint,
      run: async () => {
        await sleep(SHORT_WINDOW_SECS * 1000 + GATE_SLACK_MS);
        return setDoc(doc(dbB, 'rooms', code, 'reveal', PROBE_QUESTION), { answer: 'The right one' });
      },
    },
    {
      label: 'W3: the host writes the reveal doc, reveals with every pick, and moves on',
      expect: 'allow',
      hint,
      run: async () => {
        await setDoc(doc(db, 'rooms', code, 'reveal', PROBE_QUESTION), { answer: 'The right one' });
        const all = await getDocs(collection(db, 'rooms', code, 'answers'));
        const answers = Object.fromEntries(
          all.docs.map((each) => [each.id, { optionIndex: each.data().optionIndex as number, elapsedMs: 1200 }]),
        );
        await dispatch(db, [{ type: 'reveal', correctIndex: 0, questionId: PROBE_QUESTION }], answers);
        await dispatch(db, [{ type: 'next', at: Date.now() }]);
      },
    },
    {
      label: 'W3: once the beat is 75 s silent, a member claims the chair (AC8)',
      expect: 'allow',
      hint,
      run: async () => {
        await sleep(Math.max(0, beatAt.ms + CLAIM_WAIT_MS - Date.now()));
        const batch = writeBatch(dbB);
        batch.update(room(dbB), { hostUid: uidB });
        batch.set(beat(dbB), { at: serverTimestamp() });
        await batch.commit();
      },
    },
    {
      label: 'W3: the old host is a member now, and cannot move the phase',
      expect: 'deny',
      hint,
      run: () => updateDoc(room(db), { phase: 'lobby' }),
    },
    {
      label: 'W3: the old host cannot take the chair back while the new beat is fresh',
      expect: 'deny',
      hint,
      run: () => updateDoc(room(db), { hostUid: uid }),
    },
    {
      label: 'W3: the new host leaves and hands the chair over in the same write (AC7)',
      expect: 'allow',
      hint,
      run: () => updateDoc(room(dbB), { [`players.${uidB}`]: deleteField(), hostUid: uid }),
    },
    {
      label: 'W3: the handed-over host beats and drives',
      expect: 'allow',
      hint,
      run: async () => {
        await setDoc(beat(db), { at: serverTimestamp() });
        await dispatch(db, [{ type: 'reset' }]);
      },
    },
  ];
}

/**
 * Runs every check and reports it, returning how many failed.
 *
 * A check that *errors* is reported separately from one that comes back the
 * wrong way round: an error proves nothing in either direction, and reading it
 * as a pass is how a broken preflight looks like a healthy one.
 */
async function runChecks(checks: Check[]): Promise<number> {
  let failed = 0;

  for (const check of checks) {
    let outcome: 'allowed' | 'denied' | 'errored' = 'allowed';
    let detail = '';

    try {
      await check.run();
    } catch (error) {
      outcome = isPermissionDenied(error) ? 'denied' : 'errored';
      detail = (error instanceof Error ? error.message : String(error)).split('\n')[0] ?? '';
    }

    const expected = check.expect === 'allow' ? 'allowed' : 'denied';

    if (outcome === expected) {
      console.log(`  PASS  ${check.label}`);
      continue;
    }

    failed += 1;
    console.log(`  FAIL  ${check.label}`);
    if (outcome === 'errored') {
      console.log('        did not complete, so nothing was proved either way');
      console.log(`        ${detail}`);
    } else {
      console.log(`        expected to be ${expected}, was ${outcome}`);
      if (detail) console.log(`        ${detail}`);
      console.log(`        → ${check.hint}`);
    }
  }

  return failed;
}

/**
 * Runs one cleanup delete and reports the path if it did not work, rather than
 * throwing. Returns null on success.
 *
 * A failure here must never fail the preflight: the checks have already run and
 * their verdict is the point of the script. But it must not be invisible either
 * — see the note at the call site.
 */
async function tidy(path: string, work: Promise<unknown>): Promise<string | null> {
  try {
    await work;
    return null;
  } catch {
    return path;
  }
}

async function main(): Promise<void> {
  const app = initializeApp(config, 'check-rules');
  await attachDebugAppCheck(app);
  const credential = await signInAnonymously(getAuth(app));
  const uid = credential.user.uid;
  const db = getFirestore(app);
  const rtdb = getDatabase(app);

  /**
   * A second, genuinely separate anonymous client.
   *
   * Nothing else here needs one, and this does: the whole point of a recovery
   * code is that a *different browser* takes on an identity, and the rule branch
   * that permits it — a `claims` lookup rather than `playerId == uid` — cannot
   * be reached from the client that owns the identity already, because the first
   * branch short-circuits before it. Signed in as one user and merely reasoned
   * about, that branch would be exactly as proven as the season transaction is,
   * which is to say not at all.
   */
  const appB = initializeApp(config, 'check-rules-claimer');
  await attachDebugAppCheck(appB);
  const credentialB = await signInAnonymously(getAuth(appB));
  const uidB = credentialB.user.uid;
  const dbB = getFirestore(appB);

  console.log(
    `Project ${config.projectId}, signed in anonymously as ${uid.slice(0, 8)}… `
      + `and ${uidB.slice(0, 8)}…`,
  );
  console.log(`The last check waits out a real ${SHORT_WINDOW_SECS}-second gate;`);
  console.log("W3's claim waits out 75 s of the host's beat falling silent.\n");

  // Opened up front so the deny checks below have a genuinely live question to
  // ask about — a reveal refused because nothing is in play would look exactly
  // like a reveal refused by the time gate, and prove nothing. On a long window,
  // because a dozen round-trips happen before the last of them runs.
  const hostJoinedAt = Date.now();
  await openProbeQuestion(db, uid, LONG_WINDOW_SECS, hostJoinedAt);
  const openedAtMs = Date.now();

  /**
   * Fresh per run, because a `recovery` document cannot be updated — a fixed
   * code would exist from the second run onwards and the mint check would then
   * be failing for the wrong reason. Deleted at the end, which the rules permit
   * for whoever owns it.
   */
  const probeCode = `RC${Math.random().toString(36).slice(2, 8).toUpperCase()}`;

  /**
   * Fresh per run for the same reason: a kept round cannot be updated, so a
   * fixed id would exist from the second run onwards and the allow check would
   * be refused as a rewrite rather than accepted as a record. Each check that
   * creates one deletes it, which the rules permit to the uid that wrote it.
   * Every run signs in as a new uid, so a document a crashed run leaves behind
   * is one only the service account can remove — the season-row problem again,
   * and the reason the delete happens in a `finally`.
   */
  const probeGameId = `rules-check-game-${Math.random().toString(36).slice(2, 8)}`;

  const presence = ref(rtdb, `presence/${PROBE_ROOM}/${uid}`);
  const ownSeasonRow = doc(db, 'seasons', ANY_SEASON, 'players', uid);
  const ownWeekRow = doc(db, 'seasons', PROBE_WEEK, 'players', uid);

  const validSeasonRow = {
    name: 'Rules check',
    played: 1,
    wins: 1,
    points: 1000,
    best: 1000,
    lastGame: 'rules-check',
    lastPlayed: Date.now(),
  };

  const checks = buildChecks({
    uid, db, rtdb, uidB, dbB, probeCode, probeGameId, openedAtMs, hostJoinedAt, presence, ownSeasonRow,
    ownWeekRow, validSeasonRow,
  });

  let failed = await runChecks(checks);

  // W3, in a room of its own made this run: a hosted room names a uid that
  // stops existing when this process exits, so it cannot be reused.
  const hosted = {
    code: `rules-check-h-${Math.random().toString(36).slice(2, 8)}`,
    gameId: `rules-check-${Math.random().toString(36).slice(2, 8)}`,
    beatAt: { ms: Date.now() },
  };
  console.log(`\nW3, host authority, in ${hosted.code}:`);
  failed += await runChecks(buildHostChecks({ ...hosted, uid, db, rtdb, uidB, dbB }));

  const lockCode = `rules-check-k-${Math.random().toString(36).slice(2, 8)}`;
  console.log(`\nPROJ-201 and PROJ-236, the contract and the lock, in ${lockCode}:`);
  failed += await runChecks(buildClosingChecks({ code: lockCode, uid, db, uidB, dbB }));

  // A leftover under the throwaway season id or the probe room is never read by
  // the app, and only exists at all if a check already failed.
  //
  // The claim goes first: while it stands, uidB owns this row, and the delete
  // below is only permitted to somebody who owns it. Revoking the recovery code
  // is what stops these accumulating a document per run — `recovery` is the one
  // collection here whose contents cannot simply be overwritten next time.
  //
  // **Best effort, but no longer silent.** Every anonymous run mints a fresh uid,
  // so a season row this fails to remove is one nothing can ever delete again:
  // it belongs to a uid that stops existing when this process exits, and the
  // rules only let an owner delete their own row. Swallowed, that leaks one
  // permanent document per failed run and says nothing — which is exactly what
  // happened, and it took `take-stock` enumerating buckets on 20 August 2026 to
  // notice three of them. Whatever is reported here needs
  // `npm run prune-rooms -- --probe-rows --go`, from a machine with the key.
  const swept = await Promise.all([
    tidy('claims/' + uidB, deleteDoc(doc(dbB, 'claims', uidB))),
    tidy(ownSeasonRow.path, deleteDoc(ownSeasonRow)),
    tidy(ownWeekRow.path, deleteDoc(ownWeekRow)),
    tidy(`recovery/${probeCode}`, deleteDoc(doc(db, 'recovery', probeCode))),
    tidy('presence', remove(presence)),
    tidy('lamps', remove(ref(rtdb, `lamps/${hosted.code}/${hosted.gameId}:0/${uid}`))),
  ]);

  const stranded = swept.filter((path) => path !== null);
  if (stranded.length > 0) {
    console.log(`\n  ${stranded.length} leftover(s) this run could not remove:`);
    for (const path of stranded) console.log(`    ${path}`);
    console.log('  Season rows here are permanent — only the service account can reach them.');
    console.log('  npm run prune-rooms -- --probe-rows --go');
  }

  console.log(
    failed === 0
      ? '\nBoth rulesets are live, and still refusing what they should.'
      : `\n${failed} check(s) failed — republish the rules before playing.`,
  );

  process.exit(failed === 0 ? 0 : 1);
}

main().catch((error: unknown) => {
  console.error('check-rules failed:', error instanceof Error ? error.message : error);
  process.exit(1);
});
