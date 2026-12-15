import { expect, test } from '@playwright/test';
import { deleteDoc, doc, getDoc, serverTimestamp, setDoc, Timestamp, updateDoc, type Firestore } from 'firebase/firestore';
import { Timestamp as AdminTimestamp } from 'firebase-admin/firestore';

import { reduce, type Action } from '../src/engine/reducer';
import { randomRoomCode } from '../src/engine/roomCode';
import { createRoom, type QuizQuestion, type RoomState } from '../src/engine/state';
import { planJoin } from '../src/engine/join';
import { writeLock } from '../src/lib/locks';
import { toPersisted, toRoomState, toUpdate } from '../src/lib/roomDoc';
import { isolateFiles } from './isolate';
import { admin, player, seedVault, type Player } from './nodeClient';

isolateFiles();

/**
 * The early reveal (docs/decisions/early-reveal.md): the vault opens before the
 * clock once every seat has locked in on this opening, and not before.
 *
 * Both directions, through the client SDK and the app's own `writeLock`, against
 * the repo's rules in the emulator. The allow case is the client's path and must
 * fail on the rules before this change; each deny is in a room of its own, so it
 * is refused by the rule under test and not by something an earlier write left
 * behind (rules-deny-cases-need-isolating).
 */

test.setTimeout(60_000);

/** Long enough that nothing here can pass on the clock. */
const WINDOW_SECS = 60;

const QUESTIONS: QuizQuestion[] = Array.from({ length: 2 }, (_, i) => ({
  id: `early-e2e-${i}`,
  prompt: `Question ${i + 1}`,
  options: ['First', 'Second', 'Third', 'Fourth'],
  correctIndex: null,
  category: 'General Knowledge',
  difficulty: 'easy',
}));

async function denied(attempt: Promise<unknown>): Promise<boolean> {
  try {
    await attempt;
    return false;
  } catch (cause) {
    const text = String((cause as { code?: unknown }).code ?? cause).toLowerCase();
    return text.includes('permission');
  }
}

function roomRef(db: Firestore, code: string) {
  return doc(db, 'rooms', code);
}

async function state(as: Player, code: string): Promise<RoomState> {
  const snapshot = await getDoc(roomRef(as.db, code));
  const data = snapshot.data();
  if (!data) throw new Error(`room ${code} is not readable`);
  return toRoomState(code, data, {});
}

async function dispatch(as: Player, code: string, actions: Action[]): Promise<void> {
  const current = await state(as, code);
  const next = actions.reduce(reduce, current);
  await updateDoc(roomRef(as.db, code), toUpdate(next, current));
}

async function hostedRoom(host: Player): Promise<string> {
  const code = randomRoomCode();
  const fresh = reduce(createRoom(code), { type: 'join', uid: host.uid, name: 'Host', at: Date.now() });
  await setDoc(roomRef(host.db, code), {
    ...toPersisted(fresh),
    hostUid: host.uid,
    expiresAt: Timestamp.fromMillis(Date.now() + 60 * 60 * 1000),
  });
  await setDoc(doc(host.db, 'rooms', code, 'host', 'beat'), { at: serverTimestamp() });
  return code;
}

async function join(as: Player, code: string, name: string): Promise<void> {
  const room = await state(as, code);
  const { entry, score } = planJoin({
    players: room.players,
    scores: room.scores,
    phase: room.phase,
    uid: as.uid,
    name,
    playerId: as.uid,
    squad: '',
    restored: null,
    now: Date.now(),
  });
  await updateDoc(roomRef(as.db, code), {
    [`players.${as.uid}`]: entry,
    ...(score === null ? {} : { [`scores.${as.uid}`]: score }),
  });
}

/** A hosted room of three, on question one with a minute on the clock, vault seeded. */
async function roomOfThree(): Promise<string> {
  const code = await hostedRoom(host);
  await join(ann, code, 'Ann');
  await join(bob, code, 'Bob');
  await dispatch(host, code, [
    {
      type: 'selectPack',
      packId: 'general-knowledge',
      packTitle: 'General Knowledge',
      questions: QUESTIONS,
      wagerEnabled: false,
      stealEnabled: false,
    },
    { type: 'start', at: Date.now(), gameId: `early-${Date.now()}`, durationSecs: WINDOW_SECS },
  ]);
  await seedVault(code);
  return code;
}

/** `submitAnswer`'s write. */
function answer(as: Player, code: string, optionIndex = 0): Promise<void> {
  return setDoc(doc(as.db, 'rooms', code, 'answers', as.uid), {
    optionIndex,
    elapsedMs: 1200,
    questionIndex: 0,
    at: serverTimestamp(),
  });
}

/** `submitAnswer`'s lock, with the `openedAt` the player's own copy of the room holds. */
async function lock(as: Player, code: string): Promise<void> {
  const openedAt = (await getDoc(roomRef(as.db, code))).data()?.openedAt;
  if (!(openedAt instanceof Timestamp)) throw new Error('the room has no openedAt');
  await writeLock(as.db, code, QUESTIONS[0]!.id, as.uid, openedAt);
}

function reveal(as: Player, code: string, text = 'First'): Promise<void> {
  return setDoc(doc(as.db, 'rooms', code, 'reveal', QUESTIONS[0]!.id), { answer: text });
}

let host: Player;
let ann: Player;
let bob: Player;

test.beforeAll(async () => {
  host = await player();
  ann = await player();
  bob = await player();
});

test.afterAll(async () => {
  await Promise.all([host, ann, bob].map((each) => each.close()));
});

test('allow: the whole room locks in, and the vault opens before the clock', async () => {
  const code = await roomOfThree();
  for (const each of [host, ann, bob]) {
    await answer(each, code);
    await lock(each, code);
  }
  await reveal(host, code);
  await dispatch(host, code, [{ type: 'reveal', correctIndex: 0, questionId: QUESTIONS[0]!.id }]);
  const after = (await admin().doc(`rooms/${code}`).get()).data();
  expect(after?.phase).toBe('reveal');
});

test('deny: one seat answered but has not locked, so the vault stays shut', async () => {
  const code = await roomOfThree();
  for (const each of [host, ann]) {
    await answer(each, code);
    await lock(each, code);
  }
  await answer(bob, code);
  expect(await denied(reveal(host, code))).toBe(true);
});

test('deny: a lock can only be your own', async () => {
  const code = await roomOfThree();
  await answer(ann, code);
  const openedAt = (await getDoc(roomRef(ann.db, code))).data()?.openedAt as Timestamp;
  expect(await denied(writeLock(ann.db, code, QUESTIONS[0]!.id, bob.uid, openedAt))).toBe(true);
});

test('deny: no lock before your answer to this question has landed', async () => {
  const code = await roomOfThree();
  expect(await denied(lock(bob, code))).toBe(true);
});

test('deny: a lock must carry this opening, not a time of the player’s choosing', async () => {
  const code = await roomOfThree();
  await answer(ann, code);
  expect(await denied(writeLock(ann.db, code, QUESTIONS[0]!.id, ann.uid, Timestamp.now()))).toBe(true);
});

test('deny: a lock for a question that is not in play', async () => {
  const code = await roomOfThree();
  await answer(ann, code);
  const openedAt = (await getDoc(roomRef(ann.db, code))).data()?.openedAt as Timestamp;
  expect(await denied(writeLock(ann.db, code, QUESTIONS[1]!.id, ann.uid, openedAt))).toBe(true);
});

test('deny, then allow: a stale lock from an earlier opening holds the vault shut until it is replaced', async () => {
  const code = await roomOfThree();
  // An earlier round's lock for Bob on this question id, as "Another round" would leave.
  await admin()
    .doc(`rooms/${code}/locks/${QUESTIONS[0]!.id}`)
    .set({ [bob.uid]: AdminTimestamp.fromMillis(Date.now() - 3_600_000) });
  for (const each of [host, ann]) {
    await answer(each, code);
    await lock(each, code);
  }
  await answer(bob, code);
  expect(await denied(reveal(host, code))).toBe(true);
  // Bob locks on this opening, which overwrites his stale field: now it opens.
  await lock(bob, code);
  await reveal(host, code);
});

test('deny: everyone in does not make a wrong answer right', async () => {
  const code = await roomOfThree();
  for (const each of [host, ann, bob]) {
    await answer(each, code);
    await lock(each, code);
  }
  expect(await denied(reveal(host, code, 'Second'))).toBe(true);
});

test('deny: a member who is not the host still cannot ask the vault, everyone in or not', async () => {
  const code = await roomOfThree();
  for (const each of [host, ann, bob]) {
    await answer(each, code);
    await lock(each, code);
  }
  expect(await denied(reveal(ann, code))).toBe(true);
});

test('deny, then allow: a member of a hosted room cannot clear the locks; the host can', async () => {
  const code = await roomOfThree();
  await answer(ann, code);
  await lock(ann, code);
  const locks = doc(ann.db, 'rooms', code, 'locks', QUESTIONS[0]!.id);
  expect(await denied(deleteDoc(locks))).toBe(true);
  await deleteDoc(doc(host.db, 'rooms', code, 'locks', QUESTIONS[0]!.id));
  expect((await admin().doc(`rooms/${code}/locks/${QUESTIONS[0]!.id}`).get()).exists).toBe(false);
});

test('allow: the host boots a silent seat, and the room reveals once everyone else is in', async () => {
  const code = await roomOfThree();
  // The app's boot: one field path, from the quizmaster's lamps.
  await updateDoc(roomRef(host.db, code), { [`benched.${bob.uid}`]: true });
  for (const each of [host, ann]) {
    await answer(each, code);
    await lock(each, code);
  }
  await reveal(host, code);
});

test('deny: a member cannot boot anybody, themself included', async () => {
  const code = await roomOfThree();
  expect(await denied(updateDoc(roomRef(ann.db, code), { [`benched.${bob.uid}`]: true }))).toBe(true);
  expect(await denied(updateDoc(roomRef(ann.db, code), { [`benched.${ann.uid}`]: true }))).toBe(true);
});

test('deny: a boot is `true` and nothing else', async () => {
  const code = await roomOfThree();
  expect(await denied(updateDoc(roomRef(host.db, code), { [`benched.${bob.uid}`]: 'x'.repeat(500) }))).toBe(true);
});

test('deny: booting the whole room opens nothing while nobody has locked', async () => {
  const code = await roomOfThree();
  await updateDoc(roomRef(host.db, code), {
    [`benched.${host.uid}`]: true,
    [`benched.${ann.uid}`]: true,
    [`benched.${bob.uid}`]: true,
  });
  expect(await denied(reveal(host, code))).toBe(true);
});
