import { expect, test } from '@playwright/test';
import { ref as rtdbRef, get as rtdbGet, set as rtdbSet } from 'firebase/database';
import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  increment,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  writeBatch,
  type Firestore,
} from 'firebase/firestore';
import { Timestamp as AdminTimestamp } from 'firebase-admin/firestore';

import { planClaim } from '../src/engine/host';
import { planJoin } from '../src/engine/join';
import { reduce, type Action } from '../src/engine/reducer';
import { randomRoomCode } from '../src/engine/roomCode';
import { createRoom, type QuizQuestion, type RoomState } from '../src/engine/state';
import { foldGameRecord } from '../src/engine/gameRecord';
import { keepGameRecord } from '../src/lib/gameRecords';
import { toPersisted, toRoomState, toUpdate } from '../src/lib/roomDoc';
import { isolateFiles } from './isolate';
import { admin, player, seedVault, type Player } from './nodeClient';

isolateFiles();

/**
 * W3, host authority: the rules, both directions, through the client SDK and
 * the client's own `reduce` + `toUpdate`, against the repo's rules in the
 * emulator. docs/decisions/host-authority.md has the twelve criteria; the AC
 * numbers below are those.
 *
 * Every rule function this work touches has an allow case here that exercises
 * what the client does, because a suite of deny cases alone is satisfied by
 * `allow write: if false` — docs/decisions/postmortem-the-pin-that-refused-the-reveal.md.
 */

test.setTimeout(60_000);

const QUESTIONS: QuizQuestion[] = Array.from({ length: 3 }, (_, i) => ({
  id: `w3e2e-${i}`,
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

/** The room as the client would hold it, read through this player's rules. */
async function state(as: Player, code: string): Promise<RoomState> {
  const snapshot = await getDoc(roomRef(as.db, code));
  const data = snapshot.data();
  if (!data) throw new Error(`room ${code} is not readable`);
  return toRoomState(code, data, {});
}

/** A dispatch, the way `useRoom.dispatch` writes one. */
async function dispatch(as: Player, code: string, actions: Action[]): Promise<RoomState> {
  const current = await state(as, code);
  const next = actions.reduce(reduce, current);
  await updateDoc(roomRef(as.db, code), toUpdate(next, current));
  return next;
}

/** A room made the way `createAndJoin` makes one: the creator is the host and beats at once. */
async function hostedRoom(host: Player, code = randomRoomCode()): Promise<string> {
  const fresh = reduce(createRoom(code), { type: 'join', uid: host.uid, name: 'Host', at: Date.now() });
  await setDoc(roomRef(host.db, code), {
    ...toPersisted(fresh),
    hostUid: host.uid,
    expiresAt: Timestamp.fromMillis(Date.now() + 60 * 60 * 1000),
  });
  await setDoc(doc(host.db, 'rooms', code, 'host', 'beat'), { at: serverTimestamp() });
  return code;
}

/**
 * A room as every client before W3 made one: no `hostUid`. Made with the Admin
 * SDK, because the create rule has refused one since the contract (PROJ-201).
 */
async function legacyRoom(host: Player, code = randomRoomCode()): Promise<string> {
  const fresh = reduce(createRoom(code), { type: 'join', uid: host.uid, name: 'Host', at: Date.now() });
  await admin()
    .doc(`rooms/${code}`)
    .set({ ...toPersisted(fresh), expiresAt: AdminTimestamp.fromMillis(Date.now() + 60 * 60 * 1000) });
  return code;
}

/** `writeSelfIntoRoom`: one field path for the seat, one for the score. */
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

async function start(host: Player, code: string, durationSecs = 5): Promise<void> {
  await dispatch(host, code, [
    {
      type: 'selectPack',
      packId: 'general-knowledge',
      packTitle: 'General Knowledge',
      questions: QUESTIONS,
      wagerEnabled: false,
      stealEnabled: false,
    },
    { type: 'start', at: Date.now(), gameId: `e2e-${Date.now()}`, durationSecs },
  ]);
}

/** `submitAnswer`. */
async function answer(
  as: Player,
  code: string,
  optionIndex: number,
  questionIndex = 0,
): Promise<void> {
  await setDoc(doc(as.db, 'rooms', code, 'answers', as.uid), {
    optionIndex,
    elapsedMs: 1200,
    questionIndex,
    at: serverTimestamp(),
  });
}

/** `writeOwnVote`: the vote and the tap, one field path each, in one write. */
function vote(as: Player, code: string, packId: string | null): Promise<void> {
  return updateDoc(roomRef(as.db, code), {
    [`packVotes.${as.uid}`]: packId ?? deleteField(),
    [`voteTaps.${as.uid}`]: increment(1),
  });
}

/** The beat, aged on the server by the Admin SDK so a claim does not wait 75 s. */
async function ageBeat(code: string, ageMs: number): Promise<void> {
  await admin()
    .doc(`rooms/${code}/host/beat`)
    .set({ at: AdminTimestamp.fromMillis(Date.now() - ageMs) });
}

/** The claim: `hostUid` and a fresh beat, in one batch. */
function claim(as: Player, code: string): Promise<void> {
  const batch = writeBatch(as.db);
  batch.update(roomRef(as.db, code), { hostUid: as.uid });
  batch.set(doc(as.db, 'rooms', code, 'host', 'beat'), { at: serverTimestamp() });
  return batch.commit();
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

test('canary: the RTDB emulator is running the repo rules on this namespace', async () => {
  // A presence write for somebody else is refused by database.rules.json. If
  // this passes as written, the namespace is unruled and every RTDB case below
  // means nothing.
  expect(await denied(rtdbSet(rtdbRef(ann.rtdb, `presence/CANARY/${bob.uid}`), { at: 1 }))).toBe(true);
  await rtdbSet(rtdbRef(ann.rtdb, `presence/CANARY/${ann.uid}`), { at: 1 });
});

test('AC2/AC3 allow: the host creates, beats and drives; members seat, vote, squad and answer', async () => {
  const code = await hostedRoom(host);
  await join(ann, code, 'Ann');
  await join(bob, code, 'Bob');

  // The beat, every 15 s from the host.
  await setDoc(doc(host.db, 'rooms', code, 'host', 'beat'), { at: serverTimestamp() });

  // A member's lobby writes: a vote, and their own squad.
  await updateDoc(roomRef(ann.db, code), {
    [`packVotes.${ann.uid}`]: 'sleeves',
    [`voteTaps.${ann.uid}`]: increment(1),
  });
  await updateDoc(roomRef(ann.db, code), { [`players.${ann.uid}.squad`]: 'Reds' });

  // The host's lobby writes: browsing, then the titles and clearing them.
  await updateDoc(roomRef(host.db, code), { browsing: 'flags' });
  await dispatch(host, code, [
    {
      type: 'selectPack',
      packId: 'general-knowledge',
      packTitle: 'General Knowledge',
      questions: QUESTIONS,
      wagerEnabled: false,
      stealEnabled: false,
    },
    { type: 'titles', at: Date.now(), facts: [{ id: 'newcomers', uids: [ann.uid] }], durationSecs: 5 },
  ]);
  await dispatch(host, code, [{ type: 'clearTitles' }]);

  await dispatch(host, code, [{ type: 'start', at: Date.now(), gameId: `e2e-${Date.now()}`, durationSecs: 5 }]);
  await answer(ann, code, 0);
  await answer(bob, code, 1);

  // AC4 allow: a player reads their own answer, the host reads them all.
  expect((await getDoc(doc(ann.db, 'rooms', code, 'answers', ann.uid))).exists()).toBe(true);
  const all = await getDocs(collection(host.db, 'rooms', code, 'answers'));
  expect(all.size).toBe(2);

  // The reveal doc and the reveal, once the window has closed.
  await seedVault(code);
  await new Promise((resolve) => setTimeout(resolve, 6_000));
  await setDoc(doc(host.db, 'rooms', code, 'reveal', QUESTIONS[0]!.id), { answer: 'First' });
  await dispatch(host, code, [{ type: 'reveal', correctIndex: 0, questionId: QUESTIONS[0]!.id }]);
  await dispatch(host, code, [{ type: 'showTable' }]);
  await dispatch(host, code, [{ type: 'next', at: Date.now() }]);
  await dispatch(host, code, [{ type: 'skip' }]);
  await dispatch(host, code, [{ type: 'reset' }]);

  // The reaper: the host removes somebody else's seat.
  await updateDoc(roomRef(host.db, code), { [`players.${bob.uid}`]: deleteField() });

  // A member leaves.
  await updateDoc(roomRef(ann.db, code), { [`players.${ann.uid}`]: deleteField() });

  const after = (await admin().doc(`rooms/${code}`).get()).data();
  expect(after?.phase).toBe('lobby');
  expect(after?.hostUid).toBe(host.uid);
});

test('AC2 allow: the host runs the final (openPicks, closePicks, settle); a member cannot', async () => {
  const code = await hostedRoom(host);
  await join(ann, code, 'Ann');
  await join(bob, code, 'Bob');
  await dispatch(host, code, [
    {
      type: 'selectPack',
      packId: 'general-knowledge',
      packTitle: 'General Knowledge',
      questions: [QUESTIONS[0]!],
      wagerEnabled: false,
      stealEnabled: false,
      standoffEnabled: true,
    },
    { type: 'start', at: Date.now(), gameId: `e2e-final-${Date.now()}`, durationSecs: 5 },
  ]);
  await answer(ann, code, 0);
  await answer(bob, code, 0);

  // Reveal with both picks, so Ann and Bob lead the host and reach the final.
  await seedVault(code);
  await new Promise((resolve) => setTimeout(resolve, 6_000));
  await setDoc(doc(host.db, 'rooms', code, 'reveal', QUESTIONS[0]!.id), { answer: 'First' });
  const all = await getDocs(collection(host.db, 'rooms', code, 'answers'));
  const picks = Object.fromEntries(
    all.docs.map((d) => [d.id, { optionIndex: d.data().optionIndex as number, elapsedMs: 1200 }]),
  );
  const current = await state(host, code);
  const revealed = reduce({ ...current, answers: picks }, { type: 'reveal', correctIndex: 0, questionId: QUESTIONS[0]!.id });
  await updateDoc(roomRef(host.db, code), toUpdate(revealed, current));
  await dispatch(host, code, [{ type: 'next', at: Date.now() }]);
  const final = await dispatch(host, code, [{ type: 'next', at: Date.now() }]);
  expect(final.phase).toBe('standoff');
  expect([...(final.standoff?.finalists ?? [])].sort()).toEqual([ann.uid, bob.uid].sort());

  // A member cannot move the final on for the host.
  expect(await denied(updateDoc(roomRef(ann.db, code), { 'standoff.stage': 'pick' })), 'openPicks as a member').toBe(true);

  await dispatch(host, code, [{ type: 'openPicks' }]);
  await dispatch(host, code, [{ type: 'closePicks', sealed: [ann.uid, bob.uid] }]);
  const settled = await dispatch(host, code, [{ type: 'settle', picks: { [ann.uid]: 'share', [bob.uid]: 'share' } }]);
  expect(settled.standoff?.stage).toBe('revealed');

  const after = (await admin().doc(`rooms/${code}`).get()).data();
  expect(after?.standoff?.stage).toBe('revealed');
});

test('AC1 deny: a member cannot write what is the host’s', async () => {
  const code = await hostedRoom(host);
  await join(ann, code, 'Ann');
  await join(bob, code, 'Bob');
  await start(host, code, 60);
  const as = roomRef(ann.db, code);

  expect(await denied(updateDoc(as, { phase: 'reveal' })), 'phase').toBe(true);
  expect(await denied(updateDoc(as, { index: 1 })), 'index').toBe(true);
  expect(await denied(updateDoc(as, { questions: [] })), 'questions').toBe(true);
  expect(await denied(updateDoc(as, { [`scores.${bob.uid}`]: 5000 })), 'another score').toBe(true);
  expect(await denied(updateDoc(as, { [`scores.${ann.uid}`]: 5000 })), 'own score, not zero').toBe(true);
  expect(await denied(updateDoc(as, { wagerEnabled: true })), 'settings').toBe(true);
  expect(await denied(updateDoc(as, { browsing: 'flags' })), 'browsing').toBe(true);
  expect(await denied(updateDoc(as, { hostUid: ann.uid })), 'hostUid while the beat is fresh').toBe(true);
  expect(await denied(updateDoc(as, { [`players.${bob.uid}`]: deleteField() })), 'another seat').toBe(true);
  expect(
    await denied(setDoc(doc(ann.db, 'rooms', code, 'host', 'beat'), { at: serverTimestamp() })),
    'the beat',
  ).toBe(true);
});

test('AC1 deny: a member cannot write the vault reveal doc', async () => {
  const code = await hostedRoom(host);
  await join(ann, code, 'Ann');
  await start(host, code, 5);
  await seedVault(code);
  await new Promise((resolve) => setTimeout(resolve, 6_000));
  expect(
    await denied(setDoc(doc(ann.db, 'rooms', code, 'reveal', QUESTIONS[0]!.id), { answer: 'First' })),
  ).toBe(true);
  // The allow beside it: the host can, on the same question, at the same moment.
  await setDoc(doc(host.db, 'rooms', code, 'reveal', QUESTIONS[0]!.id), { answer: 'First' });
});

test('AC4 deny: before the reveal a player reads only their own answer', async () => {
  const code = await hostedRoom(host);
  await join(ann, code, 'Ann');
  await join(bob, code, 'Bob');
  await start(host, code, 60);
  await answer(ann, code, 0);
  await answer(bob, code, 1);

  expect(await denied(getDocs(collection(ann.db, 'rooms', code, 'answers'))), 'list').toBe(true);
  expect(await denied(getDoc(doc(ann.db, 'rooms', code, 'answers', bob.uid))), 'get').toBe(true);
  expect((await getDoc(doc(ann.db, 'rooms', code, 'answers', ann.uid))).data()?.optionIndex).toBe(0);
});

test('AC6: lamps on the RTDB, writable only as yourself, readable by the room', async () => {
  const key = `LAMP/e2e-${Date.now()}:0`;
  await rtdbSet(rtdbRef(ann.rtdb, `lamps/${key}/${ann.uid}`), true);
  expect(await denied(rtdbSet(rtdbRef(ann.rtdb, `lamps/${key}/${bob.uid}`), true)), 'another lamp').toBe(true);
  expect(await denied(rtdbSet(rtdbRef(ann.rtdb, `lamps/${key}/${ann.uid}`), 'B')), 'not a boolean').toBe(true);
  const seen = await rtdbGet(rtdbRef(bob.rtdb, `lamps/${key}`));
  expect(Object.keys((seen.val() as Record<string, boolean> | null) ?? {})).toEqual([ann.uid]);
});

test('AC7: the host leaves and hands the chair over in the same write', async () => {
  const code = await hostedRoom(host);
  await join(ann, code, 'Ann');
  await join(bob, code, 'Bob');
  await start(host, code, 60);

  // A member cannot do the host's handover for them.
  expect(
    await denied(updateDoc(roomRef(bob.db, code), { [`players.${host.uid}`]: deleteField(), hostUid: bob.uid })),
  ).toBe(true);
  // Nor can the host drop `hostUid`, which would turn the room back into one
  // any member may write.
  expect(await denied(updateDoc(roomRef(host.db, code), { hostUid: deleteField() }))).toBe(true);

  await updateDoc(roomRef(host.db, code), { [`players.${host.uid}`]: deleteField(), hostUid: ann.uid });
  const after = (await admin().doc(`rooms/${code}`).get()).data();
  expect(after?.hostUid).toBe(ann.uid);
  // And the new host can beat and drive.
  await setDoc(doc(ann.db, 'rooms', code, 'host', 'beat'), { at: serverTimestamp() });
  await dispatch(ann, code, [{ type: 'skip' }]);
});

test('a later member can claim a stale beat while an earlier member is still seated', async () => {
  // The client asks only for the longest-seated present player. The rules do
  // not: `claim()` is any member, once the beat is 75 s old. This records the
  // hole. It does not change it.
  const code = await hostedRoom(host);
  await join(ann, code, 'Ann');
  await join(bob, code, 'Bob');
  const seated = await state(ann, code);
  expect(seated.players[ann.uid]?.joinedAt).toBeLessThan(seated.players[bob.uid]?.joinedAt ?? 0);

  const now = Date.now();
  const present = new Set([ann.uid, bob.uid]);
  const seen = {
    hostUid: host.uid,
    players: seated.players,
    present,
    absentSince: now - 50_000,
    now,
  };
  expect(planClaim({ ...seen, uid: ann.uid }).claim, 'the client asks Ann').toBe(true);
  expect(planClaim({ ...seen, uid: bob.uid }).claim, 'the client does not ask Bob').toBe(false);

  await ageBeat(code, 80_000);
  await claim(bob, code);
  expect((await admin().doc(`rooms/${code}`).get()).data()?.hostUid).toBe(bob.uid);
});

test('AC8/AC9: a claim is refused while the beat is fresh and allowed once it is 75 s old', async () => {
  const code = await hostedRoom(host);
  await join(ann, code, 'Ann');
  await join(bob, code, 'Bob');
  await start(host, code, 5);
  await answer(ann, code, 0);
  await answer(bob, code, 0);

  // AC9: the host is throttled, its last beat 60 s old. Nobody may claim.
  await ageBeat(code, 60_000);
  expect(await denied(claim(ann, code)), 'claim at 60 s').toBe(true);

  // AC8: the host is gone, its last beat 80 s old.
  await ageBeat(code, 80_000);
  // Somebody who is not in the room cannot claim it, however stale the beat.
  const stranger = await player();
  expect(await denied(claim(stranger, code)), 'a stranger').toBe(true);
  await stranger.close();
  await claim(ann, code);
  expect((await admin().doc(`rooms/${code}`).get()).data()?.hostUid).toBe(ann.uid);

  // A second claimant finds the new beat fresh.
  expect(await denied(claim(bob, code)), 'second claim').toBe(true);

  // The new host carries on the open question: reads the answers written
  // before the handover, reveals, and moves on.
  const all = await getDocs(collection(ann.db, 'rooms', code, 'answers'));
  expect(all.size).toBe(2);
  await seedVault(code);
  await new Promise((resolve) => setTimeout(resolve, 6_000));
  await setDoc(doc(ann.db, 'rooms', code, 'reveal', QUESTIONS[0]!.id), { answer: 'First' });
  const current = await state(ann, code);
  const answers = Object.fromEntries(
    all.docs.map((d) => [d.id, { optionIndex: d.data().optionIndex as number, elapsedMs: 1200 }]),
  );
  const next = reduce({ ...current, answers }, { type: 'reveal', correctIndex: 0, questionId: QUESTIONS[0]!.id });
  await updateDoc(roomRef(ann.db, code), toUpdate(next, current));
  const revealed = (await admin().doc(`rooms/${code}`).get()).data();
  expect(revealed?.phase).toBe('reveal');
  expect(revealed?.scores?.[ann.uid]).toBeGreaterThan(0);
  expect(revealed?.scores?.[bob.uid]).toBeGreaterThan(0);

  // The old host, back, is a member and nothing more.
  expect(await denied(updateDoc(roomRef(host.db, code), { phase: 'scoreboard' }))).toBe(true);
});

/*
  PROJ-201, W3's contract half (15 Dec 2026). Until then a room with no host
  fell back to the any-member rule in five places: create, update, listing the
  answers, the vault reveal, and clearing locks. Each deny below passed the
  other way before the change. The allow cases are the rest of this file: every
  hosted path still runs, through the client's own `reduce` + `toUpdate`.
*/
test('PROJ-201: a room with no host can be read, and nothing else', async () => {
  // A1: the create rule wants the creator as host.
  const bare = randomRoomCode();
  const fresh = reduce(createRoom(bare), { type: 'join', uid: host.uid, name: 'Host', at: Date.now() });
  expect(await denied(setDoc(roomRef(host.db, bare), toPersisted(fresh))), 'create with no host').toBe(true);
  expect(
    await denied(setDoc(roomRef(host.db, bare), { ...toPersisted(fresh), hostUid: ann.uid })),
    'create naming somebody else',
  ).toBe(true);
  await setDoc(roomRef(host.db, bare), { ...toPersisted(fresh), hostUid: host.uid });

  // A2: a room made the old way, with a question open and its window closed.
  const code = await legacyRoom(host);
  await admin()
    .doc(`rooms/${code}`)
    .update({
      phase: 'question',
      questions: QUESTIONS,
      index: 0,
      durationSecs: 5,
      openedAt: AdminTimestamp.fromMillis(Date.now() - 30_000),
    });
  await seedVault(code);
  await admin().doc(`rooms/${code}/answers/${host.uid}`).set({ optionIndex: 0, elapsedMs: 1200, questionIndex: 0 });
  await admin().doc(`rooms/${code}/locks/${QUESTIONS[0]!.id}`).set({ [host.uid]: AdminTimestamp.now() });

  // Readable, as any room is: joining reads before it writes.
  expect((await state(host, code)).phase).toBe('question');
  expect((await getDoc(doc(host.db, 'rooms', code, 'answers', host.uid))).exists()).toBe(true);

  // Nothing else, not even from the member who made it.
  expect(await denied(updateDoc(roomRef(host.db, code), { phase: 'reveal' })), 'member write').toBe(true);
  expect(await denied(join(ann, code, 'Ann')), 'join').toBe(true);
  expect(await denied(getDocs(collection(host.db, 'rooms', code, 'answers'))), 'list the answers').toBe(true);
  expect(
    await denied(setDoc(doc(host.db, 'rooms', code, 'reveal', QUESTIONS[0]!.id), { answer: 'First' })),
    'ask the vault',
  ).toBe(true);
  expect(
    await denied(deleteDoc(doc(host.db, 'rooms', code, 'locks', QUESTIONS[0]!.id))),
    'clear the locks',
  ).toBe(true);
});

/*
  PROJ-236, the quizmaster's lock (D22, D39). Off by default; while it is on,
  nobody new takes a seat. The deny (a stranger into a locked room) passed the
  other way before the change; the allows are what a real room does around it.
*/
test('PROJ-236: the lock is off by default, the host\'s alone, and keeps strangers out', async () => {
  const code = await hostedRoom(host);
  const carol = await player();
  try {
    // C1: open by default, and a round already running can be joined (D39).
    await join(ann, code, 'Ann');
    await start(host, code, 60);
    await join(bob, code, 'Bob');

    // C2: a member cannot lock it; the host can, the way `lockRoom` writes it.
    expect(await denied(updateDoc(roomRef(ann.db, code), { locked: true })), 'member locks').toBe(true);
    expect(await denied(updateDoc(roomRef(host.db, code), { locked: 'yes' })), 'not a bool').toBe(true);
    await updateDoc(roomRef(host.db, code), { locked: true });
    expect((await state(host, code)).locked).toBe(true);

    // C3: nobody new takes a seat.
    expect(await denied(join(carol, code, 'Carol')), 'stranger joins a locked room').toBe(true);

    // C4: a seated player's rejoin and answer still land.
    await join(ann, code, 'Ann');
    await answer(ann, code, 1);

    // The host opens it again, and the stranger is in.
    await updateDoc(roomRef(host.db, code), { locked: deleteField() });
    await join(carol, code, 'Carol');
    expect(Object.keys((await state(host, code)).players)).toContain(carol.uid);
  } finally {
    await carol.close();
  }
});

/*
  PROJ-237 (D13): Beat the Chaser and The Double on the record. The allow is
  the client's own fold and write (`foldGameRecord`, `keepGameRecord`), which
  `gameOk` refused before the change for keys it did not know.
*/
test('PROJ-237: a round against Mr Fries, in a Double, is kept; a bent flag is not', async () => {
  const code = randomRoomCode();
  const room: RoomState = {
    ...createRoom(code),
    phase: 'finished',
    players: { [host.uid]: { name: 'Host', joinedAt: 1 }, [ann.uid]: { name: 'Ann', joinedAt: 2 } },
    packId: 'general-knowledge',
    packTitle: 'General Knowledge',
    questions: [{ ...QUESTIONS[0]!, correctIndex: 0, chaser: { pick: 2, roomTook: true } }],
    scores: { [host.uid]: 1000, [ann.uid]: 0 },
    gameId: `e2e-chaser-${Date.now()}`,
    chaserEnabled: true,
    doubleEnabled: true,
  };
  const log = [{
    index: 0,
    correctIndex: 0,
    answers: { [host.uid]: { optionIndex: 0, elapsedMs: 3000 }, [ann.uid]: { optionIndex: 1, elapsedMs: 4000 } },
    deltas: { [host.uid]: 1000, [ann.uid]: 0 },
  }];
  const record = foldGameRecord(room, log, host.uid);
  expect(record?.chaserEnabled).toBe(true);
  expect(record?.doubleEnabled).toBe(true);
  expect(record?.questions[0]?.chaser).toEqual({ pick: 2, roomTook: true });

  const id = room.gameId ?? '';
  expect(await keepGameRecord(host.db, id, record!)).toBe('kept');
  const kept = (await admin().doc(`games/${id}`).get()).data();
  expect(kept?.chaserEnabled).toBe(true);
  expect(kept?.questions?.[0]?.chaser).toEqual({ pick: 2, roomTook: true });

  expect(
    await denied(setDoc(doc(host.db, 'games', `${id}-bent`), { ...record, chaserEnabled: false, finishedAt: serverTimestamp() })),
    'chaserEnabled written false',
  ).toBe(true);
  expect(
    await denied(setDoc(doc(host.db, 'games', `${id}-bent2`), { ...record, doubleEnabled: 'yes', finishedAt: serverTimestamp() })),
    'doubleEnabled not a bool',
  ).toBe(true);
});

// ── S2, what goes in a lobby vote (22 October 2026) ───────────────────────
// `onlyMine` bounds whose key a member writes, not what goes under it. The
// allow case is `writeOwnVote` as the client sends it — cast, take back, move —
// by a member and by the host, whose writes take the other branch of the
// update rule; it fails if the bound refuses the game.
// docs/decisions/security-sweep-oct-2026.md.


test('PROJ-119: answers may only name the open question', async () => {
  const code = await hostedRoom(host);
  await join(ann, code, 'Ann');
  await start(host, code, 5);

  // #given question 0 is open
  await answer(ann, code, 0, 0);
  expect((await getDoc(doc(ann.db, 'rooms', code, 'answers', ann.uid))).data()?.questionIndex).toBe(0);

  // #when the host moves on to question 1, straight from the reveal
  await seedVault(code);
  // Age the open stamp past the window so the vault gate opens without a sleep.
  await admin()
    .doc(`rooms/${code}`)
    .update({ openedAt: AdminTimestamp.fromMillis(Date.now() - 10_000) });
  await setDoc(doc(host.db, 'rooms', code, 'reveal', QUESTIONS[0]!.id), { answer: 'First' });
  await dispatch(host, code, [{ type: 'reveal', correctIndex: 0, questionId: QUESTIONS[0]!.id }]);
  await dispatch(host, code, [{ type: 'next', at: Date.now() }]);
  expect((await state(host, code)).index).toBe(1);

  // #then a past or future index is refused, and the open one still lands
  expect(await denied(answer(ann, code, 1, 0)), 'past question').toBe(true);
  expect(await denied(answer(ann, code, 1, 2)), 'future question').toBe(true);
  await answer(ann, code, 1, 1);
  expect((await getDoc(doc(ann.db, 'rooms', code, 'answers', ann.uid))).data()?.questionIndex).toBe(1);
});

test('S2 allow: a member and the host vote, take it back and move it, as writeOwnVote does', async () => {
  const code = await hostedRoom(host);
  await join(ann, code, 'Ann');

  // The longest pack id there is, then taken back: absent is allowed.
  await vote(ann, code, 'general-knowledge');
  await vote(ann, code, null);
  await vote(host, code, 'sleeves');
  await vote(host, code, 'flags');

  const voted = (await admin().doc(`rooms/${code}`).get()).data();
  expect(voted?.packVotes).toEqual({ [host.uid]: 'flags' });
  expect(voted?.voteTaps).toEqual({ [ann.uid]: 2, [host.uid]: 2 });

  // The host's other writes still land with their own vote on the room.
  await updateDoc(roomRef(host.db, code), { browsing: 'tunes' });
  await start(host, code, 60);
});

test('S2 deny: an oversized vote, or a tap count that is not a whole number under the ceiling', async () => {
  const code = await hostedRoom(host);
  await join(ann, code, 'Ann');
  const as = roomRef(ann.db, code);
  // One 900 kB write only: a second would be refused for the document's size
  // or the rules engine's memory, whatever the rule says, and prove nothing.
  const bloat = 'x'.repeat(900_000);

  expect.soft(await denied(updateDoc(as, { [`packVotes.${ann.uid}`]: 'x'.repeat(65) })), 'a 65-character vote').toBe(true);
  expect.soft(await denied(updateDoc(as, { [`packVotes.${ann.uid}`]: bloat })), 'a 900 kB vote').toBe(true);
  expect.soft(await denied(updateDoc(as, { [`voteTaps.${ann.uid}`]: 'two' })), 'a string tap count').toBe(true);
  expect.soft(await denied(updateDoc(as, { [`voteTaps.${ann.uid}`]: 1.5 })), 'a fractional tap count').toBe(true);
  expect.soft(await denied(updateDoc(as, { [`voteTaps.${ann.uid}`]: 1001 })), 'a tap count past 1000').toBe(true);
  expect.soft(
    await denied(updateDoc(roomRef(host.db, code), { [`packVotes.${host.uid}`]: 'x'.repeat(65) })),
    'the host, through the other branch',
  ).toBe(true);

  // The allow beside them, on the same room: the real vote still lands.
  await vote(ann, code, 'sleeves');
});
